import mongoose from 'mongoose';
import { Auction, AuctionPlayer, Player, TeamSquad } from '../models/index.js';
import { AppError } from '../utils/apiResponse.js';
import { formatINR } from '../utils/currency.js';

export function computeRoleDistribution(players = []) {
  const dist = {
    BATTER: 0,
    WICKETKEEPER: 0,
    ALL_ROUNDER: 0,
    FAST_BOWLER: 0,
    SPIN_BOWLER: 0,
  };
  for (const p of players) {
    if (dist[p.role] !== undefined) {
      dist[p.role] += 1;
    }
  }
  return dist;
}

export function validateSquadState(auction, squad) {
  const config = auction.config;
  const roleReq = config.roleRequirements || {
    minBatters: 3,
    minWicketkeepers: 1,
    minBowlers: 4,
    minAllRounders: 1,
  };

  const errors = [];
  const warnings = [];
  const players = squad.players || [];
  const dist = computeRoleDistribution(players);

  // Hard constraint checks -> INVALID
  if (squad.squadSize > config.maxSquadSize) {
    errors.push(`Squad size (${squad.squadSize}) exceeds maximum (${config.maxSquadSize})`);
  }
  if (squad.overseasCount > config.maxOverseas) {
    errors.push(`Overseas count (${squad.overseasCount}) exceeds maximum (${config.maxOverseas})`);
  }
  if (squad.remainingPurse < 0) {
    errors.push(`Remaining purse is negative (${formatINR(squad.remainingPurse)})`);
  }
  if (squad.startingPurse - squad.totalSpent !== squad.remainingPurse) {
    errors.push('Purse accounting mismatch: startingPurse - totalSpent !== remainingPurse');
  }

  const xiIds = (squad.playingXI || []).map((id) => String(id));
  if (xiIds.length > 0) {
    const uniqueXi = new Set(xiIds);
    const squadIdSet = new Set(players.map((p) => String(p.playerId)));
    if (xiIds.length !== 11) {
      errors.push(`Playing XI must contain exactly 11 players (currently ${xiIds.length})`);
    }
    if (uniqueXi.size !== xiIds.length) {
      errors.push('Playing XI contains duplicate players');
    }
    const nonSquad = xiIds.filter((id) => !squadIdSet.has(id));
    if (nonSquad.length > 0) {
      errors.push('Playing XI contains players not in this franchise squad');
    }
    const xiOverseas = players.filter(
      (p) => uniqueXi.has(String(p.playerId)) && p.isOverseas
    ).length;
    if (xiOverseas > config.maxPlayingXIOverseas) {
      errors.push(
        `Playing XI overseas count (${xiOverseas}) exceeds max (${config.maxPlayingXIOverseas})`
      );
    }
  }

  // Completeness & role balance checks -> INCOMPLETE
  if (squad.squadSize < config.minSquadSize) {
    warnings.push(
      `Needs ${config.minSquadSize - squad.squadSize} more player(s) to reach minimum squad size (${config.minSquadSize})`
    );
  }
  if (dist.BATTER < roleReq.minBatters) {
    warnings.push(`Needs at least ${roleReq.minBatters} batters (currently ${dist.BATTER})`);
  }
  if (dist.WICKETKEEPER < roleReq.minWicketkeepers) {
    warnings.push(`Needs at least ${roleReq.minWicketkeepers} wicketkeeper(s) (currently ${dist.WICKETKEEPER})`);
  }
  const totalBowlers = dist.FAST_BOWLER + dist.SPIN_BOWLER;
  if (totalBowlers < roleReq.minBowlers) {
    warnings.push(`Needs at least ${roleReq.minBowlers} specialist bowlers (currently ${totalBowlers})`);
  }
  if (dist.ALL_ROUNDER < roleReq.minAllRounders) {
    warnings.push(`Needs at least ${roleReq.minAllRounders} all-rounder(s) (currently ${dist.ALL_ROUNDER})`);
  }

  let status = 'VALID';
  if (errors.length > 0) {
    status = 'INVALID';
  } else if (warnings.length > 0) {
    status = 'INCOMPLETE';
  }

  return {
    status,
    isValid: status === 'VALID',
    errors,
    warnings,
    roleDistribution: dist,
  };
}

