import {
  Auction,
  AuctionPlayer,
  Bid,
  Franchise,
  Player,
  Season,
  TeamSquad,
} from '../models/index.js';
import { AppError } from '../utils/apiResponse.js';
import { LAKH } from '../utils/currency.js';
import {
  calculateRequiredPurseReserve,
  DEFAULT_INCREMENT_SLABS,
  DEFAULT_MIN_SLOT_RESERVE,
  getNextRequiredBid,
  getSetOrder,
  validateBidEligibility,
} from './auctionRules.js';
import { FormatSetupService } from './FormatSetupService.js';

// In-process per-auction mutex queue to serialize simultaneous state mutations safely
const auctionLocks = new Map();

async function withAuctionLock(auctionId, task) {
  const key = String(auctionId);
  const previous = auctionLocks.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current);
  auctionLocks.set(key, chained);

  await previous;
  try {
    return await task();
  } finally {
    release();
    if (auctionLocks.get(key) === chained) {
      auctionLocks.delete(key);
    }
  }
}

async function finalizeSaleAtomic({
  auction,
  lotPlayer,
  winningFranchiseId,
  salePrice,
  acquisitionType = 'AUCTION',
}) {
  const playerDoc = await Player.findById(lotPlayer.playerId).lean();

  const soldPlayer = await AuctionPlayer.findOneAndUpdate(
    { _id: lotPlayer._id, status: 'ON_BLOCK' },
    {
      $set: {
        status: 'SOLD',
        soldToFranchiseId: winningFranchiseId,
        soldPrice: salePrice,
        acquisitionType,
      },
    },
    { new: true }
  );
  if (!soldPlayer) {
    throw new AppError(409, 'DUPLICATE_SALE_PREVENTED', 'Player already marked sold');
  }

  const squadFilter = {
    auctionId: auction._id,
    franchiseId: winningFranchiseId,
    remainingPurse: { $gte: salePrice },
    squadSize: { $lt: auction.config.maxSquadSize },
  };
  if (lotPlayer.isOverseas) {
    squadFilter.overseasCount = { $lt: auction.config.maxOverseas };
  }

  const updatedSquad = await TeamSquad.findOneAndUpdate(
    squadFilter,
    {
      $inc: {
        remainingPurse: -salePrice,
        totalSpent: salePrice,
        squadSize: 1,
        overseasCount: lotPlayer.isOverseas ? 1 : 0,
      },
      $push: {
        players: {
          auctionPlayerId: lotPlayer._id,
          playerId: lotPlayer.playerId,
          name: playerDoc?.name || 'Unknown Player',
          role: lotPlayer.role,
          isOverseas: lotPlayer.isOverseas,
          purchasePrice: salePrice,
          acquisitionType,
        },
      },
    },
    { new: true }
  );

  if (!updatedSquad) {
    await AuctionPlayer.updateOne(
      { _id: lotPlayer._id },
      {
        $set: {
          status: 'ON_BLOCK',
          soldToFranchiseId: null,
          soldPrice: 0,
          acquisitionType: null,
        },
      }
    );
    throw new AppError(409, 'SQUAD_UPDATE_FAILED', 'Winning franchise failed atomic purse/squad guard');
  }

  auction.status = 'PLAYER_SOLD';
  auction.currentLot.pendingRtm = {
    active: false,
    eligibleFranchiseId: null,
    winningFranchiseId: null,
    matchAmount: 0,
    stage: null,
  };
  await auction.save();
}

