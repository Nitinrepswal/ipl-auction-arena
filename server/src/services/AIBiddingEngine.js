import { Auction, AuctionPlayer, Player, TeamSquad } from '../models/index.js';
import { formatINR, LAKH } from '../utils/currency.js';
import { AuctionEngine } from './AuctionEngine.js';
import {
  calculateRequiredPurseReserve,
  getNextRequiredBid,
  validateBidEligibility,
} from './auctionRules.js';

const ROLE_TARGETS = {
  BATTER: 5,
  WICKETKEEPER: 2,
  ALL_ROUNDER: 4,
  FAST_BOWLER: 4,
  SPIN_BOWLER: 3,
};

const PERSONALITY_PROFILES = {
  AGGRESSIVE: { baseMultiplier: 1.18, paceBias: 1.1 },
  CONSERVATIVE: { baseMultiplier: 0.82, paceBias: 0.9 },
  BALANCED: { baseMultiplier: 1.0, paceBias: 1.0 },
  STAR_HUNTER: { baseMultiplier: 1.0, starBonus: 1.28, nonStarPenalty: 0.85 },
  BUDGET_MANAGER: { baseMultiplier: 0.92, bargainBonus: 1.16, expensivePenalty: 0.78 },
  BOWLING_SPECIALIST: { baseMultiplier: 0.96, preferredRoles: ['FAST_BOWLER', 'SPIN_BOWLER'], roleBonus: 1.24 },
  BATTING_SPECIALIST: { baseMultiplier: 0.96, preferredRoles: ['BATTER', 'WICKETKEEPER'], roleBonus: 1.24 },
  OVERSEAS_SPECIALIST: { baseMultiplier: 0.97, overseasBonus: 1.24 },
  STRATEGIC: { baseMultiplier: 1.04, scarcityWeight: 1.35 },
};

const DIFFICULTY_MODIFIERS = {
  EASY: {
    scale: 0.78,
    useScarcity: false,
    needMultiplierMax: 1.12,
    erraticJitterMax: 0.08,
  },
  MEDIUM: {
    scale: 1.0,
    useScarcity: true,
    needMultiplierMax: 1.26,
    erraticJitterMax: 0.03,
  },
  HARD: {
    scale: 1.14,
    useScarcity: true,
    needMultiplierMax: 1.38,
    erraticJitterMax: 0.01,
  },
};

function deterministicHashFraction(seedStr) {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000; // [0, 1)
}

function roundToBidStep(rupees) {
  const step = 5 * LAKH;
  return Math.max(step, Math.floor(rupees / step) * step);
}

