import { assetUrl } from '../utils/assetUrl.js';
import { CRORE, formatINR, LAKH } from '../utils/currency.js';
import {
  clearLocalDeviceAuctions,
  getOrCreateDeviceId,
  recordDeviceAuction,
} from '../utils/deviceStorage.js';

const STATIC_AUCTIONS_STORAGE_KEY = 'ipl_arena_static_auctions_v1';

const DEFAULT_INCREMENT_SLABS = [
  { upTo: 1 * CRORE, increment: 5 * LAKH },
  { upTo: 2 * CRORE, increment: 10 * LAKH },
  { upTo: 5 * CRORE, increment: 20 * LAKH },
  { upTo: 10 * CRORE, increment: 25 * LAKH },
  { upTo: null, increment: 50 * LAKH },
];

const DEFAULT_MIN_SLOT_RESERVE = 20 * LAKH;

const SET_ORDER_MAP = {
  MARQUEE: 1,
  BATTERS_1: 2,
  WICKETKEEPERS_1: 3,
  ALL_ROUNDERS_1: 4,
  FAST_BOWLERS_1: 5,
  SPIN_BOWLERS_1: 6,
  UNCAPPED: 7,
};

const ROLE_TARGETS = {
  BATTER: 5,
  WICKETKEEPER: 2,
  ALL_ROUNDER: 4,
  FAST_BOWLER: 4,
  SPIN_BOWLER: 3,
};

const PERSONALITY_PROFILES = {
  AGGRESSIVE: { baseMultiplier: 1.18 },
  CONSERVATIVE: { baseMultiplier: 0.82 },
  BALANCED: { baseMultiplier: 1.0 },
  STAR_HUNTER: { baseMultiplier: 1.0, starBonus: 1.28, nonStarPenalty: 0.85 },
  BUDGET_MANAGER: { baseMultiplier: 0.92, bargainBonus: 1.16, expensivePenalty: 0.78 },
  BOWLING_SPECIALIST: { baseMultiplier: 0.96, preferredRoles: ['FAST_BOWLER', 'SPIN_BOWLER'], roleBonus: 1.24 },
  BATTING_SPECIALIST: { baseMultiplier: 0.96, preferredRoles: ['BATTER', 'WICKETKEEPER'], roleBonus: 1.24 },
  OVERSEAS_SPECIALIST: { baseMultiplier: 0.97, overseasBonus: 1.24 },
  STRATEGIC: { baseMultiplier: 1.04, scarcityWeight: 1.35 },
};

const DIFFICULTY_MODIFIERS = {
  EASY: { scale: 0.78, useScarcity: false, needMultiplierMax: 1.12, erraticJitterMax: 0.08 },
  MEDIUM: { scale: 1.0, useScarcity: true, needMultiplierMax: 1.26, erraticJitterMax: 0.03 },
  HARD: { scale: 1.14, useScarcity: true, needMultiplierMax: 1.38, erraticJitterMax: 0.01 },
};

const SQUAD_RATING_WEIGHTS = {
  batting: 0.25,
  bowling: 0.25,
  allRounders: 0.15,
  wicketkeeping: 0.1,
  bench: 0.1,
  budgetEfficiency: 0.15,
};

let seedPromise = null;
let seedCache = null;

async function ensureSeed() {
  if (seedCache) return seedCache;
  if (!seedPromise) {
    seedPromise = fetch(assetUrl('/data/ipl_game_seed.json'))
      .then((res) => {
        if (!res.ok) throw new Error('Unable to load bundled IPL player database');
        return res.json();
      })
      .then((raw) => {
        const franchises = raw.franchises || [];
        const seasons = raw.seasons || [];
        const players = raw.players || [];
        seedCache = {
          franchises,
          seasons,
          players,
          franById: new Map(franchises.map((f) => [String(f._id), f])),
          franByCode: new Map(franchises.map((f) => [String(f.code).toUpperCase(), f])),
          seasonByCode: new Map(seasons.map((s) => [String(s.code).toUpperCase(), s])),
          seasonById: new Map(seasons.map((s) => [String(s._id), s])),
          playerById: new Map(players.map((p) => [String(p._id), p])),
          playerBySlug: new Map(players.map((p) => [String(p.slug), p])),
        };
        return seedCache;
      });
  }
  return seedPromise;
}

