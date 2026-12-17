import { Auction, AuctionPlayer, Franchise, Player, TeamSquad } from '../models/index.js';
import { AppError } from '../utils/apiResponse.js';
import { CRORE, LAKH, formatINR } from '../utils/currency.js';
import { calculateRequiredPurseReserve } from './auctionRules.js';

function roundDownTo5Lakhs(rupees) {
  const step = 5 * LAKH;
  return Math.max(20 * LAKH, Math.floor(rupees / step) * step);
}

export class FormatSetupService {
  /**
   * Apply pre-auction Mega retentions for a franchise in READY state.
   */
  static async applyMegaRetentions({ auctionId, franchiseId, playerIds = [] }) {
    const auction = await Auction.findById(auctionId);
    if (!auction) {
      throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    }
    if (auction.format !== 'MEGA') {
      throw new AppError(400, 'INVALID_FORMAT_OPERATION', 'Retentions are only allowed in MEGA auctions');
    }
    if (auction.status !== 'READY') {
      throw new AppError(409, 'INVALID_STATE_TRANSITION', 'Retentions can only be configured before auction starts');
    }
    if (!Array.isArray(playerIds) || playerIds.length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'playerIds array is required');
    }

    const uniquePlayerIds = [...new Set(playerIds.map((id) => String(id)))];
    if (uniquePlayerIds.length !== playerIds.length) {
      throw new AppError(400, 'DUPLICATE_PLAYER_IDS', 'Duplicate player IDs in retention list');
    }

    const squad = await TeamSquad.findOne({ auctionId: auction._id, franchiseId });
    if (!squad) {
      throw new AppError(404, 'SQUAD_NOT_FOUND', 'Franchise squad not found in this auction');
    }

    const newTotalRetained = squad.squadSize + uniquePlayerIds.length;
    if (newTotalRetained > auction.config.maxRetentions) {
      throw new AppError(
        409,
        'MAX_RETENTIONS_EXCEEDED',
        `Cannot retain ${newTotalRetained} players (max ${auction.config.maxRetentions})`
      );
    }
    if (newTotalRetained > auction.config.maxSquadSize) {
      throw new AppError(409, 'SQUAD_FULL', 'Retentions exceed maximum squad size');
    }

    const auctionPlayers = await AuctionPlayer.find({
      auctionId: auction._id,
      playerId: { $in: uniquePlayerIds },
      status: 'UPCOMING',
    }).lean();

    if (auctionPlayers.length !== uniquePlayerIds.length) {
      throw new AppError(
        409,
        'PLAYERS_UNAVAILABLE_FOR_RETENTION',
        'One or more players are missing or already retained/sold'
      );
    }

    const playerDocs = await Player.find({ _id: { $in: uniquePlayerIds } }).lean();
    const playerMap = new Map(playerDocs.map((p) => [String(p._id), p]));

    const incomingOverseas = auctionPlayers.filter((ap) => ap.isOverseas).length;
    if (squad.overseasCount + incomingOverseas > auction.config.maxOverseas) {
      throw new AppError(
        409,
        'OVERSEAS_LIMIT_REACHED',
        `Retentions would exceed overseas limit (${auction.config.maxOverseas})`
      );
    }

    const existingRetainedIds = squad.players.map((p) => String(p.playerId));
    const existingPlayerDocs = existingRetainedIds.length
      ? await Player.find({ _id: { $in: existingRetainedIds } }).select('isCapped').lean()
      : [];
    const existingCappedCount = existingPlayerDocs.filter((p) => p.isCapped !== false).length;
    const existingUncappedCount = existingPlayerDocs.length - existingCappedCount;
    const incomingCappedCount = auctionPlayers.filter((ap) => playerMap.get(String(ap.playerId))?.isCapped !== false).length;
    const incomingUncappedCount = auctionPlayers.length - incomingCappedCount;

    if (
      auction.config.maxCappedRetentions &&
      existingCappedCount + incomingCappedCount > auction.config.maxCappedRetentions
    ) {
      throw new AppError(
        409,
        'MAX_CAPPED_RETENTIONS_EXCEEDED',
        `Cannot retain more than ${auction.config.maxCappedRetentions} capped players`
      );
    }
    if (
      auction.config.maxUncappedRetentions &&
      existingUncappedCount + incomingUncappedCount > auction.config.maxUncappedRetentions
    ) {
      throw new AppError(
        409,
        'MAX_UNCAPPED_RETENTIONS_EXCEEDED',
        `Cannot retain more than ${auction.config.maxUncappedRetentions} uncapped players`
      );
    }

