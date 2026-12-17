# IPL Auction Arena — Database Schema Documentation

All collections reside in MongoDB via Mongoose. Monetary values are stored exclusively as **integer INR Rupees** (`Number` validated with `Number.isInteger` and `min: 0`).
- `1 Lakh = 100,000`
- `1 Crore = 10,000,000`
- Default Mega Auction Purse (`₹120 Crore`) = `1,200,000,000`

---

## 1. `User`
Stores registered players and administrators.
- `_id`: ObjectId
- `username`: String (required, unique, trim, 3–30 chars)
- `email`: String (required, unique, lowercase)
- `passwordHash`: String (required, bcrypt hash, `select: false`)
- `role`: Enum `['USER', 'ADMIN']` (default `'USER'`)
- `favoriteFranchiseCode`: String (optional)
- `timestamps`: `createdAt`, `updatedAt`
- **Indexes**: `{ email: 1 }` (unique), `{ username: 1 }` (unique)

## 2. `Franchise`
Master reference records for the 10 IPL franchises.
- `_id`: ObjectId
- `code`: String (required, unique, uppercase: `CSK`, `MI`, `RCB`, `KKR`, `RR`, `SRH`, `DC`, `PBKS`, `GT`, `LSG`)
- `name`: String (required, unique)
- `shortName`: String (required)
- `city`: String (required)
- `primaryColor`: String (hex, required)
- `secondaryColor`: String (hex, required)
- `accentColor`: String (hex, required)
- `logoUrl`: String (local permitted SVG crest path or licensed asset URL)
- `defaultAiPersonality`: Enum `['AGGRESSIVE', 'CONSERVATIVE', 'BALANCED', 'STAR_HUNTER', 'BUDGET_MANAGER', 'BOWLING_SPECIALIST', 'BATTING_SPECIALIST', 'OVERSEAS_SPECIALIST', 'STRATEGIC']`
- `defaultMegaPurse`: Number (integer INR, default `1200000000`)
- `championshipYears`: `[Number]` (factual historical IPL titles)
- `isActive`: Boolean (default `true`)
- `timestamps`
- **Indexes**: `{ code: 1 }` (unique)

## 3. `Season`
Represents an auction season template (e.g., IPL 2025 Mega Auction Simulation, IPL 2026 Mini Auction Simulation).
- `_id`: ObjectId
- `code`: String (required, unique, e.g. `'IPL_2025_SIM'`)
- `name`: String (required)
- `year`: Number (required)
- `defaultFormat`: Enum `['MEGA', 'MINI']`
- `officialSourceUrl`: String (e.g., official `iplt20.com` regulations link)
- `rulePreset`:
  - `startingPurse`, `totalSalaryCap`, `matchFeeINR`: Number (integer INR)
  - `minSquadSize`, `maxSquadSize`, `maxOverseas`, `maxPlayingXIOverseas`: Number
  - `maxRetentions`, `maxCappedRetentions`, `maxUncappedRetentions`: Number
  - `retentionSlabs`, `uncappedRetentionPrice`, `basePriceSlabsINR`: Number / `[Number]` (integer INR)
  - `incrementSlabs`: `[{ upTo, increment }]`
  - `rtmEnabled`, `rtmAllowCounterRaise`, `resetCountdownOnBid`: Boolean
- `rulesMetadata`: `[{ ruleName, value, applicableSeason, source, verificationStatus, configurable, notes }]`
- `rosterPreset`: `[{ franchiseCode, playerSlug, retentionPrice, purseDeduction, isCappedAtRetention, contractStatus }]`
- `isOfficialRuleNote`: String (distinguishes verified rules from configurable defaults)
- `isActive`: Boolean
- `timestamps`