function createApiError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function readAllStoredAuctions() {
  try {
    const raw = localStorage.getItem(STATIC_AUCTIONS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllStoredAuctions(store) {
  try {
    const entries = Object.entries(store);
    // Keep most recent 15 auctions on device cleanly within localStorage quota
    entries.sort(
      (a, b) =>
        new Date(b[1]?.auction?.updatedAt || 0).getTime() -
        new Date(a[1]?.auction?.updatedAt || 0).getTime()
    );
    const trimmed = Object.fromEntries(entries.slice(0, 15));
    localStorage.setItem(STATIC_AUCTIONS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota overflow gracefully
  }
}

function getSetOrder(setName, explicitOrder = null) {
  if (Number.isFinite(explicitOrder) && explicitOrder > 0) return explicitOrder;
  return SET_ORDER_MAP[String(setName || '').toUpperCase()] || 50;
}

function getIncrementForAmount(amount, slabs = DEFAULT_INCREMENT_SLABS) {
  for (const slab of slabs) {
    if (slab.upTo === null || slab.upTo === undefined || amount < slab.upTo) {
      return slab.increment;
    }
  }
  return slabs[slabs.length - 1]?.increment || 50 * LAKH;
}

function getNextRequiredBid(auction, lotPlayer) {
  if (!auction?.currentLot?.highestBidderFranchiseId) {
    return lotPlayer.basePrice;
  }
  const step = getIncrementForAmount(auction.currentLot.currentBid, auction.config?.incrementSlabs);
  return auction.currentLot.currentBid + step;
}

function calculateRequiredPurseReserve({ squadSize, minSquadSize, minSlotReservePrice = DEFAULT_MIN_SLOT_RESERVE }) {
  const newSize = squadSize + 1;
  if (newSize >= minSquadSize) return 0;
  return (minSquadSize - newSize) * minSlotReservePrice;
}

function round1(val) {
  return Math.round(Math.max(0, Math.min(100, val)) * 10) / 10;
}

function averageTop(values, count) {
  const sorted = [...values].sort((a, b) => b - a).slice(0, count);
  while (sorted.length < count) sorted.push(0);
  return sorted.reduce((acc, v) => acc + v, 0) / count;
}

function computeRoleDistribution(players = []) {
  const dist = { BATTER: 0, WICKETKEEPER: 0, ALL_ROUNDER: 0, FAST_BOWLER: 0, SPIN_BOWLER: 0 };
  for (const p of players) {
    if (dist[p.role] !== undefined) dist[p.role] += 1;
  }
  return dist;
}

function hydrateSquadForClient(seed, auction, squad) {
  const fran = seed.franById.get(String(squad.franchiseId)) || seed.franByCode.get(squad.franchiseCode) || {};
  const players = (squad.players || []).map((entry) => {
    const pDoc = seed.playerById.get(String(entry.playerId)) || {};
    return {
      ...entry,
      ratings: pDoc.ratings || { batting: 70, bowling: 50, fielding: 70, overall: 72 },
      country: pDoc.country || 'India',
      imageUrl: pDoc.imageUrl || null,
      imageSource: pDoc.imageSource || null,
      imageAttribution: pDoc.imageAttribution || null,
      battingStyle: pDoc.battingStyle || null,
      bowlingStyle: pDoc.bowlingStyle || null,
    };
  });

  const validation = validateSquadState(auction, { ...squad, players });
  const evaluation = evaluateSquad(auction, { ...squad, players, validation });
  const dist = computeRoleDistribution(players);

  const avgRating =
    players.length > 0
      ? round1(players.reduce((s, p) => s + (p.ratings?.overall || 0), 0) / players.length)
      : 0;

  const xiSet = new Set((squad.playingXI || []).map(String));
  const playingXIPlayers = players.filter((p) => xiSet.has(String(p.playerId)));
  const suggestedPlayingXIIds = autoSelectBestPlayingXI(
    players,
    auction.config?.maxPlayingXIOverseas || 4
  );

  return {
    ...squad,
    franchiseId: fran,
    players,
    roleDistribution: dist,
    averageRating: avgRating,
    validation,
    evaluation,
    playingXIPlayers,
    suggestedPlayingXIIds,
  };
}

function validateSquadState(auction, squad) {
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

  if (squad.squadSize > config.maxSquadSize) {
    errors.push(`Squad size (${squad.squadSize}) exceeds maximum (${config.maxSquadSize})`);
  }
  if (squad.overseasCount > config.maxOverseas) {
    errors.push(`Overseas count (${squad.overseasCount}) exceeds maximum (${config.maxOverseas})`);
  }
  if (squad.remainingPurse < 0) {
    errors.push(`Remaining purse is negative (${formatINR(squad.remainingPurse)})`);
  }

  const xiIds = (squad.playingXI || []).map(String);
  if (xiIds.length > 0) {
    const uniqueXi = new Set(xiIds);
    const squadIdSet = new Set(players.map((p) => String(p.playerId)));
    if (xiIds.length !== 11) errors.push(`Playing XI must contain 11 players (${xiIds.length})`);
    if (uniqueXi.size !== xiIds.length) errors.push('Playing XI contains duplicate players');
    if (xiIds.some((id) => !squadIdSet.has(id))) {
      errors.push('Playing XI contains players not in this squad');
    }
    const xiOs = players.filter((p) => uniqueXi.has(String(p.playerId)) && p.isOverseas).length;
    if (xiOs > config.maxPlayingXIOverseas) {
      errors.push(`Playing XI overseas (${xiOs}) exceeds max (${config.maxPlayingXIOverseas})`);
    }
  }

  if (squad.squadSize < config.minSquadSize) {
    warnings.push(`Needs ${config.minSquadSize - squad.squadSize} more player(s) for min (${config.minSquadSize})`);
  }
  if (dist.BATTER < roleReq.minBatters) warnings.push(`Needs at least ${roleReq.minBatters} batters`);
  if (dist.WICKETKEEPER < roleReq.minWicketkeepers) warnings.push(`Needs at least ${roleReq.minWicketkeepers} wicketkeeper`);
  if (dist.FAST_BOWLER + dist.SPIN_BOWLER < roleReq.minBowlers) {
    warnings.push(`Needs at least ${roleReq.minBowlers} specialist bowlers`);
  }
  if (dist.ALL_ROUNDER < roleReq.minAllRounders) warnings.push(`Needs at least ${roleReq.minAllRounders} all-rounder`);

  const status = errors.length > 0 ? 'INVALID' : warnings.length > 0 ? 'INCOMPLETE' : 'VALID';
  return { status, isValid: errors.length === 0, errors, warnings };
}

function autoSelectBestPlayingXI(players = [], maxOverseas = 4) {
  const sorted = [...players].sort((a, b) => (b.ratings?.overall || 0) - (a.ratings?.overall || 0));
  const picked = [];
  let osCount = 0;
  const wk = sorted.find((p) => p.role === 'WICKETKEEPER');
  if (wk) {
    picked.push(String(wk.playerId));
    if (wk.isOverseas) osCount += 1;
  }
  for (const p of sorted) {
    if (picked.length >= 11) break;
    const pid = String(p.playerId);
    if (picked.includes(pid)) continue;
    if (p.isOverseas && osCount >= maxOverseas) continue;
    picked.push(pid);
    if (p.isOverseas) osCount += 1;
  }
  return picked;
}

function evaluateSquad(auction, squad) {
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

  const top6BatAvg = averageTop(players.map((p) => p.ratings?.batting || 0), 6);
  const batCov = Math.min(1, players.filter((p) => p.role === 'BATTER' || p.role === 'WICKETKEEPER').length / 5);
  const battingScore = round1(top6BatAvg * (0.7 + 0.3 * batCov));

  const top5BowlAvg = averageTop(players.map((p) => p.ratings?.bowling || 0), 5);
  const hasPace = players.some((p) => p.role === 'FAST_BOWLER');
  const hasSpin = players.some((p) => p.role === 'SPIN_BOWLER');
  const bowlCov = Math.min(1, players.filter((p) => p.role === 'FAST_BOWLER' || p.role === 'SPIN_BOWLER').length / 5);
  const bowlingScore = round1(top5BowlAvg * (0.65 + 0.2 * bowlCov + 0.15 * ((hasPace ? 0.5 : 0) + (hasSpin ? 0.5 : 0))));

  const ars = players.filter((p) => p.role === 'ALL_ROUNDER');
  const arAvg = ars.length > 0 ? ars.reduce((s, p) => s + (p.ratings?.overall || 0), 0) / ars.length : 0;
  const allRounderScore = round1(arAvg * (0.55 + 0.45 * Math.min(1, ars.length / 3)));

  const keepers = players.filter((p) => p.role === 'WICKETKEEPER').map((p) => p.ratings?.overall || 0).sort((a, b) => b - a);
  const wicketkeepingScore = keepers.length === 0 ? 0 : round1(0.75 * keepers[0] + 0.25 * (keepers[1] ?? 0));

  const sortedOverall = players.map((p) => p.ratings?.overall || 0).sort((a, b) => b - a);
  const benchRatings = sortedOverall.slice(11);
  const benchAvg = benchRatings.length > 0 ? benchRatings.reduce((s, v) => s + v, 0) / benchRatings.length : 0;
  const benchScore = round1(benchAvg * Math.min(1, benchRatings.length / Math.max(1, minSquadSize - 11)));

  const spentCrores = Math.max(1, (squad.totalSpent || 0) / CRORE);
  const avgOverall = players.reduce((s, p) => s + (p.ratings?.overall || 0), 0) / players.length;
  const valueRatio = Math.min(1.15, (avgOverall / 85) * (5.5 / Math.max(2.5, spentCrores / players.length)));
  const rawBudgetScore = Math.min(100, valueRatio * 88 * (squad.remainingPurse >= 0 ? 1 : 0));
  const budgetEfficiencyScore =
    squad.validation?.status === 'INVALID' ? 0 : round1(rawBudgetScore * completionFactor);

  const rawWeighted =
    battingScore * SQUAD_RATING_WEIGHTS.batting +
    bowlingScore * SQUAD_RATING_WEIGHTS.bowling +
    allRounderScore * SQUAD_RATING_WEIGHTS.allRounders +
    wicketkeepingScore * SQUAD_RATING_WEIGHTS.wicketkeeping +
    benchScore * SQUAD_RATING_WEIGHTS.bench +
    budgetEfficiencyScore * SQUAD_RATING_WEIGHTS.budgetEfficiency;

  return {
    totalScore: round1(rawWeighted * (0.45 + 0.55 * completionFactor)),
    battingScore,
    bowlingScore,
    allRounderScore,
    wicketkeepingScore,
    benchScore,
    budgetEfficiencyScore,
    completionFactor: round1(completionFactor * 100),
    weights: SQUAD_RATING_WEIGHTS,
    isSimulationOnly: true,
  };
}

function deterministicHashFraction(seedStr) {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

function evaluatePlayerCeiling({ auction, lotPlayer, playerDoc, squad, upcomingByRole }) {
  const difficulty = DIFFICULTY_MODIFIERS[auction.difficulty] || DIFFICULTY_MODIFIERS.MEDIUM;
  const personality = PERSONALITY_PROFILES[squad.aiPersonality] || PERSONALITY_PROFILES.BALANCED;
  const overall = playerDoc?.ratings?.overall ?? 75;
  const role = lotPlayer.role;

  const normalizedSkill = Math.max(0, overall - 62);
  let valuation = Math.round((0.35 + Math.pow(normalizedSkill / 10, 1.65) * 1.15) * 10_000_000);
  valuation = Math.max(valuation, lotPlayer.basePrice);

  const currentRoleCount = (squad.players || []).filter((p) => p.role === role).length;
  const roleGap = Math.max(0, (ROLE_TARGETS[role] || 3) - currentRoleCount);
  const needFactor = roleGap > 0 ? Math.min(difficulty.needMultiplierMax, 1 + roleGap * 0.08) : 0.72;

  let scarcityFactor = 1.0;
  if (difficulty.useScarcity && roleGap > 0) {
    const remaining = upcomingByRole[role] ?? 5;
    if (remaining <= 2) scarcityFactor = personality.scarcityWeight ? 1.24 : 1.16;
    else if (remaining <= 4) scarcityFactor = 1.08;
  }

  let personalityFactor = personality.baseMultiplier;
  if (squad.aiPersonality === 'STAR_HUNTER') {
    personalityFactor *= overall >= 89 ? personality.starBonus : personality.nonStarPenalty;
  } else if (squad.aiPersonality === 'BUDGET_MANAGER') {
    if (lotPlayer.basePrice <= 10_000_000) personalityFactor *= personality.bargainBonus;
    if (auction.currentLot?.currentBid >= 80_000_000) personalityFactor *= personality.expensivePenalty;
  } else if (personality.preferredRoles?.includes(role)) {
    personalityFactor *= personality.roleBonus;
  } else if (squad.aiPersonality === 'OVERSEAS_SPECIALIST' && lotPlayer.isOverseas) {
    if (auction.config.maxOverseas - squad.overseasCount > 0) personalityFactor *= personality.overseasBonus;
  }

  const slotsLeft = Math.max(1, auction.config.maxSquadSize - squad.squadSize);
  const reserveNeeded = calculateRequiredPurseReserve({
    squadSize: squad.squadSize,
    minSquadSize: auction.config.minSquadSize,
    minSlotReservePrice: auction.config.minSlotReservePrice,
  });
  const spendableNow = Math.max(0, squad.remainingPurse - reserveNeeded);
  const maxSlotMultiplier =
    (auction.difficulty === 'HARD' && overall >= 90) || personality.preferredRoles?.includes(role) ? 3.4 : 2.6;
  const pacingCap = Math.min(spendableNow, Math.round((spendableNow / slotsLeft) * maxSlotMultiplier));

  const jitter =
    1 +
    (deterministicHashFraction(`${auction._id}:${lotPlayer._id}:${squad.franchiseCode}`) * 2 - 1) *
      difficulty.erraticJitterMax;

  const rawCeiling = Math.round(valuation * needFactor * scarcityFactor * personalityFactor * difficulty.scale * jitter);
  const ceiling = Math.min(pacingCap, Math.floor(rawCeiling / (5 * LAKH)) * (5 * LAKH));
  return Math.max(0, ceiling);
}

function buildSnapshot(seed, state) {
  const { auction, squads, auctionPlayers, bids } = state;
  const currentLotId = auction.currentLot?.auctionPlayerId;
  const onBlock = currentLotId
    ? auctionPlayers.find((ap) => String(ap._id) === String(currentLotId))
    : null;
  const onBlockPlayer = onBlock ? seed.playerById.get(String(onBlock.playerId)) : null;

  const upcomingDocs = auctionPlayers
    .filter((ap) => ap.status === 'UPCOMING')
    .sort(
      (a, b) =>
        a.setOrder - b.setOrder ||
        (a.listSrNo ?? 9999) - (b.listSrNo ?? 9999) ||
        (b.overallRating || 0) - (a.overallRating || 0) ||
        a.lotOrder - b.lotOrder
    )
    .slice(0, 8)
    .map((ap) => ({
      auctionPlayerId: ap._id,
      setName: ap.setName,
      basePrice: ap.basePrice,
      overallRating: ap.overallRating,
      player: seed.playerById.get(String(ap.playerId)) || null,
    }));

  const unsoldDocs = auctionPlayers
    .filter((ap) => ap.status === 'UNSOLD')
    .slice(-12)
    .reverse()
    .map((ap) => ({
      auctionPlayerId: ap._id,
      setName: ap.setName,
      basePrice: ap.basePrice,
      overallRating: ap.overallRating,
      player: seed.playerById.get(String(ap.playerId)) || null,
    }));

  const progressCounts = { UPCOMING: 0, ON_BLOCK: 0, SOLD: 0, UNSOLD: 0, RETAINED: 0 };
  const setsMap = new Map();
  for (const ap of auctionPlayers) {
    if (progressCounts[ap.status] !== undefined) progressCounts[ap.status] += 1;
    if (!setsMap.has(ap.setName)) {
      setsMap.set(ap.setName, {
        setName: ap.setName,
        setOrder: ap.setOrder,
        total: 0,
        sold: 0,
        unsold: 0,
        upcoming: 0,
      });
    }
    const entry = setsMap.get(ap.setName);
    entry.total += 1;
    if (ap.status === 'SOLD') entry.sold += 1;
    else if (ap.status === 'UNSOLD') entry.unsold += 1;
    else if (ap.status === 'UPCOMING' || ap.status === 'ON_BLOCK') entry.upcoming += 1;
  }

  const hydratedSquads = squads.map((sq) => ({
    ...sq,
    franchiseId: seed.franById.get(String(sq.franchiseId)) || seed.franByCode.get(sq.franchiseCode),
    vacancies: {
      toMinSquad: Math.max(0, (auction.config?.minSquadSize || 18) - sq.squadSize),
      toMaxSquad: Math.max(0, (auction.config?.maxSquadSize || 25) - sq.squadSize),
      overseasRemaining: Math.max(0, (auction.config?.maxOverseas || 8) - sq.overseasCount),
    },
  }));

  const nextBidAmount =
    onBlock && auction.status === 'IN_PROGRESS' && !auction.currentLot?.pendingRtm?.active
      ? getNextRequiredBid(auction, onBlock)
      : null;

  return {
    auction: {
      ...auction,
      userFranchiseId: auction.userFranchiseId?._id || auction.userFranchiseId || null,
    },
    season: seed.seasonById.get(String(auction.seasonId)) || null,
    currentPlayer: onBlock
      ? {
          auctionPlayerId: onBlock._id,
          basePrice: onBlock.basePrice,
          setName: onBlock.setName,
          status: onBlock.status,
          soldPrice: onBlock.soldPrice || 0,
          soldToFranchiseId: onBlock.soldToFranchiseId || null,
          rtmEligibleFranchiseId: onBlock.rtmEligibleFranchiseId || null,
          player: onBlockPlayer,
        }
      : null,
    nextBidAmount,
    squads: hydratedSquads,
    recentBids: bids.slice(0, 20),
    upcomingPlayers: upcomingDocs,
    unsoldPlayers: unsoldDocs,
    setsSummary: Array.from(setsMap.values()).sort((a, b) => a.setOrder - b.setOrder),
    progressCounts,
  };
}

function loadStateById(id) {
  const all = readAllStoredAuctions();
  const entry = all[String(id)];
  if (!entry) throw createApiError(404, 'AUCTION_NOT_FOUND', 'Auction session not found on this device');
  return { all, entry };
}

function saveState(all, id, entry) {
  entry.auction.updatedAt = new Date().toISOString();
  all[String(id)] = entry;
  writeAllStoredAuctions(all);
}

function advanceLotOrComplete(seed, entry) {
  const { auction, auctionPlayers } = entry;
  const nextUp = auctionPlayers
    .filter((ap) => ap.status === 'UPCOMING')
    .sort(
      (a, b) =>
        a.setOrder - b.setOrder ||
        (a.listSrNo ?? 9999) - (b.listSrNo ?? 9999) ||
        (b.overallRating || 0) - (a.overallRating || 0) ||
        a.lotOrder - b.lotOrder
    )[0];

  if (!nextUp) {
    auction.status = 'COMPLETED';
    auction.completedAt = new Date().toISOString();
    auction.currentLot = {
      auctionPlayerId: null,
      lotNumber: auction.currentLot?.lotNumber || 0,
      currentBid: 0,
      highestBidderFranchiseId: null,
      passedFranchiseIds: [],
      pendingRtm: { active: false },
      startedAt: null,
      expiresAt: null,
    };
    finalizeResultsObject(seed, entry);
    return;
  }

  nextUp.status = 'ON_BLOCK';
  const durationMs = (auction.config?.lotDurationSeconds || 25) * 1000;
  const now = new Date();
  auction.status = 'IN_PROGRESS';
  auction.currentSet = nextUp.setName;
  auction.currentLot = {
    auctionPlayerId: nextUp._id,
    lotNumber: (auction.currentLot?.lotNumber || 0) + 1,
    currentBid: nextUp.basePrice,
    highestBidderFranchiseId: null,
    passedFranchiseIds: [],
    pendingRtm: { active: false },
    startedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + durationMs).toISOString(),
  };
}

function finalizeSaleIntoSquad(seed, entry, lotPlayer, winningFranchiseId, salePrice, acquisitionType = 'AUCTION') {
  const sq = entry.squads.find((s) => String(s.franchiseId) === String(winningFranchiseId));
  if (!sq || sq.remainingPurse < salePrice) {
    throw createApiError(409, 'SQUAD_UPDATE_FAILED', 'Winning franchise lacks purse balance');
  }
  const pDoc = seed.playerById.get(String(lotPlayer.playerId));
  lotPlayer.status = 'SOLD';
  lotPlayer.soldToFranchiseId = winningFranchiseId;
  lotPlayer.soldPrice = salePrice;
  lotPlayer.acquisitionType = acquisitionType;

  sq.remainingPurse -= salePrice;
  sq.totalSpent += salePrice;
  sq.squadSize += 1;
  if (lotPlayer.isOverseas) sq.overseasCount += 1;
  sq.players.push({
    auctionPlayerId: lotPlayer._id,
    playerId: lotPlayer.playerId,
    name: pDoc?.name || 'Player',
    role: lotPlayer.role,
    isOverseas: lotPlayer.isOverseas,
    purchasePrice: salePrice,
    acquisitionType,
  });

  entry.auction.status = 'PLAYER_SOLD';
  entry.auction.currentLot.pendingRtm = { active: false };
}

function finalizeResultsObject(seed, entry) {
  const { auction, squads, auctionPlayers } = entry;
  const standings = squads
    .map((sq) => {
      const hydrated = hydrateSquadForClient(seed, auction, sq);
      return {
        franchiseId: hydrated.franchiseId?._id,
        franchiseCode: hydrated.franchiseCode,
        franchiseName: hydrated.franchiseId?.name || hydrated.franchiseCode,
        isUserControlled: hydrated.isUserControlled,
        squadSize: hydrated.squadSize,
        overseasCount: hydrated.overseasCount,
        totalSpent: hydrated.totalSpent,
        remainingPurse: hydrated.remainingPurse,
        battingScore: hydrated.evaluation.battingScore,
        bowlingScore: hydrated.evaluation.bowlingScore,
        allRounderScore: hydrated.evaluation.allRounderScore,
        wicketkeepingScore: hydrated.evaluation.wicketkeepingScore,
        benchScore: hydrated.evaluation.benchScore,
        budgetEfficiencyScore: hydrated.evaluation.budgetEfficiencyScore,
        totalScore: hydrated.evaluation.totalScore,
        validationStatus: hydrated.validation.status,
      };
    })
    .sort((a, b) => b.totalScore - a.totalScore || b.remainingPurse - a.remainingPurse)
    .map((row, idx) => ({ ...row, rank: idx + 1 }));

  const unsoldCount = auctionPlayers.filter((ap) => ap.status === 'UNSOLD').length;
  const soldCount = auctionPlayers.filter((ap) => ap.status === 'SOLD').length;
  entry.result = {
    auctionId: auction._id,
    standings,
    summary: {
      totalSoldPlayers: soldCount,
      totalUnsoldPlayers: unsoldCount,
      totalSpendAllTeams: squads.reduce((s, q) => s + q.totalSpent, 0),
    },
    generatedAt: new Date().toISOString(),
  };
}

export const browserAuctionEngine = {
  async getHealth() {
    await ensureSeed();
    return { success: true, data: { status: 'ok', mode: 'github-pages-browser' } };
  },

  async getFranchises() {
    const seed = await ensureSeed();
    return { success: true, data: seed.franchises };
  },

  async getFranchise(code) {
    const seed = await ensureSeed();
    const f = seed.franByCode.get(String(code).toUpperCase());
    if (!f) throw createApiError(404, 'FRANCHISE_NOT_FOUND', `Franchise '${code}' not found`);
    return { success: true, data: f };
  },

  async getSeasons() {
    const seed = await ensureSeed();
    return { success: true, data: seed.seasons };
  },

  async getPlayers(params = {}) {
    const seed = await ensureSeed();
    let list = seed.players.filter((p) => p.isActive !== false);

    if (params.season) {
      const sc = String(params.season).toUpperCase();
      list = list.filter((p) => (p.seasonAssociations || []).includes(sc));
    }
    if (params.role) {
      const r = String(params.role).toUpperCase();
      list = list.filter((p) => p.role === r);
    }
    if (params.isOverseas === 'true' || params.isOverseas === true) {
      list = list.filter((p) => Boolean(p.isOverseas));
    } else if (params.isOverseas === 'false' || params.isOverseas === false) {
      list = list.filter((p) => !p.isOverseas);
    }
    if (params.classification) {
      const cl = String(params.classification).toLowerCase();
      list = list.filter((p) => String(p.classification || '').toLowerCase() === cl);
    }
    if (params.basePriceLakhs) {
      const bp = Number(params.basePriceLakhs) * LAKH;
      list = list.filter((p) => p.basePrice === bp);
    }
    if (params.auctionSet) {
      const s = String(params.auctionSet).toUpperCase().trim();
      list = list.filter(
        (p) =>
          String(p.auctionSetCode || '').toUpperCase() === s ||
          String(p.auctionSet || '').toUpperCase() === s
      );
    }
    if (params.search && String(params.search).trim()) {
      const q = String(params.search).trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.country || '').toLowerCase().includes(q) ||
          (p.auctionSetCode || '').toLowerCase().includes(q) ||
          (p.previous2026Team || '').toLowerCase().includes(q) ||
          (p.currentFranchiseCode || '').toLowerCase().includes(q)
      );
    }

    const sortBy = params.sortBy || 'setOrder';
    list = [...list].sort((a, b) => {
      if (sortBy === 'rating' || sortBy === 'overall') {
        return (
          (b.ratings?.overall || 0) - (a.ratings?.overall || 0) ||
          (b.basePrice || 0) - (a.basePrice || 0) ||
          a.name.localeCompare(b.name)
        );
      }
      if (sortBy === 'priceDesc' || sortBy === 'basePrice') {
        return (
          (b.basePrice || 0) - (a.basePrice || 0) ||
          (b.ratings?.overall || 0) - (a.ratings?.overall || 0) ||
          a.name.localeCompare(b.name)
        );
      }
      if (sortBy === 'priceAsc') {
        return (
          (a.basePrice || 0) - (b.basePrice || 0) ||
          (a.auctionSetNo || 999) - (b.auctionSetNo || 999) ||
          (a.listSrNo || 9999) - (b.listSrNo || 9999) ||
          a.name.localeCompare(b.name)
        );
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      return (
        (a.auctionSetNo || a.auctionSetOrder || 999) - (b.auctionSetNo || b.auctionSetOrder || 999) ||
        (a.listSrNo || 9999) - (b.listSrNo || 9999) ||
        (b.ratings?.overall || 0) - (a.ratings?.overall || 0) ||
        a.name.localeCompare(b.name)
      );
    });

    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(params.limit) || 24));
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const items = list.slice((page - 1) * limit, page * limit);

    return {
      success: true,
      data: items,
      meta: { total, page, limit, totalPages },
    };
  },

  async getPoolSummary(seasonCode = 'IPL_2027_OFFICIAL') {
    const seed = await ensureSeed();
    const sc = String(seasonCode).toUpperCase();
    const season = seed.seasonByCode.get(sc);
    const eligible = seed.players.filter((p) => (p.seasonAssociations || []).includes(sc));
    const retainedExcludedCount =
      sc === 'IPL_2027_OFFICIAL'
        ? seed.players.filter((p) => (p.seasonAssociations || []).includes('IPL_2027_RETAINED')).length
        : 0;

    const byRole = { BATTER: 0, WICKETKEEPER: 0, ALL_ROUNDER: 0, FAST_BOWLER: 0, SPIN_BOWLER: 0 };
    const byNationality = { indian: 0, overseas: 0 };
    const byClassification = { capped: 0, uncapped: 0, associate: 0 };
    const bpMap = new Map();
    const setMap = new Map();

    for (const p of eligible) {
      if (byRole[p.role] !== undefined) byRole[p.role] += 1;
      if (p.isOverseas) byNationality.overseas += 1;
      else byNationality.indian += 1;

      const cls = String(p.classification || (p.isCapped ? 'capped' : 'uncapped')).toLowerCase();
      if (cls.includes('assoc')) byClassification.associate += 1;
      else if (cls.includes('uncapped')) byClassification.uncapped += 1;
      else byClassification.capped += 1;

      const lakhs = Math.round((p.basePrice || 0) / LAKH);
      bpMap.set(lakhs, (bpMap.get(lakhs) || 0) + 1);

      const sCode = p.auctionSet || p.defaultSet || 'GENERAL';
      if (!setMap.has(sCode)) {
        setMap.set(sCode, { setCode: sCode, order: p.auctionSetOrder || 999, count: 0 });
      }
      setMap.get(sCode).count += 1;
    }

    const byBasePrice = Array.from(bpMap.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([lakhs, count]) => ({ lakhs, amountINR: lakhs * LAKH, count }));
    const sets = Array.from(setMap.values()).sort((a, b) => a.order - b.order);

    return {
      success: true,
      data: {
        seasonCode: sc,
        seasonName: season?.name || sc,
        totalEligible: eligible.length,
        retainedExcludedCount,
        byRole,
        byNationality,
        byClassification,
        byBasePrice,
        sets,
      },
    };
  },

  async createAuction(body = {}) {
    const seed = await ensureSeed();
    const code = String(body.userFranchiseCode || '').trim().toUpperCase();
    const format = String(body.format || 'MEGA').toUpperCase();
    const difficulty = String(body.difficulty || 'MEDIUM').toUpperCase();
    const seasonCode = String(
      body.seasonCode || (format === 'MINI' ? 'IPL_2027_OFFICIAL' : 'CUSTOM_MEGA')
    ).toUpperCase();

    const userFranchise = seed.franByCode.get(code);
    const season = seed.seasonByCode.get(seasonCode) || seed.seasonByCode.get('IPL_2027_OFFICIAL');
    if (!userFranchise || !season) {
      throw createApiError(400, 'VALIDATION_ERROR', 'Invalid franchise or season selection');
    }

    const overrides = body.configOverrides || {};
    const rp = season.rulePreset || {};
    const config = {
      startingPurse: overrides.startingPurse ?? rp.startingPurse ?? 120 * CRORE,
      minSquadSize: overrides.minSquadSize ?? rp.minSquadSize ?? 18,
      maxSquadSize: overrides.maxSquadSize ?? rp.maxSquadSize ?? 25,
      maxOverseas: overrides.maxOverseas ?? rp.maxOverseas ?? 8,
      maxPlayingXIOverseas: overrides.maxPlayingXIOverseas ?? rp.maxPlayingXIOverseas ?? 4,
      lotDurationSeconds: overrides.lotDurationSeconds ?? 15,
      bidExtensionSeconds: overrides.bidExtensionSeconds ?? 8,
      resetCountdownOnBid: overrides.resetCountdownOnBid ?? true,
      minSlotReservePrice: overrides.minSlotReservePrice ?? DEFAULT_MIN_SLOT_RESERVE,
      rtmEnabled: overrides.rtmEnabled ?? (format === 'MEGA' ? Boolean(rp.rtmEnabled) : false),
      rtmAllowCounterRaise: overrides.rtmAllowCounterRaise ?? Boolean(rp.rtmAllowCounterRaise),
      maxRetentions: overrides.maxRetentions ?? rp.maxRetentions ?? 6,
      maxRtmCards: overrides.maxRtmCards ?? 2,
      retentionSlabs: rp.retentionSlabs || [18 * CRORE, 14 * CRORE, 11 * CRORE, 18 * CRORE, 14 * CRORE, 4 * CRORE],
      incrementSlabs:
        overrides.incrementSlabs ??
        (Array.isArray(rp.incrementSlabs) && rp.incrementSlabs.length > 0
          ? rp.incrementSlabs
          : DEFAULT_INCREMENT_SLABS),
    };

    const auctionId = `auc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();
    const deviceId = body.deviceId || getOrCreateDeviceId();

    const auction = {
      _id: auctionId,
      deviceId,
      seasonId: season._id,
      userFranchiseId: userFranchise._id,
      format,
      difficulty,
      status: 'READY',
      config,
      currentLot: {
        auctionPlayerId: null,
        lotNumber: 0,
        currentBid: 0,
        highestBidderFranchiseId: null,
        passedFranchiseIds: [],
        pendingRtm: { active: false },
      },
      currentSet: null,
      roundNumber: 1,
      createdAt: now,
      updatedAt: now,
    };

    const purseOverrides = season.franchisePurseOverrides || {};
    const ownershipMap = new Map();

    if (format === 'MINI' && Array.isArray(season.rosterPreset)) {
      for (const entry of season.rosterPreset) {
        const pDoc = seed.playerBySlug.get(entry.playerSlug);
        const fDoc = seed.franByCode.get(String(entry.franchiseCode).toUpperCase());
        if (pDoc && fDoc) {
          ownershipMap.set(String(pDoc._id), {
            franchiseId: String(fDoc._id),
            franchiseCode: fDoc.code,
            price: entry.purseDeduction ?? entry.retentionPrice ?? pDoc.basePrice,
          });
        }
      }
    }

    const squads = seed.franchises.map((f) => {
      const fCode = f.code;
      const ownedPlayers = [];
      let osCount = 0;
      let spent = 0;

      for (const [pId, owned] of ownershipMap.entries()) {
        if (owned.franchiseCode === fCode) {
          const pDoc = seed.playerById.get(pId);
          if (pDoc) {
            ownedPlayers.push({
              auctionPlayerId: `ap_${auctionId}_${pDoc.slug}`,
              playerId: pDoc._id,
              name: pDoc.name,
              role: pDoc.role,
              isOverseas: Boolean(pDoc.isOverseas),
              purchasePrice: owned.price,
              acquisitionType: 'RETAINED',
            });
            if (pDoc.isOverseas) osCount += 1;
            spent += owned.price;
          }
        }
      }

      const remaining =
        format === 'MINI' && typeof purseOverrides[fCode] === 'number'
          ? purseOverrides[fCode]
          : Math.max(0, config.startingPurse - spent);

      return {
        _id: `sq_${auctionId}_${fCode}`,
        auctionId,
        franchiseId: f._id,
        franchiseCode: fCode,
        isUserControlled: fCode === code,
        aiPersonality: f.defaultAiPersonality || 'BALANCED',
        startingPurse: remaining + spent,
        remainingPurse: remaining,
        totalSpent: spent,
        squadSize: ownedPlayers.length,
        overseasCount: osCount,
        rtmCardsTotal: config.rtmEnabled ? config.maxRtmCards : 0,
        rtmCardsUsed: 0,
        rtmCardsRemaining: config.rtmEnabled ? config.maxRtmCards : 0,
        playingXI: [],
        players: ownedPlayers,
      };
    });

    const poolPlayers =
      seasonCode === 'IPL_2027_OFFICIAL'
        ? seed.players.filter((p) => (p.seasonAssociations || []).includes('IPL_2027_OFFICIAL'))
        : seed.players.filter((p) => (p.seasonAssociations || []).includes(seasonCode) || seasonCode === 'CUSTOM_MEGA');

    const is2027 = seasonCode === 'IPL_2027_OFFICIAL';
    const auctionPlayers = poolPlayers
      .filter((p) => !ownershipMap.has(String(p._id)))
      .map((p, idx) => {
        const setName = is2027
          ? p.auctionSetCode || p.auctionSet || p.defaultSet || 'GENERAL'
          : p.auctionSet || p.defaultSet || 'GENERAL';
        const setOrder = is2027
          ? p.auctionSetNo ?? getSetOrder(setName, p.auctionSetOrder)
          : getSetOrder(setName, p.auctionSetOrder);
        return {
          _id: `ap_${auctionId}_${p.slug}`,
          auctionId,
          playerId: p._id,
          role: p.role,
          isOverseas: Boolean(p.isOverseas),
          basePrice: p.basePrice || 30 * LAKH,
          setName,
          setOrder,
          listSrNo: is2027 ? p.listSrNo ?? 9999 : 9999,
          lotOrder: idx + 1,
          status: 'UPCOMING',
          roundNumber: 1,
          soldToFranchiseId: null,
          soldPrice: 0,
          acquisitionType: null,
          rtmEligibleFranchiseId: null,
          overallRating: p.ratings?.overall || 75,
        };
      });

    const all = readAllStoredAuctions();
    const entry = { auction, squads, auctionPlayers, bids: [], result: null };
    saveState(all, auctionId, entry);
    recordDeviceAuction(auctionId);

    return { success: true, data: buildSnapshot(seed, entry) };
  },

  async getAuctions() {
    const seed = await ensureSeed();
    const deviceId = getOrCreateDeviceId();
    const all = readAllStoredAuctions();
    const list = Object.values(all)
      .filter((entry) => entry?.auction?.deviceId === deviceId)
      .sort(
        (a, b) =>
          new Date(b.auction.updatedAt || 0).getTime() -
          new Date(a.auction.updatedAt || 0).getTime()
      )
      .map((entry) => {
        const userSq = entry.squads.find((s) => s.isUserControlled) || entry.squads[0];
        const userStanding = entry.result?.standings?.find((st) => st.isUserControlled) || null;
        return {
          ...entry.auction,
          userFranchiseId: seed.franById.get(String(entry.auction.userFranchiseId)) || null,
          seasonId: seed.seasonById.get(String(entry.auction.seasonId)) || null,
          userSquadSummary: userSq
            ? {
                totalSpent: userSq.totalSpent,
                remainingPurse: userSq.remainingPurse,
                squadSize: userSq.squadSize,
                overseasCount: userSq.overseasCount,
              }
            : null,
          resultSummary: userStanding
            ? { totalScore: userStanding.totalScore, rank: userStanding.rank }
            : null,
        };
      });
    return { success: true, data: list, meta: { total: list.length } };
  },

  async clearDeviceHistory() {
    const deviceId = getOrCreateDeviceId();
    const all = readAllStoredAuctions();
    let cleared = 0;
    for (const [id, entry] of Object.entries(all)) {
      if (entry?.auction?.deviceId === deviceId) {
        delete all[id];
        cleared += 1;
      }
    }
    writeAllStoredAuctions(all);
    clearLocalDeviceAuctions();
    return { success: true, data: { cleared } };
  },

  async getAuction(id) {
    const seed = await ensureSeed();
    const { entry } = loadStateById(id);
    return { success: true, data: buildSnapshot(seed, entry) };
  },

  async configureRetentions(id) {
    return this.getAuction(id);
  },

  async releaseMiniPlayers(id) {
    return this.getAuction(id);
  },

  async startAuction(id) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    if (entry.auction.status === 'READY' || entry.auction.status === 'CREATED') {
      advanceLotOrComplete(seed, entry);
      saveState(all, id, entry);
    }
    return { success: true, data: buildSnapshot(seed, entry) };
  },

  async placeBid(id, amount) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    const { auction, squads, auctionPlayers, bids } = entry;

    if (auction.status !== 'IN_PROGRESS') {
      throw createApiError(409, 'AUCTION_NOT_IN_PROGRESS', 'Auction lot is not currently accepting bids');
    }
    if (auction.currentLot?.pendingRtm?.active) {
      throw createApiError(409, 'RTM_DECISION_PENDING', 'Right-to-Match decision is pending on the current player');
    }
    if (auction.currentLot?.expiresAt && Date.now() > new Date(auction.currentLot.expiresAt).getTime()) {
      throw createApiError(409, 'LOT_EXPIRED', 'Bidding countdown for this player has already expired');
    }

    const lotPlayer = auctionPlayers.find(
      (ap) => String(ap._id) === String(auction.currentLot?.auctionPlayerId)
    );
    const userSq = squads.find((s) => s.isUserControlled);
    if (!lotPlayer || !userSq) throw createApiError(404, 'LOT_NOT_FOUND', 'Active lot not found');

    if (String(auction.currentLot.highestBidderFranchiseId || '') === String(userSq.franchiseId)) {
      throw createApiError(409, 'ALREADY_HIGHEST_BIDDER', 'Your franchise already holds the highest bid');
    }
    if ((auction.currentLot.passedFranchiseIds || []).some((fid) => String(fid) === String(userSq.franchiseId))) {
      throw createApiError(409, 'FRANCHISE_PASSED', 'Your franchise has already passed on this player');
    }

    const reqBid = getNextRequiredBid(auction, lotPlayer);
    const bidAmount = Number(amount);
    if (!Number.isInteger(bidAmount) || bidAmount < reqBid) {
      throw createApiError(400, 'INVALID_BID_AMOUNT', `Bid (${formatINR(bidAmount)}) is below required ${formatINR(reqBid)}`);
    }
    if (bidAmount !== reqBid) {
      throw createApiError(400, 'INVALID_BID_STEP', `Bid must match the next increment step of ${formatINR(reqBid)}`);
    }

    const reserve = calculateRequiredPurseReserve({
      squadSize: userSq.squadSize,
      minSquadSize: auction.config.minSquadSize,
      minSlotReservePrice: auction.config.minSlotReservePrice,
    });
    if (userSq.remainingPurse < bidAmount) {
      throw createApiError(409, 'INSUFFICIENT_PURSE', `Insufficient purse: remaining ${formatINR(userSq.remainingPurse)}, bid ${formatINR(bidAmount)}`);
    }
    if (userSq.remainingPurse - bidAmount < reserve) {
      throw createApiError(409, 'PURSE_RESERVE_VIOLATION', `Must keep ${formatINR(reserve)} reserved to meet minimum squad size (${auction.config.minSquadSize})`);
    }
    if (userSq.squadSize >= auction.config.maxSquadSize) {
      throw createApiError(409, 'SQUAD_FULL', 'Squad has reached maximum size');
    }
    if (lotPlayer.isOverseas && userSq.overseasCount >= auction.config.maxOverseas) {
      throw createApiError(409, 'OVERSEAS_LIMIT_REACHED', 'Maximum overseas limit reached');
    }

    const isOpening = !auction.currentLot.highestBidderFranchiseId;
    auction.currentLot.currentBid = bidAmount;
    auction.currentLot.highestBidderFranchiseId = userSq.franchiseId;

    const nowMs = Date.now();
    const minExtendedMs = nowMs + (auction.config.bidExtensionSeconds || 8) * 1000;
    const resetMs = nowMs + (auction.config.lotDurationSeconds || 15) * 1000;
    const currentExpMs = auction.currentLot.expiresAt ? new Date(auction.currentLot.expiresAt).getTime() : 0;
    auction.currentLot.expiresAt = new Date(
      auction.config.resetCountdownOnBid !== false ? resetMs : Math.max(currentExpMs, minExtendedMs)
    ).toISOString();

    bids.unshift({
      _id: `bid_${Date.now()}_${bids.length}`,
      franchiseCode: userSq.franchiseCode,
      amount: bidAmount,
      bidType: isOpening ? 'OPENING' : 'INCREMENT',
      isHuman: true,
      createdAt: new Date().toISOString(),
    });
    if (bids.length > 30) bids.length = 30;

    saveState(all, id, entry);
    return { success: true, data: buildSnapshot(seed, entry) };
  },

  async passLot(id) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    if (entry.auction.status !== 'IN_PROGRESS') {
      throw createApiError(409, 'AUCTION_NOT_IN_PROGRESS', 'Can only pass while auction is in progress');
    }
    const userSq = entry.squads.find((s) => s.isUserControlled);
    if (userSq && entry.auction.currentLot) {
      const fId = String(userSq.franchiseId);
      if (String(entry.auction.currentLot.highestBidderFranchiseId || '') === fId) {
        throw createApiError(409, 'CANNOT_PASS_WHILE_WINNING', 'Highest bidder cannot pass on the active lot');
      }
      if (!entry.auction.currentLot.passedFranchiseIds.some((pid) => String(pid) === fId)) {
        entry.auction.currentLot.passedFranchiseIds.push(fId);
      }
      saveState(all, id, entry);
    }
    return { success: true, data: buildSnapshot(seed, entry) };
  },

  async tickAuction(id) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    const { auction, squads, auctionPlayers, bids } = entry;

    if (auction.status !== 'IN_PROGRESS') {
      return {
        success: true,
        data: {
          action: 'NO_OP',
          decisions: [],
          snapshot: buildSnapshot(seed, entry),
        },
      };
    }

    const expiresAtMs = auction.currentLot?.expiresAt ? new Date(auction.currentLot.expiresAt).getTime() : 0;
    if (expiresAtMs && Date.now() >= expiresAtMs) {
      const resolved = await this.resolveLot(id);
      return {
        success: true,
        data: {
          action: resolved.data.auction.status,
          decisions: [],
          snapshot: resolved.data,
        },
      };
    }

    const lotPlayer = auctionPlayers.find(
      (ap) => String(ap._id) === String(auction.currentLot?.auctionPlayerId)
    );
    if (!lotPlayer) {
      return {
        success: true,
        data: {
          action: 'NO_OP',
          decisions: [],
          snapshot: buildSnapshot(seed, entry),
        },
      };
    }

    const playerDoc = seed.playerById.get(String(lotPlayer.playerId));
    const reqBid = getNextRequiredBid(auction, lotPlayer);
    const upcomingByRole = {};
    for (const ap of auctionPlayers) {
      if (ap.status === 'UPCOMING') {
        upcomingByRole[ap.role] = (upcomingByRole[ap.role] || 0) + 1;
      }
    }

    const passedSet = new Set((auction.currentLot.passedFranchiseIds || []).map(String));
    const candidates = [];

    for (const sq of squads) {
      if (sq.isUserControlled) continue;
      if (String(auction.currentLot.highestBidderFranchiseId || '') === String(sq.franchiseId)) continue;
      if (passedSet.has(String(sq.franchiseId))) continue;
      if (sq.squadSize >= auction.config.maxSquadSize) continue;
      if (lotPlayer.isOverseas && sq.overseasCount >= auction.config.maxOverseas) continue;

      const reserveNeeded = calculateRequiredPurseReserve({
        squadSize: sq.squadSize,
        minSquadSize: auction.config.minSquadSize,
        minSlotReservePrice: auction.config.minSlotReservePrice,
      });
      if (sq.remainingPurse - reqBid < reserveNeeded) {
        passedSet.add(String(sq.franchiseId));
        continue;
      }

      const ceiling = evaluatePlayerCeiling({ auction, lotPlayer, playerDoc, squad: sq, upcomingByRole });
      if (ceiling >= reqBid) {
        candidates.push({ sq, ceiling });
      } else {
        passedSet.add(String(sq.franchiseId));
      }
    }

    auction.currentLot.passedFranchiseIds = Array.from(passedSet);

    if (candidates.length > 0) {
      candidates.sort((a, b) => b.ceiling - a.ceiling || b.sq.remainingPurse - a.sq.remainingPurse);
      const chosen = candidates[0].sq;
      auction.currentLot.currentBid = reqBid;
      auction.currentLot.highestBidderFranchiseId = chosen.franchiseId;
      const nowMs = Date.now();
      const minExtendedMs = nowMs + (auction.config.bidExtensionSeconds || 8) * 1000;
      const resetMs = nowMs + (auction.config.lotDurationSeconds || 15) * 1000;
      const currentExpMs = auction.currentLot.expiresAt ? new Date(auction.currentLot.expiresAt).getTime() : 0;
      auction.currentLot.expiresAt = new Date(
        auction.config.resetCountdownOnBid !== false ? resetMs : Math.max(currentExpMs, minExtendedMs)
      ).toISOString();
      bids.unshift({
        _id: `bid_${Date.now()}_${bids.length}`,
        franchiseCode: chosen.franchiseCode,
        amount: reqBid,
        bidType: 'AI_BID',
        isHuman: false,
        createdAt: new Date().toISOString(),
      });
      if (bids.length > 30) bids.length = 30;
    }

    saveState(all, id, entry);
    return {
      success: true,
      data: {
        action: candidates.length > 0 ? 'AI_BID_PLACED' : 'ALL_AI_PASSED',
        decisions: [],
        snapshot: buildSnapshot(seed, entry),
      },
    };
  },

  async resolveLot(id) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    const { auction, auctionPlayers } = entry;
    if (auction.status !== 'IN_PROGRESS') {
      return { success: true, data: buildSnapshot(seed, entry) };
    }
    const lotPlayer = auctionPlayers.find(
      (ap) => String(ap._id) === String(auction.currentLot?.auctionPlayerId)
    );
    if (!lotPlayer) return { success: true, data: buildSnapshot(seed, entry) };

    const winnerId = auction.currentLot?.highestBidderFranchiseId;
    if (winnerId) {
      finalizeSaleIntoSquad(seed, entry, lotPlayer, winnerId, auction.currentLot.currentBid, 'AUCTION');
    } else {
      lotPlayer.status = 'UNSOLD';
      auction.status = 'PLAYER_UNSOLD';
    }
    saveState(all, id, entry);
    return { success: true, data: buildSnapshot(seed, entry) };
  },

  async resolveRtm(id) {
    return this.resolveLot(id);
  },

  async nextPlayer(id) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    advanceLotOrComplete(seed, entry);
    saveState(all, id, entry);
    return { success: true, data: buildSnapshot(seed, entry) };
  },

  async startUnsoldRound(id) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    for (const ap of entry.auctionPlayers) {
      if (ap.status === 'UNSOLD') {
        ap.status = 'UPCOMING';
        ap.roundNumber += 1;
      }
    }
    entry.auction.roundNumber += 1;
    advanceLotOrComplete(seed, entry);
    saveState(all, id, entry);
    return { success: true, data: buildSnapshot(seed, entry) };
  },

  async pauseAuction(id) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    const expiresMs = entry.auction.currentLot?.expiresAt
      ? new Date(entry.auction.currentLot.expiresAt).getTime()
      : Date.now();
    entry.auction.remainingMsOnPause = Math.max(0, expiresMs - Date.now());
    entry.auction.status = 'PAUSED';
    saveState(all, id, entry);
    return { success: true, data: buildSnapshot(seed, entry) };
  },

  async resumeAuction(id) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    const remaining =
      entry.auction.remainingMsOnPause > 0
        ? entry.auction.remainingMsOnPause
        : (entry.auction.config?.lotDurationSeconds || 15) * 1000;
    if (entry.auction.currentLot) {
      entry.auction.currentLot.expiresAt = new Date(Date.now() + remaining).toISOString();
    }
    entry.auction.remainingMsOnPause = 0;
    entry.auction.status = 'IN_PROGRESS';
    saveState(all, id, entry);
    return { success: true, data: buildSnapshot(seed, entry) };
  },

  async completeAuction(id) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    entry.auction.status = 'COMPLETED';
    entry.auction.completedAt = new Date().toISOString();
    finalizeResultsObject(seed, entry);
    saveState(all, id, entry);
    return { success: true, data: buildSnapshot(seed, entry) };
  },

  async getAuctionSquads(id) {
    const seed = await ensureSeed();
    const { entry } = loadStateById(id);
    const hydrated = entry.squads.map((sq) => hydrateSquadForClient(seed, entry.auction, sq));
    return {
      success: true,
      data: { auction: entry.auction, squads: hydrated },
    };
  },

  async getAuctionSquad(id, franchiseIdOrCode) {
    const seed = await ensureSeed();
    const { entry } = loadStateById(id);
    const target = entry.squads.find(
      (s) =>
        String(s.franchiseId) === String(franchiseIdOrCode) ||
        String(s.franchiseCode).toUpperCase() === String(franchiseIdOrCode).toUpperCase()
    );
    if (!target) throw createApiError(404, 'SQUAD_NOT_FOUND', 'Franchise squad not found');
    return {
      success: true,
      data: { auction: entry.auction, squad: hydrateSquadForClient(seed, entry.auction, target) },
    };
  },

  async updatePlayingXI(id, franchiseIdOrCode, playerIds) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    const sq = entry.squads.find(
      (s) =>
        String(s.franchiseId) === String(franchiseIdOrCode) ||
        String(s.franchiseCode).toUpperCase() === String(franchiseIdOrCode).toUpperCase()
    );
    if (!sq) throw createApiError(404, 'SQUAD_NOT_FOUND', 'Franchise squad not found');

    const ids = (playerIds || []).map(String);
    if (ids.length !== 11 || new Set(ids).size !== 11) {
      throw createApiError(400, 'INVALID_PLAYING_XI', 'Playing XI must contain exactly 11 unique players');
    }
    const squadPlayerSet = new Set(sq.players.map((p) => String(p.playerId)));
    if (ids.some((pid) => !squadPlayerSet.has(pid))) {
      throw createApiError(400, 'PLAYER_NOT_IN_SQUAD', 'Selected players must belong to your squad');
    }
    const xiOs = sq.players.filter((p) => ids.includes(String(p.playerId)) && p.isOverseas).length;
    if (xiOs > (entry.auction.config?.maxPlayingXIOverseas || 4)) {
      throw createApiError(
        400,
        'OVERSEAS_XI_LIMIT',
        `Playing XI exceeds max ${entry.auction.config?.maxPlayingXIOverseas || 4} overseas players`
      );
    }

    sq.playingXI = ids;
    saveState(all, id, entry);
    return {
      success: true,
      data: { auction: entry.auction, squad: hydrateSquadForClient(seed, entry.auction, sq) },
    };
  },

  async getAuctionResults(id) {
    const seed = await ensureSeed();
    const { all, entry } = loadStateById(id);
    if (!entry.result || entry.auction.status !== 'COMPLETED') {
      finalizeResultsObject(seed, entry);
      saveState(all, id, entry);
    }
    const userSq = entry.squads.find((s) => s.isUserControlled) || entry.squads[0];
    const unsoldPlayers = entry.auctionPlayers
      .filter((ap) => ap.status === 'UNSOLD')
      .map((ap) => ({
        ...ap,
        playerId: seed.playerById.get(String(ap.playerId)) || null,
      }));
    return {
      success: true,
      data: {
        auction: entry.auction,
        result: entry.result,
        standings: entry.result.standings,
        userSquad: hydrateSquadForClient(seed, entry.auction, userSq),
        unsoldPlayers,
      },
    };
  },
};
