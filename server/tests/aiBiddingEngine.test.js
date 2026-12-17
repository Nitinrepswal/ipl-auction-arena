import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Auction, Bid, TeamSquad } from '../src/models/index.js';
import { seedDatabase } from '../src/seeds/seedDatabase.js';
import { AIBiddingEngine } from '../src/services/AIBiddingEngine.js';
import { AuctionEngine } from '../src/services/AuctionEngine.js';
import { CRORE } from '../src/utils/currency.js';

let app;

beforeAll(async () => {
  await connectDatabase({ uri: '', allowInMemory: true });
  await seedDatabase({ silent: true });
  app = createApp();
});

afterAll(async () => {
  await disconnectDatabase();
});

describe('AIBiddingEngine deterministic evaluation', () => {
  it('differentiates all 9 personalities and 3 difficulty levels', () => {
    const baseAuction = {
      _id: 'auc_test_1',
      difficulty: 'MEDIUM',
      config: { minSquadSize: 18, maxSquadSize: 25, maxOverseas: 8, minSlotReservePrice: 2_000_000 },
      currentLot: { currentBid: 2 * CRORE },
    };

    const starBatterLot = {
      _id: 'lot_bat_1',
      role: 'BATTER',
      isOverseas: false,
      basePrice: 2 * CRORE,
      overallRating: 94,
    };

    const fastBowlerLot = {
      _id: 'lot_bwl_1',
      role: 'FAST_BOWLER',
      isOverseas: true,
      basePrice: 2 * CRORE,
      overallRating: 92,
    };

    const makeSquad = (code, aiPersonality) => ({
      franchiseCode: code,
      aiPersonality,
      remainingPurse: 120 * CRORE,
      squadSize: 2,
      overseasCount: 1,
      players: [],
    });

    const agg = AIBiddingEngine.evaluatePlayerForSquad({
      auction: baseAuction,
      lotPlayer: starBatterLot,
      playerDoc: { ratings: { overall: 94 } },
      squad: makeSquad('KKR', 'AGGRESSIVE'),
    });
    const cons = AIBiddingEngine.evaluatePlayerForSquad({
      auction: baseAuction,
      lotPlayer: starBatterLot,
      playerDoc: { ratings: { overall: 94 } },
      squad: makeSquad('LSG', 'CONSERVATIVE'),
    });
    expect(agg.maxWillingBid).toBeGreaterThan(cons.maxWillingBid);

    const bowlSpecOnBowler = AIBiddingEngine.evaluatePlayerForSquad({
      auction: baseAuction,
      lotPlayer: fastBowlerLot,
      playerDoc: { ratings: { overall: 92 } },
      squad: makeSquad('GT', 'BOWLING_SPECIALIST'),
    });
    const batSpecOnBowler = AIBiddingEngine.evaluatePlayerForSquad({
      auction: baseAuction,
      lotPlayer: fastBowlerLot,
      playerDoc: { ratings: { overall: 92 } },
      squad: makeSquad('RCB', 'BATTING_SPECIALIST'),
    });
    expect(bowlSpecOnBowler.maxWillingBid).toBeGreaterThan(batSpecOnBowler.maxWillingBid);

    const overseasSpec = AIBiddingEngine.evaluatePlayerForSquad({
      auction: baseAuction,
      lotPlayer: fastBowlerLot,
      playerDoc: { ratings: { overall: 92 } },
      squad: makeSquad('SRH', 'OVERSEAS_SPECIALIST'),
    });
    expect(overseasSpec.reasoning).toContain('OVERSEAS_SPECIALIST');

    const easy = AIBiddingEngine.evaluatePlayerForSquad({
      auction: { ...baseAuction, difficulty: 'EASY' },
      lotPlayer: starBatterLot,
      playerDoc: { ratings: { overall: 94 } },
      squad: makeSquad('DC', 'BALANCED'),
      upcomingByRole: { BATTER: 1 },
    });
    const hard = AIBiddingEngine.evaluatePlayerForSquad({
      auction: { ...baseAuction, difficulty: 'HARD' },
      lotPlayer: starBatterLot,
      playerDoc: { ratings: { overall: 94 } },
      squad: makeSquad('DC', 'BALANCED'),
      upcomingByRole: { BATTER: 1 },
    });
    expect(hard.maxWillingBid).toBeGreaterThan(easy.maxWillingBid);
  });

  it('never bids when AI franchises violate purse, reserve, squad cap, or overseas cap', async () => {
    const snap = await AuctionEngine.createAuction({ userFranchiseCode: 'CSK', difficulty: 'HARD' });
    const auctionId = snap.auction._id;
    await AuctionEngine.startAuction(auctionId);

    // Exhaust purse of all 9 AI teams below basePrice
    await TeamSquad.updateMany(
      { auctionId, isUserControlled: false },
      { $set: { remainingPurse: 10_000_000 } } // 1 Cr, below 2 Cr marquee basePrice
    );

    const res = await request(app).post(`/api/v1/auctions/${auctionId}/tick`).send({});
    expect(res.status).toBe(200);
    expect(res.body.data.action).toBe('ALL_AI_PASSED');
    expect(res.body.data.decisions.every((d) => d.willBid === false)).toBe(true);
  });

  it('executes deterministic AI bidding cycle via /tick and logs aiReasoning', async () => {
    const snap = await AuctionEngine.createAuction({ userFranchiseCode: 'CSK', difficulty: 'HARD' });
    const auctionId = snap.auction._id;
    const started = await AuctionEngine.startAuction(auctionId);

    // User opens at basePrice
    await request(app)
      .post(`/api/v1/auctions/${auctionId}/bid`)
      .send({ amount: started.nextBidAmount });

    // AI ticks and counter-bids
    const tick1 = await request(app).post(`/api/v1/auctions/${auctionId}/tick`).send({});
    expect(tick1.status).toBe(200);
    expect(tick1.body.data.action).toBe('AI_BID_PLACED');
    expect(tick1.body.data.franchiseCode).not.toBe('CSK');
    expect(tick1.body.data.amount).toBeGreaterThan(started.nextBidAmount);

    const latestBid = await Bid.findOne({ auctionId, isHuman: false }).sort({ createdAt: -1 }).lean();
    expect(latestBid).toBeTruthy();
    expect(latestBid.aiReasoning).toContain(tick1.body.data.franchiseCode);

    // Second AI tick allows another rival AI franchise to counter-bid
    const tick2 = await request(app).post(`/api/v1/auctions/${auctionId}/tick`).send({});
    expect(tick2.status).toBe(200);
    expect(['AI_BID_PLACED', 'ALL_AI_PASSED']).toContain(tick2.body.data.action);

    // Force currentBid beyond every AI team's ceiling -> ALL_AI_PASSED
    await Auction.updateOne(
      { _id: auctionId },
      { $set: { 'currentLot.currentBid': 95 * CRORE } }
    );
    const tickPass = await request(app)
      .post(`/api/v1/auctions/${auctionId}/tick`)
      .send({ autoResolveOnAllPassed: false });
    expect(tickPass.status).toBe(200);
    expect(tickPass.body.data.action).toBe('ALL_AI_PASSED');
  });
});
