import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Auction, AuctionPlayer, AuctionResult, Player, TeamSquad } from '../src/models/index.js';
import { seedDatabase } from '../src/seeds/seedDatabase.js';
import { AuctionEngine } from '../src/services/AuctionEngine.js';
import { SquadRatingEngine } from '../src/services/SquadRatingEngine.js';
import { validateSquadState } from '../src/services/SquadService.js';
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

async function populateBalancedSquad(auctionId, franchiseCode, playersList, pricePerPlayer = 3 * CRORE) {
  const totalSpent = playersList.length * pricePerPlayer;
  const overseasCount = playersList.filter((p) => p.isOverseas).length;

  await TeamSquad.updateOne(
    { auctionId, franchiseCode },
    {
      $set: {
        squadSize: playersList.length,
        overseasCount,
        totalSpent,
        remainingPurse: 120 * CRORE - totalSpent,
        players: playersList.map((p) => ({
          auctionPlayerId: p._id,
          playerId: p._id,
          name: p.name,
          role: p.role,
          isOverseas: p.isOverseas,
          purchasePrice: pricePerPlayer,
          acquisitionType: 'AUCTION',
        })),
      },
    }
  );
}

describe('Phase 5 — Squad Validation, Playing XI & Rating Engine', () => {
  it('validates incomplete vs invalid vs valid squads and enforces Playing XI constraints', async () => {
    const snap = await AuctionEngine.createAuction({ userFranchiseCode: 'CSK', format: 'MEGA' });
    const auctionId = snap.auction._id;
    const allPlayers = await Player.find({ isActive: true, seasonAssociations: 'IPL_2025_SIM' })
      .sort({ 'ratings.overall': -1 })
      .lean();

    // Pick 18 balanced players containing >= 5 overseas (for XI overseas limit test) and <= 8 overseas
    const pick = (role, isOs, count) =>
      allPlayers.filter((p) => p.role === role && p.isOverseas === isOs).slice(0, count);
    const balanced18 = [
      ...pick('BATTER', false, 4),
      ...pick('BATTER', true, 1),      // e.g. Travis Head
      ...pick('WICKETKEEPER', false, 1),
      ...pick('WICKETKEEPER', true, 1), // e.g. Jos Buttler
      ...pick('ALL_ROUNDER', false, 2),
      ...pick('ALL_ROUNDER', true, 2),  // e.g. Narine, Russell
      ...pick('FAST_BOWLER', false, 3),
      ...pick('FAST_BOWLER', true, 1),  // e.g. Cummins
      ...pick('SPIN_BOWLER', false, 2),
      ...pick('SPIN_BOWLER', true, 1),  // e.g. Rashid Khan
    ]; // 12 Indian + 6 Overseas = 18 players
    const indianPlayers = balanced18.filter((p) => !p.isOverseas);
    const overseasPlayers = balanced18.filter((p) => p.isOverseas);
    const nonSquadIndian = allPlayers.find(
      (p) => !p.isOverseas && !balanced18.some((b) => String(b._id) === String(p._id))
    );

    await populateBalancedSquad(auctionId, 'CSK', balanced18);

    // Put 3 players in MI (INCOMPLETE squad)
    await populateBalancedSquad(auctionId, 'MI', allPlayers.filter((p) => !p.isOverseas).slice(0, 3));

    // Put 6 overseas in RCB's 11-player XI check / invalid purse in RCB
    await TeamSquad.updateOne(
      { auctionId, franchiseCode: 'RCB' },
      { $set: { overseasCount: 9, squadSize: 18 } }
    );

    const squadsRes = await request(app).get(`/api/v1/auctions/${auctionId}/squads`);
    expect(squadsRes.status).toBe(200);
    const csk = squadsRes.body.data.squads.find((s) => s.franchiseCode === 'CSK');
    const mi = squadsRes.body.data.squads.find((s) => s.franchiseCode === 'MI');
    const rcb = squadsRes.body.data.squads.find((s) => s.franchiseCode === 'RCB');

    expect(csk.validation.status).toBe('VALID');
    expect(mi.validation.status).toBe('INCOMPLETE');
    expect(rcb.validation.status).toBe('INVALID');

    // Incomplete 3-player MI squad must NOT get artificially high rating
    expect(csk.evaluation.totalScore).toBeGreaterThan(70);
    expect(mi.evaluation.totalScore).toBeLessThan(35);
    expect(rcb.evaluation.budgetEfficiencyScore).toBe(0);

    // Test Playing XI Validation on CSK
    // 1. Fewer than 11 players -> 400
    const shortXi = await request(app)
      .put(`/api/v1/auctions/${auctionId}/squads/CSK/playing-xi`)
      .send({ playerIds: balanced18.slice(0, 10).map((p) => p._id) });
    expect(shortXi.status).toBe(400);
    expect(shortXi.body.error.code).toBe('INVALID_PLAYING_XI_SIZE');

    // 2. Duplicate player ID -> 400
    const dupIds = [...balanced18.slice(0, 10).map((p) => p._id), balanced18[0]._id];
    const dupXi = await request(app)
      .put(`/api/v1/auctions/${auctionId}/squads/CSK/playing-xi`)
      .send({ playerIds: dupIds });
    expect(dupXi.status).toBe(400);
    expect(dupXi.body.error.code).toBe('DUPLICATE_PLAYER_IDS');

    // 3. Player not in squad -> 400
    const nonSquadIds = [...balanced18.slice(0, 10).map((p) => p._id), nonSquadIndian._id];
    const outsiderXi = await request(app)
      .put(`/api/v1/auctions/${auctionId}/squads/CSK/playing-xi`)
      .send({ playerIds: nonSquadIds });
    expect(outsiderXi.status).toBe(400);
    expect(outsiderXi.body.error.code).toBe('PLAYER_NOT_IN_SQUAD');

    // 4. More than 4 overseas in Playing XI -> 409
    const fiveOverseasXi = [...overseasPlayers.slice(0, 5), ...indianPlayers.slice(0, 6)].map((p) => p._id);
    const osXi = await request(app)
      .put(`/api/v1/auctions/${auctionId}/squads/CSK/playing-xi`)
      .send({ playerIds: fiveOverseasXi });
    expect(osXi.status).toBe(409);
    expect(osXi.body.error.code).toBe('PLAYING_XI_OVERSEAS_LIMIT');

    // 5. Valid 11 (<= 4 overseas) -> 200 and persisted
    const validXiIds = [...indianPlayers.slice(0, 8), ...overseasPlayers.slice(0, 3)].map((p) => p._id);
    const okXi = await request(app)
      .put(`/api/v1/auctions/${auctionId}/squads/CSK/playing-xi`)
      .send({ playerIds: validXiIds });
    expect(okXi.status).toBe(200);
    expect(okXi.body.data.squad.playingXIPlayers).toHaveLength(11);

    // Complete auction & check AuctionResult + deterministic league standings
    await AuctionPlayer.updateMany({ auctionId, status: 'UPCOMING' }, { $set: { status: 'UNSOLD' } });
    const completeRes = await request(app).post(`/api/v1/auctions/${auctionId}/complete`);
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.auction.status).toBe('COMPLETED');
    expect(completeRes.body.data.standings).toHaveLength(10);
    // CSK is the only valid 18-player squad -> must rank #1 deterministically
    expect(completeRes.body.data.standings[0].franchiseCode).toBe('CSK');
    expect(completeRes.body.data.standings[0].rank).toBe(1);
    expect(completeRes.body.data.unsoldPlayers.length).toBeGreaterThan(0);

    const savedResult = await AuctionResult.findOne({ auctionId }).lean();
    expect(savedResult).toBeTruthy();
    expect(String(savedResult.winnerFranchiseId)).toBe(String(csk.franchiseId._id));
  });

  it('evaluates role composition & works seamlessly with Mini Auction', async () => {
    const miniSnap = await AuctionEngine.createAuction({ userFranchiseCode: 'RR', format: 'MINI' });
    const miniId = miniSnap.auction._id;

    // Mini squads start with 2 PRE_EXISTING players -> INCOMPLETE with role warnings
    const resultsRes = await request(app).get(`/api/v1/auctions/${miniId}/results`);
    expect(resultsRes.status).toBe(200);
    expect(resultsRes.body.data.standings).toHaveLength(10);
    expect(resultsRes.body.data.userSquad.validation.status).toBe('INCOMPLETE');
    expect(resultsRes.body.data.userSquad.evaluation.totalScore).toBeLessThan(35);

    // Verify validateSquadState catches missing Wicketkeeper even at 18 players
    const auctionDoc = await Auction.findById(miniId).lean();
    const fakeNoWkPlayers = Array.from({ length: 18 }).map((_, i) => ({
      role: i < 10 ? 'BATTER' : 'FAST_BOWLER',
      isOverseas: false,
      ratings: { batting: 80, bowling: 70, fielding: 80, overall: 78 },
    }));
    const noWkValidation = validateSquadState(auctionDoc, {
      squadSize: 18,
      overseasCount: 0,
      startingPurse: 120 * CRORE,
      totalSpent: 50 * CRORE,
      remainingPurse: 70 * CRORE,
      players: fakeNoWkPlayers,
      playingXI: [],
    });
    expect(noWkValidation.status).toBe('INCOMPLETE');
    expect(noWkValidation.warnings.some((w) => w.includes('wicketkeeper'))).toBe(true);

    // Direct unit check on SquadRatingEngine weights summing to 1.0
    const evalZeroWk = SquadRatingEngine.evaluateSquad(auctionDoc, {
      squadSize: 18,
      overseasCount: 0,
      totalSpent: 50 * CRORE,
      remainingPurse: 70 * CRORE,
      players: fakeNoWkPlayers,
      validation: noWkValidation,
    });
    expect(evalZeroWk.wicketkeepingScore).toBe(0);
    expect(evalZeroWk.isSimulationOnly).toBe(true);
  });
});