## 4. `Player`
Master cricketer repository separating verified factual metadata from simulated ratings.
- `_id`: ObjectId
- `slug`: String (required, unique, e.g. `'virat-kohli'`)
- `name`: String (required, trim)
- `country`: String (required)
- `birthYear`: Number (optional, only when verified)
- `age`: Number (optional, only when verified for dataset snapshot)
- `role`: Enum `['BATTER', 'WICKETKEEPER', 'ALL_ROUNDER', 'FAST_BOWLER', 'SPIN_BOWLER']` (required)
- `battingStyle`: Enum `['RIGHT_HANDED', 'LEFT_HANDED']` (required)
- `bowlingStyle`: String (e.g. `'RIGHT_ARM_FAST'`, `'LEFT_ARM_ORTHODOX'`, `'NONE'`)
- `isOverseas`: Boolean (required — `true` if `country !== 'India'`)
- `isCapped`: Boolean (default `true`)
- `basePrice`: Number (integer INR, configurable simulation default if unverified)
- `basePriceStatus`: Enum `['VERIFIED_SEASON', 'CONFIGURABLE_DEFAULT']` (required)
- `ratings`: (explicitly marked as game-generated simulation ratings, 1–99)
  - `batting`: Number (1–99)
  - `bowling`: Number (1–99)
  - `fielding`: Number (1–99)
  - `overall`: Number (1–99)
  - `experience`: Number (1–99)
- `imageUrl`: String (openly licensed Wikimedia Commons thumbnail URL or empty)
- `imageSource`: String (e.g., `'CC BY 3.0'`, `'GODL-India'`, `'Public domain'`, or `'UNAVAILABLE'`)
- `imageAttribution`: String (copyright attribution & photographer/source)
- `uniquePlayerId`, `nationality`, `dateOfBirth`, `isWicketkeeper`, `iplDebutSeason`
- `stats`: `{ batting: { overall, previousSeason, recentForm }, bowling: { overall, previousSeason, recentForm }, fielding, source, seasonContext, lastUpdated }` (all metrics default to `null` until verified ETL populates them)
- `currentFranchiseCode`, `contractStatus` (`['RETAINED', 'CONTRACTED', 'RELEASED', 'AVAILABLE']`), `auctionRegistrationStatus`, `previousAuction`
- `auctionAvailable`: Boolean (default `true`)
- `seasonAssociations`: `[String]` (e.g. `['IPL_2025_SIM']`)
- `auctionSet`: String (e.g. `'MARQUEE'`, `'BATTERS_1'`, `'ALL_ROUNDERS_1'`, `'WICKETKEEPERS_1'`, `'FAST_BOWLERS_1'`, `'SPIN_BOWLERS_1'`, `'UNCAPPED'`)
- `verification`:
  - `status`: Enum `['VERIFIED', 'PARTIAL', 'PROVISIONAL']`
  - `dataSource`: String (required, e.g., `'Official IPL Squad & Public Records (2024-2025)'`)
  - `notes`: String
  - `verifiedAt`: Date
- `isActive`: Boolean (default `true`)
- `timestamps`
- **Indexes**: `{ slug: 1 }` (unique), `{ role: 1, isOverseas: 1, isActive: 1 }`, `{ name: 'text', country: 'text' }`

## 5. `Auction`
Core simulation session and server-controlled state machine document.
- `_id`: ObjectId
- `userId`: ObjectId (ref `User`, optional for anonymous/guest Phase 1–6 sessions before auth enforcement)
- `seasonId`: ObjectId (ref `Season`, required)
- `userFranchiseId`: ObjectId (ref `Franchise`, required)
- `format`: Enum `['MEGA', 'MINI']` (required)
- `difficulty`: Enum `['EASY', 'MEDIUM', 'HARD']` (required)
- `status`: Enum `['CREATED', 'READY', 'IN_PROGRESS', 'PLAYER_SOLD', 'PLAYER_UNSOLD', 'PAUSED', 'COMPLETED']` (required)
- `config`:
  - `startingPurse`: Number (integer INR)
  - `minSquadSize`: Number
  - `maxSquadSize`: Number
  - `maxOverseas`: Number
  - `maxPlayingXIOverseas`: Number
  - `lotDurationSeconds`: Number
  - `bidExtensionSeconds`: Number
  - `rtmEnabled`: Boolean
  - `rtmAllowCounterRaise`: Boolean
  - `resetCountdownOnBid`: Boolean
  - `totalSalaryCap`: Number
  - `maxCappedRetentions`, `maxUncappedRetentions`, `uncappedRetentionPrice`: Number
  - `incrementSlabs`: `[{ upTo: Number, increment: Number }]`