export class AIBiddingEngine {
  /**
   * Compute a deterministic valuation ceiling (in integer INR) and debug reasoning
   * for a single AI franchise evaluating a player lot.
   */
  static evaluatePlayerForSquad({
    auction,
    lotPlayer,
    playerDoc,
    squad,
    upcomingByRole = {},
  }) {
    const difficulty = DIFFICULTY_MODIFIERS[auction.difficulty] || DIFFICULTY_MODIFIERS.MEDIUM;
    const personality = PERSONALITY_PROFILES[squad.aiPersonality] || PERSONALITY_PROFILES.BALANCED;

    const overall = playerDoc?.ratings?.overall ?? lotPlayer.overallRating ?? 75;
    const role = lotPlayer.role;

    // 1. Base intrinsic valuation curve anchored on simulation overall rating (1–99)
    // Ratings 70->~1.2 Cr, 80->~2.9 Cr, 85->~4.4 Cr, 90->~6.6 Cr, 95->~9.3 Cr
    const normalizedSkill = Math.max(0, overall - 62);
    const intrinsicCrores = 0.35 + Math.pow(normalizedSkill / 10, 1.65) * 1.15;
    let valuation = Math.round(intrinsicCrores * 10_000_000);

    // Ensure at least basePrice is considered if player is genuinely needed
    valuation = Math.max(valuation, lotPlayer.basePrice);

    // 2. Squad role need factor
    const currentRoleCount = (squad.players || []).filter((p) => p.role === role).length;
    const targetRoleCount = ROLE_TARGETS[role] || 3;
    const roleGap = Math.max(0, targetRoleCount - currentRoleCount);
    const needFactor =
      roleGap > 0
        ? Math.min(difficulty.needMultiplierMax, 1 + roleGap * 0.08)
        : 0.72; // Saturated in this role

    // 3. Scarcity factor based on remaining upcoming players in this role
    let scarcityFactor = 1.0;
    if (difficulty.useScarcity) {
      const remainingInRole = upcomingByRole[role] ?? 5;
      if (remainingInRole <= 2 && roleGap > 0) {
        scarcityFactor = personality.scarcityWeight ? 1.24 : 1.16;
      } else if (remainingInRole <= 4 && roleGap > 0) {
        scarcityFactor = 1.08;
      }
    }

    // 4. Personality modifier
    let personalityFactor = personality.baseMultiplier;
    if (squad.aiPersonality === 'STAR_HUNTER') {
      personalityFactor *= overall >= 89 ? personality.starBonus : personality.nonStarPenalty;
    } else if (squad.aiPersonality === 'BUDGET_MANAGER') {
      if (lotPlayer.basePrice <= 10_000_000) personalityFactor *= personality.bargainBonus;
      if (auction.currentLot?.currentBid >= 80_000_000) personalityFactor *= personality.expensivePenalty;
    } else if (personality.preferredRoles?.includes(role)) {
      personalityFactor *= personality.roleBonus;
    } else if (squad.aiPersonality === 'OVERSEAS_SPECIALIST' && lotPlayer.isOverseas) {
      const osSlotsLeft = auction.config.maxOverseas - squad.overseasCount;
      if (osSlotsLeft > 0) personalityFactor *= personality.overseasBonus;
    }

    // 5. Purse pacing & slot reserve cap
    const slotsLeft = Math.max(1, auction.config.maxSquadSize - squad.squadSize);
    const reserveNeeded = calculateRequiredPurseReserve({
      squadSize: squad.squadSize,
      minSquadSize: auction.config.minSquadSize,
      minSlotReservePrice: auction.config.minSlotReservePrice,
    });
    const spendableNow = Math.max(0, squad.remainingPurse - reserveNeeded);
    const avgBudgetPerSlot = spendableNow / slotsLeft;
    // Allow spending up to 2.6x average slot budget (up to 3.4x on HARD or preferred specialist roles)
    const isSpecialistTarget = personality.preferredRoles?.includes(role);
    const maxSlotMultiplier =
      (auction.difficulty === 'HARD' && overall >= 90) || isSpecialistTarget ? 3.4 : 2.6;
    const pacingCap = Math.min(spendableNow, Math.round(avgBudgetPerSlot * maxSlotMultiplier));

    // Deterministic minor variation per franchise+player+auction so identical ratings still resolve crisply
    const jitterSeed = `${auction._id}:${squad.franchiseCode}:${lotPlayer._id}`;
    const jitter = 1 + (deterministicHashFraction(jitterSeed) - 0.5) * 2 * difficulty.erraticJitterMax;

    const rawValuation = valuation * needFactor * scarcityFactor * personalityFactor * difficulty.scale * jitter;
    const maxWillingBid = roundToBidStep(Math.min(pacingCap, rawValuation));

    const reasoning =
      `[${squad.franchiseCode}|${squad.aiPersonality}|${auction.difficulty}] ` +
      `OVR=${overall}, roleGap=${roleGap}, need=${needFactor.toFixed(2)}x, ` +
      `scarcity=${scarcityFactor.toFixed(2)}x, spendable=${formatINR(spendableNow)}, ` +
      `ceiling=${formatINR(maxWillingBid)}`;

    return {
      maxWillingBid,
      spendableNow,
      roleGap,
      reasoning,
    };
  }

