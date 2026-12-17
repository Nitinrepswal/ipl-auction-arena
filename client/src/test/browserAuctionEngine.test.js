import fs from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browserAuctionEngine } from '../engine/browserAuctionEngine.js';

const seedJsonPath = path.resolve(process.cwd(), 'public/data/ipl_game_seed.json');
const seedData = JSON.parse(fs.readFileSync(seedJsonPath, 'utf-8'));

describe('browserAuctionEngine bidding parity', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(seedData),
    });
  });

  it('creates, starts, ticks with {action, decisions, snapshot}, and handles human bids & passes cleanly', async () => {
    const created = await browserAuctionEngine.createAuction({
      userFranchiseCode: 'CSK',
      format: 'MINI',
      seasonCode: 'IPL_2027_OFFICIAL',
      difficulty: 'MEDIUM',
    });

    const auctionId = created.data.auction._id;
    expect(typeof created.data.auction.userFranchiseId).toBe('string');
    expect(created.data.season?.code).toBe('IPL_2027_OFFICIAL');

    const started = await browserAuctionEngine.startAuction(auctionId);
    expect(started.data.auction.status).toBe('IN_PROGRESS');
    expect(typeof started.data.auction.userFranchiseId).toBe('string');
    expect(started.data.nextBidAmount).toBeGreaterThan(0);

    // Tick returns { action, decisions, snapshot } just like the backend
    const ticked = await browserAuctionEngine.tickAuction(auctionId);
    expect(ticked.data).toHaveProperty('snapshot');
    expect(ticked.data.snapshot.auction._id).toBe(auctionId);

    const latestSnap = ticked.data.snapshot;
    const bidAmt = latestSnap.nextBidAmount;
    const bidRes = await browserAuctionEngine.placeBid(auctionId, bidAmt);

    expect(String(bidRes.data.auction.currentLot.highestBidderFranchiseId)).toBe(
      String(bidRes.data.auction.userFranchiseId)
    );
    expect(bidRes.data.recentBids[0].isHuman).toBe(true);
    expect(bidRes.data.recentBids[0].franchiseCode).toBe('CSK');

    // Bidding again while already highest should reject cleanly
    await expect(browserAuctionEngine.placeBid(auctionId, bidRes.data.nextBidAmount)).rejects.toThrow(
      /already holds the highest bid/i
    );
  });

  it('prevents bidding after passing on the current lot', async () => {
    const created = await browserAuctionEngine.createAuction({
      userFranchiseCode: 'MI',
      format: 'MEGA',
      seasonCode: 'CUSTOM_MEGA',
      difficulty: 'MEDIUM',
    });
    const auctionId = created.data.auction._id;
    const started = await browserAuctionEngine.startAuction(auctionId);
    const passed = await browserAuctionEngine.passLot(auctionId);

    const uId = String(passed.data.auction.userFranchiseId);
    expect(passed.data.auction.currentLot.passedFranchiseIds.map(String)).toContain(uId);

    await expect(browserAuctionEngine.placeBid(auctionId, started.data.nextBidAmount)).rejects.toThrow(
      /already passed/i
    );
  });
});
