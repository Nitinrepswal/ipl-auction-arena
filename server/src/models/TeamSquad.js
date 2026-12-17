import mongoose from 'mongoose';
import { AI_PERSONALITIES } from './Franchise.js';
import { ACQUISITION_TYPES } from './AuctionPlayer.js';

const integerRupeeValidator = {
  validator: Number.isInteger,
  message: 'Monetary values must be integers in INR rupees',
};

const squadPlayerEntrySchema = new mongoose.Schema(
  {
    auctionPlayerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AuctionPlayer',
      required: true,
    },
    playerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player',
      required: true,
    },
    name: { type: String, required: true },
    role: { type: String, required: true },
    isOverseas: { type: Boolean, required: true },
    purchasePrice: { type: Number, required: true, min: 0, validate: integerRupeeValidator },
    acquisitionType: {
      type: String,
      enum: ACQUISITION_TYPES,
      default: 'AUCTION',
    },
  },
  { _id: false }
);

const teamSquadSchema = new mongoose.Schema(
  {
    auctionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auction',
      required: true,
    },
    franchiseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Franchise',
      required: true,
    },
    franchiseCode: {
      type: String,
      required: true,
      uppercase: true,
    },
    isUserControlled: {
      type: Boolean,
      required: true,
    },
    aiPersonality: {
      type: String,
      enum: AI_PERSONALITIES,
      required: true,
    },
    startingPurse: {
      type: Number,
      required: true,
      min: 0,
      validate: integerRupeeValidator,
    },
    remainingPurse: {
      type: Number,
      required: true,
      min: 0,
      validate: integerRupeeValidator,
    },
    totalSpent: {
      type: Number,
      default: 0,
      min: 0,
      validate: integerRupeeValidator,
    },
    rtmCardsRemaining: {
      type: Number,
      default: 0,
      min: 0,
    },
    players: {
      type: [squadPlayerEntrySchema],
      default: [],
    },
    playingXI: {
      type: [mongoose.Schema.Types.ObjectId],
      default: [],
    },
    overseasCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    squadSize: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

teamSquadSchema.index({ auctionId: 1, franchiseId: 1 }, { unique: true });

export const TeamSquad = mongoose.model('TeamSquad', teamSquadSchema);