export function autoSelectBestPlayingXI(hydratedPlayers = [], maxPlayingXIOverseas = 4) {
  if (hydratedPlayers.length < 11) return [];

  const sorted = [...hydratedPlayers].sort(
    (a, b) => (b.ratings?.overall || 0) - (a.ratings?.overall || 0)
  );

  const selected = [];
  let overseasUsed = 0;

  const tryAdd = (player) => {
    if (!player) return false;
    if (selected.some((p) => String(p.playerId) === String(player.playerId))) return false;
    if (player.isOverseas && overseasUsed >= maxPlayingXIOverseas) return false;
    selected.push(player);
    if (player.isOverseas) overseasUsed += 1;
    return true;
  };

  // Guarantee top WK first if available
  const bestWk = sorted.find((p) => p.role === 'WICKETKEEPER');
  tryAdd(bestWk);

  // Fill remaining up to 11 by overall rating
  for (const player of sorted) {
    if (selected.length >= 11) break;
    tryAdd(player);
  }

  return selected.length === 11 ? selected.map((p) => p.playerId) : [];
}

export class SquadService {
  static async resolveSquadQuery(auctionId, franchiseIdOrCode) {
    if (mongoose.Types.ObjectId.isValid(franchiseIdOrCode)) {
      return { auctionId, franchiseId: franchiseIdOrCode };
    }
    return {
      auctionId,
      franchiseCode: String(franchiseIdOrCode || '').trim().toUpperCase(),
    };
  }

  static async getHydratedSquads(auctionId) {
    const auction = await Auction.findById(auctionId).lean();
    if (!auction) {
      throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    }

    const [squads, allAuctionPlayers] = await Promise.all([
      TeamSquad.find({ auctionId: auction._id })
        .populate('franchiseId', 'code name shortName city homeVenue primaryColor secondaryColor accentColor logoUrl')
        .lean(),
      AuctionPlayer.find({ auctionId: auction._id })
        .populate('playerId')
        .lean(),
    ]);

    const playerIds = new Set();
    for (const sq of squads) {
      for (const p of sq.players || []) {
        playerIds.add(String(p.playerId));
      }
    }

    const playerDocs = await Player.find({ _id: { $in: [...playerIds] } }).lean();
    const playerMap = new Map(playerDocs.map((p) => [String(p._id), p]));

    const hydratedSquads = squads.map((sq) => {
      const enrichedPlayers = (sq.players || []).map((entry) => {
        const master = playerMap.get(String(entry.playerId));
        return {
          ...entry,
          country: master?.country || 'Unknown',
          battingStyle: master?.battingStyle || 'RIGHT_HANDED',
          bowlingStyle: master?.bowlingStyle || 'NONE',
          ratings: master?.ratings || { batting: 70, bowling: 50, fielding: 70, overall: 70, experience: 70 },
          imageUrl: master?.imageUrl || '',
          imageSource: master?.imageSource || 'UNAVAILABLE',
          imageAttribution: master?.imageAttribution || '',
          age: master?.age ?? null,
          dateOfBirth: master?.dateOfBirth || null,
          iplDebutSeason: master?.iplDebutSeason ?? null,
          previousFranchises: master?.previousFranchises || [],
          espncricinfoUrl: master?.espncricinfoUrl || null,
          wikipediaUrl: master?.wikipediaUrl || null,
          currentFranchiseCode: master?.currentFranchiseCode || null,
          contractStatus: master?.contractStatus || 'AVAILABLE',
          stats: master?.stats || null,
          verification: master?.verification || null,
        };
      });

      const avgRating =
        enrichedPlayers.length > 0
          ? Number(
              (
                enrichedPlayers.reduce((sum, p) => sum + (p.ratings?.overall || 0), 0) /
                enrichedPlayers.length
              ).toFixed(1)
            )
          : 0;

      const validation = validateSquadState(auction, sq);

      const xiSet = new Set((sq.playingXI || []).map((id) => String(id)));
      const playingXIPlayers = enrichedPlayers.filter((p) => xiSet.has(String(p.playerId)));
      const benchPlayers = enrichedPlayers.filter((p) => !xiSet.has(String(p.playerId)));

      return {
        ...sq,
        players: enrichedPlayers,
        averageRating: avgRating,
        roleDistribution: validation.roleDistribution,
        validation,
        playingXIPlayers,
        benchPlayers,
        vacancies: {
          toMinSquad: Math.max(0, auction.config.minSquadSize - sq.squadSize),
          toMaxSquad: Math.max(0, auction.config.maxSquadSize - sq.squadSize),
          overseasRemaining: Math.max(0, auction.config.maxOverseas - sq.overseasCount),
        },
      };
    });

    const unsoldPlayers = allAuctionPlayers
      .filter((ap) => ap.status === 'UNSOLD' && ap.playerId)
      .map((ap) => ({
        auctionPlayerId: ap._id,
        playerId: ap.playerId._id,
        name: ap.playerId.name,
        country: ap.playerId.country,
        role: ap.playerId.role,
        isOverseas: ap.isOverseas,
        basePrice: ap.basePrice,
        ratings: ap.playerId.ratings,
      }));

    return { auction, squads: hydratedSquads, unsoldPlayers };
  }

