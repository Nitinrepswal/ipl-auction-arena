# IPL Auction Arena — API Documentation

Base URL: `/api/v1`  
Response envelope:
```json
{
  "success": true,
  "data": {},
  "meta": {}
}
```
Error envelope:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable error description"
  }
}
```

---

## Phase 1 Implemented Endpoints

### Health
- `GET /api/v1/health`
  - Returns server status, uptime, database connection status, and environment mode.

### Franchises
- `GET /api/v1/franchises`
  - Lists all active IPL franchises ordered consistently (`CSK`, `MI`, `RCB`, `KKR`, `RR`, `SRH`, `DC`, `PBKS`, `GT`, `LSG`).
- `GET /api/v1/franchises/:code`
  - Returns details for a single franchise by code (case-insensitive, e.g., `csk`).

### Players
- `GET /api/v1/players`
  - Query params: `role`, `isOverseas`, `search`, `auctionSet`, `verificationStatus`, `page` (default 1), `limit` (default 24, max 100).
  - Returns paginated player records with verification metadata separated from simulation ratings.
- `GET /api/v1/players/:id`
  - Returns a single player by MongoDB ObjectId or slug.

### Seasons
- `GET /api/v1/seasons`
  - Returns available auction season presets and rule defaults.

---

## Phase 2 Implemented Endpoints (Auction Engine)

- `POST /api/v1/auctions` — Create & initialize a new auction (`userFranchiseCode`, `format`, `difficulty`, optional `seasonCode` & `configOverrides`). Initializes 10 `TeamSquad` documents and snapshots `AuctionPlayer` pool, transitioning `CREATED` → `READY`.
- `GET /api/v1/auctions` — List recent auctions.
- `GET /api/v1/auctions/:id` — Full auction snapshot (current lot, season regulation metadata, next valid bid, all 10 franchise purses/squads, recent bids, `upcomingPlayers`, `unsoldPlayers`, progress counts).
- `POST /api/v1/auctions/:id/start` — Transition `READY` → `IN_PROGRESS` and put first player `ON_BLOCK`.
- `POST /api/v1/auctions/:id/bid` — Server-validated, concurrency-safe bid (`{ amount, franchiseId? }`); resets lot countdown (`expiresAt`) when `resetCountdownOnBid` is enabled.
- `POST /api/v1/auctions/:id/pass` — Pass on current player lot.
- `POST /api/v1/auctions/:id/resolve` — Finalize expired lot (`PLAYER_SOLD` or `PLAYER_UNSOLD`) with atomic purse & squad updates. Rejects manual early `forceExpire: true` outside automated tests (`403 MANUAL_HAMMER_DISABLED`).
- `POST /api/v1/auctions/:id/next` — Advance to next `UPCOMING` player (`IN_PROGRESS`) or `COMPLETED`.
- `POST /api/v1/auctions/:id/pause` — Pause active auction and preserve remaining countdown milliseconds.
- `POST /api/v1/auctions/:id/resume` — Resume paused auction and restore countdown deadline.

---

## Phase 3 Implemented Endpoints (AI Bidding Engine)

- `POST /api/v1/auctions/:id/tick` — Evaluates all 9 AI franchises deterministically (using personality, difficulty, squad needs, scarcity, purse, and reserve limits), places the next AI counter-bid (`AI_BID_PLACED`), decides AI RTM cards, or records `ALL_AI_PASSED`, and auto-resolves expired lots.

---

## Phase 4 Implemented Endpoints (Mega & Mini Auction Formats)

- `POST /api/v1/auctions/:id/retentions` — Configure Mega Auction retentions (`{ playerIds, franchiseId? }`) in `READY` state, deducting configurable retention slabs and updating `rtmCardsRemaining`.
- `POST /api/v1/auctions/:id/rtm-assignments` — Assign pre-auction RTM eligibility (`{ assignments: [{ playerId, franchiseCode }] }`) for Mega Auction lots.
- `POST /api/v1/auctions/:id/rtm` — Resolve pending Right-to-Match step (`{ decision: 'USE' | 'DECLINE' | 'COUNTER_RAISE' | 'PASS_RAISE', raiseAmount?, franchiseId? }`), supporting both single-step RTM and 2025 Counter-Raise flow.
- `POST /api/v1/auctions/:id/releases` — Release `PRE_EXISTING` Mini Auction players (`{ playerIds }`) in `READY` state, refunding purse and returning players to `UPCOMING`.
- `POST /api/v1/auctions/:id/unsold-round` — Re-introduce `UNSOLD` players for a Round 2 Unsold Round or Accelerated Auction Round (`{ accelerated, playerIds, basePriceDiscountPercent }`).

---

## Phase 5 Implemented Endpoints (Squad Management, Playing XI & Results)

- `GET /api/v1/auctions/:id/squads` — Returns all 10 hydrated franchise squads with role distribution, average rating, validation state (`VALID` / `INCOMPLETE` / `INVALID`), 100-point `SquadRatingEngine` breakdown, and `unsoldPlayers`.
- `GET /api/v1/auctions/:id/squads/:franchiseId` — Returns a single hydrated squad (by ObjectId or franchise code such as `CSK`).
- `PUT /api/v1/auctions/:id/squads/:franchiseId/playing-xi` — Validates (`11` players, unique, in-squad, `<= maxPlayingXIOverseas`) and persists `playingXI`.
- `GET /api/v1/auctions/:id/results` — Evaluates all 10 franchises deterministically, persists/updates `AuctionResult`, and returns ranked league standings, `userSquad`, and `unsoldPlayers`.
- `POST /api/v1/auctions/:id/complete` — Finalizes auction status to `COMPLETED` and generates final `AuctionResult`.

---

## Phase 6 Implemented Endpoints (Isolated Admin Workspace)

> [!NOTE]
> All endpoints under `/api/v1/admin/*` are isolated from standard user routes; JWT authentication and `ADMIN` role-based authorization will be enforced in Phase 7.

- `GET /api/v1/admin/overview` — System statistics (`totalPlayers`, `totalFranchises`, `totalAuctions`, `totalUsers`, `databaseStatus`) and recent auctions/players.
- `POST /api/v1/admin/players` — Create player record.
- `PATCH /api/v1/admin/players/:id` — Update player metadata, simulation ratings, base price, or verification status.
- `DELETE /api/v1/admin/players/:id` — Deactivate player (`isActive: false`, `auctionAvailable: false`).
- `GET /api/v1/admin/players/export-csv` — Export active players as CSV.
- `POST /api/v1/admin/players/import-csv` — Bulk upsert players from CSV (`{ csvText, allowOverwriteVerified? }`). By default, skips overwriting existing `VERIFIED` records (`skippedVerified` count returned) unless `allowOverwriteVerified` is explicitly `true`.
- `PATCH /api/v1/admin/franchises/:code` — Update franchise AI personality, purse, or active status.
- `PATCH /api/v1/admin/seasons/:code` — Update season simulation rule presets.

---

## Planned Endpoints (Phase 7)

### Auth & Admin (Phase 7)
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `GET /api/v1/auth/me`
- `POST /api/v1/admin/players`
- `PATCH /api/v1/admin/players/:id`
- `DELETE /api/v1/admin/players/:id`
- `POST /api/v1/admin/players/import-csv`
- `GET /api/v1/admin/players/export-csv`
