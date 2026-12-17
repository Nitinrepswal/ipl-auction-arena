import { createRequire } from 'module';
import { DEFAULT_MEGA_PURSE, croresToRupees, lakhsToRupees } from '../utils/currency.js';

const require = createRequire(import.meta.url);
const IPL_2027_RETAINED_ROSTERS = require('./ipl2027RetainedRosters.json');

const IPL_OFFICIAL_URL =
  'https://www.iplt20.com/news/article/ipl-governing-council-announces-tata-ipl-player-regulations-2025-27';
const IPL_2027_AUCTION_ARTICLE_URL =
  'https://www.iplt20.com/news/article/tata-ipl-2027-player-auction-list-announced';
const IPL_2027_RETAINED_PDF_URL =
  'https://www.iplt20.com/cms/files/jot2qw8s50z1/1YiPT45UgZ1olwgjsAjlG4/923c2a85f32a8e6b054a4b553ed98fe0/TATA_IPL_2027_-_Retained_Player_List.pdf';

const OFFICIAL_INCREMENT_SLABS = [
  { upTo: croresToRupees(1), increment: lakhsToRupees(5) },
  { upTo: croresToRupees(2), increment: lakhsToRupees(10) },
  { upTo: croresToRupees(5), increment: lakhsToRupees(20) },
  { upTo: null, increment: lakhsToRupees(25) },
];

const OFFICIAL_BASE_PRICES_INR = [
  croresToRupees(2),
  croresToRupees(1.5),
  croresToRupees(1.25),
  croresToRupees(1),
  lakhsToRupees(75),
  lakhsToRupees(50),
  lakhsToRupees(40),
  lakhsToRupees(30),
];

const OFFICIAL_2025_RETENTION_SLABS = [
  croresToRupees(18),
  croresToRupees(14),
  croresToRupees(11),
  croresToRupees(18),
  croresToRupees(14),
];