export class AuctionEngine {
  /**
   * Create a new Mega or Mini auction session, snapshot players, initialize 10 franchise squads,
   * apply optional initial retentions / Mini existing squads, and transition CREATED -> READY.
   */
  static async createAuction({
    userId = null,
    deviceId = null,
    userFranchiseCode,
    seasonCode = 'IPL_2025_SIM',
    format,
    difficulty = 'MEDIUM',
    configOverrides = {},
    retentions = null,
    rtmAssignments = null,
    existingSquads = null,
    autoPopulateMini = true,
    useSeasonRosterPreset = true,
  }) {
    const normalizedCode = String(userFranchiseCode || '').trim().toUpperCase();
    const normalizedSeasonCode = String(seasonCode).trim().toUpperCase();
    const playerPoolFilter =
      normalizedSeasonCode === 'IPL_2027_OFFICIAL'
        ? { isActive: true, auctionAvailable: true, seasonAssociations: { $in: ['IPL_2027_OFFICIAL', 'IPL_2027_RETAINED'] } }
        : normalizedSeasonCode === 'CUSTOM_MEGA'
          ? { isActive: true, auctionAvailable: true, seasonAssociations: 'CUSTOM_MEGA' }
          : { isActive: true, auctionAvailable: true, seasonAssociations: { $in: [normalizedSeasonCode, 'IPL_2025_OFFICIAL'] } };

    const [userFranchise, season, franchises, players] = await Promise.all([
      Franchise.findOne({ code: normalizedCode, isActive: true }).lean(),
      Season.findOne({ code: normalizedSeasonCode, isActive: true }).lean(),
      Franchise.find({ isActive: true }).sort({ displayOrder: 1 }).lean(),
      Player.find(playerPoolFilter).lean(),
    ]);

    if (!userFranchise) {
      throw new AppError(404, 'FRANCHISE_NOT_FOUND', `Franchise '${normalizedCode}' not found`);
    }
    if (!season) {
      throw new AppError(404, 'SEASON_NOT_FOUND', `Season '${seasonCode}' not found`);
    }
    if (franchises.length < 2) {
      throw new AppError(400, 'INSUFFICIENT_FRANCHISES', 'Franchises must be seeded before creating an auction');
    }
    if (players.length === 0) {
      throw new AppError(400, 'NO_PLAYERS_AVAILABLE', 'No active players available for auction');
    }

    const resolvedFormat = format || season.defaultFormat || 'MEGA';
    const presetSlabs = Array.isArray(season.rulePreset?.retentionSlabs) && season.rulePreset.retentionSlabs.length > 0
      ? season.rulePreset.retentionSlabs
      : undefined;
    const presetIncrements = Array.isArray(season.rulePreset?.incrementSlabs) && season.rulePreset.incrementSlabs.length > 0
      ? season.rulePreset.incrementSlabs
      : DEFAULT_INCREMENT_SLABS;

    const config = {
      startingPurse: configOverrides.startingPurse ?? season.rulePreset.startingPurse,
      totalSalaryCap: configOverrides.totalSalaryCap ?? season.rulePreset?.totalSalaryCap ?? null,
      minSquadSize: configOverrides.minSquadSize ?? season.rulePreset.minSquadSize,
      maxSquadSize: configOverrides.maxSquadSize ?? season.rulePreset.maxSquadSize,
      maxOverseas: configOverrides.maxOverseas ?? season.rulePreset.maxOverseas,
      maxPlayingXIOverseas: configOverrides.maxPlayingXIOverseas ?? season.rulePreset.maxPlayingXIOverseas,
      lotDurationSeconds: configOverrides.lotDurationSeconds ?? 25,
      bidExtensionSeconds: configOverrides.bidExtensionSeconds ?? 10,
      resetCountdownOnBid: configOverrides.resetCountdownOnBid ?? season.rulePreset?.resetCountdownOnBid ?? true,
      minSlotReservePrice: configOverrides.minSlotReservePrice ?? DEFAULT_MIN_SLOT_RESERVE,
      rtmEnabled: configOverrides.rtmEnabled ?? (resolvedFormat === 'MEGA' ? season.rulePreset.rtmEnabled : false),
      rtmAllowCounterRaise:
        configOverrides.rtmAllowCounterRaise ?? season.rulePreset?.rtmAllowCounterRaise ?? false,
      maxRetentions: configOverrides.maxRetentions ?? season.rulePreset.maxRetentions ?? 6,
      maxCappedRetentions: configOverrides.maxCappedRetentions ?? season.rulePreset?.maxCappedRetentions ?? 5,
      maxUncappedRetentions: configOverrides.maxUncappedRetentions ?? season.rulePreset?.maxUncappedRetentions ?? 2,
      uncappedRetentionPrice: configOverrides.uncappedRetentionPrice ?? season.rulePreset?.uncappedRetentionPrice ?? 40000000,
      maxRtmCards: configOverrides.maxRtmCards ?? 2,
      retentionSlabs: configOverrides.retentionSlabs ?? presetSlabs,
      incrementSlabs: configOverrides.incrementSlabs ?? presetIncrements,
    };

    const auction = await Auction.create({
      userId,
      deviceId: deviceId ? String(deviceId).trim() : null,
      seasonId: season._id,
      userFranchiseId: userFranchise._id,
      format: resolvedFormat,
      difficulty,
      status: 'CREATED',
      config,
    });

    if (resolvedFormat === 'MINI') {
      let resolvedExistingSquads = existingSquads;
      if (!resolvedExistingSquads && autoPopulateMini && useSeasonRosterPreset && Array.isArray(season.rosterPreset) && season.rosterPreset.length > 0) {
        const playerBySlug = new Map(players.map((p) => [p.slug, p]));
        const built = {};
        for (const entry of season.rosterPreset) {
          const pDoc = playerBySlug.get(entry.playerSlug);
          if (!pDoc) continue;
          const code = String(entry.franchiseCode).toUpperCase();
          if (!built[code]) built[code] = [];
          built[code].push({
            playerId: pDoc._id,
            price: entry.purseDeduction ?? entry.retentionPrice ?? pDoc.basePrice,
          });
        }
        resolvedExistingSquads = built;
      }

      const purseOverridesObj =
        season.franchisePurseOverrides instanceof Map
          ? Object.fromEntries(season.franchisePurseOverrides.entries())
          : season.franchisePurseOverrides || null;

      const miniState = await FormatSetupService.buildMiniInitialState({
        auction,
        franchises,
        players,
        existingSquadsInput: resolvedExistingSquads,
        autoPopulateMini,
        franchisePurseOverrides: purseOverridesObj,
      });

      // Map playerId -> owning franchise & contract price
      const ownershipMap = new Map();
      for (const [fIdStr, entries] of miniState.preAssignedMap.entries()) {
        for (const entry of entries) {
          ownershipMap.set(String(entry.player._id), { franchiseId: fIdStr, price: entry.price });
        }
      }

      const eligibleMiniPlayers =
        normalizedSeasonCode === 'IPL_2027_OFFICIAL'
          ? players.filter(
              (p) =>
                ownershipMap.has(String(p._id)) ||
                (Array.isArray(p.seasonAssociations) && p.seasonAssociations.includes('IPL_2027_OFFICIAL'))
            )
          : players;

      const auctionPlayerDocs = eligibleMiniPlayers.map((player) => {
        const owned = ownershipMap.get(String(player._id));
        const is2027 = normalizedSeasonCode === 'IPL_2027_OFFICIAL';
        return {
          auctionId: auction._id,
          playerId: player._id,
          setOrder: is2027 ? (player.auctionSetNo ?? getSetOrder(player.auctionSet)) : getSetOrder(player.auctionSet),
          listSrNo: is2027 ? (player.listSrNo ?? 9999) : 9999,
          setName: is2027 ? (player.auctionSetCode || player.auctionSet || 'GENERAL') : (player.auctionSet || 'GENERAL'),
          basePrice: player.basePrice,
          overallRating: player.ratings.overall,
          isOverseas: player.isOverseas,
          role: player.role,
          status: owned ? 'RETAINED' : 'UPCOMING',
          soldToFranchiseId: owned ? owned.franchiseId : null,
          soldPrice: owned ? owned.price : 0,
          acquisitionType: owned ? 'PRE_EXISTING' : null,
          roundIntroduced: 1,
        };
      });

      const insertedAps = await AuctionPlayer.insertMany(auctionPlayerDocs);
      const apByPlayerId = new Map(insertedAps.map((ap) => [String(ap.playerId), ap._id]));

      for (const sq of miniState.squadDocs) {
        sq.players = sq.players.map((entry) => ({
          ...entry,
          auctionPlayerId: apByPlayerId.get(String(entry.playerId)),
        }));
      }

      await TeamSquad.insertMany(miniState.squadDocs);
    } else {
      const presetBySlug = new Map();
      if (useSeasonRosterPreset && !retentions && Array.isArray(season.rosterPreset) && season.rosterPreset.length > 0) {
        const franchiseByCode = new Map(franchises.map((f) => [f.code, f]));
        for (const entry of season.rosterPreset) {
          const targetFranchise = franchiseByCode.get(String(entry.franchiseCode || '').toUpperCase());
          if (targetFranchise) {
            presetBySlug.set(entry.playerSlug, {
              franchiseId: targetFranchise._id,
              franchiseCode: targetFranchise.code,
              deduction: entry.purseDeduction ?? entry.retentionPrice ?? 0,
            });
          }
        }
      }

      const auctionPlayerDocs = players.map((player) => {
        const retained = presetBySlug.get(player.slug);
        const is2027 = normalizedSeasonCode === 'IPL_2027_OFFICIAL';
        return {
          auctionId: auction._id,
          playerId: player._id,
          setOrder: is2027 ? (player.auctionSetNo ?? getSetOrder(player.auctionSet)) : getSetOrder(player.auctionSet),
          listSrNo: is2027 ? (player.listSrNo ?? 9999) : 9999,
          setName: is2027 ? (player.auctionSetCode || player.auctionSet || 'GENERAL') : (player.auctionSet || 'GENERAL'),
          basePrice: player.basePrice,
          overallRating: player.ratings.overall,
          isOverseas: player.isOverseas,
          role: player.role,
          status: retained ? 'RETAINED' : 'UPCOMING',
          soldToFranchiseId: retained ? retained.franchiseId : null,
          soldPrice: retained ? retained.deduction : 0,
          acquisitionType: retained ? 'RETENTION' : null,
          roundIntroduced: 1,
        };
      });

      const insertedAps = await AuctionPlayer.insertMany(auctionPlayerDocs);
      const apByPlayerId = new Map(insertedAps.map((ap) => [String(ap.playerId), ap]));
      const playersById = new Map(players.map((p) => [String(p._id), p]));

      const retainedByFranchise = new Map();
      for (const [slug, info] of presetBySlug.entries()) {
        const pDoc = players.find((p) => p.slug === slug);
        if (!pDoc) continue;
        const apDoc = apByPlayerId.get(String(pDoc._id));
        const key = String(info.franchiseId);
        if (!retainedByFranchise.has(key)) retainedByFranchise.set(key, []);
        retainedByFranchise.get(key).push({ player: pDoc, ap: apDoc, deduction: info.deduction });
      }

      const squadDocs = franchises.map((franchise) => {
        const retainedEntries = retainedByFranchise.get(String(franchise._id)) || [];
        const totalSpent = retainedEntries.reduce((sum, item) => sum + item.deduction, 0);
        const overseasCount = retainedEntries.filter((item) => item.player.isOverseas).length;
        const retainedCount = retainedEntries.length;
        const rtmRemaining = config.rtmEnabled
          ? presetBySlug.size > 0
            ? Math.max(0, config.maxRetentions - retainedCount)
            : config.maxRtmCards
          : 0;

        return {
          auctionId: auction._id,
          franchiseId: franchise._id,
          franchiseCode: franchise.code,
          isUserControlled: String(franchise._id) === String(userFranchise._id),
          aiPersonality: franchise.defaultAiPersonality,
          startingPurse: config.startingPurse,
          remainingPurse: config.startingPurse - totalSpent,
          totalSpent,
          rtmCardsRemaining: rtmRemaining,
          players: retainedEntries.map(({ ap, player, deduction }) => {
            const full = playersById.get(String(player._id)) || player;
            return {
              auctionPlayerId: ap?._id,
              playerId: full._id,
              name: full.name,
              role: full.role,
              isOverseas: full.isOverseas,
              purchasePrice: deduction,
              acquisitionType: 'RETENTION',
            };
          }),
          playingXI: [],
          overseasCount,
          squadSize: retainedCount,
        };
      });

      await TeamSquad.insertMany(squadDocs);
    }

    auction.status = 'READY';
    await auction.save();

    if (resolvedFormat === 'MEGA' && retentions && typeof retentions === 'object') {
      const byCode = new Map(franchises.map((f) => [f.code, f._id]));
      for (const [code, playerIds] of Object.entries(retentions)) {
        const fId = byCode.get(code.toUpperCase());
        if (!fId) throw new AppError(404, 'FRANCHISE_NOT_FOUND', `Unknown franchise in retentions: ${code}`);
        if (Array.isArray(playerIds) && playerIds.length > 0) {
          await FormatSetupService.applyMegaRetentions({
            auctionId: auction._id,
            franchiseId: fId,
            playerIds,
          });
        }
      }
    }

    if (resolvedFormat === 'MEGA' && Array.isArray(rtmAssignments) && rtmAssignments.length > 0) {
      await FormatSetupService.assignRtmEligibility({
        auctionId: auction._id,
        assignments: rtmAssignments,
      });
    }

    return AuctionEngine.getAuctionSnapshot(auction._id);
  }

