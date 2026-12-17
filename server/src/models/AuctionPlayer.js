import mongoose from 'mongoose';

export const AUCTION_PLAYER_STATUSES = [
  'UPCOMING',
  'ON_BLOCK',
  'RETAINED',
  'SOLD',
  'UNSOLD',
];

export const ACQUISITION_TYPES = ['AUCTION', 'RETENTION', 'RTM', 'PRE_EXISTING'];

const integerRupeeValidator = {
  validator: Number.isInteger,
  message: 'Monetary values must be integers in INR rupees',
};

const auctionPlayerSchema = new mongoose.Schema(
  {
    auctionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auction',
      required: true,
    },
    playerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      required: true,
    },
    setOrder: {
      type: Number,
      required: true,
      default: 99,
    },
    listSrNo: {
      type: Number,
      default: 9999,
    },
    setName: {
      type: String,
      required: true,
      trim: true,
    },
    basePrice: {
      type: Number,
      required: true,
      min: 0,
      validate: integerRupeeValidator,
    },
    overallRating: {
      type: Number,
      required: true,
      min: 1,
      max: 99,
    },
    isOverseas: {
      type: Boolean,
      required: true,
    },
    role: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: AUCTION_PLAYER_STATUSES,
      default: 'UPCOMING',
      required: true,
    },
    soldToFranchiseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Franchise',
      default: null,
    },
    rtmEligibleFranchiseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Franchise',
      default: null,
    },
    soldPrice: {
      type: Number,
      default: 0,
      min: 0,
      validate: integerRupeeValidator,
    },
    acquisitionType: {
      type: String,
      enum: [...ACQUISITION_TYPES, null],
      default: null,
    },
    roundIntroduced: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  {
    timestamps: true,
  }
);

auctionPlayerSchema.index({ auctionId: 1, playerId: 1 }, { unique: true });
auctionPlayerSchema.index({ auctionId: 1, status: 1, setOrder: 1, listSrNo: 1, overallRating: -1 });

export const AuctionPlayer = mongoose.model('AuctionPlayer', auctionPlayerSchema);