// Official Oct 31, 2024 IPL 2025 Pre-Auction Retention List (46 players across 10 franchises)
// Purse deductions follow BCCI IPL 2025–27 rules (higher of slab total or negotiated price for capped retentions; ₹4 Cr min for uncapped).
const IPL_2025_OFFICIAL_RETENTIONS = [
  // CSK (5 retained, ₹65 Cr deducted -> ₹55 Cr remaining)
  { franchiseCode: 'CSK', playerSlug: 'ravindra-jadeja', retentionPrice: croresToRupees(18), purseDeduction: croresToRupees(18), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'CSK', playerSlug: 'ruturaj-gaikwad', retentionPrice: croresToRupees(18), purseDeduction: croresToRupees(18), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'CSK', playerSlug: 'matheesha-pathirana', retentionPrice: croresToRupees(13), purseDeduction: croresToRupees(13), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'CSK', playerSlug: 'shivam-dube', retentionPrice: croresToRupees(12), purseDeduction: croresToRupees(12), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'CSK', playerSlug: 'ms-dhoni', retentionPrice: croresToRupees(4), purseDeduction: croresToRupees(4), isCappedAtRetention: false, contractStatus: 'RETAINED' },

  // DC (4 retained, ₹47 Cr total deducted via 3 capped slab rule ₹43 Cr + ₹4 Cr uncapped -> ₹73 Cr remaining)
  { franchiseCode: 'DC', playerSlug: 'axar-patel', retentionPrice: croresToRupees(16.5), purseDeduction: croresToRupees(18), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'DC', playerSlug: 'kuldeep-yadav', retentionPrice: croresToRupees(13.25), purseDeduction: croresToRupees(14), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'DC', playerSlug: 'tristan-stubbs', retentionPrice: croresToRupees(10), purseDeduction: croresToRupees(11), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'DC', playerSlug: 'abishek-porel', retentionPrice: croresToRupees(4), purseDeduction: croresToRupees(4), isCappedAtRetention: false, contractStatus: 'RETAINED' },

  // GT (5 retained, ₹51 Cr deducted -> ₹69 Cr remaining)
  { franchiseCode: 'GT', playerSlug: 'rashid-khan', retentionPrice: croresToRupees(18), purseDeduction: croresToRupees(18), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'GT', playerSlug: 'shubman-gill', retentionPrice: croresToRupees(16.5), purseDeduction: croresToRupees(16.5), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'GT', playerSlug: 'sai-sudharsan', retentionPrice: croresToRupees(8.5), purseDeduction: croresToRupees(8.5), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'GT', playerSlug: 'rahul-tewatia', retentionPrice: croresToRupees(4), purseDeduction: croresToRupees(4), isCappedAtRetention: false, contractStatus: 'RETAINED' },
  { franchiseCode: 'GT', playerSlug: 'shahrukh-khan', retentionPrice: croresToRupees(4), purseDeduction: croresToRupees(4), isCappedAtRetention: false, contractStatus: 'RETAINED' },

  // KKR (6 retained, ₹69 Cr total deducted via 4 capped slab ₹61 Cr + 2 uncapped ₹8 Cr -> ₹51 Cr remaining)
  { franchiseCode: 'KKR', playerSlug: 'rinku-singh', retentionPrice: croresToRupees(13), purseDeduction: croresToRupees(18), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'KKR', playerSlug: 'varun-chakaravarthy', retentionPrice: croresToRupees(12), purseDeduction: croresToRupees(14), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'KKR', playerSlug: 'sunil-narine', retentionPrice: croresToRupees(12), purseDeduction: croresToRupees(11), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'KKR', playerSlug: 'andre-russell', retentionPrice: croresToRupees(12), purseDeduction: croresToRupees(18), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'KKR', playerSlug: 'harshit-rana', retentionPrice: croresToRupees(4), purseDeduction: croresToRupees(4), isCappedAtRetention: false, contractStatus: 'RETAINED' },
  { franchiseCode: 'KKR', playerSlug: 'ramandeep-singh', retentionPrice: croresToRupees(4), purseDeduction: croresToRupees(4), isCappedAtRetention: false, contractStatus: 'RETAINED' },

  // LSG (5 retained, ₹51 Cr deducted -> ₹69 Cr remaining)
  { franchiseCode: 'LSG', playerSlug: 'nicholas-pooran', retentionPrice: croresToRupees(21), purseDeduction: croresToRupees(21), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'LSG', playerSlug: 'ravi-bishnoi', retentionPrice: croresToRupees(11), purseDeduction: croresToRupees(11), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'LSG', playerSlug: 'mayank-yadav', retentionPrice: croresToRupees(11), purseDeduction: croresToRupees(11), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'LSG', playerSlug: 'mohsin-khan', retentionPrice: croresToRupees(4), purseDeduction: croresToRupees(4), isCappedAtRetention: false, contractStatus: 'RETAINED' },
  { franchiseCode: 'LSG', playerSlug: 'ayush-badoni', retentionPrice: croresToRupees(4), purseDeduction: croresToRupees(4), isCappedAtRetention: false, contractStatus: 'RETAINED' },

  // MI (5 retained, ₹75 Cr deducted via 5 capped slab minimum -> ₹45 Cr remaining)
  { franchiseCode: 'MI', playerSlug: 'jasprit-bumrah', retentionPrice: croresToRupees(18), purseDeduction: croresToRupees(18), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'MI', playerSlug: 'suryakumar-yadav', retentionPrice: croresToRupees(16.35), purseDeduction: croresToRupees(14), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'MI', playerSlug: 'hardik-pandya', retentionPrice: croresToRupees(16.35), purseDeduction: croresToRupees(11), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'MI', playerSlug: 'rohit-sharma', retentionPrice: croresToRupees(16.3), purseDeduction: croresToRupees(18), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'MI', playerSlug: 'tilak-varma', retentionPrice: croresToRupees(8), purseDeduction: croresToRupees(14), isCappedAtRetention: true, contractStatus: 'RETAINED' },

  // PBKS (2 retained, ₹9.5 Cr deducted -> ₹110.5 Cr remaining)
  { franchiseCode: 'PBKS', playerSlug: 'shashank-singh', retentionPrice: croresToRupees(5.5), purseDeduction: croresToRupees(5.5), isCappedAtRetention: false, contractStatus: 'RETAINED' },
  { franchiseCode: 'PBKS', playerSlug: 'prabhsimran-singh', retentionPrice: croresToRupees(4), purseDeduction: croresToRupees(4), isCappedAtRetention: false, contractStatus: 'RETAINED' },

  // RR (6 retained, ₹79 Cr total deducted -> ₹41 Cr remaining)
  { franchiseCode: 'RR', playerSlug: 'sanju-samson', retentionPrice: croresToRupees(18), purseDeduction: croresToRupees(18), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'RR', playerSlug: 'yashasvi-jaiswal', retentionPrice: croresToRupees(18), purseDeduction: croresToRupees(18), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'RR', playerSlug: 'riyan-parag', retentionPrice: croresToRupees(14), purseDeduction: croresToRupees(14), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'RR', playerSlug: 'dhruv-jurel', retentionPrice: croresToRupees(14), purseDeduction: croresToRupees(14), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'RR', playerSlug: 'shimron-hetmyer', retentionPrice: croresToRupees(11), purseDeduction: croresToRupees(11), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'RR', playerSlug: 'sandeep-sharma', retentionPrice: croresToRupees(4), purseDeduction: croresToRupees(4), isCappedAtRetention: false, contractStatus: 'RETAINED' },

  // RCB (3 retained, ₹37 Cr deducted -> ₹83 Cr remaining)
  { franchiseCode: 'RCB', playerSlug: 'virat-kohli', retentionPrice: croresToRupees(21), purseDeduction: croresToRupees(21), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'RCB', playerSlug: 'rajat-patidar', retentionPrice: croresToRupees(11), purseDeduction: croresToRupees(11), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'RCB', playerSlug: 'yash-dayal', retentionPrice: croresToRupees(5), purseDeduction: croresToRupees(5), isCappedAtRetention: false, contractStatus: 'RETAINED' },

  // SRH (5 retained, ₹75 Cr deducted -> ₹45 Cr remaining)
  { franchiseCode: 'SRH', playerSlug: 'heinrich-klaasen', retentionPrice: croresToRupees(23), purseDeduction: croresToRupees(23), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'SRH', playerSlug: 'pat-cummins', retentionPrice: croresToRupees(18), purseDeduction: croresToRupees(18), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'SRH', playerSlug: 'abhishek-sharma', retentionPrice: croresToRupees(14), purseDeduction: croresToRupees(14), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'SRH', playerSlug: 'travis-head', retentionPrice: croresToRupees(14), purseDeduction: croresToRupees(14), isCappedAtRetention: true, contractStatus: 'RETAINED' },
  { franchiseCode: 'SRH', playerSlug: 'nitish-kumar-reddy', retentionPrice: croresToRupees(6), purseDeduction: croresToRupees(6), isCappedAtRetention: true, contractStatus: 'RETAINED' },
];