    const slabs = auction.config.retentionSlabs || [
      18 * CRORE,
      14 * CRORE,
      11 * CRORE,
      18 * CRORE,
      14 * CRORE,
      4 * CRORE,
    ];

    let totalRetentionCost = 0;
    const retainedEntries = auctionPlayers.map((ap, idx) => {
      const slabIndex = squad.squadSize + idx;
      const cost = slabs[slabIndex] ?? slabs[slabs.length - 1] ?? 4 * CRORE;
      totalRetentionCost += cost;
      const pDoc = playerMap.get(String(ap.playerId));
      return {
        ap,
        cost,
        squadEntry: {
          auctionPlayerId: ap._id,
          playerId: ap.playerId,
          name: pDoc?.name || 'Unknown Player',
          role: ap.role,
          isOverseas: ap.isOverseas,
          purchasePrice: cost,
          acquisitionType: 'RETENTION',
        },
      };
    });

    if (squad.remainingPurse < totalRetentionCost) {
      throw new AppError(
        409,
        'INSUFFICIENT_PURSE',
        `Retention cost (${formatINR(totalRetentionCost)}) exceeds remaining purse (${formatINR(squad.remainingPurse)})`
      );
    }

    const reserveAfter = calculateRequiredPurseReserve({
      squadSize: newTotalRetained - 1,
      minSquadSize: auction.config.minSquadSize,
      minSlotReservePrice: auction.config.minSlotReservePrice,
    });
    if (squad.remainingPurse - totalRetentionCost < reserveAfter) {
      throw new AppError(
        409,
        'PURSE_RESERVE_VIOLATION',
        `Retentions must leave at least ${formatINR(reserveAfter)} for remaining mandatory slots`
      );
    }

    await Promise.all(
      retainedEntries.map(({ ap, cost }) =>
        AuctionPlayer.updateOne(
          { _id: ap._id, status: 'UPCOMING' },
          {
            $set: {
              status: 'RETAINED',
              soldToFranchiseId: squad.franchiseId,
              soldPrice: cost,
              acquisitionType: 'RETENTION',
            },
          }
        )
      )
    );

    const remainingRtm = auction.config.rtmEnabled
      ? Math.max(0, Math.min(auction.config.maxRtmCards, auction.config.maxRetentions - newTotalRetained))
      : 0;

    await TeamSquad.updateOne(
      { _id: squad._id },
      {
        $inc: {
          remainingPurse: -totalRetentionCost,
          totalSpent: totalRetentionCost,
          squadSize: uniquePlayerIds.length,
          overseasCount: incomingOverseas,
        },
        $set: { rtmCardsRemaining: remainingRtm },
        $push: { players: { $each: retainedEntries.map((r) => r.squadEntry) } },
      }
    );

