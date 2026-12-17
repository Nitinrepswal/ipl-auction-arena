import { Auction, AuctionResult, AUCTION_DIFFICULTIES, AUCTION_FORMATS, TeamSquad } from '../models/index.js';
import { AIBiddingEngine } from '../services/AIBiddingEngine.js';
import { AuctionEngine } from '../services/AuctionEngine.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';

export async function createAuction(req, res, next) {
  try {
    const {
      userFranchiseCode,
      seasonCode,
      format = 'MEGA',
      difficulty = 'MEDIUM',
      configOverrides = {},
      retentions = null,
      rtmAssignments = null,
      existingSquads = null,
      autoPopulateMini = true,
    } = req.body || {};

    if (!userFranchiseCode || !String(userFranchiseCode).trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'userFranchiseCode is required');
    }

    const normalizedFormat = String(format).toUpperCase();
    if (!AUCTION_FORMATS.includes(normalizedFormat)) {
      throw new AppError(400, 'INVALID_FORMAT', `Format must be one of: ${AUCTION_FORMATS.join(', ')}`);
    }

    const normalizedDifficulty = String(difficulty).toUpperCase();
    if (!AUCTION_DIFFICULTIES.includes(normalizedDifficulty)) {
      throw new AppError(
        400,
        'INVALID_DIFFICULTY',
        `Difficulty must be one of: ${AUCTION_DIFFICULTIES.join(', ')}`
      );
    }

    const resolvedSeasonCode =
      seasonCode || (normalizedFormat === 'MINI' ? 'IPL_MINI_SIM' : 'IPL_2025_SIM');

    const resolvedDeviceId = String(
      req.headers['x-device-id'] || req.body?.deviceId || ''
    ).trim() || null;

    const snapshot = await AuctionEngine.createAuction({
      userId: req.user?._id || null,
      deviceId: resolvedDeviceId,
      userFranchiseCode,
      seasonCode: resolvedSeasonCode,
      format: normalizedFormat,
      difficulty: normalizedDifficulty,
      configOverrides,
      retentions,
      rtmAssignments,
      existingSquads,
      autoPopulateMini,
    });

    return sendSuccess(res, snapshot, undefined, 201);
  } catch (error) {
    return next(error);
  }
}

export async function listAuctions(req, res, next) {
  try {
    const deviceId = String(
      req.headers['x-device-id'] || req.query?.deviceId || ''
    ).trim();

    // History is isolated strictly per playing device; without a matching deviceId return empty
    if (!deviceId) {
      return sendSuccess(res, [], { total: 0 });
    }

    const auctions = await Auction.find({ deviceId })
      .populate('userFranchiseId', 'code name primaryColor accentColor logoUrl')
      .populate('seasonId', 'code name year')
      .sort({ updatedAt: -1 })
      .limit(25)
      .lean();

    const auctionIds = auctions.map((a) => a._id);
    const [userSquads, results] = await Promise.all([
      TeamSquad.find({ auctionId: { $in: auctionIds }, isUserControlled: true })
        .select('auctionId totalSpent remainingPurse squadSize overseasCount')
        .lean(),
      AuctionResult.find({ auctionId: { $in: auctionIds } })
        .select('auctionId standings')
        .lean(),
    ]);

    const squadByAuction = new Map(userSquads.map((s) => [String(s.auctionId), s]));
    const resultByAuction = new Map(results.map((r) => [String(r.auctionId), r]));

    const enriched = auctions.map((a) => {
      const sq = squadByAuction.get(String(a._id));
      const resDoc = resultByAuction.get(String(a._id));
      const userStanding = resDoc?.standings?.find((st) => st.isUserControlled) || null;
      return {
        ...a,
        userSquadSummary: sq || null,
        resultSummary: userStanding
          ? { totalScore: userStanding.totalScore, rank: userStanding.rank }
          : null,
      };
    });

    return sendSuccess(res, enriched, { total: enriched.length });
  } catch (error) {
    return next(error);
  }
}

export async function clearDeviceAuctions(req, res, next) {
  try {
    const deviceId = String(
      req.headers['x-device-id'] || req.query?.deviceId || ''
    ).trim();

    if (!deviceId) {
      return sendSuccess(res, { cleared: 0 });
    }

    const result = await Auction.updateMany(
      { deviceId },
      { $set: { deviceId: null } }
    );
    return sendSuccess(res, { cleared: result.modifiedCount || 0 });
  } catch (error) {
    return next(error);
  }
}