  static async applyRetentions({ auctionId, franchiseId, playerIds }) {
    return withAuctionLock(auctionId, async () => {
      await FormatSetupService.applyMegaRetentions({ auctionId, franchiseId, playerIds });
      return AuctionEngine.getAuctionSnapshot(auctionId);
    });
  }

  static async assignRtmEligibility({ auctionId, assignments }) {
    return withAuctionLock(auctionId, async () => {
      await FormatSetupService.assignRtmEligibility({ auctionId, assignments });
      return AuctionEngine.getAuctionSnapshot(auctionId);
    });
  }

  static async releasePlayers({ auctionId, franchiseId, playerIds }) {
    return withAuctionLock(auctionId, async () => {
      await FormatSetupService.releaseMiniPlayers({ auctionId, franchiseId, playerIds });
      return AuctionEngine.getAuctionSnapshot(auctionId);
    });
  }

  /**
   * Transition READY -> IN_PROGRESS and announce the first player lot.
   */
  static async startAuction(auctionId) {
    return withAuctionLock(auctionId, async () => {
      const auction = await Auction.findById(auctionId);
      if (!auction) {
        throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
      }
      if (auction.status !== 'READY') {
        throw new AppError(409, 'INVALID_STATE_TRANSITION', `Cannot start auction from '${auction.status}'`);
      }

      const nextPlayer = await AuctionPlayer.findOneAndUpdate(
        { auctionId: auction._id, status: 'UPCOMING' },
        { $set: { status: 'ON_BLOCK' } },
        {
          sort: { setOrder: 1, listSrNo: 1, overallRating: -1, _id: 1 },
          new: true,
        }
      );

      if (!nextPlayer) {
        throw new AppError(400, 'NO_PLAYERS_AVAILABLE', 'No upcoming players to start auction');
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + auction.config.lotDurationSeconds * 1000);

      auction.status = 'IN_PROGRESS';
      auction.currentSet = nextPlayer.setName;
      auction.currentLot = {
        auctionPlayerId: nextPlayer._id,
        lotNumber: 1,
        currentBid: nextPlayer.basePrice,
        highestBidderFranchiseId: null,
        passedFranchiseIds: [],
        pendingRtm: { active: false, eligibleFranchiseId: null, winningFranchiseId: null, matchAmount: 0 },
        startedAt: now,
        expiresAt,
      };

      await auction.save();
      return AuctionEngine.getAuctionSnapshot(auction._id);
    });
  }

