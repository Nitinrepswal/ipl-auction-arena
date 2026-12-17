import mongoose from 'mongoose';

export const AUCTION_FORMATS = ['MEGA', 'MINI'];
export const AUCTION_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'];
export const AUCTION_STATES = [
  'CREATED',
  'READY',
  'IN_PROGRESS',
  'PLAYER_SOLD',
  'PLAYER_UNSOLD',
  'PAUSED',
  'COMPLETED',
];

const integerRupeeValidator = {
  validator: Number.isInteger,
  message: 'Monetary values must be integers in INR rupees',
};

const incrementSlabSchema = new mongoose.Schema(
  {
    upTo: { type: Number, default: null }, // null means unbounded top slab
    increment: { type: Number, required: true, min: 1, validate: integerRupeeValidator },
  },
  { _id: false }
);

const auctionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    deviceId: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    seasonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Season',
      required: true,
    },
    userFranchiseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Franchise',
      required: true,
    },
    format: {
      type: String,
      enum: AUCTION_FORMATS,
      required: true,
    },
    difficulty: {
      type: String,
      enum: AUCTION_DIFFICULTIES,
      default: 'MEDIUM',
      required: true,
    },
    status: {
      type: String,
      enum: AUCTION_STATES,
      default: 'CREATED',
      required: true,
    },
    config: {
      startingPurse: { type: Number, required: true, min: 0, validate: integerRupeeValidator },
      minSquadSize: { type: Number, required: true, min: 1, max: 25 },
      maxSquadSize: { type: Number, required: true, min: 1, max: 30 },
      maxOverseas: { type: Number, required: true, min: 0, max: 12 },
      maxPlayingXIOverseas: { type: Number, required: true, min: 1, max: 6 },
      lotDurationSeconds: { type: Number, required: true, min: 5, max: 120, default: 25 },
      bidExtensionSeconds: { type: Number, required: true, min: 3, max: 60, default: 10 },
      minSlotReservePrice: { type: Number, required: true, min: 0, validate: integerRupeeValidator },
      rtmEnabled: { type: Boolean, default: true },
      rtmAllowCounterRaise: { type: Boolean, default: false },
      resetCountdownOnBid: { type: Boolean, default: true },
      maxRetentions: { type: Number, default: 6, min: 0, max: 25 },
      maxCappedRetentions: { type: Number, default: 5, min: 0, max: 25 },
      maxUncappedRetentions: { type: Number, default: 2, min: 0, max: 25 },
      maxRtmCards: { type: Number, default: 2, min: 0, max: 6 },
      retentionSlabs: {
        type: [Number],
        default: [180_000_000, 140_000_000, 110_000_000, 180_000_000, 140_000_000, 40_000_000],
      },
      uncappedRetentionPrice: { type: Number, default: 40_000_000, min: 0 },
      totalSalaryCap: { type: Number, default: null },
      roleRequirements: {
        minBatters: { type: Number, default: 3, min: 0 },
        minWicketkeepers: { type: Number, default: 1, min: 0 },
        minBowlers: { type: Number, default: 4, min: 0 },
        minAllRounders: { type: Number, default: 1, min: 0 },
      },
      incrementSlabs: { type: [incrementSlabSchema], required: true },
    },
    currentLot: {
      auctionPlayerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AuctionPlayer',
        default: null,
      },
      lotNumber: { type: Number, default: 0 },
      currentBid: { type: Number, default: 0, min: 0, validate: integerRupeeValidator },
      highestBidderFranchiseId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Franchise',
        default: null,
      },
      passedFranchiseIds: {
        type: [mongoose.Schema.Types.ObjectId],
        default: [],
      },
      pendingRtm: {
        active: { type: Boolean, default: false },
        stage: {
          type: String,
          enum: ['RTM_CLAIM', 'COUNTER_RAISE', 'FINAL_MATCH'],
          default: 'RTM_CLAIM',
        },
        eligibleFranchiseId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Franchise',
          default: null,
        },
        winningFranchiseId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Franchise',
          default: null,
        },
        matchAmount: { type: Number, default: 0, min: 0, validate: integerRupeeValidator },
      },
      startedAt: { type: Date, default: null },
      expiresAt: { type: Date, default: null },
    },
    currentSet: {
      type: String,
      default: null,
    },
    roundNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    pausedAt: { type: Date, default: null },
    remainingMsOnPause: { type: Number, default: 0 },
    completedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  }
);

auctionSchema.index({ userId: 1, status: 1, updatedAt: -1 });
auctionSchema.index({ deviceId: 1, status: 1, updatedAt: -1 });
auctionSchema.index({ status: 1, updatedAt: -1 });

export const Auction = mongoose.model('Auction', auctionSchema);
