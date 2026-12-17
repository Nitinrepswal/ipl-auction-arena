# IPL Auction Arena — Game Rules & Simulation Defaults

> [!NOTE]
> **Configurable Simulation Defaults vs. Official Historical IPL Rules**
> Rules marked as **Simulation Default** are configurable per auction/season inside IPL Auction Arena so players can explore Mega and Mini scenarios cleanly. They are inspired by recent IPL auctions (such as the 2025 ₹120 Cr Mega Auction purse) but are not presented as immutable official BCCI rulebooks.

---

## 1. Auction Formats

### A. Mega Auction (Simulation Default)
- **Starting Purse**: `₹120 Crore` (`1,200,000,000` INR)
- **Squad Size**: Minimum `18`, Maximum `25`
- **Overseas Cap**: Maximum `8` overseas players in the squad
- **Playing XI Overseas Cap**: Maximum `4` overseas players
- **Retentions & RTM**: Configurable pre-auction retentions (0–6) and Right-to-Match (RTM) cards, deducting configured retention slab amounts from the starting purse.
- **Player Sets**: Auction proceeds sequentially through sets (Marquee, Batters, All-Rounders, Wicketkeepers, Fast Bowlers, Spinners, Uncapped) followed by an Unsold/Accelerated round.

### B. Mini Auction (Simulation Default)
- **Existing Squads**: All 10 franchises begin with pre-populated retained rosters and remaining purse balances (`Starting Purse - Retained Value`).
- **Configurable Releases**: Before entering the auction room, the user can release players from their franchise to reclaim purse space and open vacancies.
- **Replacement & Vacancy Pool**: Only non-retained/released and newly entered pool players go under the hammer to fill remaining squad slots up to `25`.

---

## 2. Bid Increment Rules (Configurable Default Slabs)

All bids must match the next required increment unless opening at the player's `basePrice`:

| Current Bid Range | Increment Step | Integer INR Step |
| --- | --- | --- |
| Below ₹1 Crore (`< 10,000,000`) | ₹5 Lakh | `500,000` |
| ₹1 Crore to < ₹2 Crore | ₹10 Lakh | `1,000,000` |
| ₹2 Crore to < ₹5 Crore | ₹20 Lakh | `2,000,000` |
| ₹5 Crore to < ₹10 Crore | ₹25 Lakh | `2,500,000` |
| ₹10 Crore and above | ₹50 Lakh | `5,000,000` |

*Opening bid*: Equal to `player.basePrice` when `highestBidderFranchiseId === null`.

---

## 3. Server-Side Validation Rules

A bid from any franchise (human or AI) MUST be rejected if:
1. Auction status is not `IN_PROGRESS`.
2. Current lot has already expired or player is already `SOLD` / `UNSOLD`.
3. Franchise is already the current highest bidder.
4. Franchise has already `PASSED` on the current lot.
5. Bid amount does not equal the exact required opening/next increment amount.
6. Franchise `squadSize >= config.maxSquadSize`.
7. Player `isOverseas === true` and franchise `overseasCount >= config.maxOverseas`.
8. Franchise `remainingPurse < bidAmount`.
9. **Purse Reserve Guard**: After placing `bidAmount`, the franchise would not retain enough purse to fill its remaining mandatory minimum squad slots (`(minSquadSize - (squadSize + 1)) * minimumPoolBasePrice`, configurable default `₹20 Lakh` per remaining mandatory slot).

---

## 4. AI Franchise Personalities & Difficulties

### 9 Distinct AI Personalities
1. `AGGRESSIVE` — Pushes early on marquee stars and rivals' targets.
2. `CONSERVATIVE` — Strict value caps; drops out early in bidding wars.
3. `BALANCED` — Proportional budget allocation across all departments.
4. `STAR_HUNTER` — Pays premium for 88+ overall rated match-winners.
5. `BUDGET_MANAGER` — Hunts undervalued mid-tier and uncapped gems.
6. `BOWLING_SPECIALIST` — Prioritizes elite fast & spin bowlers.
7. `BATTING_SPECIALIST` — Prioritizes top-order batters and power-hitters.
8. `OVERSEAS_SPECIALIST` — Aggressively fills overseas slots with marquee internationals.
9. `STRATEGIC` — Tracks scarcity and remaining purse of rival teams dynamically.

