# IPL Auction Arena — Historical Data Sources, Licensing & ETL Design

> **Strict Data Integrity Rule**: Never fabricate historical player statistics, match logs, or auction prices. Every record ingested into the AI pipeline must preserve source attribution, season scope, and verification status.

---

## 1. Verified Data Sources

### 1.1 Cricsheet — Ball-by-Ball Match Data
- **Source**: [Cricsheet](https://cricsheet.org/downloads/) (Indian Premier League competition archive).
- **Contents**: Delivery-by-delivery JSON (primary & actively maintained format), experimental CSV, legacy YAML, covering IPL matches from the inaugural **2008 season** through recent completed seasons (near-100% fixture coverage for IPL).
- **Licence**:
  - Match data (JSON, YAML, CSV): **Open Data Commons Attribution License (ODC-By)**.
  - XML match data: **Creative Commons Attribution 4.0 International (CC BY 4.0)**.
- **Attribution Requirement**: Any public redistribution, model training documentation, or UI/docs referencing Cricsheet-derived metrics must include explicit attribution to **Cricsheet** (`https://cricsheet.org/`) and preserve licence notices.
- **Role in Pipeline**: Computes objective, leak-free seasonal player features (runs, balls, strike rate, boundary %, phase splits for overs 1–6 / 7–15 / 16–20, wickets, economy vs match par, dot-ball %, and player consistency).
- **Limitation**: Cricsheet contains **match play data only** — it does **not** include auction base prices, sold prices, retention slabs, or unsold lists.

### 1.2 Cricsheet People & Venue Registers
- **Source**: [Cricsheet Registers](https://cricsheet.org/register/) (`people.csv`).
- **Contents**: Cross-reference identifiers linking Cricsheet internal `identifier` keys to `name`, `unique_name`, and external cricket identifiers (e.g., ESPNcricinfo, CricketArchive, BCCI IDs where recorded).
- **Licence**: **Open Data Commons Attribution License (ODC-By)**.
- **Role in Pipeline**: Canonical entity-resolution backbone preventing ambiguous name collisions.

### 1.3 Historical IPL Auction Transactions (Prices, Retentions, Releases, RTM)
- **Primary Authoritative Reference**: Official IPL auction lists and franchise retention announcements (`iplt20.com` official season summaries).
- **Public Research Mirrors (for ETL cross-checking)**:
  - `Dipanshu2103/ipl-auction-analysis` (GitHub, 2013–2024 compiled `sold_players.csv` / `top_buys.csv`)
  - `rixabhh/IPL-Auction-Analysis` (GitHub, 2013–2022 `Cleaned_IPL_Auction_Data.csv`)
  - `kashishparmar/ipl-auction-data-2013-2023` (Kaggle, base/sold prices in INR Lakhs)
- **Licence & Verification Caveat**: Community-compiled GitHub/Kaggle CSVs have varying or unspecified repository licences and occasionally contain typos, missing unsold entries, or role inconsistencies. Therefore, they must be treated as **secondary staging inputs** and cross-verified against official IPL auction summaries before entering the `VERIFIED` training table.
- **Scope**:
  - Mega Auctions (e.g., 2014, 2018, 2022, 2025 cycles) vs Mini Auctions (intervening years) — must be tagged with `auctionType: 'MEGA' | 'MINI'` and `leaguePurseCapINR` so models normalize prices relative to total league purse!

---

## 2. Data Quality Limitations & Missing Values

| Limitation | Impact on Modeling | Mitigation Strategy |
| --- | --- | --- |
| **Pre-2014 USD vs INR auctions (2008–2013)** | Currency & purse regime differences distort raw rupee comparisons | Focus primary price-prediction training on INR-denominated auctions (`2014–2025`) or normalize strictly as `price / franchiseTotalPurse`. |
| **Purse inflation across Mega cycles** | ₹80 Cr (2018) vs ₹90 Cr (2022) vs ₹120 Cr (2025) shifts nominal prices | Predict `purseShare` (`soldPrice / seasonStartingPurse`) as primary target, then convert back to INR for current auction purse! |
| **Incomplete unsold player logs in some public CSVs** | Survival/selection bias if only sold players are modeled | Include explicit `wasSold` binary flag and impute/verify base-price unsold records where verified, or model two-stage: `P(sold)` × `E[price | sold]`. |
| **Pre-auction retentions & undisclosed salaries** | Retained players don't enter open bidding; slab value ≠ open-market clearing price | Train open-market price model strictly on `acquisitionType === 'AUCTION'` lots; handle retentions separately as supply-reduction features (`slotsFilledBeforeAuction`). |
| **Uncapped / debut domestic players with sparse IPL Cricsheet balls** | High variance or missing IPL ball-by-ball history | Use explicit `isCapped` + `iplExperienceMatches` features, fallback priors by role & base-price tier, and avoid inventing domestic stats not in verified feeds. |
| **Franchise renames & defunct teams** | Delhi Daredevils → DC, Kings XI → PBKS, Rising Pune/Gujarat Lions | Map historical franchise codes to canonical modern entities (`DD -> DC`, `KXIP -> PBKS`) for team-tendency features, while flagging defunct franchises cleanly. |

---

## 3. Player Identity Matching Pipeline

To join Cricsheet ball-by-ball records with historical auction CSVs and MongoDB `Player` documents reliably:

1. **Tier 1 (Exact Registry Key)**: Match via `cricsheetId` in `people.csv` (`identifier` / `unique_name`).
2. **Tier 2 (Normalized Name + Country + Role)**: Normalize accents/initials (`"V Kohli"` / `"Virat Kohli"`), verify country (`India` vs overseas) and primary role (`BATTER`, `WICKETKEEPER`, `ALL_ROUNDER`, `FAST_BOWLER`, `SPIN_BOWLER`).
3. **Tier 3 (Ambiguity Quarantine)**: Any fuzzy match with similarity `< 0.92` or multiple candidates (e.g., `"A Khan"`, `"M Sharma"`) is routed to a **manual verification CSV queue** rather than silently auto-merged, preserving dataset integrity.

---

## 4. Proposed ETL & Feature Store Pipeline

```text
[Raw Data Lake (Local/S3)]
  ├── cricsheet_ipl_json/          (ODC-By)
  ├── cricsheet_people.csv         (ODC-By)
  └── verified_ipl_auctions.csv    (Verified Season + INR Base/Sold Prices)
           │
           ▼  (Python Pandas ETL — Leak-Free Season Cutoffs)
[Feature Store Artifacts]
  ├── player_season_features.parquet   (Per player, per season t: stats strictly from seasons <= t-1)
  ├── auction_lot_training.parquet     (Joined auction outcomes + pre-auction supply/scarcity context)
  └── mongo_player_metrics.json        (Synced into MongoDB Player.historicalProfile)
```

### Key Engineered Features (Strictly Pre-Auction, Zero Future Leakage)
- **Batting**: Rolling 1-season & 3-season weighted runs/innings, strike rate vs league average, powerplay SR, death-overs (16–20) SR, boundary %, balls-faced volume.
- **Bowling**: Rolling 1-season & 3-season wickets/match, economy vs league par, powerplay economy, death-overs economy, dot-ball %.
- **Market & Scarcity Context (at Lot Time)**: `isOverseas`, `isCapped`, `role`, `basePriceShare` (`basePrice / startingPurse`), `auctionType` (`MEGA` vs `MINI`), `lotSetRank`, `remainingSupplyInRole`.
