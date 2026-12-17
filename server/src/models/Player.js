import mongoose from 'mongoose';

export const PLAYER_ROLES = [
  'BATTER',
  'WICKETKEEPER',
  'ALL_ROUNDER',
  'FAST_BOWLER',
  'SPIN_BOWLER',
];

export const BATTING_STYLES = ['RIGHT_HANDED', 'LEFT_HANDED'];
export const VERIFICATION_STATUSES = ['VERIFIED', 'PARTIAL', 'PROVISIONAL', 'UNVERIFIED'];
export const BASE_PRICE_STATUSES = ['VERIFIED_SEASON', 'CONFIGURABLE_DEFAULT', 'UNVERIFIED'];
export const CONTRACT_STATUSES = ['RETAINED', 'CONTRACTED', 'RELEASED', 'AVAILABLE'];
export const CLASSIFICATIONS = ['Capped', 'Uncapped', 'Associate'];

const integerRupeeValidator = {
  validator: Number.isInteger,
  message: 'Monetary values must be stored as integer INR rupees',
};

const ratingField = {
  type: Number,
  required: true,
  min: 1,
  max: 99,
  validate: {
    validator: Number.isInteger,
    message: 'Simulation ratings must be integers between 1 and 99',
  },
};

const nullableStatBucket = {
  matches: { type: Number, default: null },
  innings: { type: Number, default: null },
  runs: { type: Number, default: null },
  average: { type: Number, default: null },
  strikeRate: { type: Number, default: null },
  highestScore: { type: String, default: null },
  fifties: { type: Number, default: null },
  hundreds: { type: Number, default: null },
  fours: { type: Number, default: null },
  sixes: { type: Number, default: null },
};

const nullableBowlingBucket = {
  matches: { type: Number, default: null },
  overs: { type: Number, default: null },
  wickets: { type: Number, default: null },
  average: { type: Number, default: null },
  economy: { type: Number, default: null },
  strikeRate: { type: Number, default: null },
  bestFigures: { type: String, default: null },
};