### Difficulty Levels
- **EASY**: Lower valuation ceilings, slower adaptation to scarcity, occasional overbids or early passes.
- **MEDIUM**: Role-need aware, balanced purse pacing across rounds.
- **HARD**: Dynamic scarcity pricing, reserve protection, strategic bid-up against human gaps.

---

## 5. Squad Evaluation & Rating Engine (Simulated)

All scores are **simulation-only game metrics** (0–100) and do not represent real-world match outcome predictions.

| Component | Weight | Calculation Formula (0–100) |
| --- | --- | --- |
| Batting Strength | `25%` | Top 6 batting ratings (zero-padded for missing slots) × specialist batter/WK coverage factor |
| Bowling Strength | `25%` | Top 5 bowling ratings (zero-padded) × pace + spin variety & specialist coverage factor |
| All-Rounders | `15%` | Average overall rating of `ALL_ROUNDER` players × depth coverage (`min(1, count / 3)`) |
| Wicketkeeping | `10%` | `0.75 * bestWkOverall + 0.25 * secondWkOverall` (`0` if no WK in squad) |
| Bench Strength | `10%` | Average overall of players ranked 12+ × expected bench completion factor |
| Budget Efficiency | `15%` | Rating value acquired per Crore spent × `completionFactor` (`0` if squad violates hard rules) |

### Completeness & League Ranking Rules
- **Incomplete Squad Guard**: Incomplete squads (`squadSize < minSquadSize` or missing required role composition) receive an additional `Math.pow(completionFactor, 0.45)` scaling factor so partial squads never score artificially high.
- **Invalid Squad Guard**: Squads violating hard caps (`maxSquadSize`, `maxOverseas`, negative/inconsistent purse, invalid `playingXI`) have `budgetEfficiencyScore = 0` and `totalScore` capped at `40`.
- **Deterministic League Ranking**: `isValidSquad` (`true` before `false`) → `totalScore` (desc) → `averageRating` (desc) → `remainingPurse` (desc) → `franchiseCode` (asc).

---

## 6. Official Season Rulesets vs. Simulation Modes & Countdown Policy

### Season Profiles
- **`IPL_2025_OFFICIAL` (`VERIFIED` Rules & Pre-Retentions)**: Uses TATA IPL 2025–27 regulations (`₹120 Cr` auction purse, `₹146 Cr` separate Total Salary Cap + `₹7.5 L` match fee, max `6` combined retentions+RTM with max `5` capped & max `2` uncapped, `₹4 Cr` uncapped slab, 2025 RTM Counter-Raise enabled) and pre-assigns all **46 confirmed Oct 31, 2024 retained players** directly to their franchises (excluded from `UPCOMING` pool).
- **`IPL_2026_MINI_OFFICIAL` (`PARTIAL` / Core Verified)**: Carries the 46 confirmed core contracts into Mini Auction mode (`CONTRACTED`), disables RTM (`rtmEnabled: false`), deducts exact contract salaries, sets `₹125 Cr` configurable auction purse alongside the verified `₹151 Cr` 2026 Total Salary Cap, and enables vacancy-based bidding + optional player releases.
- **`IPL_2025_SIM` / `IPL_MINI_SIM`**: Open-pool sandbox presets preserving configurable simulation defaults for custom experiments.

### Automated Server-Authoritative Countdown
- Manual instant selling (`Hammer Lot`) has been **removed** from the UI and blocked (`403 MANUAL_HAMMER_DISABLED`) in live non-test HTTP requests.
- Every accepted higher bid resets `currentLot.expiresAt` back to `now + lotDurationSeconds` (when `resetCountdownOnBid` is enabled).
- When `currentLot.expiresAt` expires with `highestBidderFranchiseId != null`, the server atomically resolves the lot to `PLAYER_SOLD` (or `RTM_CLAIM` → `COUNTER_RAISE` → `FINAL_MATCH` if eligible); when unbid, it resolves cleanly to `PLAYER_UNSOLD` with zero purse deduction.
