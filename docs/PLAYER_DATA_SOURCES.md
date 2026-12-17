# IPL Auction Arena — Player Data Sources, Licensing & Provenance

> [!IMPORTANT]
> IPL Auction Arena strictly separates **verified real-world facts** from **game simulation ratings**, refuses to fabricate statistics, ages, base prices, or photographs, and labels missing records explicitly as `Data unavailable` or `UNVERIFIED`.

---

## 1. Official Regulations Source

- **Primary Authority**: Board of Control for Cricket in India (BCCI) / Indian Premier League Governing Council
- **Reference URL**: https://www.iplt20.com/news/article/ipl-governing-council-announces-tata-ipl-player-regulations-2025-27
- **Publication Date**: September 28, 2024
- **Verified Regulations Implemented**:
  - **2025 Mega Auction Purse**: `₹120 Crore` (`1,200,000,000` INR).
  - **Total Salary Cap (separate from Auction Purse)**: `₹146 Cr` (2025), `₹151 Cr` (2026), `₹157 Cr` (2027), inclusive of `₹7.5 Lakh` per-match fee and incremental performance pay.
  - **Squad & Overseas Limits**: `18–25` players per squad; max `8` overseas in squad; max `4` overseas in Playing XI.
  - **2025 Retention + RTM Cap**: Max `6` combined (max `5` capped, max `2` uncapped). Capped slabs: `₹18 Cr`, `₹14 Cr`, `₹11 Cr`, `₹18 Cr`, `₹14 Cr` (higher of slab minimum or negotiated salary deducted); Uncapped flat slab: `₹4 Cr` (includes retired Indian capped internationals absent from XIs/central contract for 5+ calendar years).
  - **2025 RTM Counter-Raise**: After an RTM card is claimed, the winning bidder gets one opportunity to raise the bid; the RTM franchise must match the raised bid or forfeit.
  - **Official Base Price Slabs**: `₹2 Cr`, `₹1.5 Cr`, `₹1.25 Cr`, `₹1 Cr`, `₹75 L`, `₹50 L`, `₹40 L`, `₹30 L`.
  - **Official Increment Slabs**: `₹5 L` (to `₹1 Cr`), `₹10 L` (`₹1–2 Cr`), `₹20 L` (`₹2–5 Cr`), `₹25 L` (above `₹5 Cr`; further jumps above `₹5 Cr` are auctioneer-discretionary, whereas a `₹50 L` >₹10 Cr slab in sandbox modes is labeled `CONFIGURABLE_DEFAULT`).

---

## 2. Verified Pre-Auction Franchise Rosters (IPL 2025 Official)

On October 31, 2024, all 10 franchises submitted 46 official retentions under IPL 2025 regulations. In `IPL_2025_OFFICIAL` (Mega) and `IPL_2026_MINI_OFFICIAL` (Mini), these contracted players are **assigned directly to their authentic franchises** and **excluded from the auction bidding pool**:

| Franchise | Retained Count | Purse Deducted | Remaining Purse (from ₹120 Cr) | Verified Players |
| --- | ---: | ---: | ---: | --- |
| **CSK** | 5 | ₹65.00 Cr | ₹55.00 Cr | Ravindra Jadeja, Ruturaj Gaikwad, Matheesha Pathirana, Shivam Dube, MS Dhoni (Uncapped) |
| **DC** | 4 | ₹47.00 Cr | ₹73.00 Cr | Axar Patel, Kuldeep Yadav, Tristan Stubbs, Abishek Porel (Uncapped) |
| **GT** | 5 | ₹51.00 Cr | ₹69.00 Cr | Rashid Khan, Shubman Gill, Sai Sudharsan, Rahul Tewatia (Uncapped), Shahrukh Khan (Uncapped) |
| **KKR** | 6 | ₹69.00 Cr | ₹51.00 Cr | Rinku Singh, Varun Chakaravarthy, Sunil Narine, Andre Russell, Harshit Rana (Uncapped), Ramandeep Singh (Uncapped) |
| **LSG** | 5 | ₹51.00 Cr | ₹69.00 Cr | Nicholas Pooran, Ravi Bishnoi, Mayank Yadav, Mohsin Khan (Uncapped), Ayush Badoni (Uncapped) |
| **MI** | 5 | ₹75.00 Cr | ₹45.00 Cr | Jasprit Bumrah, Suryakumar Yadav, Hardik Pandya, Rohit Sharma, Tilak Varma |
| **PBKS** | 2 | ₹9.50 Cr | ₹110.50 Cr | Shashank Singh (Uncapped), Prabhsimran Singh (Uncapped) |
| **RR** | 6 | ₹79.00 Cr | ₹41.00 Cr | Sanju Samson, Yashasvi Jaiswal, Riyan Parag, Dhruv Jurel, Shimron Hetmyer, Sandeep Sharma (Uncapped) |
| **RCB** | 3 | ₹37.00 Cr | ₹83.00 Cr | Virat Kohli, Rajat Patidar, Yash Dayal (Uncapped) |
| **SRH** | 5 | ₹75.00 Cr | ₹45.00 Cr | Heinrich Klaasen, Pat Cummins, Abhishek Sharma, Travis Head, Nitish Kumar Reddy |