  /**
   * Validate and atomically record a bid from either the human user or an AI franchise.
   */
  static async placeBid({
    auctionId,
    franchiseId,
    amount,
    isHuman = true,
    bidType = null,
    aiReasoning = null,
  }) {
    return withAuctionLock(auctionId, async () => {
      const now = new Date();
      const auction = await Auction.findById(auctionId);
      if (!auction) {
        throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
      }

      const [lotPlayer, teamSquad] = await Promise.all([
        AuctionPlayer.findById(auction.currentLot?.auctionPlayerId),
        TeamSquad.findOne({ auctionId: auction._id, franchiseId }),
      ]);

      if (!teamSquad) {
        throw new AppError(404, 'SQUAD_NOT_FOUND', 'Franchise squad not found in this auction');
      }

      if (isHuman && !teamSquad.isUserControlled) {
        throw new AppError(403, 'FORBIDDEN_FRANCHISE', 'You can only place human bids for your selected franchise');
      }

      validateBidEligibility({ auction, lotPlayer, teamSquad, amount, now });

      const isOpening = !auction.currentLot.highestBidderFranchiseId;
      const resolvedBidType = bidType || (isHuman ? (isOpening ? 'OPENING' : 'INCREMENT') : 'AI_BID');

      const minExtendedExpiresAt = new Date(now.getTime() + auction.config.bidExtensionSeconds * 1000);
      const resetExpiresAt = new Date(now.getTime() + auction.config.lotDurationSeconds * 1000);
      const nextExpiresAt =
        auction.config.resetCountdownOnBid !== false
          ? resetExpiresAt
          : new Date(auction.currentLot.expiresAt).getTime() < minExtendedExpiresAt.getTime()
            ? minExtendedExpiresAt
            : auction.currentLot.expiresAt;

      const updatedAuction = await Auction.findOneAndUpdate(
        {
          _id: auction._id,
          status: 'IN_PROGRESS',
          'currentLot.auctionPlayerId': lotPlayer._id,
          'currentLot.currentBid': auction.currentLot.currentBid,
          'currentLot.highestBidderFranchiseId': auction.currentLot.highestBidderFranchiseId,
        },
        {
          $set: {
            'currentLot.currentBid': amount,
            'currentLot.highestBidderFranchiseId': teamSquad.franchiseId,
            'currentLot.expiresAt': nextExpiresAt,
          },
        },
        { new: true }
      );

      if (!updatedAuction) {
        throw new AppError(409, 'CONCURRENT_BID_CONFLICT', 'Auction state changed concurrently; retry with latest price');
      }

      const bid = await Bid.create({
        auctionId: auction._id,
        auctionPlayerId: lotPlayer._id,
        franchiseId: teamSquad.franchiseId,
        franchiseCode: teamSquad.franchiseCode,
        amount,
        bidType: resolvedBidType,
        isHuman,
        aiReasoning,
      });

      const snapshot = await AuctionEngine.getAuctionSnapshot(auction._id);
      return { ...snapshot, acceptedBid: bid.toObject() };
    });
  }

