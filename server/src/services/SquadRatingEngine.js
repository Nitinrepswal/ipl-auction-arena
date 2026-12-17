import { AuctionPlayer, AuctionResult } from '../models/index.js';
import { CRORE } from '../utils/currency.js';
import { autoSelectBestPlayingXI, SquadService } from './SquadService.js';

export const SQUAD_RATING_WEIGHTS = {
  batting: 0.25,
  bowling: 0.25,
  allRounders: 0.15,
  wicketkeeping: 0.1,
  bench: 0.1,
  budgetEfficiency: 0.15,
};

function round1(val) {
  return Math.round(Math.max(0, Math.min(100, val)) * 10) / 10;
}

function averageTop(values, count) {
  const sorted = [...values].sort((a, b) => b - a).slice(0, count);
  // Zero-pad missing slots so incomplete squads do not receive inflated averages
  while (sorted.length < count) sorted.push(0);
  return sorted.reduce((acc, v) => acc + v, 0) / count;
}

export class SquadRatingEngine {
  /**
   * Deterministically evaluate a single hydrated squad out of 100 using exact category weights.
   * Incomplete or invalid squads are penalized honestly and never receive artificially high scores.
   */
  static evaluateSquad(auction, squad) {
    const players = squad.players || [];
    const config = auction.config;
    const minSquadSize = Math.max(1, config.minSquadSize || 18);
    const completionFactor = Math.min(1, players.length / minSquadSize);

    if (players.length === 0) {
      return {
        totalScore: 0,
        battingScore: 0,
        bowlingScore: 0,
        allRounderScore: 0,
        wicketkeepingScore: 0,
        benchScore: 0,
        budgetEfficiencyScore: 0,
        completionFactor: 0,
        weights: SQUAD_RATING_WEIGHTS,
        isSimulationOnly: true,
      };
    }

    const validation = squad.validation || { status: 'INCOMPLETE', isValid: false };

    // 1. Batting Strength (25%): top 6 batting ratings (zero-padded) * specialist coverage
    const battingRatings = players.map((p) => p.ratings?.batting || 0);
    const top6BatAvg = averageTop(battingRatings, 6);
    const specialistBatCount = players.filter(
      (p) => p.role === 'BATTER' || p.role === 'WICKETKEEPER'
    ).length;
    const batCoverage = Math.min(1, specialistBatCount / 5);
    const battingScore = round1(top6BatAvg * (0.7 + 0.3 * batCoverage));

    // 2. Bowling Strength (25%): top 5 bowling ratings (zero-padded) * pace/spin balance
    const bowlingRatings = players.map((p) => p.ratings?.bowling || 0);
    const top5BowlAvg = averageTop(bowlingRatings, 5);
    const hasPace = players.some((p) => p.role === 'FAST_BOWLER');
    const hasSpin = players.some((p) => p.role === 'SPIN_BOWLER');
    const specialistBowlCount = players.filter(
      (p) => p.role === 'FAST_BOWLER' || p.role === 'SPIN_BOWLER'
    ).length;
    const varietyBonus = (hasPace ? 0.5 : 0) + (hasSpin ? 0.5 : 0);
    const bowlCoverage = Math.min(1, specialistBowlCount / 5);
    const bowlingScore = round1(top5BowlAvg * (0.65 + 0.2 * bowlCoverage + 0.15 * varietyBonus));

    // 3. All-Rounder Strength (15%): average overall of ALL_ROUNDERs scaled by target depth (3)
    const allRounders = players.filter((p) => p.role === 'ALL_ROUNDER');
    const arAvg =
      allRounders.length > 0
        ? allRounders.reduce((sum, p) => sum + (p.ratings?.overall || 0), 0) / allRounders.length
        : 0;
    const arCoverage = Math.min(1, allRounders.length / 3);
    const allRounderScore = round1(arAvg * (0.55 + 0.45 * arCoverage));

    // 4. Wicketkeeping (10%): primary WK (75%) + backup WK (25%)
    const keepers = players
      .filter((p) => p.role === 'WICKETKEEPER')
      .map((p) => p.ratings?.overall || 0)
      .sort((a, b) => b - a);
    const wicketkeepingScore =
      keepers.length === 0
        ? 0
        : round1(0.75 * keepers[0] + 0.25 * (keepers[1] ?? 0));

    // 5. Bench Strength (10%): overall average of players ranked 12+ scaled by expected bench slots
    const sortedOverall = [...players]
      .map((p) => p.ratings?.overall || 0)
      .sort((a, b) => b - a);
    const benchRatings = sortedOverall.slice(11);
    const expectedBench = Math.max(1, minSquadSize - 11);
    const benchAvg =
      benchRatings.length > 0
        ? benchRatings.reduce((s, v) => s + v, 0) / benchRatings.length
        : 0;
    const benchCoverage = Math.min(1, benchRatings.length / expectedBench);
    const benchScore = round1(benchAvg * benchCoverage);

    // 6. Budget Efficiency (15%): rating points acquired relative to purse spent & completeness
    const spentCrores = Math.max(1, (squad.totalSpent || 0) / CRORE);
    const totalOverallPoints = players.reduce((s, p) => s + (p.ratings?.overall || 0), 0);
    const avgOverall = totalOverallPoints / players.length;
    const avgCostPerPlayerCr = spentCrores / players.length;
    // Ideal cost efficiency ~ 5-6 Cr per ~85 OVR player; cap raw efficiency at 100
    const valueRatio = Math.min(1.15, (avgOverall / 85) * (5.5 / Math.max(2.5, avgCostPerPlayerCr)));
    const purseHealth = squad.remainingPurse >= 0 ? 1 : 0;
    const rawBudgetScore = Math.min(100, valueRatio * 88 * purseHealth);
    const budgetEfficiencyScore =
      validation.status === 'INVALID'
        ? 0
        : round1(rawBudgetScore * completionFactor);

    const rawWeighted =
      battingScore * SQUAD_RATING_WEIGHTS.batting +
      bowlingScore * SQUAD_RATING_WEIGHTS.bowling +
      allRounderScore * SQUAD_RATING_WEIGHTS.allRounders +
      wicketkeepingScore * SQUAD_RATING_WEIGHTS.wicketkeeping +
      benchScore * SQUAD_RATING_WEIGHTS.bench +
      budgetEfficiencyScore * SQUAD_RATING_WEIGHTS.budgetEfficiency;

    let totalScore = rawWeighted;
    if (validation.status === 'INCOMPLETE') {
      // Honest scaling so incomplete squads never look like 90/100 champions
      totalScore = rawWeighted * Math.pow(completionFactor, 0.45);
    } else if (validation.status === 'INVALID') {
      totalScore = Math.min(rawWeighted, 40);
    }

    return {
      totalScore: round1(totalScore),
      battingScore,
      bowlingScore,
      allRounderScore,
      wicketkeepingScore,
      benchScore,
      budgetEfficiencyScore,
      completionFactor: Number(completionFactor.toFixed(2)),
      weights: SQUAD_RATING_WEIGHTS,
      isSimulationOnly: true,
    };
  }

