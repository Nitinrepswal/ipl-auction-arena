# IPL Auction Arena — Realistic Data-Driven AI Architecture (Audit & Design)

> **Status**: Audit & Planning Document (No code or engine behavior altered)  
> **Scope**: Hybrid ML + Rule-Based Auction Intelligence built on top of existing Node.js (`AuctionEngine.js`, `AIBiddingEngine.js`) and MongoDB Atlas.

---

## 1. Codebase Audit: Existing AI & Auction Architecture

### 1.1 What Already Works Well
Inspection of `server/src/services/AIBiddingEngine.js`, `server/src/services/AuctionEngine.js`, `server/src/services/auctionRules.js`, and MongoDB models (`Player.js`, `TeamSquad.js`, `Bid.js`) confirms a clean, server-authoritative foundation:

1. **Authoritative State & Validation (`AuctionEngine.js` + `auctionRules.js`)**:
   - Per-auction async mutex (`withAuctionLock`) and atomic conditional MongoDB updates (`findOneAndUpdate` with purse/squad/status guards) prevent duplicate purchases and negative purses.
   - `validateBidEligibility` enforces all hard IPL simulation constraints: active state (`IN_PROGRESS`), non-expired lot, exact increment slab (`DEFAULT_INCREMENT_SLABS`), `maxSquadSize`, `maxOverseas`, `remainingPurse`, and `calculateRequiredPurseReserve` (`₹20 L` per remaining mandatory slot).
   - Both Mega (`retentions`, `pendingRtm`, ordered `setOrder`, `startUnsoldRound`) and Mini (`PRE_EXISTING` squads, `releasePlayers`, `vacancies`) formats share the same engine.

2. **Existing Deterministic AI Engine (`AIBiddingEngine.js`)**:
   - Supports **9 AI personalities** (`PERSONALITY_PROFILES`: `AGGRESSIVE`, `CONSERVATIVE`, `BALANCED`, `STAR_HUNTER`, `BUDGET_MANAGER`, `BOWLING_SPECIALIST`, `BATTING_SPECIALIST`, `OVERSEAS_SPECIALIST`, `STRATEGIC`).
   - Supports **3 difficulty levels** (`DIFFICULTY_MODIFIERS`: `EASY`, `MEDIUM`, `HARD`).
   - Evaluates `evaluatePlayerForSquad(...)` using:
     - Simulation `ratings.overall` curve (`intrinsicCrores`)
     - Squad role gap vs `ROLE_TARGETS` (`BATTER: 5, WICKETKEEPER: 2, ALL_ROUNDER: 4, FAST_BOWLER: 4, SPIN_BOWLER: 3`)
     - Remaining-pool role scarcity (`upcomingByRole` aggregation)
     - Pacing cap (`avgBudgetPerSlot * maxSlotMultiplier`) and reserve compliance
   - Evaluates AI Right-to-Match (`pendingRtm`) decisions and logs human-readable `aiReasoning` onto `Bid` documents.

### 1.2 Identified Limitations & Gaps
1. **Ratings Are Static & Synthetic**: `evaluatePlayerForSquad` relies primarily on a single scalar `ratings.overall` (1–99) rather than granular historical IPL performance (powerplay vs death bowling economy, batting strike rate vs spin/pace, recent-season form).
2. **No Historical Auction Market Calibration**: Valuation (`intrinsicCrores`) uses a fixed power curve rather than empirical IPL auction clearing prices (which are strongly non-linear with marquee Indian capped scarcity, left-arm pace/wrist-spin premiums, and purse-inflation cycles).
3. **Stateless Franchise Managers**: Each `TeamSquad` currently stores only `aiPersonality` and acquired `players`. Franchises do not maintain a persistent **watchlist**, **role-wise budget allocation plan**, **previous withdrawal/bidding memory**, or **opportunity cost** relative to specific high-value upcoming players in `AuctionPlayer`.
4. **No Competing-Demand Awareness**: `processAiCycle` picks the single AI candidate with the highest `maxWillingBid` headroom on a tick without explicitly modeling rival franchises' purses, overseas slot pressure, or whether withdrawing early forces a rival to overpay.
5. **Single Action Vocabulary (`AI_BID` or bulk `ALL_AI_PASSED`)**: Needs finer explainable per-franchise decision traces (`BID`, `PASS`, `RTM`, `WITHDRAW`) tied to structured reasoning factors.

