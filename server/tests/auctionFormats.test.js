import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { AuctionPlayer, Bid, Player } from '../src/models/index.js';
import { seedDatabase } from '../src/seeds/seedDatabase.js';
import { AuctionEngine } from '../src/services/AuctionEngine.js';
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

describe('Phase 4 — Mega Auction format', () => {
  it('supports Mega retentions, RTM exercise & decline, sets summary, and unsold/accelerated rounds', async () => {
    const kohli = await Player.findOne({ slug: 'virat-kohli' }).lean();
    const rohit = await Player.findOne({ slug: 'rohit-sharma' }).lean();
    const bumrah = await Player.findOne({ slug: 'jasprit-bumrah' }).lean();

    const createRes = await request(app)
      .post('/api/v1/auctions')
      .send({
        userFranchiseCode: 'RCB',
        format: 'MEGA',
        difficulty: 'MEDIUM',
        configOverrides: { maxRetentions: 2, maxRtmCards: 2 },
      });

    expect(createRes.status).toBe(201);
    const auctionId = createRes.body.data.auction._id;
    expect(createRes.body.data.setsSummary.length).toBeGreaterThanOrEqual(5);

    // Reject duplicate playerIds in retention
    const dupRet = await request(app)
      .post(`/api/v1/auctions/${auctionId}/retentions`)
      .send({ playerIds: [kohli._id, kohli._id] });
    expect(dupRet.status).toBe(400);
    expect(dupRet.body.error.code).toBe('DUPLICATE_PLAYER_IDS');

    // Reject exceeding maxRetentions (2)
    const tooManyRet = await request(app)
      .post(`/api/v1/auctions/${auctionId}/retentions`)
      .send({ playerIds: [kohli._id, rohit._id, bumrah._id] });
    expect(tooManyRet.status).toBe(409);
    expect(tooManyRet.body.error.code).toBe('MAX_RETENTIONS_EXCEEDED');

    // Apply valid 2 retentions (18 Cr + 14 Cr = 32 Cr)
    const retRes = await request(app)
      .post(`/api/v1/auctions/${auctionId}/retentions`)
      .send({ playerIds: [kohli._id, rohit._id] });
    expect(retRes.status).toBe(200);

    const rcbSquad = retRes.body.data.squads.find((s) => s.franchiseCode === 'RCB');
    expect(rcbSquad.squadSize).toBe(2);
    expect(rcbSquad.totalSpent).toBe(32 * CRORE);
    expect(rcbSquad.remainingPurse).toBe(88 * CRORE);
    expect(rcbSquad.rtmCardsRemaining).toBe(0); // maxRetentions(2) - 2 = 0

    // Re-create clean Mega Auction for RTM + Unsold/Accelerated round test
    const rtmCreate = await request(app)
      .post('/api/v1/auctions')
      .send({
        userFranchiseCode: 'CSK',
        format: 'MEGA',
        difficulty: 'MEDIUM',
        configOverrides: { maxRetentions: 6, maxRtmCards: 2 },
      });
    const rtmAuctionId = rtmCreate.body.data.auction._id;

    // Assign RTM eligibility on top MARQUEE UPCOMING players to CSK
    const upcomingAps = await AuctionPlayer.find({ auctionId: rtmAuctionId, status: 'UPCOMING' })
      .sort({ setOrder: 1, overallRating: -1, _id: 1 })
      .lean();
    const assignRes = await request(app)
      .post(`/api/v1/auctions/${rtmAuctionId}/rtm-assignments`)
      .send({
        assignments: upcomingAps.slice(0, 5).map((ap) => ({
          playerId: ap.playerId,
          franchiseCode: 'CSK',
        })),
      });
    expect(assignRes.status).toBe(200);

    // Start auction -> MI (AI) bids on Lot 1 -> resolve enters pendingRtm
    const started = await AuctionEngine.startAuction(rtmAuctionId);
    const miSquad = started.squads.find((s) => s.franchiseCode === 'MI');
    await AuctionEngine.placeBid({
      auctionId: rtmAuctionId,
      franchiseId: miSquad.franchiseId._id,
      amount: started.nextBidAmount,
      isHuman: false,
    });

    const pendingRtmRes = await request(app)
      .post(`/api/v1/auctions/${rtmAuctionId}/resolve`)
      .send({ forceExpire: true });
    expect(pendingRtmRes.status).toBe(200);
    expect(pendingRtmRes.body.data.auction.status).toBe('IN_PROGRESS');
    expect(pendingRtmRes.body.data.auction.currentLot.pendingRtm.active).toBe(true);

    // Bidding while RTM is pending must be rejected
    const blockedBid = await request(app)
      .post(`/api/v1/auctions/${rtmAuctionId}/bid`)
      .send({ amount: started.nextBidAmount + 20 * LAKH });
    expect(blockedBid.status).toBe(409);
    expect(blockedBid.body.error.code).toBe('RTM_DECISION_PENDING');

    // CSK exercises RTM -> player sold to CSK, RTM card decremented to 1
    const rtmUseRes = await request(app)
      .post(`/api/v1/auctions/${rtmAuctionId}/rtm`)
      .send({ decision: 'USE' });
    expect(rtmUseRes.status).toBe(200);
    expect(rtmUseRes.body.data.auction.status).toBe('PLAYER_SOLD');

    const cskAfterRtm = rtmUseRes.body.data.squads.find((s) => s.franchiseCode === 'CSK');
    expect(cskAfterRtm.squadSize).toBe(1);
    expect(cskAfterRtm.rtmCardsRemaining).toBe(1);

    const rtmBid = await Bid.findOne({ auctionId: rtmAuctionId, bidType: 'RTM_MATCH' }).lean();
    expect(rtmBid).toBeTruthy();

    // Advance to Lot 2 -> resolve with no bids (UNSOLD) -> trigger accelerated unsold round at 50% discount
    const lot2 = await request(app).post(`/api/v1/auctions/${rtmAuctionId}/next`);
    const lot2PlayerId = lot2.body.data.currentPlayer.player._id;
    const lot2OrigBase = lot2.body.data.currentPlayer.basePrice;

    const unsoldRes = await request(app)
      .post(`/api/v1/auctions/${rtmAuctionId}/resolve`)
      .send({ forceExpire: true });
    expect(unsoldRes.body.data.auction.status).toBe('PLAYER_UNSOLD');

    // Reject releases in MEGA format
    const badRelease = await request(app)
      .post(`/api/v1/auctions/${rtmAuctionId}/releases`)
      .send({ playerIds: [lot2PlayerId] });
    expect(badRelease.status).toBe(400);
    expect(badRelease.body.error.code).toBe('INVALID_FORMAT_OPERATION');

    // Mark remaining UPCOMING players UNSOLD so our accelerated lot comes up first
    await AuctionPlayer.updateMany(
      { auctionId: rtmAuctionId, status: 'UPCOMING' },
      { $set: { status: 'SOLD' } }
    );

    const accelRes = await request(app)
      .post(`/api/v1/auctions/${rtmAuctionId}/unsold-round`)
      .send({ accelerated: true, playerIds: [lot2PlayerId], basePriceDiscountPercent: 50 });

    expect(accelRes.status).toBe(200);
    expect(accelRes.body.data.auction.status).toBe('IN_PROGRESS');
    expect(accelRes.body.data.auction.roundNumber).toBe(2);
    expect(accelRes.body.data.currentPlayer.setName).toBe('ACCELERATED');
    expect(accelRes.body.data.currentPlayer.basePrice).toBe(Math.floor(lot2OrigBase / 2));
  });
});

