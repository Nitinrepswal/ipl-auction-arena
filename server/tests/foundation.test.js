import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Franchise, Player } from '../src/models/index.js';
import { seedDatabase } from '../src/seeds/seedDatabase.js';
import { CRORE, LAKH, assertIntegerRupees, croresToRupees, formatINR, lakhsToRupees } from '../src/utils/currency.js';

let app;

beforeAll(async () => {
  await connectDatabase({ uri: '', allowInMemory: true });
  await seedDatabase({ silent: true });
  app = createApp();
});

afterAll(async () => {
  await disconnectDatabase();
});

describe('Currency integer helpers', () => {
  it('converts crores and lakhs to exact integer rupees', () => {
    expect(croresToRupees(120)).toBe(120 * CRORE);
    expect(lakhsToRupees(50)).toBe(50 * LAKH);
    expect(formatINR(120 * CRORE)).toBe('₹120 Cr');
    expect(formatINR(25 * LAKH)).toBe('₹25 L');
    expect(() => assertIntegerRupees(10.5)).toThrow();
  });
});

describe('Phase 1 Foundation APIs', () => {
  it('GET /api/v1/health returns healthy connected status', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database.state).toBe('connected');
  });

  it('seedDatabase is idempotent and seeds all 10 IPL franchises', async () => {
    const secondRun = await seedDatabase({ silent: true });
    expect(secondRun.franchises).toBe(10);
    expect(secondRun.seasons).toBe(6);
    expect(secondRun.players).toBeGreaterThanOrEqual(450);
  });

  it('GET /api/v1/franchises returns all 10 franchises in display order', async () => {
    const res = await request(app).get('/api/v1/franchises');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(10);
    expect(res.body.data.map((f) => f.code)).toEqual([
      'CSK', 'MI', 'RCB', 'KKR', 'RR', 'SRH', 'DC', 'PBKS', 'GT', 'LSG',
    ]);
    expect(res.body.data[0].defaultMegaPurse).toBe(1200000000);
  });

  it('GET /api/v1/franchises/:code handles valid and missing codes', async () => {
    const ok = await request(app).get('/api/v1/franchises/csk');
    expect(ok.status).toBe(200);
    expect(ok.body.data.name).toBe('Chennai Super Kings');

    const missing = await request(app).get('/api/v1/franchises/unknown');
    expect(missing.status).toBe(404);
    expect(missing.body.success).toBe(false);
    expect(missing.body.error.code).toBe('FRANCHISE_NOT_FOUND');
  });

  it('GET /api/v1/players supports role, overseas, search, and verification separation', async () => {
    const keepers = await request(app).get('/api/v1/players?role=WICKETKEEPER&isOverseas=false');
    expect(keepers.status).toBe(200);
    expect(keepers.body.data.length).toBeGreaterThanOrEqual(4);
    for (const p of keepers.body.data) {
      expect(p.role).toBe('WICKETKEEPER');
      expect(p.isOverseas).toBe(false);
      expect(p.verification.status).toBe('VERIFIED');
      expect(['CONFIGURABLE_DEFAULT', 'VERIFIED_SEASON']).toContain(p.basePriceStatus);
    }

    const search = await request(app).get('/api/v1/players?search=Bumrah');
    expect(search.status).toBe(200);
    expect(search.body.data[0].slug).toBe('jasprit-bumrah');
  });

  it('GET /api/v1/players/:id resolves by slug', async () => {
    const res = await request(app).get('/api/v1/players/virat-kohli');
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Virat Kohli');
    expect(res.body.data.country).toBe('India');
  });

  it('GET /api/v1/seasons returns Official and Simulation Mega/Mini presets', async () => {
    const res = await request(app).get('/api/v1/seasons');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(6);
    const codes = res.body.data.map((s) => s.code);
    expect(codes).toContain('IPL_2027_OFFICIAL');
    expect(codes).toContain('CUSTOM_MEGA');
    expect(codes).toContain('IPL_2025_OFFICIAL');
    expect(codes).toContain('IPL_2026_MINI_OFFICIAL');
    expect(codes).toContain('IPL_2025_SIM');
    expect(codes).toContain('IPL_MINI_SIM');
  });

  it('rejects non-integer monetary fields at schema level', async () => {
    await expect(
      Franchise.create({
        code: 'TEST',
        name: 'Test Team',
        shortName: 'Test',
        city: 'Test City',
        primaryColor: '#111111',
        secondaryColor: '#222222',
        accentColor: '#333333',
        defaultAiPersonality: 'BALANCED',
        defaultMegaPurse: 120.5,
      })
    ).rejects.toThrow();

    await expect(
      Player.create({
        slug: 'bad-currency',
        name: 'Bad Currency',
        country: 'India',
        role: 'BATTER',
        battingStyle: 'RIGHT_HANDED',
        bowlingStyle: 'NONE',
        isOverseas: false,
        basePrice: 100.25,
        ratings: { batting: 80, bowling: 20, fielding: 80, overall: 75, experience: 70 },
        verification: { status: 'VERIFIED', dataSource: 'Test' },
      })
    ).rejects.toThrow();
  });

  it('removes admin endpoints and isolates auction history strictly per playing deviceId', async () => {
    const adminRes = await request(app).get('/api/v1/admin/overview');
    expect(adminRes.status).toBe(404);

    // Without a deviceId header/query, no global history is exposed
    const unscopedRes = await request(app).get('/api/v1/auctions');
    expect(unscopedRes.status).toBe(200);
    expect(unscopedRes.body.data).toEqual([]);

    // Device A plays CSK
    const createA = await request(app)
      .post('/api/v1/auctions')
      .set('x-device-id', 'device-alpha')
      .send({ userFranchiseCode: 'CSK', format: 'MINI', seasonCode: 'IPL_2027_OFFICIAL' });
    expect(createA.status).toBe(201);
    const idA = createA.body.data.auction._id;

    // Opening in new Device B sees empty history
    const listBEmpty = await request(app)
      .get('/api/v1/auctions')
      .set('x-device-id', 'device-beta');
    expect(listBEmpty.status).toBe(200);
    expect(listBEmpty.body.data).toEqual([]);

    // Device B plays MI; each device sees only its own auction
    const createB = await request(app)
      .post('/api/v1/auctions')
      .set('x-device-id', 'device-beta')
      .send({ userFranchiseCode: 'MI', format: 'MINI', seasonCode: 'IPL_2027_OFFICIAL' });
    expect(createB.status).toBe(201);
    const idB = createB.body.data.auction._id;

    const listA = await request(app).get('/api/v1/auctions').set('x-device-id', 'device-alpha');
    const listB = await request(app).get('/api/v1/auctions').set('x-device-id', 'device-beta');
    expect(listA.body.data.map((a) => a._id)).toEqual([idA]);
    expect(listB.body.data.map((a) => a._id)).toEqual([idB]);

    // Clearing Device A leaves Device B untouched
    const clearA = await request(app)
      .delete('/api/v1/auctions/device')
      .set('x-device-id', 'device-alpha');
    expect(clearA.status).toBe(200);
    expect(clearA.body.data.cleared).toBe(1);

    const listAAfter = await request(app).get('/api/v1/auctions').set('x-device-id', 'device-alpha');
    const listBAfter = await request(app).get('/api/v1/auctions').set('x-device-id', 'device-beta');
    expect(listAAfter.body.data).toEqual([]);
    expect(listBAfter.body.data.map((a) => a._id)).toEqual([idB]);
  });
});
