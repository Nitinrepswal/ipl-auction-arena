# IPL Auction Arena — ML Model Training & Implementation Roadmap

---

## 1. Modeling Strategy: Shared Intelligence + Independent Franchise States

Training 9 separate ML models (one per AI franchise) would fragment an already modest historical IPL auction dataset (~150–250 auctioned lots per year), causing severe overfitting and noisy valuations.

Instead, the architecture uses:
1. **Shared Cricket Intelligence Models (2 Core Models)**:
   - **Performance Prediction Model (Model A)**: Learns universal T20/IPL player performance signals across all matches and seasons.
   - **Auction Value Prediction Model (Model B)**: Learns market clearing price dynamics (`purseShare = soldPrice / seasonPurse`) across historical IPL auctions, accounting for Mega vs Mini regimes, role scarcity, capped/overseas premiums, and base price anchoring.
2. **Nine Independent Franchise Strategy Managers (Node.js State Layer)**:
   - Consume the shared model outputs as neutral market intelligence, then apply **each franchise's real-time auction state** (remaining purse, role gaps, overseas cap, watchlist targets, rival demand, and strategic personality).

---

## 2. Candidate ML Algorithms Evaluated

| Candidate | Role in Evaluation | Strengths | Weaknesses | Recommendation |
| --- | --- | --- | --- | --- |
| **Linear / Ridge Regression** | **Baseline** | Fast, interpretable coefficients, zero-overfit sanity benchmark | Cannot capture non-linear marquee star curves or interaction between `isOverseas` × `role` × `scarcity` | Use as mandatory baseline benchmark in training reports. |
| **Random Forest Regressor** | **Candidate 1** | Robust to outliers, handles mixed tabular features without scaling, low tuning sensitivity | Less accurate on smooth extrapolation at extreme marquee tails; larger serialized model footprint | Strong secondary benchmark & ensemble check. |
| **XGBoost Regressor** | **Primary Candidate** | Best-in-class tabular accuracy, captures non-linear interactions (`purseShare` × `scarcity` × `form`), supports **quantile objectives** (`p25 / p50 / p75`) for estimated value ranges | Needs careful regularization (`max_depth: 3–5`, `min_child_weight`, early stopping) on ~1,500–2,000 historical auction rows | **Recommended Primary Model** for both Performance & Auction Value Range (with Ridge + RF benchmarked alongside). |

---

## 3. Prediction Targets & Feature Mapping

### Model A: Player Performance Predictor
- **Targets**:
  - `expectedBattingContribution`: Next-season batting impact index (derived from runs/innings + strike-rate-above-par).
  - `expectedBowlingContribution`: Next-season bowling impact index (derived from wickets/innings + economy-below-par).
  - `roleCompositeScore`: Role-weighted overall contribution normalized to `1–99` (preserving compatibility with existing `Player.ratings` bounds).
- **Inputs**: Strictly pre-season (`<= t-1`) Cricsheet rolling 1-year and 3-year phase metrics, innings sample sizes, role, batting/bowling hand.

### Model B: Player Auction Value Range Predictor
- **Target**: `purseShare = soldPrice / seasonStartingPurse` (and two-stage `P(sold)` classifier + conditional quantile regressors `q25`, `q50`, `q80` converted back to integer INR!).
- **Inputs**:
  - Predicted Model A contributions (`expectedBatting`, `expectedBowling`, `roleComposite`)
  - `role`, `isOverseas`, `isCapped`, `auctionFormat` (`MEGA` / `MINI`)
  - `basePriceShare` (`basePrice / seasonStartingPurse`)
  - Pre-lot pool scarcity (`remainingPlayersInRole / totalRemaining`) and `lotSetTier` (`MARQUEE`, `SET_1`, etc.)

---

## 4. Chronological Split & Leakage Prevention

Random K-Fold cross-validation is **forbidden** because future seasons would leak into past auctions (e.g., knowing a breakout 2024 star's stats when predicting their 2021 auction price).

- **Strict Chronological Splits**:
  - **Train Set**: Historical IPL auctions `2014 – 2021` (using `<= t-1` Cricsheet stats for each auction year `t`).
  - **Validation Set**: `2022` Mega Auction + `2023` Mini Auction (hyperparameter tuning & quantile calibration).
  - **Hold-Out Test Set**: `2024` Mini Auction + `2025` Mega Auction (final uncontaminated evaluation).
- **Leakage Guards**:
  1. Feature generator accepts explicit `cutoffDate` = day before auction `t`.
  2. No future season retention status, future captaincy, or post-auction match results may enter training rows.
  3. Any `AuctionPlayer` historical price from auction `t` is strictly excluded from features for auction `t`.

---

## 5. Phased Implementation Roadmap & Dependencies

| Stage | Scope & Deliverables | Dependencies |
| --- | --- | --- |
| **Stage 1: Verified Data Pipeline** | Cricsheet JSON + `people.csv` parser, verified auction price CSV ingestion, Tier 1–3 identity resolver, leak-free Parquet feature builder | Python 3.11+, `pandas`, `pyarrow` |
| **Stage 2: Model Training & Selection** | Train Ridge baseline, Random Forest, and XGBoost (point + quantile) on chronological splits; export `model_registry.json` + joblib/ubj artifacts | `scikit-learn`, `xgboost` |
| **Stage 3: FastAPI ML Microservice** | `services/ml-engine/` exposing `/health` and `/api/v1/predict/lot-intelligence` with strict schema validation | `fastapi`, `uvicorn`, `pydantic` |
| **Stage 4: 9 Franchise Strategy Managers (Node.js)** | Add `strategyState` (`budgetAllocationPlan`, `watchlist`, `decisionHistory`), opportunity-cost lookahead, competing-demand estimator, and `BID`/`PASS`/`RTM`/`WITHDRAW` decision trace | Existing `AuctionEngine.js`, `AIBiddingEngine.js` (fallback preserved) |
| **Stage 5: Backtesting & Arena Calibration** | Run historical replay + 100-simulation stress harness against [AI_EVALUATION_PLAN.md](./AI_EVALUATION_PLAN.md) thresholds | Vitest + Python eval scripts |