const playerSchema = new mongoose.Schema(
  {
    uniquePlayerId: {
      type: String,
      trim: true,
      default: null,
    },
    listSrNo: {
      type: Number,
      default: null,
    },
    auctionSetNo: {
      type: Number,
      default: null,
    },
    auctionSetCode: {
      type: String,
      default: null,
      trim: true,
      uppercase: true,
    },
    stateAssociation: {
      type: String,
      default: null,
      trim: true,
    },
    classification: {
      type: String,
      enum: CLASSIFICATIONS,
      default: 'Capped',
    },
    internationalCaps: {
      test: { type: Number, default: null },
      odi: { type: Number, default: null },
      t20: { type: Number, default: null },
      ipl: { type: Number, default: null },
      previousIpl2026: { type: Number, default: null },
    },
    previous2026Team: {
      type: String,
      uppercase: true,
      default: null,
    },
    sourceDocument: {
      type: String,
      default: null,
      trim: true,
    },
    sourceUrl: {
      type: String,
      default: null,
      trim: true,
    },
    lastVerifiedDate: {
      type: String,
      default: null,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    country: {
      type: String,
      required: true,
      trim: true,
    },
    nationality: {
      type: String,
      trim: true,
      default: '',
    },
    dateOfBirth: {
      type: String,
      default: null,
    },
    age: {
      type: Number,
      default: null,
      min: 15,
      max: 60,
    },
    role: {
      type: String,
      enum: PLAYER_ROLES,
      required: true,
    },
    isWicketkeeper: {
      type: Boolean,
      default: false,
    },
    battingStyle: {
      type: String,
      enum: BATTING_STYLES,
      required: true,
    },
    bowlingStyle: {
      type: String,
      required: true,
      default: 'NONE',
      trim: true,
    },
    iplDebutSeason: {
      type: Number,
      default: null,
    },
    isOverseas: {
      type: Boolean,
      required: true,
    },
    isCapped: {
      type: Boolean,
      default: true,
    },
    basePrice: {
      type: Number,
      required: true,
      min: 0,
      validate: integerRupeeValidator,
    },
    basePriceStatus: {
      type: String,
      enum: BASE_PRICE_STATUSES,
      default: 'CONFIGURABLE_DEFAULT',
      required: true,
    },
    // Game-generated simulation ratings (strictly separated from verified real-world stats)
    ratings: {
      batting: ratingField,
      bowling: ratingField,
      fielding: ratingField,
      overall: ratingField,
      experience: ratingField,
    },
    // Verified career / previous-season / recent-form statistics (null = Data unavailable)
    stats: {
      batting: {
        overall: { type: nullableStatBucket, default: () => ({}) },
        previousSeason: { type: nullableStatBucket, default: () => ({}) },
        recentForm: { type: nullableStatBucket, default: () => ({}) },
      },
      bowling: {
        overall: { type: nullableBowlingBucket, default: () => ({}) },
        previousSeason: { type: nullableBowlingBucket, default: () => ({}) },
        recentForm: { type: nullableBowlingBucket, default: () => ({}) },
      },
      fielding: {
        catches: { type: Number, default: null },
        stumpings: { type: Number, default: null },
        runOuts: { type: Number, default: null },
      },
      source: { type: String, default: 'Data unavailable (Cricsheet ETL pending)' },
      seasonContext: { type: String, default: 'Unavailable' },
      lastUpdated: { type: Date, default: null },
    },
    // Authentic verified portrait URL & license provenance
    imageUrl: {
      type: String,
      default: '',
    },
    imageSource: {
      type: String,
      default: 'UNAVAILABLE',
    },
    imageAttribution: {
      type: String,
      default: '',
    },
    // Contract & auction provenance
    currentFranchiseCode: {
      type: String,
      uppercase: true,
      default: null,
    },
    contractStatus: {
      type: String,
      enum: CONTRACT_STATUSES,
      default: 'AVAILABLE',
    },
    auctionRegistrationStatus: {
      type: String,
      enum: ['REGISTERED', 'RETAINED_EXCLUDED', 'UNAVAILABLE'],
      default: 'REGISTERED',
    },
    previousAuction: {
      season: { type: Number, default: null },
      franchiseCode: { type: String, default: null },
      basePrice: { type: Number, default: null },
      soldPrice: { type: Number, default: null },
      status: { type: String, default: null },
    },
    cricsheetId: {
      type: String,
      default: null,
      trim: true,
    },
    cricinfoId: {
      type: String,
      default: null,
      trim: true,
    },
    espncricinfoUrl: {
      type: String,
      default: null,
      trim: true,
    },
    wikipediaUrl: {
      type: String,
      default: null,
      trim: true,
    },
    previousFranchises: {
      type: [String],
      default: [],
    },
    auctionAvailable: {
      type: Boolean,
      default: true,
    },
    seasonAssociations: {
      type: [String],
      default: ['IPL_2025_OFFICIAL'],
    },
    auctionSet: {
      type: String,
      default: 'MARQUEE',
      trim: true,
    },
    verification: {
      status: {
        type: String,
        enum: VERIFICATION_STATUSES,
        default: 'VERIFIED',
        required: true,
      },
      dataSource: {
        type: String,
        required: true,
        trim: true,
      },
      notes: {
        type: String,
        default: '',
      },
      verifiedAt: {
        type: Date,
        default: Date.now,
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

playerSchema.index({ role: 1, isOverseas: 1, isActive: true });
playerSchema.index({ seasonAssociations: 1, auctionSetNo: 1, listSrNo: 1 });
playerSchema.index({ isActive: 1, isOverseas: 1, isCapped: 1, role: 1, basePrice: 1 });
playerSchema.index({ auctionSet: 1, 'ratings.overall': -1 });
playerSchema.index({ currentFranchiseCode: 1, contractStatus: 1 });
playerSchema.index({ name: 'text', country: 'text' });

export const Player = mongoose.model('Player', playerSchema);
