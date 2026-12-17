import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Auction, AuctionPlayer, Bid, TeamSquad } from '../src/models/index.js';
import { seedDatabase } from '../src/seeds/seedDatabase.js';
import { AuctionEngine } from '../src/services/AuctionEngine.js';
import {
  calculateRequiredPurseReserve,
  getIncrementForAmount,
} from '../src/services/auctionRules.js';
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

describe('Bid increment slabs & reserve calculations', () => {
  it('computes correct increment steps across all 5 INR slabs', () => {
    expect(getIncrementForAmount(50 * LAKH)).toBe(5 * LAKH);
    expect(getIncrementForAmount(95 * LAKH)).toBe(5 * LAKH);
    expect(getIncrementForAmount(1 * CRORE)).toBe(10 * LAKH);
    expect(getIncrementForAmount(190 * LAKH)).toBe(10 * LAKH);
    expect(getIncrementForAmount(2 * CRORE)).toBe(20 * LAKH);
    expect(getIncrementForAmount(480 * LAKH)).toBe(20 * LAKH);
    expect(getIncrementForAmount(5 * CRORE)).toBe(25 * LAKH);
    expect(getIncrementForAmount(975 * LAKH)).toBe(25 * LAKH);
    expect(getIncrementForAmount(10 * CRORE)).toBe(50 * LAKH);
    expect(getIncrementForAmount(18 * CRORE)).toBe(50 * LAKH);
  });

  it('calculates mandatory minimum squad reserve accurately', () => {
    expect(calculateRequiredPurseReserve({ squadSize: 0, minSquadSize: 18 })).toBe(17 * 20 * LAKH);
    expect(calculateRequiredPurseReserve({ squadSize: 16, minSquadSize: 18 })).toBe(1 * 20 * LAKH);
    expect(calculateRequiredPurseReserve({ squadSize: 17, minSquadSize: 18 })).toBe(0);
    expect(calculateRequiredPurseReserve({ squadSize: 18, minSquadSize: 18 })).toBe(0);
  });
});

