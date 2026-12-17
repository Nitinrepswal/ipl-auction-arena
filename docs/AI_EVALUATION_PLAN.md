# IPL Auction Arena — AI Backtesting & Simulation Evaluation Plan

---

## 1. Evaluation Philosophy

Evaluating an auction AI requires **two complementary harnesses**:
1. **Offline ML Accuracy & Historical Backtesting**: Does the shared intelligence accurately predict player impact and realistic IPL market prices without future leakage?
2. **Full 10-Team Simulated Auction Evaluation**: When 9 independent AI franchise managers compete in Mega and Mini auctions inside `AuctionEngine.js`, do they build balanced, rule-compliant, competitive squads without hoarding or irrational overpaying?

---

## 2. Offline ML & Historical Backtesting Metrics

Evaluated strictly on chronological hold-out seasons (`2022–2023` Val, `2024–2025` Test):

| Metric | Target | Acceptance Threshold (Benchmark vs Baseline) |
| --- | --- | --- |
| **Purse-Share MAE** | `\|pred_share - actual_share\|` | Beats Linear/Ridge baseline by `>= 15%` |
| **INR Valuation MAE (Crores)** | Converted to ₹120 Cr scale | Tracked separately for Marquee (`>= ₹2 Cr` base) vs Mid/Uncapped |
| **Rank Correlation (Spearman ρ)** | Ordering of player prices within same auction | `ρ >= 0.70` across active auctioned lots |
| **Range Coverage (q25–q80)** | % of actual sold prices falling in predicted range | `50% – 65%` empirical coverage (well-calibrated uncertainty) |
| **Sold / Unsold Classification AUC** | `P(sold)` classifier | `ROC-AUC >= 0.78` |
| **Performance Model RMSE** | Next-season batting/bowling contribution | Beats 1-year naive lag baseline |

---

## 3. Simulated Auction Behavioral Evaluation

Run automated multi-auction simulations (`N = 50` Mega Auctions + `N = 50` Mini Auctions across `EASY`, `MEDIUM`, `HARD`) via Node.js test harness:

### 3.1 Financial & Rule Compliance (Hard Pass/Fail = 100%)
- **Zero Illegal Bids**: `0` violations of `validateBidEligibility` (`SQUAD_FULL`, `OVERSEAS_LIMIT_REACHED`, `PURSE_RESERVE_VIOLATION`, `BID_BELOW_INCREMENT`).
- **Budget Utilization**:
  - `HARD` / `MEDIUM` AI franchises utilize `85% – 99%` of available purse without prematurely running out of funds before hitting `minSquadSize (18)`.
  - `EASY` AI franchises show lower efficiency and occasional conservative leftover purse (`70% – 92%`).

### 3.2 Squad Balance & Anti-Hoarding Checks
- **Squad Completion Rate**: `100%` of AI franchises reach `>= minSquadSize` (`18`) when sufficient player supply exists.
- **Role Coverage**: Every AI squad finishes with at least `1` Wicketkeeper, `>= 3` Batters, `>= 4` Bowlers (Pace + Spin), and `>= 1` All-Rounder.
- **Role-Hoarding Detector**: Flag any franchise buying `> 4` Wicketkeepers or `> 7` players of a single bowling subtype unless at minimum base price in late rounds.
- **Overpay Detector**: Flag any purchase where `soldPrice > 1.75 * estimatedValueHighINR` (except deliberate `HARD` scarcity bidding wars when `remainingSupplyInRole <= 2`).

### 3.3 Competition & Explainability Audit
- **Bidding War Realism**: Track bids-per-sold-player distribution (target average `3–8` bids on `MARQUEE` stars, `1–3` bids on depth players) and confirm multiple distinct franchises compete rather than one personality dominating every lot.
- **Decision Consistency & Explainability**:
  - Every `BID`, `PASS`, `RTM`, and `WITHDRAW` decision must emit a structured reason trace containing: `playerQuality`, `squadFitDelta`, `scarcityMultiplier`, `opportunityCost`, `competingDemand`, and `maxWillingBid`.
  - Verify `WITHDRAW` triggers cleanly once `requiredBid > maxWillingBid` or a higher-priority watchlist lot is imminent and purse headroom drops below threshold.
  - Verify **Fallback Parity**: When the Python FastAPI ML service is intentionally killed mid-auction, Node.js `AIBiddingEngine.js` completes the auction seamlessly with `0` crashes and valid squads.
