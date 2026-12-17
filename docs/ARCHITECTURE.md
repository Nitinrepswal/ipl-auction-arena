# IPL Auction Arena — Architecture & Implementation Plan (Phase 0)

## 1. Product & Architectural Overview

**IPL Auction Arena** is a full-stack, server-authoritative cricket auction simulation game. The initial release is single-player (1 human franchise vs. 9 AI-controlled franchises), designed cleanly so that multiplayer, public matchmaking, and private auction rooms can be layered onto the exact same auction engine without rewriting core state transitions or validation.

### Core Architectural Principles
1. **Server-Authoritative State Machine**: All auction lifecycle transitions, countdown deadlines, bid increment validations, purse deductions, and squad assignments happen strictly on the backend inside atomic/transactional operations. The browser is a view/intent client only.
2. **Integer Currency Representation**: All monetary values (purses, base prices, increments, bid amounts, sale prices) are stored and computed in integer **INR Rupees** (`Number` safe integers up to `9e15`, e.g., ₹1 Crore = `10_000_000`, ₹1 Lakh = `100_000`). Floating-point currency math is strictly forbidden. Formatted display helpers convert integers to `₹X Cr` / `₹Y L` solely at presentation time.
3. **Separation of Master vs. Auction Data**: Master `Player`, `Franchise`, and `Season` records remain immutable during gameplay. Per-auction state lives in `Auction`, `AuctionPlayer`, `TeamSquad`, `Bid`, and `AuctionResult`.
4. **Verified Facts vs. Simulation Ratings**: Real player metadata (name, country, role, batting/bowling styles, verified season association, data source, verification status) is explicitly separated from game-generated simulation attributes (`ratings`, `aiValuation`).
5. **Multiplayer-Ready Engine Boundary**: The `AuctionEngine` service accepts an `actor` (`userId` or `aiFranchiseId`) and emits domain events (`player:announced`, `bid:placed`, `player:sold`, `player:unsold`, `auction:completed`). In Phase 1–7, REST polling / SSE or optional Socket.IO reads the persisted `Auction` state; in future multiplayer, the same engine methods simply receive authenticated socket commands from multiple human actors.

---

## 2. Monorepo Workspace Structure

```text
ipl-auction-arena/
├── client/                     # React + Vite + Tailwind CSS frontend
│   ├── public/
│   ├── src/
│   │   ├── api/                # Typed HTTP client wrappers
│   │   ├── assets/             # Custom SVG franchise crests & stadium visuals
│   │   ├── components/         # Reusable UI (Navbar, Footer, FranchiseCard, Skeleton, Modal)
│   │   ├── context/            # App/Auth/Theme state
│   │   ├── pages/              # Route pages (Landing, Franchises, Dashboard, AuctionRoom, etc.)
│   │   ├── utils/              # Currency formatters (INR -> Cr/L), role helpers
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── tailwind.config.js
│   └── package.json
├── server/                     # Node.js + Express + Mongoose backend
│   ├── src/
│   │   ├── config/             # Env validation, DB connection, constants
│   │   ├── controllers/        # HTTP request/response handlers
│   │   ├── middleware/         # Error handler, auth, rate limiter, validation
│   │   ├── models/             # Mongoose schemas (9 core collections)
│   │   ├── routes/             # Express routers (/api/v1/...)
│   │   ├── seeds/              # Verified franchises, seasons, initial player dataset
│   │   ├── services/           # AuctionEngine, AIBiddingEngine, SquadRatingEngine
│   │   ├── utils/              # Currency math, logger, CSV parser
│   │   ├── app.js              # Express app factory (testable without listening)
│   │   └── server.js           # Entry point
│   ├── tests/                  # Vitest + Supertest + mongodb-memory-server tests
│   └── package.json
├── docs/                       # Architecture, schema, API, game rules, project status
├── .env.example
├── .gitignore
└── package.json                # Root workspace scripts (dev, test, build, lint)
```

---

## 3. Auction State Machine

The backend enforces strict state transitions for every `Auction` document:

```mermaid
stateDiagram-v2
    [*] --> CREATED: Create auction config
    CREATED --> READY: Initialize players, sets, retentions & squads
    READY --> IN_PROGRESS: Start auction / announce first player
    IN_PROGRESS --> PLAYER_SOLD: Countdown expires with valid highest bid (or RTM resolved)
    IN_PROGRESS --> PLAYER_UNSOLD: Countdown expires with no bids / all franchises passed
    IN_PROGRESS --> PAUSED: User pauses / disconnects
    PAUSED --> IN_PROGRESS: User resumes auction
    PLAYER_SOLD --> IN_PROGRESS: Advance to next player in active set
    PLAYER_UNSOLD --> IN_PROGRESS: Advance to next player in active set
    PLAYER_SOLD --> COMPLETED: No remaining players & all squads valid (or user finishes)
    PLAYER_UNSOLD --> IN_PROGRESS: Trigger accelerated / unsold round
    PLAYER_UNSOLD --> COMPLETED: No remaining rounds
    COMPLETED --> [*]
```