> [!NOTE]
> **TATA IPL 2027 Official Dataset Loaded (`npm --prefix server run ingest:2027`)**:
> - **Auction List Source**: [`TATA_IPL_2027_Auction_List_15th_December.pdf`](https://www.iplt20.com/cms/files/jot2qw8s50z1/1C2rzkzPKzoAooxX6DUxJ2/315745fb3787fc1463c336b0e14e108b/TATA_IPL_2027_Auction_List_15th_December.pdf) (Official Updated Dec 15 list expanding the Dec 3 282-player press release after 4 withdrawals `[3, 17, 75, 129]` and 18 franchise-requested additions `[283..300]` = **296 unique auction entries**; `214` Indian, `82` Overseas; `84` Capped, `210` Uncapped, `2` Associate).
> - **Retained Rosters Source**: [`TATA_IPL_2027_-_Retained_Player_List.pdf`](https://www.iplt20.com/cms/files/jot2qw8s50z1/1YiPT45UgZ1olwgjsAjlG4/923c2a85f32a8e6b054a4b553ed98fe0/TATA_IPL_2027_-_Retained_Player_List.pdf) (**184 retained players** including `55` overseas locked onto their 10 real franchises; **₹297.95 Cr** combined remaining purse across `66` open vacancies).
> - **Cached Open-License Portraits**: **112** verified Wikimedia Commons player portraits (`308` Wikidata/ESPNcricinfo profiles linked, `389/480` Cricsheet register matches) cached locally in `client/public/players/*.jpg`; unpictured cricketers display deterministic initials monograms alongside ESPNcricinfo links where matched.
> - **Historical 2025 Core**: Preserved alongside the 2027 pool for `IPL_2025_OFFICIAL` and `CUSTOM_MEGA` fantasy drafts.

---

## 3. Player Photographs & Image Licensing

Official BCCI (`iplt20.com`) and ESPNcricinfo player headshots are copyright-restricted and are never hotlinked or scraped without authorization. Therefore:
- **42 of 64 seeded cricketers** use **openly licensed Wikimedia Commons portraits** (`CC BY 2.0/3.0`, `CC BY-SA 4.0`, `GODL-India`, or `Public domain`) resolved and verified by `server/scripts/ingest_cricsheet_ipl.py` and **cached locally** inside `client/public/players/<slug>.jpg` to eliminate external CDN `429` rate-limiting while preserving exact `imageSource` license and `imageAttribution` metadata.
- **22 of 64 seeded cricketers** have no openly licensed Wikimedia Commons portrait yet (`imageUrl: ''`, `imageSource: 'UNAVAILABLE'`) and render a clean deterministic initials monogram (`PlayerAvatar.jsx`) paired with a verified external link to their ESPNcricinfo player profile.

---

## 4. Career Statistics & Cricsheet Ingestion Pipeline

- **Automated ETL Pipeline**: `server/scripts/ingest_cricsheet_ipl.py` (invoked via `npm --prefix server run ingest`) ingests Cricsheet's IPL ball-by-ball archive (`2008–2026`, `1,243` matches, **Open Data Commons Attribution License — ODbL**) alongside Cricsheet's `people.csv` register and Wikidata SPARQL (`P2697` ESPNcricinfo ID, `P569` DOB).
- **Verified Profiles Populated**: All **64 seeded players** in `server/src/seeds/verifiedPlayerProfiles.json` carry real IPL career batting/bowling/fielding stats, separate latest-season stats, verified DOBs & 2025 ages, IPL debut season, historical franchises represented, and clickable `https://www.espncricinfo.com/ci/content/player/<id>.html` profile reference URLs.
- **Honest Fallback**: Any unpopulated stat bucket or newly created admin record without stats remains `null` and explicitly renders **`Data unavailable`**. No metrics are ever estimated or fabricated.

---

## 5. Franchise Logos & Stadium Broadcast Backgrounds

- **Franchise Identities (`client/src/config/franchiseRegistry.js`)**: Official IPL franchise crests (CSK, MI, RCB, KKR, RR, SRH, DC, PBKS, GT, LSG) are registered trademarks without open-source redistribution licenses (confirmed against Wikimedia Commons). Rather than inventing AI-generated crests or synthetic logo boxes, `FranchiseBadge` renders horizontal jersey-color broadcast nameplates backed by the central registry, with pluggable support for licensed local files if provided later.
- **Stadium Floodlight Photographs**:
  - `client/public/stadium/wankhede-night.jpg`: `File:Wankhede_stadium.jpg` (Wankhede Stadium, Mumbai night IPL match) by **Manas46951**, Wikimedia Commons, **CC BY-SA 4.0**.
  - `client/public/stadium/eden-gardens-night.jpg`: `File:Eden_Garden_Stadium_at_Night_01.jpg` (Eden Gardens at night, Kolkata) by **Indrajit Das**, Wikimedia Commons, **CC BY-SA 3.0**.