  /**
   * Evaluate all 9 AI franchises for the active ON_BLOCK player and select the best
   * deterministic counter-bid (or mark eligible AI passes if none wish to bid).
   */
  static async processAiCycle(auctionId) {
    const auction = await Auction.findById(auctionId).lean();
    if (!auction || auction.status !== 'IN_PROGRESS' || !auction.currentLot?.auctionPlayerId) {
      return {
        action: 'NO_OP',
        snapshot: await AuctionEngine.getAuctionSnapshot(auctionId),
        decisions: [],
      };
    }

    const [lotPlayer, squads, upcomingCounts] = await Promise.all([
      AuctionPlayer.findById(auction.currentLot.auctionPlayerId).lean(),
      TeamSquad.find({ auctionId: auction._id }).lean(),
      AuctionPlayer.aggregate([
        { $match: { auctionId: auction._id, status: 'UPCOMING' } },
        { $group: { _id: '$role', count: { $sum: 1 } } },
      ]),
    ]);

    if (!lotPlayer || lotPlayer.status !== 'ON_BLOCK') {
      return {
        action: 'NO_OP',
        snapshot: await AuctionEngine.getAuctionSnapshot(auctionId),
        decisions: [],
      };
    }

    // Handle pending RTM decision if acting franchise is AI-controlled (supports 2025 counter-raise stage)
    if (auction.currentLot?.pendingRtm?.active) {
      const { eligibleFranchiseId, winningFranchiseId, matchAmount, stage = 'RTM_CLAIM' } =
        auction.currentLot.pendingRtm;
      const actingFranchiseId = stage === 'COUNTER_RAISE' ? winningFranchiseId : eligibleFranchiseId;
      const actingSquad = squads.find((s) => String(s.franchiseId) === String(actingFranchiseId));

      if (actingSquad?.isUserControlled) {
        return {
          action: 'AWAITING_USER_RTM',
          snapshot: await AuctionEngine.getAuctionSnapshot(auctionId),
          decisions: [],
        };
      }

      const playerDoc = await Player.findById(lotPlayer.playerId).lean();
      const upcomingByRole = {};
      for (const row of upcomingCounts) upcomingByRole[row._id] = row.count;

      const evalRes = AIBiddingEngine.evaluatePlayerForSquad({
        auction,
        lotPlayer,
        playerDoc,
        squad: actingSquad,
        upcomingByRole,
      });

      if (stage === 'COUNTER_RAISE') {
        const nextRaise = getNextRequiredBid({
          currentLot: auction.currentLot,
          lotPlayer,
          incrementSlabs: auction.config.incrementSlabs,
        });
        const canAffordRaise =
          evalRes.maxWillingBid >= nextRaise && actingSquad.remainingPurse >= nextRaise;
        const decision = canAffordRaise ? 'COUNTER_RAISE' : 'PASS_RAISE';
        const resolvedSnapshot = await AuctionEngine.resolveRtm({
          auctionId,
          franchiseId: winningFranchiseId,
          decision,
          raiseAmount: canAffordRaise ? nextRaise : null,
        });
        return {
          action: canAffordRaise ? 'AI_RTM_COUNTER_RAISE' : 'AI_RTM_PASS_RAISE',
          franchiseCode: actingSquad.franchiseCode,
          amount: canAffordRaise ? nextRaise : matchAmount,
          reasoning: evalRes.reasoning,
          decisions: [{ franchiseCode: actingSquad.franchiseCode, rtmDecision: decision, reasoning: evalRes.reasoning }],
          snapshot: resolvedSnapshot,
        };
      }

      const decision = evalRes.maxWillingBid >= matchAmount ? 'USE' : 'DECLINE';
      const resolvedSnapshot = await AuctionEngine.resolveRtm({
        auctionId,
        franchiseId: eligibleFranchiseId,
        decision,
      });

      return {
        action: decision === 'USE' ? 'AI_RTM_USED' : 'AI_RTM_DECLINED',
        franchiseCode: actingSquad.franchiseCode,
        amount: matchAmount,
        reasoning: evalRes.reasoning,
        decisions: [{ franchiseCode: actingSquad.franchiseCode, rtmDecision: decision, reasoning: evalRes.reasoning }],
        snapshot: resolvedSnapshot,
      };
    }

    const playerDoc = await Player.findById(lotPlayer.playerId).lean();
    const upcomingByRole = {};
    for (const row of upcomingCounts) {
      upcomingByRole[row._id] = row.count;
    }

    const requiredBid = getNextRequiredBid({
      currentLot: auction.currentLot,
      lotPlayer,
      incrementSlabs: auction.config.incrementSlabs,
    });

    const aiSquads = squads.filter((s) => !s.isUserControlled);
    const candidates = [];
    const decisions = [];

    for (const squad of aiSquads) {
      // Check hard rule eligibility first so AI NEVER submits an invalid bid
      try {
        validateBidEligibility({
          auction,
          lotPlayer,
          teamSquad: squad,
          amount: requiredBid,
        });
      } catch (err) {
        decisions.push({
          franchiseCode: squad.franchiseCode,
          eligible: false,
          willBid: false,
          reason: err.code || err.message,
        });
        continue;
      }

      const evaluation = AIBiddingEngine.evaluatePlayerForSquad({
        auction,
        lotPlayer,
        playerDoc,
        squad,
        upcomingByRole,
      });

      const willBid = evaluation.maxWillingBid >= requiredBid;
      decisions.push({
        franchiseCode: squad.franchiseCode,
        eligible: true,
        willBid,
        maxWillingBid: evaluation.maxWillingBid,
        requiredBid,
        reasoning: evaluation.reasoning,
      });

      if (willBid) {
        candidates.push({
          squad,
          ...evaluation,
        });
      }
    }

    if (candidates.length === 0) {
      // Mark all remaining non-winning AI teams as passed so callers can see AI bowed out
      const highestId = auction.currentLot.highestBidderFranchiseId
        ? String(auction.currentLot.highestBidderFranchiseId)
        : null;

      const aiPassIds = aiSquads
        .filter((s) => String(s.franchiseId) !== highestId)
        .map((s) => s.franchiseId);

      if (aiPassIds.length > 0) {
        await Auction.updateOne(
          { _id: auction._id, status: 'IN_PROGRESS' },
          { $addToSet: { 'currentLot.passedFranchiseIds': { $each: aiPassIds } } }
        );
      }

      return {
        action: 'ALL_AI_PASSED',
        requiredBid,
        decisions,
        snapshot: await AuctionEngine.getAuctionSnapshot(auctionId),
      };
    }

    // Select the AI franchise with the highest headroom above requiredBid (tie-break deterministically by remainingPurse)
    candidates.sort((a, b) => {
      const diff = b.maxWillingBid - a.maxWillingBid;
      if (diff !== 0) return diff;
      return b.squad.remainingPurse - a.squad.remainingPurse;
    });

    const chosen = candidates[0];
    const bidResult = await AuctionEngine.placeBid({
      auctionId,
      franchiseId: chosen.squad.franchiseId,
      amount: requiredBid,
      isHuman: false,
      bidType: 'AI_BID',
      aiReasoning: chosen.reasoning,
    });

    return {
      action: 'AI_BID_PLACED',
      franchiseCode: chosen.squad.franchiseCode,
      amount: requiredBid,
      reasoning: chosen.reasoning,
      decisions,
      snapshot: bidResult,
    };
  }
}
