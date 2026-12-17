import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { AuctionPlayer, Player } from '../src/models/index.js';
import { seedDatabase } from '../src/seeds/seedDatabase.js';
import { CRORE, LAKH } from '../src/utils/currency.js';

let app;

beforeAll(async () => {
  await connectDatabase({ uri: '', allowInMemory: true });
  await seedDatabase({ silent: true });
  app = createApp();
});

afterAll(async () => {
  await disconnectDatabase();
});

describe('TATA IPL 2027 Official Database, Two Modes, Pool Preview & AI Simulation', () => {
  it('imports all 296 official IPL 2027 updated auction list entries (covering the Dec 3 282-player list + 18 updates) with zero duplicate IDs', async () => {
    const officialAuctionPlayers = await Player.find({
      isActive: true,
      seasonAssociations: 'IPL_2027_OFFICIAL',
    }).lean();

    expect(officialAuctionPlayers).toHaveLength(296);

    const uniqueIds = new Set(officialAuctionPlayers.map((p) => p.uniquePlayerId));
    const srNos = new Set(officialAuctionPlayers.map((p) => p.listSrNo));
    const slugs = new Set(officialAuctionPlayers.map((p) => p.slug));
    expect(uniqueIds.size).toBe(296);
    expect(srNos.size).toBe(296);
    expect(slugs.size).toBe(296);

    const validBasePrices = new Set([200, 150, 125, 100, 75, 50, 40, 30].map((l) => l * LAKH));
    for (const p of officialAuctionPlayers) {
      expect(validBasePrices.has(p.basePrice)).toBe(true);
      expect(['BATTER', 'WICKETKEEPER', 'ALL_ROUNDER', 'FAST_BOWLER', 'SPIN_BOWLER']).toContain(p.role);
      expect(['Capped', 'Uncapped', 'Associate']).toContain(p.classification);
      expect(p.sourceDocument).toContain('TATA IPL 2027');
      expect(p.sourceUrl).toContain('iplt20.com');
    }

    const mayank = officialAuctionPlayers.find((p) => p.slug === 'mayank-agarwal');
    expect(mayank.listSrNo).toBe(283);
    expect(mayank.auctionSetCode).toBe('BA1');
    expect(mayank.basePrice).toBe(75 * LAKH);
    expect(mayank.dateOfBirth).toBe('1991-02-16');
  });

  it('creates an IPL_2027_OFFICIAL auction with 184 retained players excluded from the 296-player auction pool and exact team purses', async () => {
    const res = await request(app).post('/api/v1/auctions').send({
      userFranchiseCode: 'LSG',
      seasonCode: 'IPL_2027_OFFICIAL',
      format: 'MINI',
      difficulty: 'MEDIUM',
    });

    expect(res.status).toBe(201);
    const { auction, squads, progressCounts } = res.body.data;

    expect(progressCounts.RETAINED).toBe(184);
    expect(progressCounts.UPCOMING).toBe(296);

    const totalRemaining = squads.reduce((sum, s) => sum + s.remainingPurse, 0);
    expect(totalRemaining).toBe(29795 * LAKH); // ₹297.95 Cr exact BCCI remaining purse sum

    const lsg = squads.find((s) => s.franchiseCode === 'LSG');
    const gt = squads.find((s) => s.franchiseCode === 'GT');
    const csk = squads.find((s) => s.franchiseCode === 'CSK');
    expect(lsg.squadSize).toBe(18);
    expect(lsg.remainingPurse).toBe(4745 * LAKH);
    expect(gt.squadSize).toBe(22);
    expect(gt.remainingPurse).toBe(875 * LAKH);
    expect(csk.squadSize).toBe(19);
    expect(csk.remainingPurse).toBe(2805 * LAKH);

    // Ensure zero retained players appear in UPCOMING
    const retainedNames = new Set(squads.flatMap((s) => s.players.map((p) => p.name)));
    const upcomingDocs = await AuctionPlayer.find({ auctionId: auction._id, status: 'UPCOMING' })
      .populate('playerId', 'name')
      .lean();
    expect(upcomingDocs).toHaveLength(296);
    for (const ap of upcomingDocs) {
      expect(retainedNames.has(ap.playerId.name)).toBe(false);
    }
  });

  it('creates a separate CUSTOM_MEGA fantasy auction with 450+ all-era players and RTM enabled', async () => {
    const res = await request(app).post('/api/v1/auctions').send({
      userFranchiseCode: 'CSK',
      seasonCode: 'CUSTOM_MEGA',
      format: 'MEGA',
      difficulty: 'HARD',
    });

    expect(res.status).toBe(201);
    const { auction, progressCounts } = res.body.data;
    expect(auction.config.rtmEnabled).toBe(true);
    expect(auction.config.startingPurse).toBe(120 * CRORE);
    expect(progressCounts.RETAINED).toBe(0);
    expect(progressCounts.UPCOMING).toBeGreaterThanOrEqual(450);
  });

  it('supports paginated filters, classification/basePrice/set filtering, and /players/pool-summary preview API', async () => {
    const summaryRes = await request(app).get('/api/v1/players/pool-summary?season=IPL_2027_OFFICIAL');
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.totalEligible).toBe(296);
    expect(summaryRes.body.data.retainedExcludedCount).toBe(184);
    expect(summaryRes.body.data.byNationality.indian + summaryRes.body.data.byNationality.overseas).toBe(296);
    expect(summaryRes.body.data.sets.length).toBeGreaterThanOrEqual(15);

    const uncappedRes = await request(app).get(
      '/api/v1/players?season=IPL_2027_OFFICIAL&classification=Uncapped&basePriceLakhs=30&limit=20&page=1'
    );
    expect(uncappedRes.status).toBe(200);
    expect(uncappedRes.body.meta.total).toBeGreaterThanOrEqual(190);
    expect(uncappedRes.body.data).toHaveLength(20);
    for (const p of uncappedRes.body.data) {
      expect(p.classification).toBe('Uncapped');
      expect(p.basePrice).toBe(30 * LAKH);
    }

    const assocRes = await request(app).get('/api/v1/players?season=IPL_2027_OFFICIAL&classification=Associate');
    expect(assocRes.status).toBe(200);
    expect(assocRes.body.meta.total).toBe(2);
  });

  it('runs multiple AI/human bidding rounds on IPL_2027_OFFICIAL without violating squad/overseas/purse limits', async () => {
    const createRes = await request(app).post('/api/v1/auctions').send({
      userFranchiseCode: 'LSG',
      seasonCode: 'IPL_2027_OFFICIAL',
      format: 'MINI',
      difficulty: 'MEDIUM',
      configOverrides: { lotDurationSeconds: 10 },
    });
    const auctionId = createRes.body.data.auction._id;
    const startRes = await request(app).post(`/api/v1/auctions/${auctionId}/start`);
    expect(startRes.status).toBe(200);

    // Run 3 lots through AI tick + human bid/pass + expire resolution
    for (let lot = 0; lot < 3; lot += 1) {
      await request(app).post(`/api/v1/auctions/${auctionId}/tick`);
      await request(app).post(`/api/v1/auctions/${auctionId}/pass`);
      const resolveRes = await request(app)
        .post(`/api/v1/auctions/${auctionId}/resolve`)
        .send({ forceExpire: true });
      expect(resolveRes.status).toBe(200);
      expect(['PLAYER_SOLD', 'PLAYER_UNSOLD']).toContain(resolveRes.body.data.auction.status);

      const squads = resolveRes.body.data.squads;
      for (const sq of squads) {
        expect(sq.remainingPurse).toBeGreaterThanOrEqual(0);
        expect(sq.squadSize).toBeLessThanOrEqual(25);
        expect(sq.overseasCount).toBeLessThanOrEqual(8);
      }

      const nextRes = await request(app).post(`/api/v1/auctions/${auctionId}/next`);
      expect(nextRes.status).toBe(200);
    }
  });
});
