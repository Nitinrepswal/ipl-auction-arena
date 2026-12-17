import mongoose from 'mongoose';

export const AI_PERSONALITIES = [
  'AGGRESSIVE',
  'CONSERVATIVE',
  'BALANCED',
  'STAR_HUNTER',
  'BUDGET_MANAGER',
  'BOWLING_SPECIALIST',
  'BATTING_SPECIALIST',
  'OVERSEAS_SPECIALIST',
  'STRATEGIC',
];

const franchiseSchema = new mongoose.Schema(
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
      unique: true,
      trim: true,
    },
    shortName: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    homeVenue: {
      type: String,
      trim: true,
      default: '',
    },
    primaryColor: {
      type: String,
      required: true,
      match: /^#[0-9A-Fa-f]{6}$/,
    },
    secondaryColor: {
      type: String,
      required: true,
      match: /^#[0-9A-Fa-f]{6}$/,
    },
    accentColor: {
      type: String,
      required: true,
      match: /^#[0-9A-Fa-f]{6}$/,
    },
    logoUrl: {
      type: String,
      default: '',
    },
    defaultAiPersonality: {
      type: String,
      enum: AI_PERSONALITIES,
      required: true,
    },
    aiProfileSummary: {
      type: String,
      default: '',
    },
    defaultMegaPurse: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'defaultMegaPurse must be an integer in INR rupees',
      },
    },
    championshipYears: {
      type: [Number],
      default: [],
    },
    displayOrder: {
      type: Number,
      default: 0,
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

franchiseSchema.index({ displayOrder: 1 });

export const Franchise = mongoose.model('Franchise', franchiseSchema);
