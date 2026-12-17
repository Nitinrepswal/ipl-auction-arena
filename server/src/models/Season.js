import mongoose from 'mongoose';

const integerRupeeValidator = {
  validator: Number.isInteger,
  message: 'Monetary values must be integers in INR rupees',
};

const ruleMetadataSchema = new mongoose.Schema(
  {
    ruleName: { type: String, required: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    applicableSeason: { type: String, required: true },
    source: { type: String, required: true },
    verificationStatus: {
      type: String,
      enum: ['VERIFIED', 'CONFIGURABLE_DEFAULT', 'UNVERIFIED'],
      required: true,
    },
    configurable: { type: Boolean, default: true },
  },
  { _id: false }
);

const preAssignedPlayerSchema = new mongoose.Schema(
  {
    playerSlug: { type: String, required: true, lowercase: true, trim: true },
    franchiseCode: { type: String, required: true, uppercase: true, trim: true },
    contractPrice: { type: Number, required: true, min: 0, validate: integerRupeeValidator },
    purseDeduction: { type: Number, required: true, min: 0, validate: integerRupeeValidator },
    acquisitionType: {
      type: String,
      enum: ['RETENTION', 'PRE_EXISTING'],
      default: 'RETENTION',
    },
    isUncappedSlab: { type: Boolean, default: false },
  },
  { _id: false }
);

const seasonSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    year: {
      type: Number,
      required: true,
    },
    defaultFormat: {
      type: String,
      enum: ['MEGA', 'MINI'],
      default: 'MEGA',
    },
    officialSourceUrl: {
      type: String,
      default: '',
    },
    rulePreset: {
      startingPurse: { type: Number, required: true, validate: integerRupeeValidator },
      totalSalaryCap: { type: Number, default: null },
      matchFeeINR: { type: Number, default: 0 },
      minSquadSize: { type: Number, required: true, min: 11, max: 25 },
      maxSquadSize: { type: Number, required: true, min: 15, max: 30 },
      maxOverseas: { type: Number, required: true, min: 4, max: 12 },
      maxPlayingXIOverseas: { type: Number, required: true, min: 1, max: 6 },
      maxRetentions: { type: Number, required: true, min: 0, max: 25 },
      maxCappedRetentions: { type: Number, default: 5 },
      maxUncappedRetentions: { type: Number, default: 2 },
      retentionSlabs: {
        type: [Number],
        default: [180_000_000, 140_000_000, 110_000_000, 180_000_000, 140_000_000],
      },
      uncappedRetentionPrice: { type: Number, default: 40_000_000 },
      rtmEnabled: { type: Boolean, default: true },
      rtmAllowCounterRaise: { type: Boolean, default: false },
      resetCountdownOnBid: { type: Boolean, default: true },
      basePriceSlabsINR: {
        type: [Number],
        default: [20_000_000, 15_000_000, 12_500_000, 10_000_000, 7_500_000, 5_000_000, 4_000_000, 3_000_000],
      },
      incrementSlabs: {
        type: [
          {
            upTo: { type: Number, default: null },
            increment: { type: Number, required: true },
          },
        ],
        default: undefined,
      },
    },
    rulesMetadata: {
      type: [ruleMetadataSchema],
      default: [],
    },
    rosterPreset: {
      type: [preAssignedPlayerSchema],
      default: [],
    },
    franchisePurseOverrides: {
      type: Map,
      of: Number,
      default: {},
    },
    isOfficialRuleNote: {
      type: String,
      required: true,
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

export const Season = mongoose.model('Season', seasonSchema);
