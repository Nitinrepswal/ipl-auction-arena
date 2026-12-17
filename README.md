# IPL Auction Arena

An interactive 3D broadcast-style Indian Premier League (IPL) auction simulation game built with React, Vite, Three.js / React Three Fiber, Node.js, Express, and MongoDB/Mongoose.

- **Open & Play**: No login or admin panels required.
- **Per-Device History**: Auction sessions and history are saved privately per browser/device (`deviceId` + `localStorage`).
- **Authentic 3D Broadcast Arena**: Curved 4-panel stage LED wall, standing Auctioneer under an illuminated halo canopy, Live Presenters & Governing Council desks, all 10 franchise pods with Wikipedia crest logos, verified 2026/2027 leadership nameplates, and physical in-hand team paddle lifts.

---

## Play Directly via GitHub Pages (Shareable Link)

This repository includes an automatic GitHub Pages workflow (`.github/workflows/deploy-pages.yml`) and a bundled static game engine (`browserAuctionEngine`) + IPL 2027 dataset (`client/public/data/ipl_game_seed.json`) so the entire 3D auction runs right inside the browser with no backend server required:

1. Push the repository to GitHub (`main` or `ipl-auction-game`).
2. In your GitHub repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Wait ~30 seconds for the **Deploy to GitHub Pages** workflow to finish — your playable shareable URL (`https://<your-username>.github.io/<repo-name>/`) will appear right at the top of **Settings → Pages** and in the workflow summary!

---

## Run Directly on GitHub (GitHub Codespaces)

GitHub itself hosts repositories rather than live Node.js processes, so to play directly from GitHub:

1. Open your repository on GitHub and click **Code → Codespaces → Create codespace**.
2. Once the terminal finishes running `npm run setup && npm run build`, start the game:
   ```bash
   npm start
   ```
3. Open the forwarded port **5001** browser preview when prompted.

---

## Quick Local Run (After `git clone`)

Zero `.env` or external database setup is needed—if `MONGODB_URI` is unset, the server automatically starts an isolated in-memory MongoDB instance and seeds all 10 franchises, 6 seasons, and 488 players.

```bash
npm run setup
npm run build
npm start
```

Then open **http://localhost:5001**.

### Development Mode (Hot Reload)

```bash
npm run dev
```

- Frontend (Vite HMR): `http://localhost:5173`
- Backend API: `http://localhost:5001/api/v1`

---

## Optional: MongoDB Atlas Persistence

Copy `.env.example` to `.env` and set your connection string if you want auctions persisted to an external MongoDB / Atlas database:

```env
PORT=5001
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/ipl_auction_arena
USE_IN_MEMORY_DB=true
```

---

## Tests & Linting

```bash
npm run lint
npm test
```

- Automated CI runs lint, client Vitest, server Vitest, and Vite production build on every push via `.github/workflows/ci.yml`.
- For single-click cloud hosting from GitHub, [`render.yaml`](./render.yaml) and [`Dockerfile`](./Dockerfile) are included.