const IPL_2027_OFFICIAL_RETENTIONS = Object.values(IPL_2027_RETAINED_ROSTERS).flatMap((team) =>
  (team.players || []).map((rp) => ({
    franchiseCode: team.franchiseCode,
    playerSlug: rp.slug,
    retentionPrice: rp.salaryINR,
    purseDeduction: rp.salaryINR,
    acquisitionType: 'PRE_EXISTING',
    contractStatus: 'RETAINED',
  }))
);

const IPL_2027_PURSE_OVERRIDES = Object.fromEntries(
  Object.entries(IPL_2027_RETAINED_ROSTERS).map(([code, team]) => [code, team.remainingPurseINR])
);

export const SEASONS_SEED = [
  {
    code: 'IPL_2027_OFFICIAL',
    name: 'TATA IPL 2027 Official Season Auction',
    year: 2027,
    defaultFormat: 'MINI',
    officialSourceUrl: IPL_2027_AUCTION_ARTICLE_URL,
    rulePreset: {
      startingPurse: croresToRupees(130),
      totalSalaryCap: croresToRupees(157),
      matchFeeINR: lakhsToRupees(7.5),
      minSquadSize: 18,
      maxSquadSize: 25,
      maxOverseas: 8,
      maxPlayingXIOverseas: 4,
      maxRetentions: 25,
      maxCappedRetentions: 25,
      maxUncappedRetentions: 25,
      retentionSlabs: [],
      uncappedRetentionPrice: croresToRupees(4),
      rtmEnabled: false,
      rtmAllowCounterRaise: false,
      resetCountdownOnBid: true,
      basePriceSlabsINR: OFFICIAL_BASE_PRICES_INR,
      incrementSlabs: OFFICIAL_INCREMENT_SLABS,
    },
    rulesMetadata: [
      {
        ruleName: 'TATA IPL 2027 Official Retained Rosters & Purses',
        value: '184 retained players (55 overseas); ₹297.95 Cr combined purse for 66 open squad slots',
        applicableSeason: 'IPL 2027',
        source: IPL_2027_RETAINED_PDF_URL,
        verificationStatus: 'VERIFIED',
        configurable: false,
      },
      {
        ruleName: 'TATA IPL 2027 Final Auction List',
        value: '296 official entries from Updated 15.12.26 list (expanded from Dec 3 282-player release)',
        applicableSeason: 'IPL 2027',
        source: IPL_2027_AUCTION_ARTICLE_URL,
        verificationStatus: 'VERIFIED',
        configurable: false,
      },
      {
        ruleName: 'Squad Size & Overseas Caps',
        value: '18–25 squad players (Max 8 overseas in squad; Max 4 overseas in Playing XI); No RTM in season auction',
        applicableSeason: 'IPL 2027',
        source: IPL_OFFICIAL_URL,
        verificationStatus: 'VERIFIED',
        configurable: true,
      },
    ],
    rosterPreset: IPL_2027_OFFICIAL_RETENTIONS,
    franchisePurseOverrides: IPL_2027_PURSE_OVERRIDES,
    isOfficialRuleNote:
      'Authentic TATA IPL 2027 Season Auction: 184 verified retained players locked on their real teams, exact BCCI remaining purses totaling ₹297.95 Cr, and all official auction list players.',
    isActive: true,
  },
  {
    code: 'CUSTOM_MEGA',
    name: 'Custom Fantasy Mega Auction (Full All-Era Pool)',
    year: 2027,
    defaultFormat: 'MEGA',
    officialSourceUrl: IPL_OFFICIAL_URL,
    rulePreset: {
      startingPurse: DEFAULT_MEGA_PURSE,
      totalSalaryCap: croresToRupees(146),
      matchFeeINR: lakhsToRupees(7.5),
      minSquadSize: 18,
      maxSquadSize: 25,
      maxOverseas: 8,
      maxPlayingXIOverseas: 4,
      maxRetentions: 6,
      maxCappedRetentions: 5,
      maxUncappedRetentions: 2,
      retentionSlabs: OFFICIAL_2025_RETENTION_SLABS,
      uncappedRetentionPrice: croresToRupees(4),
      rtmEnabled: true,
      rtmAllowCounterRaise: true,
      resetCountdownOnBid: true,
      basePriceSlabsINR: OFFICIAL_BASE_PRICES_INR,
      incrementSlabs: OFFICIAL_INCREMENT_SLABS,
    },
    rulesMetadata: [
      {
        ruleName: 'Custom Fantasy Open-Pool Format',
        value: 'Includes official 2027 auction list + 2027 retained stars + 2025 historical IPL core (open fantasy draft)',
        applicableSeason: 'Custom Fantasy Mega',
        source: 'Configurable Simulation Mode',
        verificationStatus: 'CONFIGURABLE_DEFAULT',
        configurable: true,
      },
    ],
    rosterPreset: [],
    isOfficialRuleNote:
      'Custom Fantasy Mega Auction combining the full 2027 auction pool with star retained & historical IPL players for open-slate Mega drafts.',
    isActive: true,
  },
  {
    code: 'IPL_2025_OFFICIAL',
    name: 'TATA IPL 2025 Mega Auction (Official Rules)',
    year: 2025,
    defaultFormat: 'MEGA',
    officialSourceUrl: IPL_OFFICIAL_URL,
    rulePreset: {
      startingPurse: DEFAULT_MEGA_PURSE,
      totalSalaryCap: croresToRupees(146),
      matchFeeINR: lakhsToRupees(7.5),
      minSquadSize: 18,
      maxSquadSize: 25,
      maxOverseas: 8,
      maxPlayingXIOverseas: 4,
      maxRetentions: 6,
      maxCappedRetentions: 5,
      maxUncappedRetentions: 2,
      retentionSlabs: OFFICIAL_2025_RETENTION_SLABS,
      uncappedRetentionPrice: croresToRupees(4),
      rtmEnabled: true,
      rtmAllowCounterRaise: true,
      resetCountdownOnBid: true,
      basePriceSlabsINR: OFFICIAL_BASE_PRICES_INR,
      incrementSlabs: OFFICIAL_INCREMENT_SLABS,
    },
    rulesMetadata: [
      {
        ruleName: 'Auction Purse',
        value: '₹120 Crore',
        applicableSeason: 'IPL 2025',
        source: IPL_OFFICIAL_URL,
        verificationStatus: 'VERIFIED',
        configurable: true,
        notes: 'Official Mega Auction purse per franchise; separate from ₹146 Cr Total Salary Cap.',
      },
      {
        ruleName: 'Total Salary Cap & Match Fee',
        value: '₹146 Crore (includes ₹7.5 Lakh match fee + incremental pay)',
        applicableSeason: 'IPL 2025 (₹151 Cr in 2026, ₹157 Cr in 2027)',
        source: IPL_OFFICIAL_URL,
        verificationStatus: 'VERIFIED',
        configurable: false,
        notes: 'Auction spending uses the ₹120 Cr Auction Purse; Total Salary Cap tracks full season compensation.',
      },
      {
        ruleName: 'Squad Size & Overseas Limits',
        value: '18–25 players (Max 8 overseas in squad; Max 4 overseas in Playing XI)',
        applicableSeason: 'IPL 2025–27',
        source: IPL_OFFICIAL_URL,
        verificationStatus: 'VERIFIED',
        configurable: true,
      },
      {
        ruleName: 'Retentions & RTM Cards',
        value: 'Max 6 combined (max 5 capped, max 2 uncapped); RTM includes 1 counter-raise opportunity',
        applicableSeason: 'IPL 2025 Mega Auction',
        source: IPL_OFFICIAL_URL,
        verificationStatus: 'VERIFIED',
        configurable: true,
      },
      {
        ruleName: 'Bidding Increment Slabs',
        value: '₹5L (to ₹1Cr), ₹10L (₹1–2Cr), ₹20L (₹2–5Cr), ₹25L (>₹5Cr)',
        applicableSeason: 'IPL 2025',
        source: 'Standard IPL auctioneer increment slabs (further jumps above ₹5 Cr discretionary)',
        verificationStatus: 'VERIFIED',
        configurable: true,
      },
      {
        ruleName: 'Complete 2025 Auction Set Order Beyond Marquee',
        value: 'Configured structured set progression (Marquee -> Batsmen -> All-Rounders -> WK -> Pacers -> Spinners -> Uncapped)',
        applicableSeason: 'IPL 2025',
        source: 'Structured set simulation; partial subset of 574-player official pool loaded',
        verificationStatus: 'CONFIGURABLE_DEFAULT',
        configurable: true,
      },
    ],
    rosterPreset: IPL_2025_OFFICIAL_RETENTIONS,
    isOfficialRuleNote:
      'Loaded with verified TATA IPL 2025–27 Governing Council regulations and the 46 confirmed Oct 31, 2024 pre-auction retentions (excluded from auction pool).',
    isActive: true,
  },
  {
    code: 'IPL_2026_MINI_OFFICIAL',
    name: 'TATA IPL 2026 Mini Auction (Verified Core Rosters)',
    year: 2026,
    defaultFormat: 'MINI',
    officialSourceUrl: IPL_OFFICIAL_URL,
    rulePreset: {
      startingPurse: croresToRupees(125),
      totalSalaryCap: croresToRupees(151),
      matchFeeINR: lakhsToRupees(7.5),
      minSquadSize: 18,
      maxSquadSize: 25,
      maxOverseas: 8,
      maxPlayingXIOverseas: 4,
      maxRetentions: 25,
      maxCappedRetentions: 25,
      maxUncappedRetentions: 25,
      retentionSlabs: [],
      uncappedRetentionPrice: croresToRupees(4),
      rtmEnabled: false,
      rtmAllowCounterRaise: false,
      resetCountdownOnBid: true,
      basePriceSlabsINR: OFFICIAL_BASE_PRICES_INR,
      incrementSlabs: OFFICIAL_INCREMENT_SLABS,
    },
    rulesMetadata: [
      {
        ruleName: 'Mini Auction RTM Eligibility',
        value: 'Disabled (no RTM cards in IPL Mini Auctions)',
        applicableSeason: 'IPL 2026 Mini Auction',
        source: IPL_OFFICIAL_URL,
        verificationStatus: 'VERIFIED',
        configurable: true,
      },
      {
        ruleName: '2026 Total Salary Cap & Purse Increase',
        value: 'Total Salary Cap ₹151 Cr (+₹5 Cr over 2025); configurable auction purse baseline ₹125 Cr',
        applicableSeason: 'IPL 2026',
        source: IPL_OFFICIAL_URL,
        verificationStatus: 'VERIFIED',
        configurable: true,
      },
      {
        ruleName: 'Pre-Existing Contracted Squads',
        value: '46 core retained players pre-assigned to franchises; full post-2025 trade/release list partial',
        applicableSeason: 'IPL 2026',
        source: '2025 verified core retentions carried forward (partial full-squad dataset)',
        verificationStatus: 'CONFIGURABLE_DEFAULT',
        configurable: true,
      },
    ],
    rosterPreset: IPL_2025_OFFICIAL_RETENTIONS.map((item) => ({
      ...item,
      purseDeduction: item.retentionPrice, // Mini auction deducts actual contract salary, not Mega slab minimum
      contractStatus: 'CONTRACTED',
    })),
    isOfficialRuleNote:
      'Mini Auction preset with contracted players locked to their franchises, RTM disabled, actual contract deductions, and vacancy-based bidding.',
    isActive: true,
  },
  {
    code: 'IPL_2025_SIM',
    name: 'IPL Mega Auction (Open Pool Sandbox)',
    year: 2025,
    defaultFormat: 'MEGA',
    rulePreset: {
      startingPurse: DEFAULT_MEGA_PURSE,
      minSquadSize: 18,
      maxSquadSize: 25,
      maxOverseas: 8,
      maxPlayingXIOverseas: 4,
      maxRetentions: 6,
      rtmEnabled: true,
      rtmAllowCounterRaise: false,
      resetCountdownOnBid: true,
      basePriceSlabsINR: OFFICIAL_BASE_PRICES_INR,
    },
    rulesMetadata: [
      {
        ruleName: 'Sandbox Open-Pool Mode',
        value: 'All 64 players start in the auction pool unless custom retentions are chosen',
        applicableSeason: 'Simulation Sandbox',
        source: 'Configurable Simulation Mode',
        verificationStatus: 'CONFIGURABLE_DEFAULT',
        configurable: true,
      },
    ],
    rosterPreset: [],
    isOfficialRuleNote:
      'Configurable simulation sandbox starting with an open pool (no forced pre-retentions) for testing custom builds.',
    isActive: true,
  },
  {
    code: 'IPL_MINI_SIM',
    name: 'IPL Mini Auction (Configurable Sandbox)',
    year: 2026,
    defaultFormat: 'MINI',
    rulePreset: {
      startingPurse: croresToRupees(120),
      minSquadSize: 18,
      maxSquadSize: 25,
      maxOverseas: 8,
      maxPlayingXIOverseas: 4,
      maxRetentions: 15,
      rtmEnabled: false,
      rtmAllowCounterRaise: false,
      resetCountdownOnBid: true,
      basePriceSlabsINR: OFFICIAL_BASE_PRICES_INR,
    },
    rulesMetadata: [
      {
        ruleName: 'Sandbox Mini Auction Mode',
        value: 'Uses configurable simulation retentions and releases',
        applicableSeason: 'Simulation Sandbox',
        source: 'Configurable Simulation Mode',
        verificationStatus: 'CONFIGURABLE_DEFAULT',
        configurable: true,
      },
    ],
    rosterPreset: [],
    isOfficialRuleNote:
      'Configurable Mini Auction simulation preset with optional retentions, player releases, and vacancy-based bidding.',
    isActive: true,
  },
];