---

## 2. Target Hybrid AI Architecture

The target system preserves Node.js + Express + MongoDB as the sole authoritative transaction coordinator and introduces **two shared ML intelligence models** (served via a Python FastAPI microservice) feeding **nine stateful franchise strategy managers** and a **central decision engine**, with automatic fallback to the existing deterministic `AIBiddingEngine.js`.

```mermaid
flowchart TB
    subgraph Offline["1. Historical Data & Training Pipeline (Python)"]
        D1["Cricsheet IPL Ball-by-Ball + people.csv"] --> ETL["Pandas ETL & Feature Store"]
        D2["Historical IPL Auction Prices (2013–2025)"] --> ETL
        ETL --> M1["Model A: Player Performance Predictor"]
        ETL --> M2["Model B: Auction Value Range Predictor"]
    end

    subgraph MLService["2. Python FastAPI ML Inference Service"]
        M1 --> API_ML["POST /predict/lot-intelligence"]
        M2 --> API_ML
    end

    subgraph NodeBackend["3. Authoritative Node.js + Express + MongoDB"]
        AE["AuctionEngine.js (State Machine & Mutex)"]
        FM["9 Independent Franchise Strategy Managers\n(State in TeamSquad / FranchiseStrategyState)"]
        CDE["Central AI Decision Engine\n(BID / PASS / RTM / WITHDRAW)"]
        FALLBACK["Fallback: Existing Deterministic AIBiddingEngine.js"]
        RULES["auctionRules.js (validateBidEligibility)"]

        AE --> CDE
        CDE -->|HTTP w/ Timeout| API_ML
        API_ML -.->|Timeout / Unavailable| FALLBACK
        CDE --> FM
        FM --> CDE
        CDE --> RULES
        RULES --> AE
    end
```

---

## 3. Seven Core Architectural Components

### Layer 1: Historical IPL Data Pipeline
- Ingests Cricsheet IPL ball-by-ball JSON + `people.csv` and verified historical IPL auction records into normalized MongoDB/Parquet feature snapshots (detailed in [AI_DATA_SOURCES.md](./AI_DATA_SOURCES.md)).

### Layer 2: Player Performance Prediction Model (Shared ML Model A)
- Predicts **expected batting contribution** (runs/match, strike rate impact, boundary %, phase versatility), **expected bowling contribution** (wickets/match, economy vs par, death/powerplay effectiveness), and a **role-specific composite score** using historical pre-auction form.

### Layer 3: Player Auction Value Prediction Model (Shared ML Model B)
- Predicts **estimated auction value range** (`lowEstimateINR`, `expectedValueINR`, `highEstimateINR`) normalized for season purse inflation (`bid / teamPurse`), capped/uncapped status, nationality (Indian vs Overseas scarcity premium), and auction set order.

### Layer 4: Franchise-Specific Squad-Fit Evaluator
- Computes marginal utility of adding the `ON_BLOCK` player to a *specific* `TeamSquad`:
  - Role deficiency (`targetRoleCount - currentCount`) and sub-role balance (opener vs finisher, left-arm pace vs wrist spin, backup WK)
  - Overseas slot pressure (`overseasSlotsRemaining` vs remaining Indian/OS pool)
  - Playing XI upgrade delta (does this player replace the 11th starter or sit on the bench?)

### Layer 5: Nine Independent Franchise Strategy Managers
Each of the 9 AI franchises (`TeamSquad` extended or companion `FranchiseStrategyState` subdocument) maintains independent mutable auction state:
- `currentSquad` & `roleCounts`
- `remainingPurse` & `overseasSlotsRemaining`
- `budgetAllocationPlan`: Remaining target spend split across `BATTER`, `WICKETKEEPER`, `ALL_ROUNDER`, `FAST_BOWLER`, `SPIN_BOWLER`
- `watchlist`: Top upcoming `AuctionPlayer` targets identified at auction start and refreshed as lots sell
- `decisionHistory`: Recent `BID` / `PASS` / `WITHDRAW` / `RTM` actions and observed rival prices
- `computedValuations`: Cached `maxWillingBid` and `bidPersistence` per target