  /**
   * Record that a franchise passes on the current lot.
   */
  static async passCurrentLot({ auctionId, franchiseId }) {
    return withAuctionLock(auctionId, async () => {
      const auction = await Auction.findById(auctionId);
      if (!auction) {
        throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
      }
      if (auction.status !== 'IN_PROGRESS') {
        throw new AppError(409, 'AUCTION_NOT_IN_PROGRESS', 'Can only pass while auction is in progress');
      }
      if (auction.currentLot?.pendingRtm?.active) {
        throw new AppError(409, 'RTM_DECISION_PENDING', 'Right-to-Match decision is pending');
      }

      const teamSquad = await TeamSquad.findOne({ auctionId: auction._id, franchiseId });
      if (!teamSquad) {
        throw new AppError(404, 'SQUAD_NOT_FOUND', 'Franchise squad not found');
      }

      if (
        auction.currentLot.highestBidderFranchiseId &&
        String(auction.currentLot.highestBidderFranchiseId) === String(franchiseId)
      ) {
        throw new AppError(409, 'CANNOT_PASS_WHILE_WINNING', 'Highest bidder cannot pass on the active lot');
      }

      await Auction.updateOne(
        { _id: auction._id },
        { $addToSet: { 'currentLot.passedFranchiseIds': teamSquad.franchiseId } }
      );

      return AuctionEngine.getAuctionSnapshot(auction._id);
    });
  }

  /**
   * Finalize the current ON_BLOCK player as SOLD, UNSOLD, or enter pending RTM check in Mega Auction.
   */
  static async resolveCurrentLot(auctionId, { forceExpire = false } = {}) {
    return withAuctionLock(auctionId, async () => {
      const now = new Date();
      const auction = await Auction.findById(auctionId);
      if (!auction) {
        throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
      }
      if (auction.status !== 'IN_PROGRESS') {
        throw new AppError(409, 'INVALID_STATE_TRANSITION', `Cannot resolve lot from '${auction.status}'`);
      }
      if (auction.currentLot?.pendingRtm?.active) {
        throw new AppError(409, 'RTM_DECISION_PENDING', 'Right-to-Match decision must be resolved first');
      }

      const expiresAt = auction.currentLot?.expiresAt ? new Date(auction.currentLot.expiresAt) : null;
      if (!forceExpire && expiresAt && now.getTime() < expiresAt.getTime()) {
        throw new AppError(409, 'LOT_STILL_ACTIVE', 'Countdown has not expired yet');
      }

      const lotPlayer = await AuctionPlayer.findById(auction.currentLot.auctionPlayerId);
      if (!lotPlayer || lotPlayer.status !== 'ON_BLOCK') {
        throw new AppError(409, 'PLAYER_NOT_ON_BLOCK', 'Current lot player already resolved');
      }

      const winningFranchiseId = auction.currentLot.highestBidderFranchiseId;

      if (!winningFranchiseId) {
        const unsoldPlayer = await AuctionPlayer.findOneAndUpdate(
          { _id: lotPlayer._id, status: 'ON_BLOCK' },
          { $set: { status: 'UNSOLD' } },
          { new: true }
        );
        if (!unsoldPlayer) {
          throw new AppError(409, 'ALREADY_RESOLVED', 'Player lot was already finalized');
        }

        auction.status = 'PLAYER_UNSOLD';
        await auction.save();
        return AuctionEngine.getAuctionSnapshot(auction._id);
      }

      const salePrice = auction.currentLot.currentBid;

      // Check Mega Auction Right-to-Match eligibility
      if (
        auction.format === 'MEGA' &&
        auction.config.rtmEnabled &&
        lotPlayer.rtmEligibleFranchiseId &&
        String(lotPlayer.rtmEligibleFranchiseId) !== String(winningFranchiseId)
      ) {
        const eligibleSquad = await TeamSquad.findOne({
          auctionId: auction._id,
          franchiseId: lotPlayer.rtmEligibleFranchiseId,
        }).lean();

        const reserveNeeded = eligibleSquad
          ? calculateRequiredPurseReserve({
              squadSize: eligibleSquad.squadSize,
              minSquadSize: auction.config.minSquadSize,
              minSlotReservePrice: auction.config.minSlotReservePrice,
            })
          : Infinity;

        const canExerciseRtm =
          eligibleSquad &&
          eligibleSquad.rtmCardsRemaining > 0 &&
          eligibleSquad.squadSize < auction.config.maxSquadSize &&
          (!lotPlayer.isOverseas || eligibleSquad.overseasCount < auction.config.maxOverseas) &&
          eligibleSquad.remainingPurse - salePrice >= reserveNeeded;

        if (canExerciseRtm) {
          auction.currentLot.pendingRtm = {
            active: true,
            eligibleFranchiseId: eligibleSquad.franchiseId,
            winningFranchiseId,
            matchAmount: salePrice,
            stage: 'RTM_CLAIM',
          };
          await auction.save();
          return AuctionEngine.getAuctionSnapshot(auction._id);
        }
      }

      await finalizeSaleAtomic({
        auction,
        lotPlayer,
        winningFranchiseId,
        salePrice,
        acquisitionType: 'AUCTION',
      });

      return AuctionEngine.getAuctionSnapshot(auction._id);
    });
  }