describe('AuctionEngine state machine & REST APIs', () => {
  it('creates, starts, bids, sells, marks unsold, pauses, and resumes cleanly', async () => {
    // Create auction for CSK
    const createRes = await request(app)
      .post('/api/v1/auctions')
      .send({ userFranchiseCode: 'CSK', format: 'MEGA', difficulty: 'MEDIUM' });

    expect(createRes.status).toBe(201);
    const auctionId = createRes.body.data.auction._id;
    expect(createRes.body.data.auction.status).toBe('READY');
    expect(createRes.body.data.squads).toHaveLength(10);

    // Reject bid before start
    const preStartBid = await request(app)
      .post(`/api/v1/auctions/${auctionId}/bid`)
      .send({ amount: 2 * CRORE });
    expect(preStartBid.status).toBe(409);

    // Start auction
    const startRes = await request(app).post(`/api/v1/auctions/${auctionId}/start`);
    expect(startRes.status).toBe(200);
    expect(startRes.body.data.auction.status).toBe('IN_PROGRESS');
    expect(startRes.body.data.currentPlayer.status).toBe('ON_BLOCK');

    const basePrice = startRes.body.data.currentPlayer.basePrice;
    expect(startRes.body.data.nextBidAmount).toBe(basePrice);

    // Reject under-increment bid
    const badBid = await request(app)
      .post(`/api/v1/auctions/${auctionId}/bid`)
      .send({ amount: basePrice - 5 * LAKH });
    expect(badBid.status).toBe(400);
    expect(badBid.body.error.code).toBe('BID_BELOW_INCREMENT');

    // User (CSK) places valid opening bid
    const openBidRes = await request(app)
      .post(`/api/v1/auctions/${auctionId}/bid`)
      .send({ amount: basePrice });
    expect(openBidRes.status).toBe(200);
    expect(openBidRes.body.data.auction.currentLot.currentBid).toBe(basePrice);
    expect(openBidRes.body.data.nextBidAmount).toBe(basePrice + getIncrementForAmount(basePrice));

    // User cannot outbid themselves
    const selfOutbid = await request(app)
      .post(`/api/v1/auctions/${auctionId}/bid`)
      .send({ amount: openBidRes.body.data.nextBidAmount });
    expect(selfOutbid.status).toBe(409);
    expect(selfOutbid.body.error.code).toBe('ALREADY_HIGHEST_BIDDER');

    // Rival AI franchise (MI) bids via Engine
    const miSquad = openBidRes.body.data.squads.find((s) => s.franchiseCode === 'MI');
    const miBidAmount = openBidRes.body.data.nextBidAmount;
    const miBidRes = await AuctionEngine.placeBid({
      auctionId,
      franchiseId: miSquad.franchiseId._id,
      amount: miBidAmount,
      isHuman: false,
      aiReasoning: 'Test MI counter-bid',
    });
    expect(miBidRes.auction.currentLot.currentBid).toBe(miBidAmount);

    // Pause and resume preserves countdown
    const pauseRes = await request(app).post(`/api/v1/auctions/${auctionId}/pause`);
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.data.auction.status).toBe('PAUSED');

    const pausedBid = await request(app)
      .post(`/api/v1/auctions/${auctionId}/bid`)
      .send({ amount: miBidRes.nextBidAmount });
    expect(pausedBid.status).toBe(409);

    const resumeRes = await request(app).post(`/api/v1/auctions/${auctionId}/resume`);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.data.auction.status).toBe('IN_PROGRESS');

    // Resolve lot (forceExpire for test) -> PLAYER_SOLD to MI
    const resolveRes = await request(app)
      .post(`/api/v1/auctions/${auctionId}/resolve`)
      .send({ forceExpire: true });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.auction.status).toBe('PLAYER_SOLD');

    const updatedMi = resolveRes.body.data.squads.find((s) => s.franchiseCode === 'MI');
    expect(updatedMi.squadSize).toBe(1);
    expect(updatedMi.totalSpent).toBe(miBidAmount);
    expect(updatedMi.remainingPurse).toBe(120 * CRORE - miBidAmount);

    // Advance to next player -> pass & resolve with no bids -> PLAYER_UNSOLD
    const nextRes = await request(app).post(`/api/v1/auctions/${auctionId}/next`);
    expect(nextRes.status).toBe(200);
    expect(nextRes.body.data.auction.status).toBe('IN_PROGRESS');
    expect(nextRes.body.data.auction.currentLot.lotNumber).toBe(2);

    const passRes = await request(app).post(`/api/v1/auctions/${auctionId}/pass`).send({});
    expect(passRes.status).toBe(200);
    expect(passRes.body.data.auction.currentLot.passedFranchiseIds).toHaveLength(1);

    const passedBidRes = await request(app)
      .post(`/api/v1/auctions/${auctionId}/bid`)
      .send({ amount: nextRes.body.data.nextBidAmount });
    expect(passedBidRes.status).toBe(409);
    expect(passedBidRes.body.error.code).toBe('FRANCHISE_PASSED');

    const unsoldRes = await request(app)
      .post(`/api/v1/auctions/${auctionId}/resolve`)
      .send({ forceExpire: true });
    expect(unsoldRes.status).toBe(200);
    expect(unsoldRes.body.data.auction.status).toBe('PLAYER_UNSOLD');
    expect(unsoldRes.body.data.progressCounts.UNSOLD).toBe(1);
    expect(unsoldRes.body.data.progressCounts.SOLD).toBe(1);
  });

  it('prevents concurrent duplicate bids and duplicate player sales', async () => {
    const snap = await AuctionEngine.createAuction({ userFranchiseCode: 'RCB' });
    const auctionId = snap.auction._id;
    const started = await AuctionEngine.startAuction(auctionId);

    const csk = started.squads.find((s) => s.franchiseCode === 'CSK');
    const mi = started.squads.find((s) => s.franchiseCode === 'MI');
    const openingAmount = started.nextBidAmount;

    // Two franchises fire exact same opening bid simultaneously
    const results = await Promise.allSettled([
      AuctionEngine.placeBid({
        auctionId,
        franchiseId: csk.franchiseId._id,
        amount: openingAmount,
        isHuman: false,
      }),
      AuctionEngine.placeBid({
        auctionId,
        franchiseId: mi.franchiseId._id,
        amount: openingAmount,
        isHuman: false,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const bidCount = await Bid.countDocuments({ auctionId });
    expect(bidCount).toBe(1);

    // Concurrent resolve attempts: only one may succeed
    const resolveResults = await Promise.allSettled([
      AuctionEngine.resolveCurrentLot(auctionId, { forceExpire: true }),
      AuctionEngine.resolveCurrentLot(auctionId, { forceExpire: true }),
    ]);

    expect(resolveResults.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(resolveResults.filter((r) => r.status === 'rejected')).toHaveLength(1);

    const soldPlayers = await AuctionPlayer.find({ auctionId, status: 'SOLD' });
    expect(soldPlayers).toHaveLength(1);
  });

  it('enforces squad cap, overseas cap, purse reserve, and COMPLETED state', async () => {
    const snap = await AuctionEngine.createAuction({
      userFranchiseCode: 'KKR',
      configOverrides: {
        startingPurse: 10 * CRORE,
        minSquadSize: 3,
        maxSquadSize: 3,
        maxOverseas: 1,
        minSlotReservePrice: 2 * CRORE,
      },
    });
    const auctionId = snap.auction._id;
    const started = await AuctionEngine.startAuction(auctionId);
    const kkrId = started.auction.userFranchiseId;

    // With 10 Cr purse, minSquadSize=3, minSlotReservePrice=2 Cr:
    // Buying 1st player leaves 2 mandatory slots -> must keep >= 4 Cr -> max bid 6 Cr.
    // Force currentBid near 7 Cr to confirm PURSE_RESERVE_VIOLATION
    await Auction.updateOne(
      { _id: auctionId },
      {
        $set: {
          'currentLot.currentBid': 650 * LAKH,
          'currentLot.highestBidderFranchiseId': started.squads.find((s) => s.franchiseCode === 'DC').franchiseId._id,
        },
      }
    );
    await expect(
      AuctionEngine.placeBid({
        auctionId,
        franchiseId: kkrId,
        amount: 675 * LAKH,
        isHuman: true,
      })
    ).rejects.toMatchObject({ code: 'PURSE_RESERVE_VIOLATION' });

    // Force KKR overseasCount = 1 and ensure overseas player bid is rejected
    await TeamSquad.updateOne(
      { auctionId, franchiseId: kkrId },
      { $set: { overseasCount: 1 } }
    );
    await AuctionPlayer.updateOne(
      { _id: started.currentPlayer.auctionPlayerId },
      { $set: { isOverseas: true } }
    );
    await Auction.updateOne(
      { _id: auctionId },
      { $set: { 'currentLot.highestBidderFranchiseId': null, 'currentLot.currentBid': 2 * CRORE } }
    );

    await expect(
      AuctionEngine.placeBid({
        auctionId,
        franchiseId: kkrId,
        amount: 2 * CRORE,
        isHuman: true,
      })
    ).rejects.toMatchObject({ code: 'OVERSEAS_LIMIT_REACHED' });

    // Force squadSize = 3 -> SQUAD_FULL
    await TeamSquad.updateOne(
      { auctionId, franchiseId: kkrId },
      { $set: { overseasCount: 0, squadSize: 3 } }
    );
    await expect(
      AuctionEngine.placeBid({
        auctionId,
        franchiseId: kkrId,
        amount: 2 * CRORE,
        isHuman: true,
      })
    ).rejects.toMatchObject({ code: 'SQUAD_FULL' });

    // Mark all remaining UPCOMING players as UNSOLD and verify advanceToNextPlayer -> COMPLETED
    await AuctionPlayer.updateMany({ auctionId, status: 'UPCOMING' }, { $set: { status: 'UNSOLD' } });
    await AuctionEngine.resolveCurrentLot(auctionId, { forceExpire: true });
    const completed = await AuctionEngine.advanceToNextPlayer(auctionId);
    expect(completed.auction.status).toBe('COMPLETED');
    expect(completed.auction.completedAt).toBeTruthy();
  });
});
