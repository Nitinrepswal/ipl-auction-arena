import mongoose from 'mongoose';

const integerRupeeValidator = {
  validator: Number.isInteger,
  message: 'Monetary values must be integers in INR rupees',
};

const standingEntrySchema = new mongoose.Schema(
  {
    rank: { type: Number, required: true, min: 1 },
    franchiseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Franchise',
      required: true,
    },
    franchiseCode: { type: String, required: true, uppercase: true },
    franchiseName: { type: String, required: true },
    isUserControlled: { type: Boolean, required: true },
    totalScore: { type: Number, required: true, min: 0, max: 100 },
    battingScore: { type: Number, required: true, min: 0, max: 100 },
    bowlingScore: { type: Number, required: true, min: 0, max: 100 },
    allRounderScore: { type: Number, required: true, min: 0, max: 100 },
    wicketkeepingScore: { type: Number, required: true, min: 0, max: 100 },
    benchScore: { type: Number, required: true, min: 0, max: 100 },
    budgetEfficiencyScore: { type: Number, required: true, min: 0, max: 100 },
    totalSpent: { type: Number, required: true, min: 0, validate: integerRupeeValidator },
    remainingPurse: { type: Number, required: true, min: 0, validate: integerRupeeValidator },
    squadSize: { type: Number, required: true, min: 0 },
    overseasCount: { type: Number, required: true, min: 0 },
    averageRating: { type: Number, required: true, min: 0, max: 99 },
    roleDistribution: {
      BATTER: { type: Number, default: 0 },
      WICKETKEEPER: { type: Number, default: 0 },
      ALL_ROUNDER: { type: Number, default: 0 },
      FAST_BOWLER: { type: Number, default: 0 },
      SPIN_BOWLER: { type: Number, default: 0 },
    },
    validationStatus: {
      type: String,
      enum: ['VALID', 'INCOMPLETE', 'INVALID'],
      required: true,
    },
    isValidSquad: { type: Boolean, required: true },
  },
  { _id: false }
);

const auctionResultSchema = new mongoose.Schema(
  {
    auctionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auction',
      required: true,
      unique: true,
    },
    winnerFranchiseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Franchise',
      default: null,
    },
    standings: {
      type: [standingEntrySchema],
      default: [],
    },
    mostExpensivePlayer: {
      playerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Player', default: null },
      name: { type: String, default: null },
      franchiseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Franchise', default: null },
      franchiseCode: { type: String, default: null },
      price: { type: Number, default: 0, min: 0, validate: integerRupeeValidator },
    },
    totalPlayersSold: { type: Number, default: 0, min: 0 },
    totalPlayersUnsold: { type: Number, default: 0, min: 0 },
    totalMoneySpent: { type: Number, default: 0, min: 0, validate: integerRupeeValidator },
    simulationDisclaimer: {
      type: String,
      default:
        'All squad scores and rankings are simulation-generated game evaluations based on player ratings, balance, and budget efficiency — not real-world match outcome predictions.',
    },
  },
  {
    timestamps: true,
  }
);

export const AuctionResult = mongoose.model('AuctionResult', auctionResultSchema);