### Per-Player Lot Lifecycle
1. Engine selects next `AuctionPlayer` (`status: UPCOMING` -> `ON_BLOCK`), sets `lotStartedAt` and `lotExpiresAt`.
2. Engine broadcasts/returns player metadata, base price, and next valid bid increment.
3. Human user submits `POST /auctions/:id/bid` or `POST /auctions/:id/pass`; AI engine evaluates synchronously/on-tick and places deterministic AI bids up to each franchise's computed valuation ceiling.
4. Every accepted bid updates `Auction.currentLot` (`highestBid`, `highestBidderFranchiseId`), inserts an immutable `Bid` document, and resets the countdown extension window.
5. On lot close (`lotExpiresAt` reached or all opposing teams passed/ineligible):
   - **If `highestBidderFranchiseId` exists**: Execute atomic update/transaction -> mark `AuctionPlayer` `SOLD`, debit `TeamSquad.remainingPurse`, append player to `TeamSquad.players`, increment `overseasCount`, update state to `PLAYER_SOLD`. (In Mega Auction with RTM enabled, check eligible RTM franchise decision before finalizing.)
   - **If no bids**: Mark `AuctionPlayer` `UNSOLD`, update state to `PLAYER_UNSOLD`.
6. Advance to next `AuctionPlayer` or `COMPLETED` + generate `AuctionResult` snapshot.

---

## 4. Database Relationships Overview

- `User` (1) ──< `Auction` (many)
- `Season` (1) ──< `Player` (via `seasonAssociations`), `Auction` (many)
- `Franchise` (10 master records) ──< `TeamSquad` (10 per `Auction`), `Bid` (many)
- `Auction` (1) ──< `AuctionPlayer` (many, snapshots base price/set/status), `TeamSquad` (10), `Bid` (many), `AuctionResult` (1)
- `Player` (1) ──< `AuctionPlayer` (many)

Full field specifications and indexes are documented in [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md).

---

## 5. Dependencies & Justification

### Backend
- `express`: Lightweight, standard REST server.
- `mongoose`: Schema validation, indexes, transactions against MongoDB Atlas.
- `dotenv`: Environment configuration.
- `cors`, `helmet`, `express-rate-limit`: Security headers, CORS control, endpoint rate limiting.
- `bcryptjs`, `jsonwebtoken`: Password hashing and stateless JWT auth (Phase 7 / auth routes).
- `csv-parse`, `csv-stringify` (or lightweight built-in RFC-4180 parser): CSV import/export in Admin.
- Dev/Test: `vitest`, `supertest`, `mongodb-memory-server`, `nodemon`.

### Frontend
- `react`, `react-dom`, `react-router-dom`: UI and routing.
- `vite`, `@vitejs/plugin-react`: Fast dev server and production bundler.
- `tailwindcss`, `postcss`, `autoprefixer`: Utility-first dark stadium theme.
- `lucide-react`: Clean, consistent vector icons.
- Dev/Test: `eslint`, `vitest`, `@testing-library/react`, `@playwright/test`.

No paid APIs, external LLM APIs, or proprietary asset dependencies are used.

---

## 6. Key Risks & Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| **Concurrent bid race conditions / double spend** | Purse corruption or duplicate player purchase | Server-side per-auction mutex/queue + Mongoose optimistic locking (`__v` / atomic `$inc` with purse guard) and transactions when replica set is available. |
| **Floating-point rupee rounding errors** | Off-by-one purse mismatches | Enforce integer Rupees (`Math.round`, integer schema validators) everywhere in backend and tests. |
| **Unverified or fabricated player data** | Violates factual accuracy rules | Seed only well-documented IPL stars with explicit `dataSource` and `verificationStatus` (`VERIFIED` / `PROVISIONAL` / `SIMULATED_RATING`), clearly separating real facts from simulated 1–100 ratings. |
| **Local MongoDB absent in dev/CI** | Cannot run tests or local server without Atlas credentials | Support `MONGODB_URI` for MongoDB Atlas as primary, plus `mongodb-memory-server` in test suite and optional `USE_IN_MEMORY_DB=true` dev fallback (explicitly logged). |
| **AI bidding loops or deadlocks** | Stalled auction or runaway bids | Deterministic ceiling calculation per AI franchise per player + hard validation against purse and `minRemainingBudget` reserve (`remainingSlotsNeeded * minBasePrice`). |

---

## 7. Phased Implementation Roadmap

- **Phase 0 (Completed)**: Workspace inspection, architecture, schema, rules, API spec, checklist.
- **Phase 1 (Current Target)**: Backend & frontend scaffolding, MongoDB connection, `/api/v1/health`, Franchise & Player models, verified seed data (10 franchises + initial verified player dataset), shared UI shell, Landing page, Franchise Selection page, initial tests & browser verification.
- **Phase 2**: Core `AuctionEngine` state machine, bid increment rules, lot countdown, atomic sale/unsold handling, backend engine tests.
- **Phase 3**: Deterministic AI Bidding Engine (9 personalities, Easy/Medium/Hard difficulty, debug decision logs).
- **Phase 4**: Mega Auction (retentions, RTM, sets, unsold round) & Mini Auction (existing squads, releases, vacancies).
- **Phase 5**: Squad Management, Playing XI builder, Squad Validation, and Squad Rating Engine + Results page.
- **Phase 6**: Remaining UI pages (Dashboard, Format/Config, Live Auction Room, My Squad, History, Player DB, Admin), polish, responsive UX, Playwright flows.
- **Phase 7**: JWT Auth, Admin RBAC, Save & Resume recovery, rate limiting, security audit.
- **Phase 8**: Full regression suite, production build, README, deployment guide.
