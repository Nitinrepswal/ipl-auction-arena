import mongoose from 'mongoose';

export const BID_TYPES = ['OPENING', 'INCREMENT', 'AI_BID', 'RTM_MATCH'];

const integerRupeeValidator = {
  validator: Number.isInteger,
  message: 'Bid amount must be an integer in INR rupees',
};

const bidSchema = new mongoose.Schema(
  {
    auctionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auction',
      required: true,
    },
    auctionPlayerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AuctionPlayer',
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
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: integerRupeeValidator,
    },
    bidType: {
      type: String,
      enum: BID_TYPES,
      required: true,
    },
    isHuman: {
      type: Boolean,
      required: true,
    },
    aiReasoning: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

bidSchema.index({ auctionId: 1, auctionPlayerId: 1, amount: -1 });
bidSchema.index({ auctionId: 1, createdAt: -1 });

export const Bid = mongoose.model('Bid', bidSchema);