describe('Phase 4 — Mini Auction format', () => {
  it('initializes pre-existing squads, calculates vacancies & remaining purse, supports releases, and runs on the same engine', async () => {
    const createRes = await request(app)
      .post('/api/v1/auctions')
      .send({
        userFranchiseCode: 'MI',
        format: 'MINI',
        difficulty: 'MEDIUM',
      });

    expect(createRes.status).toBe(201);
    const data = createRes.body.data;
    const auctionId = data.auction._id;
    expect(data.auction.format).toBe('MINI');
    expect(data.progressCounts.RETAINED).toBe(20); // 2 pre-existing per 10 franchises
    expect(data.progressCounts.UPCOMING).toBeGreaterThanOrEqual(20);

    const miSquad = data.squads.find((s) => s.franchiseCode === 'MI');
    expect(miSquad.squadSize).toBe(2);
    expect(miSquad.rtmCardsRemaining).toBe(0);
    expect(miSquad.remainingPurse).toBe(120 * CRORE - miSquad.totalSpent);
    expect(miSquad.vacancies.toMinSquad).toBe(16);
    expect(miSquad.vacancies.toMaxSquad).toBe(23);

    // Reject Mega retention endpoint in MINI auction
    const badRet = await request(app)
      .post(`/api/v1/auctions/${auctionId}/retentions`)
      .send({ playerIds: [miSquad.players[0].playerId] });
    expect(badRet.status).toBe(400);
    expect(badRet.body.error.code).toBe('INVALID_FORMAT_OPERATION');

    // Reject releasing a player not in MI's pre-existing squad
    const cskSquad = data.squads.find((s) => s.franchiseCode === 'CSK');
    const badRelease = await request(app)
      .post(`/api/v1/auctions/${auctionId}/releases`)
      .send({ playerIds: [cskSquad.players[0].playerId] });
    expect(badRelease.status).toBe(409);
    expect(badRelease.body.error.code).toBe('PLAYER_NOT_RELEASABLE');

    // Release 1 pre-existing MI player -> refunds purse and increases UPCOMING count
    const releasedPlayer = miSquad.players[0];
    const relRes = await request(app)
      .post(`/api/v1/auctions/${auctionId}/releases`)
      .send({ playerIds: [releasedPlayer.playerId] });

    expect(relRes.status).toBe(200);
    const miAfterRelease = relRes.body.data.squads.find((s) => s.franchiseCode === 'MI');
    expect(miAfterRelease.squadSize).toBe(1);
    expect(miAfterRelease.remainingPurse).toBe(miSquad.remainingPurse + releasedPlayer.purchasePrice);
    expect(miAfterRelease.vacancies.toMinSquad).toBe(17);
    expect(relRes.body.data.progressCounts.RETAINED).toBe(19);
    expect(relRes.body.data.progressCounts.UPCOMING).toBe(data.progressCounts.UPCOMING + 1);

    // Start Mini Auction & verify AI + user bidding work on the shared AuctionEngine
    const startRes = await request(app).post(`/api/v1/auctions/${auctionId}/start`);
    expect(startRes.status).toBe(200);
    expect(startRes.body.data.auction.status).toBe('IN_PROGRESS');

    // Releases must be rejected once Mini Auction is IN_PROGRESS
    const lateRelease = await request(app)
      .post(`/api/v1/auctions/${auctionId}/releases`)
      .send({ playerIds: [miAfterRelease.players[0].playerId] });
    expect(lateRelease.status).toBe(409);

    // User opens bid and AI counter-bids via /tick
    const bidRes = await request(app)
      .post(`/api/v1/auctions/${auctionId}/bid`)
      .send({ amount: startRes.body.data.nextBidAmount });
    expect(bidRes.status).toBe(200);

    const tickRes = await request(app).post(`/api/v1/auctions/${auctionId}/tick`).send({});
    expect(tickRes.status).toBe(200);
    expect(['AI_BID_PLACED', 'ALL_AI_PASSED']).toContain(tickRes.body.data.action);
  });
});