export async function getAuction(req, res, next) {
  try {
    const snapshot = await AuctionEngine.getAuctionSnapshot(req.params.id);
    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}

export async function startAuction(req, res, next) {
  try {
    const snapshot = await AuctionEngine.startAuction(req.params.id);
    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}

export async function placeBid(req, res, next) {
  try {
    const auction = await Auction.findById(req.params.id).select('userFranchiseId').lean();
    if (!auction) {
      throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    }

    const { franchiseId, amount } = req.body || {};
    const targetFranchiseId = franchiseId || auction.userFranchiseId;

    const result = await AuctionEngine.placeBid({
      auctionId: req.params.id,
      franchiseId: targetFranchiseId,
      amount: Number(amount),
      isHuman: true,
    });

    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

export async function passLot(req, res, next) {
  try {
    const auction = await Auction.findById(req.params.id).select('userFranchiseId').lean();
    if (!auction) {
      throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    }

    const franchiseId = req.body?.franchiseId || auction.userFranchiseId;
    const snapshot = await AuctionEngine.passCurrentLot({
      auctionId: req.params.id,
      franchiseId,
    });

    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}

export async function resolveLot(req, res, next) {
  try {
    const requestedForceExpire = Boolean(req.body?.forceExpire);
    if (requestedForceExpire && process.env.NODE_ENV !== 'test') {
      throw new AppError(
        403,
        'MANUAL_HAMMER_DISABLED',
        'Instant manual selling is disabled; lots resolve automatically when the server countdown expires.'
      );
    }
    const forceExpire = process.env.NODE_ENV === 'test' && requestedForceExpire;
    const snapshot = await AuctionEngine.resolveCurrentLot(req.params.id, { forceExpire });
    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}

export async function nextPlayer(req, res, next) {
  try {
    const snapshot = await AuctionEngine.advanceToNextPlayer(req.params.id);
    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}

export async function pauseAuction(req, res, next) {
  try {
    const snapshot = await AuctionEngine.pauseAuction(req.params.id);
    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}

export async function resumeAuction(req, res, next) {
  try {
    const snapshot = await AuctionEngine.resumeAuction(req.params.id);
    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}

export async function tickAuction(req, res, next) {
  try {
    const auction = await Auction.findById(req.params.id).lean();
    if (!auction) {
      throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    }

    if (
      auction.status === 'IN_PROGRESS' &&
      auction.currentLot?.expiresAt &&
      Date.now() >= new Date(auction.currentLot.expiresAt).getTime()
    ) {
      const resolved = await AuctionEngine.resolveCurrentLot(req.params.id);
      return sendSuccess(res, {
        action: resolved.auction.status,
        decisions: [],
        snapshot: resolved,
      });
    }

    const aiResult = await AIBiddingEngine.processAiCycle(req.params.id);
    const autoResolve = process.env.NODE_ENV === 'test' && Boolean(req.body?.autoResolveOnAllPassed);

    if (autoResolve && aiResult.action === 'ALL_AI_PASSED') {
      const current = aiResult.snapshot.auction;
      const userIdStr = String(current.userFranchiseId);
      const userPassed = (current.currentLot?.passedFranchiseIds || []).some(
        (id) => String(id) === userIdStr
      );
      const userIsHighest =
        current.currentLot?.highestBidderFranchiseId &&
        String(current.currentLot.highestBidderFranchiseId) === userIdStr;

      if (userPassed || userIsHighest) {
        const resolved = await AuctionEngine.resolveCurrentLot(req.params.id, { forceExpire: true });
        return sendSuccess(res, {
          ...aiResult,
          action: resolved.auction.status,
          snapshot: resolved,
        });
      }
    }

    return sendSuccess(res, aiResult);
  } catch (error) {
    return next(error);
  }
}

export async function configureRetentions(req, res, next) {
  try {
    const auction = await Auction.findById(req.params.id).select('userFranchiseId').lean();
    if (!auction) throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');

    const franchiseId = req.body?.franchiseId || auction.userFranchiseId;
    const snapshot = await AuctionEngine.applyRetentions({
      auctionId: req.params.id,
      franchiseId,
      playerIds: req.body?.playerIds,
    });
    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}

export async function configureRtmAssignments(req, res, next) {
  try {
    const snapshot = await AuctionEngine.assignRtmEligibility({
      auctionId: req.params.id,
      assignments: req.body?.assignments || [],
    });
    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}

export async function resolveRtm(req, res, next) {
  try {
    const auction = await Auction.findById(req.params.id).select('userFranchiseId').lean();
    if (!auction) throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');

    const franchiseId = req.body?.franchiseId || auction.userFranchiseId;
    const snapshot = await AuctionEngine.resolveRtm({
      auctionId: req.params.id,
      franchiseId,
      decision: req.body?.decision,
      raiseAmount: req.body?.raiseAmount ?? null,
    });
    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}

export async function releaseMiniPlayers(req, res, next) {
  try {
    const auction = await Auction.findById(req.params.id).select('userFranchiseId').lean();
    if (!auction) throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');

    const franchiseId = req.body?.franchiseId || auction.userFranchiseId;
    const snapshot = await AuctionEngine.releasePlayers({
      auctionId: req.params.id,
      franchiseId,
      playerIds: req.body?.playerIds,
    });
    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}

export async function startUnsoldRound(req, res, next) {
  try {
    const snapshot = await AuctionEngine.startUnsoldRound({
      auctionId: req.params.id,
      accelerated: Boolean(req.body?.accelerated),
      playerIds: req.body?.playerIds || [],
      basePriceDiscountPercent: req.body?.basePriceDiscountPercent || 0,
    });
    return sendSuccess(res, snapshot);
  } catch (error) {
    return next(error);
  }
}