  /**
   * Deterministically rank all 10 franchises and persist/update AuctionResult.
   */
  static async generateAndSaveResult(auctionId) {
    const { auction, squads, unsoldPlayers } = await SquadService.getHydratedSquads(auctionId);

    const evaluated = squads.map((sq) => {
      const evalScores = SquadRatingEngine.evaluateSquad(auction, sq);
      return {
        squad: sq,
        evalScores,
      };
    });

    // Deterministic league ranking:
    // 1) Valid squads before incomplete/invalid
    // 2) Higher totalScore
    // 3) Higher averageRating
    // 4) Higher remainingPurse
    // 5) Alphabetical franchiseCode
    evaluated.sort((a, b) => {
      if (a.squad.validation.isValid !== b.squad.validation.isValid) {
        return a.squad.validation.isValid ? -1 : 1;
      }
      if (b.evalScores.totalScore !== a.evalScores.totalScore) {
        return b.evalScores.totalScore - a.evalScores.totalScore;
      }
      if (b.squad.averageRating !== a.squad.averageRating) {
        return b.squad.averageRating - a.squad.averageRating;
      }
      if (b.squad.remainingPurse !== a.squad.remainingPurse) {
        return b.squad.remainingPurse - a.squad.remainingPurse;
      }
      return a.squad.franchiseCode.localeCompare(b.squad.franchiseCode);
    });

    const standings = evaluated.map(({ squad, evalScores }, idx) => ({
      rank: idx + 1,
      franchiseId: squad.franchiseId?._id || squad.franchiseId,
      franchiseCode: squad.franchiseCode,
      franchiseName: squad.franchiseId?.name || squad.franchiseCode,
      isUserControlled: squad.isUserControlled,
      totalScore: evalScores.totalScore,
      battingScore: evalScores.battingScore,
      bowlingScore: evalScores.bowlingScore,
      allRounderScore: evalScores.allRounderScore,
      wicketkeepingScore: evalScores.wicketkeepingScore,
      benchScore: evalScores.benchScore,
      budgetEfficiencyScore: evalScores.budgetEfficiencyScore,
      totalSpent: squad.totalSpent,
      remainingPurse: squad.remainingPurse,
      squadSize: squad.squadSize,
      overseasCount: squad.overseasCount,
      averageRating: squad.averageRating,
      roleDistribution: squad.roleDistribution,
      validationStatus: squad.validation.status,
      isValidSquad: squad.validation.isValid,
      franchise: squad.franchiseId,
    }));

    const soldPlayers = await AuctionPlayer.find({
      auctionId: auction._id,
      status: { $in: ['SOLD', 'RETAINED'] },
    })
      .populate('playerId', 'name')
      .populate('soldToFranchiseId', 'code')
      .sort({ soldPrice: -1 })
      .lean();

    const topSale = soldPlayers[0] || null;
    const totalMoneySpent = squads.reduce((sum, sq) => sum + (sq.totalSpent || 0), 0);
    const totalPlayersSold = soldPlayers.length;

    const resultDoc = await AuctionResult.findOneAndUpdate(
      { auctionId: auction._id },
      {
        $set: {
          winnerFranchiseId: standings[0]?.franchiseId || null,
          standings: standings.map(({ franchise: _f, ...rest }) => rest),
          mostExpensivePlayer: topSale
            ? {
                playerId: topSale.playerId?._id,
                name: topSale.playerId?.name || null,
                franchiseId: topSale.soldToFranchiseId?._id || null,
                franchiseCode: topSale.soldToFranchiseId?.code || null,
                price: topSale.soldPrice || 0,
              }
            : { playerId: null, name: null, franchiseId: null, franchiseCode: null, price: 0 },
          totalPlayersSold,
          totalPlayersUnsold: unsoldPlayers.length,
          totalMoneySpent,
        },
      },
      { upsert: true, new: true }
    ).lean();

    const userSquad = squads.find((s) => s.isUserControlled);
    const userSuggestedXIIds =
      userSquad && userSquad.playingXIPlayers.length === 11
        ? userSquad.playingXIPlayers.map((p) => p.playerId)
        : userSquad
          ? autoSelectBestPlayingXI(userSquad.players, auction.config.maxPlayingXIOverseas)
          : [];

    return {
      auction,
      result: resultDoc,
      standings,
      userSquad: userSquad
        ? {
            ...userSquad,
            evaluation: SquadRatingEngine.evaluateSquad(auction, userSquad),
            suggestedPlayingXIIds: userSuggestedXIIds,
          }
        : null,
      unsoldPlayers,
    };
  }
}