  /**
   * Resolve a pending Right-to-Match (RTM) card decision, including optional 2025 Counter-Raise flow.
   */
  static async resolveRtm({ auctionId, franchiseId, decision, raiseAmount = null }) {
    return withAuctionLock(auctionId, async () => {
      const normalized = String(decision || '').toUpperCase();
      if (!['USE', 'DECLINE', 'COUNTER_RAISE', 'PASS_RAISE'].includes(normalized)) {
        throw new AppError(400, 'INVALID_RTM_DECISION', "decision must be 'USE', 'DECLINE', 'COUNTER_RAISE', or 'PASS_RAISE'");
      }

      const auction = await Auction.findById(auctionId);
      if (!auction) throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
      if (auction.status !== 'IN_PROGRESS' || !auction.currentLot?.pendingRtm?.active) {
        throw new AppError(409, 'NO_PENDING_RTM', 'No Right-to-Match decision is currently pending');
      }

      const pending = auction.currentLot.pendingRtm;
      const { eligibleFranchiseId, winningFranchiseId, matchAmount } = pending;
      const stage = pending.stage || 'RTM_CLAIM';

      const lotPlayer = await AuctionPlayer.findById(auction.currentLot.auctionPlayerId);
      if (!lotPlayer || lotPlayer.status !== 'ON_BLOCK') {
        throw new AppError(409, 'PLAYER_NOT_ON_BLOCK', 'Current lot player already finalized');
      }

      const executeRtmSale = async (finalAmount) => {
        const rtmSquad = await TeamSquad.findOneAndUpdate(
          {
            auctionId: auction._id,
            franchiseId: eligibleFranchiseId,
            rtmCardsRemaining: { $gte: 1 },
            remainingPurse: { $gte: finalAmount },
            squadSize: { $lt: auction.config.maxSquadSize },
          },
          { $inc: { rtmCardsRemaining: -1 } },
          { new: true }
        );

        if (!rtmSquad) {
          throw new AppError(409, 'RTM_NOT_AVAILABLE', 'Franchise cannot exercise RTM card');
        }

        const reserveNeeded = calculateRequiredPurseReserve({
          squadSize: rtmSquad.squadSize,
          minSquadSize: auction.config.minSquadSize,
          minSlotReservePrice: auction.config.minSlotReservePrice,
        });

        if (
          (lotPlayer.isOverseas && rtmSquad.overseasCount >= auction.config.maxOverseas) ||
          rtmSquad.remainingPurse - finalAmount < reserveNeeded
        ) {
          await TeamSquad.updateOne({ _id: rtmSquad._id }, { $inc: { rtmCardsRemaining: 1 } });
          throw new AppError(409, 'RTM_CONSTRAINTS_FAILED', 'RTM violates overseas cap or mandatory purse reserve');
        }

        await Bid.create({
          auctionId: auction._id,
          auctionPlayerId: lotPlayer._id,
          franchiseId: rtmSquad.franchiseId,
          franchiseCode: rtmSquad.franchiseCode,
          amount: finalAmount,
          bidType: 'RTM_MATCH',
          isHuman: rtmSquad.isUserControlled,
          aiReasoning: rtmSquad.isUserControlled ? null : `[${rtmSquad.franchiseCode}] Exercised RTM card`,
        });

        auction.currentLot.highestBidderFranchiseId = rtmSquad.franchiseId;
        auction.currentLot.currentBid = finalAmount;

        await finalizeSaleAtomic({
          auction,
          lotPlayer,
          winningFranchiseId: rtmSquad.franchiseId,
          salePrice: finalAmount,
          acquisitionType: 'RTM',
        });

        return AuctionEngine.getAuctionSnapshot(auction._id);
      };

      // Stage 2: Winning bidder counter-raise opportunity (official IPL 2025 rule)
      if (stage === 'COUNTER_RAISE') {
        if (String(franchiseId) !== String(winningFranchiseId)) {
          throw new AppError(403, 'FORBIDDEN_RTM', 'Only the highest bidding franchise can counter-raise during RTM');
        }

        if (['PASS_RAISE', 'DECLINE'].includes(normalized)) {
          return executeRtmSale(matchAmount);
        }

        if (normalized !== 'COUNTER_RAISE') {
          throw new AppError(400, 'INVALID_RTM_DECISION', "Use 'COUNTER_RAISE' or 'PASS_RAISE' during counter-raise stage");
        }

        const parsedRaise = Number(raiseAmount);
        if (!Number.isInteger(parsedRaise) || parsedRaise <= matchAmount) {
          throw new AppError(400, 'INVALID_COUNTER_RAISE', 'raiseAmount must be an integer greater than the current matchAmount');
        }

        const winningSquad = await TeamSquad.findOne({ auctionId: auction._id, franchiseId: winningFranchiseId });
        if (!winningSquad) throw new AppError(404, 'SQUAD_NOT_FOUND', 'Winning franchise squad not found');

        const reserveNeeded = calculateRequiredPurseReserve({
          squadSize: winningSquad.squadSize,
          minSquadSize: auction.config.minSquadSize,
          minSlotReservePrice: auction.config.minSlotReservePrice,
        });
        if (winningSquad.remainingPurse - parsedRaise < reserveNeeded) {
          throw new AppError(409, 'PURSE_RESERVE_VIOLATION', 'Counter-raise exceeds available purse reserve');
        }

        auction.currentLot.currentBid = parsedRaise;
        auction.currentLot.pendingRtm = {
          active: true,
          eligibleFranchiseId,
          winningFranchiseId,
          matchAmount: parsedRaise,
          stage: 'FINAL_MATCH',
        };
        await auction.save();

        await Bid.create({
          auctionId: auction._id,
          auctionPlayerId: lotPlayer._id,
          franchiseId: winningSquad.franchiseId,
          franchiseCode: winningSquad.franchiseCode,
          amount: parsedRaise,
          bidType: 'INCREMENT',
          isHuman: winningSquad.isUserControlled,
          aiReasoning: winningSquad.isUserControlled ? null : `[${winningSquad.franchiseCode}] Counter-raised during RTM`,
        });

        return AuctionEngine.getAuctionSnapshot(auction._id);
      }

      // Stage 1 ('RTM_CLAIM') or Stage 3 ('FINAL_MATCH'): Only eligible RTM franchise decides
      if (String(franchiseId) !== String(eligibleFranchiseId)) {
        throw new AppError(403, 'FORBIDDEN_RTM', 'Only the RTM-eligible franchise can decide this RTM');
      }
      if (!['USE', 'DECLINE'].includes(normalized)) {
        throw new AppError(400, 'INVALID_RTM_DECISION', "decision must be 'USE' or 'DECLINE'");
      }

      if (normalized === 'DECLINE') {
        await finalizeSaleAtomic({
          auction,
          lotPlayer,
          winningFranchiseId,
          salePrice: matchAmount,
          acquisitionType: 'AUCTION',
        });
        return AuctionEngine.getAuctionSnapshot(auction._id);
      }

      if (stage === 'RTM_CLAIM' && auction.config.rtmAllowCounterRaise) {
        auction.currentLot.pendingRtm = {
          active: true,
          eligibleFranchiseId,
          winningFranchiseId,
          matchAmount,
          stage: 'COUNTER_RAISE',
        };
        await auction.save();
        return AuctionEngine.getAuctionSnapshot(auction._id);
      }

      return executeRtmSale(matchAmount);
    });
  }

