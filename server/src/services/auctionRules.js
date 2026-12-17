import { AppError } from '../utils/apiResponse.js';
import { CRORE, LAKH, formatINR } from '../utils/currency.js';

export const DEFAULT_INCREMENT_SLABS = [
  { upTo: 1 * CRORE, increment: 5 * LAKH },
  { upTo: 2 * CRORE, increment: 10 * LAKH },
  { upTo: 5 * CRORE, increment: 20 * LAKH },
  { upTo: 10 * CRORE, increment: 25 * LAKH },
  { upTo: null, increment: 50 * LAKH },
];

export const DEFAULT_MIN_SLOT_RESERVE = 20 * LAKH; // ₹20 Lakh per remaining mandatory slot

export const SET_ORDER_MAP = {
  MARQUEE: 1,
  BATTERS_1: 2,
  WICKETKEEPERS_1: 3,
  ALL_ROUNDERS_1: 4,
  FAST_BOWLERS_1: 5,
  SPIN_BOWLERS_1: 6,
  UNCAPPED: 7,
};

export function getSetOrder(setName) {
  return SET_ORDER_MAP[String(setName || '').toUpperCase()] || 50;
}

export function getIncrementForAmount(amount, slabs = DEFAULT_INCREMENT_SLABS) {
  for (const slab of slabs) {
    if (slab.upTo === null || slab.upTo === undefined || amount < slab.upTo) {
      return slab.increment;
    }
  }
  return slabs[slabs.length - 1]?.increment || 50 * LAKH;
}

export function getNextRequiredBid({ currentLot, lotPlayer, incrementSlabs = DEFAULT_INCREMENT_SLABS }) {
  if (!currentLot?.highestBidderFranchiseId) {
    return lotPlayer.basePrice;
  }
  const step = getIncrementForAmount(currentLot.currentBid, incrementSlabs);
  return currentLot.currentBid + step;
}

export function calculateRequiredPurseReserve({
  squadSize,
  minSquadSize,
  minSlotReservePrice = DEFAULT_MIN_SLOT_RESERVE,
}) {
  const newSize = squadSize + 1;
  if (newSize >= minSquadSize) return 0;
  const remainingMandatorySlots = minSquadSize - newSize;
  return remainingMandatorySlots * minSlotReservePrice;
}

export function validateBidEligibility({
  auction,
  lotPlayer,
  teamSquad,
  amount,
  now = new Date(),
}) {
  if (!auction || auction.status !== 'IN_PROGRESS') {
    throw new AppError(409, 'AUCTION_NOT_IN_PROGRESS', `Cannot bid while auction status is '${auction?.status || 'UNKNOWN'}'`);
  }

  if (!lotPlayer || lotPlayer.status !== 'ON_BLOCK') {
    throw new AppError(409, 'PLAYER_NOT_ON_BLOCK', 'Current player is not available for bidding');
  }

  if (auction.currentLot?.pendingRtm?.active) {
    throw new AppError(409, 'RTM_DECISION_PENDING', 'Right-to-Match decision is pending on the current player');
  }

  if (auction.currentLot?.expiresAt && now.getTime() > new Date(auction.currentLot.expiresAt).getTime()) {
    throw new AppError(409, 'LOT_EXPIRED', 'Bidding countdown for this player has already expired');
  }

  if (!Number.isInteger(amount) || amount <= 0) {
    throw new AppError(400, 'INVALID_BID_AMOUNT', 'Bid amount must be a positive integer in INR rupees');
  }

  const franchiseIdStr = String(teamSquad.franchiseId);

  if (
    auction.currentLot?.highestBidderFranchiseId &&
    String(auction.currentLot.highestBidderFranchiseId) === franchiseIdStr
  ) {
    throw new AppError(409, 'ALREADY_HIGHEST_BIDDER', 'Your franchise already holds the highest bid');
  }

  const hasPassed = (auction.currentLot?.passedFranchiseIds || []).some(
    (id) => String(id) === franchiseIdStr
  );
  if (hasPassed) {
    throw new AppError(409, 'FRANCHISE_PASSED', 'Your franchise has already passed on this player');
  }

  const requiredBid = getNextRequiredBid({
    currentLot: auction.currentLot,
    lotPlayer,
    incrementSlabs: auction.config.incrementSlabs,
  });

  if (amount < requiredBid) {
    throw new AppError(
      400,
      'BID_BELOW_INCREMENT',
      `Bid (${formatINR(amount)}) is below the required minimum bid of ${formatINR(requiredBid)}`,
      { requiredBid }
    );
  }

  if (amount !== requiredBid) {
    throw new AppError(
      400,
      'INVALID_BID_STEP',
      `Bid must match the next increment step of ${formatINR(requiredBid)}`,
      { requiredBid }
    );
  }

  if (teamSquad.squadSize >= auction.config.maxSquadSize) {
    throw new AppError(
      409,
      'SQUAD_FULL',
      `Squad already reached the maximum size of ${auction.config.maxSquadSize}`
    );
  }

  if (lotPlayer.isOverseas && teamSquad.overseasCount >= auction.config.maxOverseas) {
    throw new AppError(
      409,
      'OVERSEAS_LIMIT_REACHED',
      `Overseas limit (${auction.config.maxOverseas}) reached for this franchise`
    );
  }

  if (teamSquad.remainingPurse < amount) {
    throw new AppError(
      409,
      'INSUFFICIENT_PURSE',
      `Insufficient purse: remaining ${formatINR(teamSquad.remainingPurse)}, bid ${formatINR(amount)}`
    );
  }

  const requiredReserve = calculateRequiredPurseReserve({
    squadSize: teamSquad.squadSize,
    minSquadSize: auction.config.minSquadSize,
    minSlotReservePrice: auction.config.minSlotReservePrice,
  });

  if (teamSquad.remainingPurse - amount < requiredReserve) {
    throw new AppError(
      409,
      'PURSE_RESERVE_VIOLATION',
      `Must keep ${formatINR(requiredReserve)} reserved to meet minimum squad size (${auction.config.minSquadSize})`
    );
  }

  return { requiredBid, requiredReserve };
}