  static async getSingleHydratedSquad(auctionId, franchiseIdOrCode) {
    const { auction, squads, unsoldPlayers } = await SquadService.getHydratedSquads(auctionId);
    const target = squads.find(
      (s) =>
        String(s.franchiseId?._id || s.franchiseId) === String(franchiseIdOrCode) ||
        s.franchiseCode === String(franchiseIdOrCode || '').trim().toUpperCase()
    );

    if (!target) {
      throw new AppError(404, 'SQUAD_NOT_FOUND', `Squad '${franchiseIdOrCode}' not found in auction`);
    }

    return { auction, squad: target, unsoldPlayers };
  }

  static async validateAndSavePlayingXI({ auctionId, franchiseIdOrCode, playerIds }) {
    const auction = await Auction.findById(auctionId).lean();
    if (!auction) {
      throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    }

    const query = await SquadService.resolveSquadQuery(auction._id, franchiseIdOrCode);
    const squad = await TeamSquad.findOne(query);
    if (!squad) {
      throw new AppError(404, 'SQUAD_NOT_FOUND', 'Franchise squad not found');
    }

    if (!Array.isArray(playerIds)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'playerIds must be an array');
    }

    if (playerIds.length !== 11) {
      throw new AppError(
        400,
        'INVALID_PLAYING_XI_SIZE',
        `Playing XI must contain exactly 11 players (received ${playerIds.length})`
      );
    }

    const stringIds = playerIds.map((id) => String(id));
    const uniqueIds = new Set(stringIds);
    if (uniqueIds.size !== 11) {
      throw new AppError(400, 'DUPLICATE_PLAYER_IDS', 'Playing XI cannot contain duplicate players');
    }

    const squadPlayerMap = new Map(
      (squad.players || []).map((p) => [String(p.playerId), p])
    );

    const invalidIds = stringIds.filter((id) => !squadPlayerMap.has(id));
    if (invalidIds.length > 0) {
      throw new AppError(
        400,
        'PLAYER_NOT_IN_SQUAD',
        'Playing XI can only include players belonging to this franchise squad',
        { invalidIds }
      );
    }

    const overseasCount = stringIds.filter((id) => squadPlayerMap.get(id)?.isOverseas).length;
    const maxXiOverseas = auction.config.maxPlayingXIOverseas || 4;
    if (overseasCount > maxXiOverseas) {
      throw new AppError(
        409,
        'PLAYING_XI_OVERSEAS_LIMIT',
        `Playing XI allows at most ${maxXiOverseas} overseas players (selected ${overseasCount})`
      );
    }

    squad.playingXI = playerIds;
    await squad.save();

    return SquadService.getSingleHydratedSquad(auction._id, squad.franchiseCode);
  }
}