  /**
   * Re-introduce UNSOLD players for a Round 2 Unsold Round or Accelerated Auction Round.
   */
  static async startUnsoldRound({
    auctionId,
    accelerated = false,
    playerIds = [],
    basePriceDiscountPercent = 0,
  }) {
    return withAuctionLock(auctionId, async () => {
      const auction = await Auction.findById(auctionId);
      if (!auction) throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
      if (!['PLAYER_SOLD', 'PLAYER_UNSOLD', 'COMPLETED'].includes(auction.status)) {
        throw new AppError(
          409,
          'INVALID_STATE_TRANSITION',
          `Cannot start unsold/accelerated round from '${auction.status}'`
        );
      }

      const filter = { auctionId: auction._id, status: 'UNSOLD' };
      if (accelerated && Array.isArray(playerIds) && playerIds.length > 0) {
        filter.playerId = { $in: playerIds };
      }

      const unsoldPlayers = await AuctionPlayer.find(filter).sort({ setOrder: 1, listSrNo: 1, overallRating: -1 }).lean();
      if (unsoldPlayers.length === 0) {
        throw new AppError(400, 'NO_UNSOLD_PLAYERS', 'No unsold players available for this round');
      }

      const clampedDiscount = Math.min(50, Math.max(0, Number(basePriceDiscountPercent) || 0));
      const nextRound = (auction.roundNumber || 1) + 1;

      await Promise.all(
        unsoldPlayers.map((ap) => {
          const discounted =
            clampedDiscount > 0
              ? Math.max(
                  20 * LAKH,
                  Math.floor((ap.basePrice * (100 - clampedDiscount)) / 100 / (5 * LAKH)) * (5 * LAKH)
                )
              : ap.basePrice;

          return AuctionPlayer.updateOne(
            { _id: ap._id },
            {
              $set: {
                status: 'UPCOMING',
                basePrice: discounted,
                roundIntroduced: nextRound,
                setName: accelerated ? 'ACCELERATED' : 'UNSOLD_ROUND',
              },
            }
          );
        })
      );

      const firstReintroduced = await AuctionPlayer.findOneAndUpdate(
        { auctionId: auction._id, status: 'UPCOMING' },
        { $set: { status: 'ON_BLOCK' } },
        { sort: { setOrder: 1, listSrNo: 1, overallRating: -1, _id: 1 }, new: true }
      );

      const now = new Date();
      const expiresAt = new Date(now.getTime() + auction.config.lotDurationSeconds * 1000);

      auction.roundNumber = nextRound;
      auction.completedAt = null;
      auction.status = 'IN_PROGRESS';
      auction.currentSet = firstReintroduced.setName;
      auction.currentLot = {
        auctionPlayerId: firstReintroduced._id,
        lotNumber: (auction.currentLot?.lotNumber || 0) + 1,
        currentBid: firstReintroduced.basePrice,
        highestBidderFranchiseId: null,
        passedFranchiseIds: [],
        pendingRtm: { active: false, eligibleFranchiseId: null, winningFranchiseId: null, matchAmount: 0 },
        startedAt: now,
        expiresAt,
      };
      await auction.save();

      return AuctionEngine.getAuctionSnapshot(auction._id);
    });
  }

  /**
   * Advance from PLAYER_SOLD or PLAYER_UNSOLD to the next UPCOMING player, or COMPLETED.
   */
  static async advanceToNextPlayer(auctionId) {
    return withAuctionLock(auctionId, async () => {
      const auction = await Auction.findById(auctionId);
      if (!auction) {
        throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
      }
      if (!['PLAYER_SOLD', 'PLAYER_UNSOLD'].includes(auction.status)) {
        throw new AppError(
          409,
          'INVALID_STATE_TRANSITION',
          `Cannot advance to next player from '${auction.status}'`
        );
      }

      const nextPlayer = await AuctionPlayer.findOneAndUpdate(
        { auctionId: auction._id, status: 'UPCOMING' },
        { $set: { status: 'ON_BLOCK' } },
        {
          sort: { setOrder: 1, listSrNo: 1, overallRating: -1, _id: 1 },
          new: true,
        }
      );

      if (!nextPlayer) {
        auction.status = 'COMPLETED';
        auction.completedAt = new Date();
        auction.currentLot = {
          auctionPlayerId: null,
          lotNumber: auction.currentLot.lotNumber,
          currentBid: 0,
          highestBidderFranchiseId: null,
          passedFranchiseIds: [],
          pendingRtm: { active: false, eligibleFranchiseId: null, winningFranchiseId: null, matchAmount: 0 },
          startedAt: null,
          expiresAt: null,
        };
        await auction.save();
        return AuctionEngine.getAuctionSnapshot(auction._id);
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + auction.config.lotDurationSeconds * 1000);

      auction.status = 'IN_PROGRESS';
      auction.currentSet = nextPlayer.setName;
      auction.currentLot = {
        auctionPlayerId: nextPlayer._id,
        lotNumber: (auction.currentLot?.lotNumber || 0) + 1,
        currentBid: nextPlayer.basePrice,
        highestBidderFranchiseId: null,
        passedFranchiseIds: [],
        pendingRtm: { active: false, eligibleFranchiseId: null, winningFranchiseId: null, matchAmount: 0 },
        startedAt: now,
        expiresAt,
      };

      await auction.save();
      return AuctionEngine.getAuctionSnapshot(auction._id);
    });
  }