- `currentLot`:
  - `auctionPlayerId`: ObjectId (ref `AuctionPlayer`)
  - `lotNumber`: Number
  - `currentBid`: Number (integer INR)
  - `highestBidderFranchiseId`: ObjectId (ref `Franchise`)
  - `passedFranchiseIds`: `[ObjectId]`
  - `pendingRtm`: `{ active, eligibleFranchiseId, winningFranchiseId, matchAmount, stage ('RTM_CLAIM' | 'COUNTER_RAISE' | 'FINAL_MATCH') }`
  - `startedAt`: Date
  - `expiresAt`: Date
- `currentSet`: String
- `roundNumber`: Number (1 = primary sets, 2 = unsold/accelerated)
- `pausedAt`: Date
- `completedAt`: Date
- `timestamps`
- **Indexes**: `{ userId: 1, status: 1, updatedAt: -1 }`

## 6. `AuctionPlayer`
Per-auction snapshot of a `Player` (preserves auction independence from master edits).
- `_id`: ObjectId
- `auctionId`: ObjectId (ref `Auction`, required)
- `playerId`: ObjectId (ref `Player`, required)
- `setOrder`: Number (required)
- `setName`: String (required)
- `basePrice`: Number (integer INR, required)
- `status`: Enum `['UPCOMING', 'ON_BLOCK', 'RETAINED', 'SOLD', 'UNSOLD']` (required)
- `soldToFranchiseId`: ObjectId (ref `Franchise`)
- `soldPrice`: Number (integer INR)
- `acquisitionType`: Enum `['AUCTION', 'RETENTION', 'RTM', 'PRE_EXISTING']`
- `roundIntroduced`: Number (default `1`)
- `timestamps`
- **Indexes**: `{ auctionId: 1, playerId: 1 }` (unique), `{ auctionId: 1, status: 1, setOrder: 1 }`

## 7. `TeamSquad`
Tracks each of the 10 franchises inside a specific `Auction`.
- `_id`: ObjectId
- `auctionId`: ObjectId (ref `Auction`, required)
- `franchiseId`: ObjectId (ref `Franchise`, required)
- `isUserControlled`: Boolean (required)
- `aiPersonality`: String
- `startingPurse`: Number (integer INR)
- `remainingPurse`: Number (integer INR)
- `totalSpent`: Number (integer INR, default `0`)
- `rtmCardsRemaining`: Number (default `0`)
- `players`: `[{ auctionPlayerId, playerId, purchasePrice, acquisitionType, isOverseas, role }]`
- `playingXI`: `[ObjectId]` (refs `Player`, max 11, max 4 overseas)
- `overseasCount`: Number (default `0`)
- `squadSize`: Number (default `0`)
- `timestamps`
- **Indexes**: `{ auctionId: 1, franchiseId: 1 }` (unique)

## 8. `Bid`
Immutable audit trail of every bid and AI decision note in an auction.
- `_id`: ObjectId
- `auctionId`: ObjectId (ref `Auction`, required)
- `auctionPlayerId`: ObjectId (ref `AuctionPlayer`, required)
- `franchiseId`: ObjectId (ref `Franchise`, required)
- `amount`: Number (integer INR, required)
- `bidType`: Enum `['OPENING', 'INCREMENT', 'AI_BID', 'RTM_MATCH']`
- `isHuman`: Boolean (required)
- `aiReasoning`: String (optional debug log for AI bids)
- `createdAt`: Date
- **Indexes**: `{ auctionId: 1, auctionPlayerId: 1, amount: -1 }`, `{ auctionId: 1, createdAt: -1 }`

## 9. `AuctionResult`
Persisted end-of-auction evaluation and deterministic 10-franchise leaderboard.
- `_id`: ObjectId
- `auctionId`: ObjectId (ref `Auction`, required, unique)
- `winnerFranchiseId`: ObjectId (ref `Franchise`)
- `standings`: `[{ rank, franchiseId, franchiseCode, franchiseName, isUserControlled, totalScore, battingScore, bowlingScore, allRounderScore, wicketkeepingScore, benchScore, budgetEfficiencyScore, totalSpent, remainingPurse, squadSize, overseasCount, averageRating, roleDistribution, validationStatus, isValidSquad }]`
- `mostExpensivePlayer`: `{ playerId, name, franchiseId, franchiseCode, price }`
- `totalPlayersSold`: Number
- `totalPlayersUnsold`: Number
- `totalMoneySpent`: Number (integer INR)
- `simulationDisclaimer`: String
- `timestamps`
- **Indexes**: `{ auctionId: 1 }` (unique)
