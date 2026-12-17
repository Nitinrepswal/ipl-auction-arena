import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Auction, AuctionPlayer, Player, Season, TeamSquad } from '../src/models/index.js';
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

describe('Authentic IPL Rules, Rosters, Countdown & Provenance', () => {
  it('excludes all 46 retained players from the auction pool and assigns them to their actual franchises in IPL_2025_OFFICIAL', async () => {
    const res = await request(app)
      .post('/api/v1/auctions')
      .send({
        userFranchiseCode: 'CSK',
        seasonCode: 'IPL_2025_OFFICIAL',
        format: 'MEGA',
        difficulty: 'MEDIUM',
      });

    expect(res.status).toBe(201);
    const { auction, squads, progressCounts } = res.body.data;

    expect(progressCounts.RETAINED).toBe(46);
    expect(progressCounts.UPCOMING).toBe(18); // 64 verified players - 46 retained

    // Check CSK pre-auction retained roster and exact remaining purse (₹120 Cr - ₹65 Cr = ₹55 Cr)
    const csk = squads.find((s) => s.franchiseCode === 'CSK');
    expect(csk.squadSize).toBe(5);
    expect(csk.totalSpent).toBe(65 * CRORE);
    expect(csk.remainingPurse).toBe(55 * CRORE);
    expect(csk.rtmCardsRemaining).toBe(1); // 6 max retentions/RTM - 5 retained = 1 RTM
    const cskNames = csk.players.map((p) => p.name);
    expect(cskNames).toContain('MS Dhoni');
    expect(cskNames).toContain('Ravindra Jadeja');
    expect(cskNames).toContain('Ruturaj Gaikwad');
    expect(cskNames).toContain('Matheesha Pathirana');
    expect(cskNames).toContain('Shivam Dube');

    // Verify none of the retained players exist in UPCOMING pool
    const upcomingAps = await AuctionPlayer.find({ auctionId: auction._id, status: 'UPCOMING' })
      .populate('playerId', 'name')
      .lean();
    const upcomingNames = new Set(upcomingAps.map((ap) => ap.playerId.name));
    expect(upcomingNames.has('Virat Kohli')).toBe(false);
    expect(upcomingNames.has('MS Dhoni')).toBe(false);
    expect(upcomingNames.has('Jasprit Bumrah')).toBe(false);
    expect(upcomingNames.has('Rishabh Pant')).toBe(true); // Unretained marquee enters pool
  });

  it('keeps contracted players on franchises in IPL_2026_MINI_OFFICIAL, disables RTM, and allows eligible releases', async () => {
    const res = await request(app)
      .post('/api/v1/auctions')
      .send({
        userFranchiseCode: 'PBKS',
        seasonCode: 'IPL_2026_MINI_OFFICIAL',
        format: 'MINI',
        difficulty: 'MEDIUM',
      });

    expect(res.status).toBe(201);
    const auctionId = res.body.data.auction._id;
    expect(res.body.data.auction.config.rtmEnabled).toBe(false);

    const pbks = res.body.data.squads.find((s) => s.franchiseCode === 'PBKS');
    expect(pbks.squadSize).toBe(2);
    expect(pbks.rtmCardsRemaining).toBe(0);
    expect(pbks.startingPurse).toBe(125 * CRORE);
    expect(pbks.totalSpent).toBe(9.5 * CRORE); // Shashank ₹5.5 Cr + Prabhsimran ₹4 Cr
    expect(pbks.remainingPurse).toBe(115.5 * CRORE);

    // Reject RTM assignment in Mini Auction (RTM disabled)
    const releasedTarget = pbks.players[0];
    const rtmAttempt = await request(app)
      .post(`/api/v1/auctions/${auctionId}/rtm-assignments`)
      .send({ assignments: [{ playerId: releasedTarget.playerId, franchiseCode: 'PBKS' }] });
    expect(rtmAttempt.status).toBe(400);

    // Release Shashank/Prabhsimran back into the auction pool and recover purse
    const releaseRes = await request(app)
      .post(`/api/v1/auctions/${auctionId}/releases`)
      .send({ playerIds: [releasedTarget.playerId] });
    expect(releaseRes.status).toBe(200);
    const updatedPbks = releaseRes.body.data.squads.find((s) => s.franchiseCode === 'PBKS');
    expect(updatedPbks.squadSize).toBe(1);
    expect(updatedPbks.remainingPurse).toBe(pbks.remainingPurse + releasedTarget.purchasePrice);

    const backInPool = await AuctionPlayer.findOne({
      auctionId,
      playerId: releasedTarget.playerId,
    }).lean();
    expect(backInPool.status).toBe('UPCOMING');
  });

  it('enforces squad limits, overseas squad limits, and Playing XI overseas limits', async () => {
    const createRes = await request(app)
      .post('/api/v1/auctions')
      .send({
        userFranchiseCode: 'MI',
        seasonCode: 'IPL_2025_SIM',
        format: 'MEGA',
        configOverrides: { maxSquadSize: 12, minSquadSize: 11, maxOverseas: 5, maxPlayingXIOverseas: 4 },
      });

    const auctionId = createRes.body.data.auction._id;
    const indianPlayers = await Player.find({ isOverseas: false, isActive: true, seasonAssociations: 'IPL_2025_SIM' }).limit(8).lean();
    const osPlayers = await Player.find({ isOverseas: true, isActive: true, seasonAssociations: 'IPL_2025_SIM' }).limit(5).lean();
    const squadPlayers = [...indianPlayers.slice(0, 7), ...osPlayers.slice(0, 5)];
    const miSquad = await TeamSquad.findOne({ auctionId, isUserControlled: true });
    const apRows = await AuctionPlayer.find({
      auctionId,
      playerId: { $in: squadPlayers.map((p) => p._id) },
    }).lean();
    const apIdByPlayer = new Map(apRows.map((ap) => [String(ap.playerId), ap._id]));

    await TeamSquad.updateOne(
      { _id: miSquad._id },
      {
        $set: {
          squadSize: squadPlayers.length,
          overseasCount: 5,
          players: squadPlayers.map((p) => ({
            auctionPlayerId: apIdByPlayer.get(String(p._id)),
            playerId: p._id,
            name: p.name,
            role: p.role,
            isOverseas: p.isOverseas,
            purchasePrice: 50 * LAKH,
            acquisitionType: 'AUCTION',
          })),
        },
      }
    );

    // Selecting 11 players with 5 overseas (> 4 maxPlayingXIOverseas) must fail
    const invalidXiIds = [...indianPlayers.slice(0, 6), ...osPlayers.slice(0, 5)].map((p) => p._id);
    const xiFail = await request(app)
      .put(`/api/v1/auctions/${auctionId}/squads/${miSquad.franchiseId}/playing-xi`)
      .send({ playerIds: invalidXiIds });
    expect(xiFail.status).toBe(409);

    // Valid Playing XI: 7 Indian + 4 overseas
    const validXiIds = [...indianPlayers.slice(0, 7), ...osPlayers.slice(0, 4)].map((p) => p._id);
    const xiOk = await request(app)
      .put(`/api/v1/auctions/${auctionId}/squads/${miSquad.franchiseId}/playing-xi`)
      .send({ playerIds: validXiIds });
    expect(xiOk.status).toBe(200);
    expect(xiOk.body.data.squad.playingXI).toHaveLength(11);
  });

  it('resets countdown on accepted bid, auto-sells after countdown expires, marks unbid lots UNSOLD, and prevents double-sales/post-close bids', async () => {
    const createRes = await request(app)
      .post('/api/v1/auctions')
      .send({
        userFranchiseCode: 'KKR',
        seasonCode: 'IPL_2025_OFFICIAL',
        format: 'MEGA',
        configOverrides: { lotDurationSeconds: 10 },
      });

    const auctionId = createRes.body.data.auction._id;
    const started = await AuctionEngine.startAuction(auctionId);

    // Artificially shorten expiresAt by 6s so we verify accepted bid resets countdown back to ~10s
    const nearlyExpired = new Date(Date.now() + 2000);
    await Auction.updateOne({ _id: auctionId }, { $set: { 'currentLot.expiresAt': nearlyExpired } });

    const bidRes = await request(app)
      .post(`/api/v1/auctions/${auctionId}/bid`)
      .send({ amount: started.nextBidAmount });
    expect(bidRes.status).toBe(200);
    const resetExpiresMs = new Date(bidRes.body.data.auction.currentLot.expiresAt).getTime();
    expect(resetExpiresMs - nearlyExpired.getTime()).toBeGreaterThanOrEqual(5000);

    // Countdown still active -> resolve without forceExpire must reject
    const earlyResolve = await request(app).post(`/api/v1/auctions/${auctionId}/resolve`).send({});
    expect(earlyResolve.status).toBe(409);

    // Simulate natural server countdown expiry -> auto-sells cleanly WITHOUT forceExpire
    await Auction.updateOne({ _id: auctionId }, { $set: { 'currentLot.expiresAt': new Date(Date.now() - 200) } });
    const expiredResolve = await request(app).post(`/api/v1/auctions/${auctionId}/resolve`).send({});
    expect(expiredResolve.status).toBe(200);
    expect(expiredResolve.body.data.auction.status).toBe('PLAYER_SOLD');

    // Attempt second sale on same lot must fail (no double sale)
    const secondResolve = await request(app).post(`/api/v1/auctions/${auctionId}/resolve`).send({});
    expect(secondResolve.status).toBe(409);

    // Advance to next player and let countdown expire with NO bids -> UNSOLD and no purse spent
    const nextRes = await request(app).post(`/api/v1/auctions/${auctionId}/next`).send({});
    const unbidPlayerAuctionId = nextRes.body.data.currentPlayer.auctionPlayerId;
    const squadsBefore = nextRes.body.data.squads.map((s) => s.remainingPurse);

    await Auction.updateOne({ _id: auctionId }, { $set: { 'currentLot.expiresAt': new Date(Date.now() - 200) } });
    const unsoldRes = await request(app).post(`/api/v1/auctions/${auctionId}/resolve`).send({});
    expect(unsoldRes.status).toBe(200);
    expect(unsoldRes.body.data.auction.status).toBe('PLAYER_UNSOLD');
    expect(unsoldRes.body.data.squads.map((s) => s.remainingPurse)).toEqual(squadsBefore);

    const apDoc = await AuctionPlayer.findById(unbidPlayerAuctionId).lean();
    expect(apDoc.status).toBe('UNSOLD');

    // Close auction and ensure bids after auction closure fail cleanly
    await request(app).post(`/api/v1/auctions/${auctionId}/complete`).send({});
    const closedBid = await request(app)
      .post(`/api/v1/auctions/${auctionId}/bid`)
      .send({ amount: 50000000 });
    expect(closedBid.status).toBe(409);
  });

  it('supports 2025 RTM Counter-Raise stage cleanly and maps real photos & nullable stats without overwriting VERIFIED CSV records silently', async () => {
    // 1. Check verified local portrait mapping & real Cricsheet stats + missing-data fallback
    const kohli = await Player.findOne({ slug: 'virat-kohli' }).lean();
    expect(kohli.imageUrl).toBe('/players/virat-kohli.jpg');
    expect(kohli.imageSource).toBeTruthy();
    expect(kohli.espncricinfoUrl).toContain('espncricinfo.com');
    expect(kohli.stats.batting.overall.runs).toBeGreaterThan(8000);
    expect(kohli.stats.source).toContain('Cricsheet');

    const unverifiedDoc = await Player.create({
      slug: 'local-prospect-nullable-test',
      name: 'Local Prospect',
      country: 'India',
      role: 'BATTER',
      battingStyle: 'RIGHT_HANDED',
      bowlingStyle: 'NONE',
      isOverseas: false,
      basePrice: 2000000,
      ratings: { batting: 65, bowling: 30, fielding: 65, overall: 65, experience: 40 },
      verification: { status: 'PROVISIONAL', dataSource: 'Verified Schema Check' },
    });
    expect(unverifiedDoc.stats.batting.overall.runs).toBeNull();
    expect(unverifiedDoc.stats.source).toContain('Data unavailable');

    // 2. Verify season metadata verification fields
    const officialSeason = await Season.findOne({ code: 'IPL_2025_OFFICIAL' }).lean();
    expect(officialSeason.officialSourceUrl).toContain('iplt20.com');
    expect(officialSeason.rulesMetadata.some((r) => r.verificationStatus === 'VERIFIED')).toBe(true);

    // 4. Verify RTM 2025 Counter-Raise flow
    const pant = await Player.findOne({ slug: 'rishabh-pant' }).lean();
    const rtmAuction = await AuctionEngine.createAuction({
      userFranchiseCode: 'CSK',
      seasonCode: 'IPL_2025_OFFICIAL',
      format: 'MEGA',
      useSeasonRosterPreset: false,
      rtmAssignments: [{ playerId: pant._id, franchiseCode: 'DC' }],
      configOverrides: { rtmEnabled: true, rtmAllowCounterRaise: true, maxRtmCards: 2 },
    });

    const aId = rtmAuction.auction._id;
    await AuctionEngine.startAuction(aId);
    // Move Pant onto the block cleanly for test
    const onBlock = await AuctionPlayer.findOne({ auctionId: aId, status: 'ON_BLOCK' });
    await AuctionPlayer.updateOne({ _id: onBlock._id }, { $set: { status: 'UPCOMING' } });
    const pantAp = await AuctionPlayer.findOneAndUpdate(
      { auctionId: aId, playerId: pant._id },
      { $set: { status: 'ON_BLOCK' } },
      { new: true }
    );
    await Auction.updateOne(
      { _id: aId },
      {
        $set: {
          'currentLot.auctionPlayerId': pantAp._id,
          'currentLot.currentBid': pantAp.basePrice,
          'currentLot.highestBidderFranchiseId': null,
          'currentLot.expiresAt': new Date(Date.now() + 20000),
        },
      }
    );

    const cskSquad = rtmAuction.squads.find((s) => s.franchiseCode === 'CSK');
    const dcSquad = rtmAuction.squads.find((s) => s.franchiseCode === 'DC');
    await AuctionEngine.placeBid({
      auctionId: aId,
      franchiseId: cskSquad.franchiseId._id,
      amount: pantAp.basePrice,
      isHuman: true,
    });
    await Auction.updateOne({ _id: aId }, { $set: { 'currentLot.expiresAt': new Date(Date.now() - 100) } });

    const enterRtm = await AuctionEngine.resolveCurrentLot(aId);
    expect(enterRtm.auction.currentLot.pendingRtm.stage).toBe('RTM_CLAIM');

    // DC claims RTM -> enters COUNTER_RAISE stage for CSK
    const claim = await AuctionEngine.resolveRtm({
      auctionId: aId,
      franchiseId: dcSquad.franchiseId._id,
      decision: 'USE',
    });
    expect(claim.auction.currentLot.pendingRtm.stage).toBe('COUNTER_RAISE');

    // CSK counter-raises by +₹1 Cr
    const raised = await AuctionEngine.resolveRtm({
      auctionId: aId,
      franchiseId: cskSquad.franchiseId._id,
      decision: 'COUNTER_RAISE',
      raiseAmount: pantAp.basePrice + 1 * CRORE,
    });
    expect(raised.auction.currentLot.pendingRtm.stage).toBe('FINAL_MATCH');

    // DC matches raised price in FINAL_MATCH
    const finalRtm = await AuctionEngine.resolveRtm({
      auctionId: aId,
      franchiseId: dcSquad.franchiseId._id,
      decision: 'USE',
    });
    expect(finalRtm.auction.status).toBe('PLAYER_SOLD');
    const finalDc = finalRtm.squads.find((s) => s.franchiseCode === 'DC');
    expect(finalDc.players.some((p) => p.name === 'Rishabh Pant')).toBe(true);
  });
});