  /**
   * Pause an active auction and store remaining countdown milliseconds.
   */
  static async pauseAuction(auctionId) {
    return withAuctionLock(auctionId, async () => {
      const auction = await Auction.findById(auctionId);
      if (!auction) {
        throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
      }
      if (auction.status !== 'IN_PROGRESS') {
        throw new AppError(409, 'INVALID_STATE_TRANSITION', `Cannot pause auction from '${auction.status}'`);
      }

      const now = Date.now();
      const expiresMs = auction.currentLot?.expiresAt ? new Date(auction.currentLot.expiresAt).getTime() : now;
      auction.remainingMsOnPause = Math.max(0, expiresMs - now);
      auction.pausedAt = new Date(now);
      auction.status = 'PAUSED';
      await auction.save();

      return AuctionEngine.getAuctionSnapshot(auction._id);
    });
  }

  /**
   * Resume a paused auction and restore the lot countdown deadline.
   */
  static async resumeAuction(auctionId) {
    return withAuctionLock(auctionId, async () => {
      const auction = await Auction.findById(auctionId);
      if (!auction) {
        throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
      }
      if (auction.status !== 'PAUSED') {
        throw new AppError(409, 'INVALID_STATE_TRANSITION', `Cannot resume auction from '${auction.status}'`);
      }

      const now = Date.now();
      const remaining = auction.remainingMsOnPause > 0
        ? auction.remainingMsOnPause
        : auction.config.lotDurationSeconds * 1000;

      auction.currentLot.expiresAt = new Date(now + remaining);
      auction.pausedAt = null;
      auction.remainingMsOnPause = 0;
      auction.status = 'IN_PROGRESS';
      await auction.save();

      return AuctionEngine.getAuctionSnapshot(auction._id);
    });
  }

  /**
   * Read-only hydrated snapshot of the full auction state including vacancies and sets.
   */
  static async getAuctionSnapshot(auctionId) {
    const auction = await Auction.findById(auctionId).lean();
    if (!auction) {
      throw new AppError(404, 'AUCTION_NOT_FOUND', 'Auction not found');
    }

    const [squads, lotPlayer, recentBids, allAuctionPlayers, upcomingPlayers, unsoldPlayers, season] = await Promise.all([
      TeamSquad.find({ auctionId: auction._id })
        .populate('franchiseId', 'code name shortName primaryColor secondaryColor accentColor logoUrl')
        .lean(),
      auction.currentLot?.auctionPlayerId
        ? AuctionPlayer.findById(auction.currentLot.auctionPlayerId)
            .populate('playerId')
            .lean()
        : null,
      Bid.find({ auctionId: auction._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      AuctionPlayer.find({ auctionId: auction._id })
        .select('setName setOrder status')
        .lean(),
      AuctionPlayer.find({ auctionId: auction._id, status: 'UPCOMING' })
        .sort({ setOrder: 1, listSrNo: 1, overallRating: -1, _id: 1 })
        .limit(8)
        .populate('playerId', 'name country nationality role battingStyle bowlingStyle isOverseas isCapped ratings basePrice imageUrl imageSource imageAttribution stats espncricinfoUrl age dateOfBirth iplDebutSeason previousFranchises currentFranchiseCode contractStatus verification')
        .lean(),
      AuctionPlayer.find({ auctionId: auction._id, status: 'UNSOLD' })
        .sort({ updatedAt: -1, _id: -1 })
        .limit(12)
        .populate('playerId', 'name country nationality role battingStyle bowlingStyle isOverseas isCapped ratings basePrice imageUrl imageSource imageAttribution stats espncricinfoUrl age dateOfBirth iplDebutSeason previousFranchises currentFranchiseCode contractStatus verification')
        .lean(),
      Season.findById(auction.seasonId)
        .select('code name year officialSourceUrl rulesMetadata isOfficialRuleNote')
        .lean(),
    ]);

    const progressCounts = { UPCOMING: 0, ON_BLOCK: 0, RETAINED: 0, SOLD: 0, UNSOLD: 0 };
    for (const row of allAuctionPlayers) {
      progressCounts[row.status] = (progressCounts[row.status] || 0) + 1;
    }

    const { squadsWithVacancies, setsSummary } = FormatSetupService.buildFormatTelemetry(
      auction,
      squads,
      allAuctionPlayers
    );

    const nextBidAmount =
      lotPlayer && auction.status === 'IN_PROGRESS' && !auction.currentLot?.pendingRtm?.active
        ? getNextRequiredBid({
            currentLot: auction.currentLot,
            lotPlayer,
            incrementSlabs: auction.config.incrementSlabs,
          })
        : null;

    return {
      auction,
      season,
      currentPlayer: lotPlayer
        ? {
            auctionPlayerId: lotPlayer._id,
            status: lotPlayer.status,
            setName: lotPlayer.setName,
            basePrice: lotPlayer.basePrice,
            soldPrice: lotPlayer.soldPrice,
            soldToFranchiseId: lotPlayer.soldToFranchiseId,
            rtmEligibleFranchiseId: lotPlayer.rtmEligibleFranchiseId,
            player: lotPlayer.playerId,
          }
        : null,
      nextBidAmount,
      squads: squadsWithVacancies,
      setsSummary,
      recentBids,
      upcomingPlayers: upcomingPlayers.map((up) => ({
        auctionPlayerId: up._id,
        setName: up.setName,
        basePrice: up.basePrice,
        overallRating: up.overallRating,
        player: up.playerId,
      })),
      unsoldPlayers: unsoldPlayers.map((up) => ({
        auctionPlayerId: up._id,
        setName: up.setName,
        basePrice: up.basePrice,
        overallRating: up.overallRating,
        player: up.playerId,
      })),
      progressCounts,
    };
  }
}