    return {
      retainedCount: uniquePlayerIds.length,
      totalRetentionCost,
      rtmCardsRemaining: remainingRtm,
    };
  }

  /**
   * Assign pre-auction RTM eligibility for UPCOMING players in a Mega Auction.
   */
  static async assignRtmEligibility({ auctionId, assignments = [] }) {
    const auction = await Auction.findById(auctionId).lean();
    if (!auction) throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (auction.format !== 'MEGA') {
      throw new AppError(400, 'INVALID_FORMAT_OPERATION', 'RTM eligibility applies only to MEGA auctions');
    }
    if (auction.status !== 'READY') {
      throw new AppError(409, 'INVALID_STATE_TRANSITION', 'RTM assignments must be set before auction starts');
    }

    const franchises = await Franchise.find({ isActive: true }).lean();
    const byCode = new Map(franchises.map((f) => [f.code, f._id]));

    let updated = 0;
    for (const item of assignments) {
      const fId = item.franchiseId || byCode.get(String(item.franchiseCode || '').toUpperCase());
      if (!fId) {
        throw new AppError(404, 'FRANCHISE_NOT_FOUND', `Unknown franchise in RTM assignment: ${item.franchiseCode}`);
      }
      const res = await AuctionPlayer.updateOne(
        { auctionId: auction._id, playerId: item.playerId, status: 'UPCOMING' },
        { $set: { rtmEligibleFranchiseId: fId } }
      );
      updated += res.modifiedCount;
    }

    return { updated };
  }

  /**
   * Populate pre-existing retained squads for a MINI auction.
   */
  static async buildMiniInitialState({
    auction,
    franchises,
    players,
    existingSquadsInput = null,
    autoPopulateMini = true,
    franchisePurseOverrides = null,
  }) {
    const playerById = new Map(players.map((p) => [String(p._id), p]));
    const assignedPlayerIds = new Set();
    const preAssignedMap = new Map(); // franchiseIdStr -> [{ player, price }]

    if (existingSquadsInput && typeof existingSquadsInput === 'object') {
      for (const franchise of franchises) {
        const list = existingSquadsInput[franchise.code] || [];
        const entries = [];
        for (const item of list) {
          const pid = String(item.playerId);
          if (assignedPlayerIds.has(pid)) {
            throw new AppError(400, 'DUPLICATE_MINI_PLAYER', `Player ${pid} assigned to multiple squads`);
          }
          const pDoc = playerById.get(pid);
          if (!pDoc) {
            throw new AppError(404, 'PLAYER_NOT_FOUND', `Player ${pid} not found for Mini squad`);
          }
          const price = Number.isInteger(item.price) ? item.price : pDoc.basePrice;
          assignedPlayerIds.add(pid);
          entries.push({ player: pDoc, price });
        }
        preAssignedMap.set(String(franchise._id), entries);
      }
    } else if (autoPopulateMini) {
      // Deterministically assign 2 players per franchise (20 total) leaving remaining players in the auction pool
      const sortedPool = [...players].sort((a, b) => a.slug.localeCompare(b.slug));
      franchises.forEach((franchise, fIdx) => {
        const entries = [];
        for (let slot = 0; slot < 2; slot += 1) {
          const candidate = sortedPool[fIdx * 2 + slot];
          if (!candidate) break;
          const contractPrice = Math.min(
            14 * CRORE,
            Math.max(candidate.basePrice, roundDownTo5Lakhs((candidate.ratings.overall - 50) * 10 * LAKH))
          );
          assignedPlayerIds.add(String(candidate._id));
          entries.push({ player: candidate, price: contractPrice });
        }
        preAssignedMap.set(String(franchise._id), entries);
      });
    }

    const squadDocs = [];
    const auctionPlayerDocs = [];

    for (const franchise of franchises) {
      const fIdStr = String(franchise._id);
      const preEntries = preAssignedMap.get(fIdStr) || [];
      let totalSpent = 0;
      let overseasCount = 0;

      for (const entry of preEntries) {
        totalSpent += entry.price;
        if (entry.player.isOverseas) overseasCount += 1;
      }

      if (preEntries.length > auction.config.maxSquadSize) {
        throw new AppError(400, 'SQUAD_FULL', `${franchise.code} pre-existing squad exceeds maxSquadSize`);
      }
      if (overseasCount > auction.config.maxOverseas) {
        throw new AppError(400, 'OVERSEAS_LIMIT_REACHED', `${franchise.code} pre-existing squad exceeds maxOverseas`);
      }
      if (totalSpent > auction.config.startingPurse) {
        throw new AppError(400, 'INSUFFICIENT_PURSE', `${franchise.code} pre-existing contracts exceed purse`);
      }

      const overrideRemaining =
        franchisePurseOverrides && Number.isInteger(franchisePurseOverrides[franchise.code])
          ? franchisePurseOverrides[franchise.code]
          : null;
      const resolvedRemainingPurse =
        overrideRemaining !== null ? overrideRemaining : auction.config.startingPurse - totalSpent;
      const resolvedTotalSpent =
        overrideRemaining !== null
          ? Math.max(0, auction.config.startingPurse - overrideRemaining)
          : totalSpent;

      squadDocs.push({
        auctionId: auction._id,
        franchiseId: franchise._id,
        franchiseCode: franchise.code,
        isUserControlled: fIdStr === String(auction.userFranchiseId),
        aiPersonality: franchise.defaultAiPersonality,
        startingPurse: auction.config.startingPurse,
        remainingPurse: resolvedRemainingPurse,
        totalSpent: resolvedTotalSpent,
        rtmCardsRemaining: 0,
        players: preEntries.map(({ player, price }) => ({
          auctionPlayerId: null, // populated once AuctionPlayer docs are created
          playerId: player._id,
          name: player.name,
          role: player.role,
          isOverseas: player.isOverseas,
          purchasePrice: price,
          acquisitionType: 'PRE_EXISTING',
        })),
        playingXI: [],
        overseasCount,
        squadSize: preEntries.length,
      });
    }

    return { assignedPlayerIds, preAssignedMap, squadDocs, auctionPlayerDocs };
  }

  /**
   * Release pre-existing Mini Auction players from user's franchise back to the auction pool.
   */
  static async releaseMiniPlayers({ auctionId, franchiseId, playerIds = [] }) {
    const auction = await Auction.findById(auctionId);
    if (!auction) throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    if (auction.format !== 'MINI') {
      throw new AppError(400, 'INVALID_FORMAT_OPERATION', 'Player releases are only allowed in MINI auctions');
    }
    if (auction.status !== 'READY') {
      throw new AppError(409, 'INVALID_STATE_TRANSITION', 'Players can only be released before the Mini Auction starts');
    }
    if (!Array.isArray(playerIds) || playerIds.length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'playerIds array is required');
    }

    const squad = await TeamSquad.findOne({ auctionId: auction._id, franchiseId });
    if (!squad) throw new AppError(404, 'SQUAD_NOT_FOUND', 'Franchise squad not found');
    if (!squad.isUserControlled) {
      throw new AppError(403, 'FORBIDDEN_FRANCHISE', 'You can only release players from your controlled franchise');
    }

    const releaseSet = new Set(playerIds.map((id) => String(id)));
    const matchingEntries = squad.players.filter(
      (p) => releaseSet.has(String(p.playerId)) && p.acquisitionType === 'PRE_EXISTING'
    );

    if (matchingEntries.length !== releaseSet.size) {
      throw new AppError(
        409,
        'PLAYER_NOT_RELEASABLE',
        'One or more selected players do not belong to your pre-existing retained squad'
      );
    }

    let refundedPurse = 0;
    let overseasReleased = 0;
    for (const entry of matchingEntries) {
      refundedPurse += entry.purchasePrice;
      if (entry.isOverseas) overseasReleased += 1;
    }

    await Promise.all([
      AuctionPlayer.updateMany(
        { auctionId: auction._id, playerId: { $in: [...releaseSet] }, status: 'RETAINED' },
        {
          $set: {
            status: 'UPCOMING',
            soldToFranchiseId: null,
            soldPrice: 0,
            acquisitionType: null,
          },
        }
      ),
      TeamSquad.updateOne(
        { _id: squad._id },
        {
          $inc: {
            remainingPurse: refundedPurse,
            totalSpent: -refundedPurse,
            squadSize: -matchingEntries.length,
            overseasCount: -overseasReleased,
          },
          $pull: {
            players: { playerId: { $in: matchingEntries.map((m) => m.playerId) } },
          },
        }
      ),
    ]);

    return {
      releasedCount: matchingEntries.length,
      refundedPurse,
    };
  }

  /**
   * Compute vacancy metrics per squad and set-wise player progress summary.
   */
  static buildFormatTelemetry(auction, squads, auctionPlayers) {
    const squadsWithVacancies = squads.map((sq) => ({
      ...sq,
      vacancies: {
        toMinSquad: Math.max(0, auction.config.minSquadSize - sq.squadSize),
        toMaxSquad: Math.max(0, auction.config.maxSquadSize - sq.squadSize),
        overseasRemaining: Math.max(0, auction.config.maxOverseas - sq.overseasCount),
      },
    }));

    const setsMap = new Map();
    for (const ap of auctionPlayers) {
      const key = ap.setName || 'GENERAL';
      if (!setsMap.has(key)) {
        setsMap.set(key, {
          setName: key,
          setOrder: ap.setOrder,
          total: 0,
          UPCOMING: 0,
          ON_BLOCK: 0,
          SOLD: 0,
          UNSOLD: 0,
          RETAINED: 0,
        });
      }
      const bucket = setsMap.get(key);
      bucket.total += 1;
      bucket[ap.status] = (bucket[ap.status] || 0) + 1;
    }

    const setsSummary = [...setsMap.values()].sort((a, b) => a.setOrder - b.setOrder);
    return { squadsWithVacancies, setsSummary };
  }
}