*Crucial Rule*: Franchise behavior emerges dynamically from its **actual purse, watchlist, role gaps, and rival demand**, modulated (not dictated solely) by its personality & difficulty setting.

### Layer 6: Central AI Decision Engine
For each eligible AI franchise on an `ON_BLOCK` player, computes a structured decision score from:
1. **Player Quality & Expected Contribution** (ML Model A output, or `Player.ratings` fallback)
2. **Estimated Auction Value Range** (ML Model B output, or deterministic curve fallback)
3. **Squad Fit & Playing XI Upgrade**
4. **Role Scarcity** (remaining `UPCOMING` supply in that role/nationality)
5. **Remaining Budget & Slots** (pacing + `calculateRequiredPurseReserve`)
6. **Competing Franchise Demand** (how many rivals still have role gaps + purse to bid above `requiredBid`)
7. **Opportunity Cost of Future Watchlist Players** (reserves headroom if an equal/better watchlist player appears within the next 1–2 sets!)

Outputs explainable **`BID`**, **`PASS`**, **`RTM`**, or **`WITHDRAW`** (dropping out mid-bidding war once price exceeds `maxWillingBid` or opportunity cost turns negative), with structured factor breakdown saved to `Bid.aiReasoning` / `AuctionDecisionLog`.

### Layer 7: Deterministic Auction Rule Validation (`auctionRules.js`)
- Every single AI decision MUST pass `validateBidEligibility` and `AuctionEngine.placeBid` / `resolveRtm`. The Python ML service never writes to MongoDB, never deducts purses, and never decides auction winners.

---

## 4. Python ML Integration & Safe Fallback Strategy

- **Stack**: Python 3.11+, `pandas`, `scikit-learn`, `xgboost`, `fastapi`, `uvicorn`.
- **Integration Boundary**:
  - Node.js calls `POST http://<ML_SERVICE_URL>/api/v1/predict/lot-intelligence` with a **strict short timeout (e.g., `350ms`–`500ms`)** and caches player-level ML predictions on `AuctionPlayer` (or in-memory per lot) so only **1 HTTP call per new lot** (`ON_BLOCK`) is required—never blocking per-tick bidding!
  - **Circuit Breaker & Fallback**: If the ML service is offline, disabled (`ML_SERVICE_ENABLED=false`), returns an error, or exceeds the timeout, `AIBiddingEngine.js` seamlessly falls back to its existing deterministic valuation curve (`evaluatePlayerForSquad`), ensuring zero auction downtime.

---

## 5. Proposed Non-Breaking Database Additions (Future Implementation)

1. **`Player` (Additive Optional Subdocument `historicalProfile`)**:
   - `cricsheetId`: String (indexed)
   - `iplSeasonsPlayed`: Number
   - `careerT20Batting`: `{ matches, runs, strikeRate, average, boundaryPct }` (populated strictly from Cricsheet ETL)
   - `careerT20Bowling`: `{ matches, wickets, economy, dotBallPct, deathEconomy }`
   - `provenance`: `{ source: 'Cricsheet (ODC-By)', syncedAt: Date }`
2. **`TeamSquad` (Additive Subdocument `strategyState`)**:
   - `budgetAllocationPlan`: Map of role -> planned INR spend
   - `watchlistPlayerIds`: `[ObjectId]`
   - `withdrawnAuctionPlayerIds`: `[ObjectId]`
   - `decisionTraceCount`: Number
3. **`AuctionPlayer` (Additive Cached `mlIntelligence`)**:
   - `expectedBattingScore`, `expectedBowlingScore`, `estimatedValueLowINR`, `estimatedValueMidINR`, `estimatedValueHighINR`, `modelVersion`, `source: 'ML_SERVICE' | 'FALLBACK'`
