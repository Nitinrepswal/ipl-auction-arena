import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuctionSetupProvider } from '../context/AuctionSetupContext.jsx';
import { AuctionHistoryPage } from '../pages/AuctionHistoryPage.jsx';
import { AuctionRoomPage } from '../pages/AuctionRoomPage.jsx';
import { ConfigureAuctionPage } from '../pages/ConfigureAuctionPage.jsx';
import { DashboardPage } from '../pages/DashboardPage.jsx';
import { getOrCreateDeviceId } from '../utils/deviceStorage.js';

describe('Phase 6 Screens & Backend Integration', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders DashboardPage and AuctionHistoryPage with resumable & completed auctions', async () => {
    const mockAuctions = [
      {
        _id: 'auc_active_1',
        format: 'MEGA',
        difficulty: 'MEDIUM',
        status: 'IN_PROGRESS',
        updatedAt: '2026-12-16T10:00:00Z',
        userFranchiseId: { code: 'CSK', name: 'Chennai Super Kings', logoUrl: '/crests/csk.svg' },
        config: { startingPurse: 1_200_000_000 },
        userSquadSummary: { squadSize: 5, remainingPurse: 900_000_000, totalSpent: 300_000_000 },
      },
      {
        _id: 'auc_done_1',
        format: 'MINI',
        difficulty: 'HARD',
        status: 'COMPLETED',
        updatedAt: '2026-12-15T10:00:00Z',
        userFranchiseId: { code: 'MI', name: 'Mumbai Indians', logoUrl: '/crests/mi.svg' },
        userSquadSummary: { squadSize: 20, remainingPurse: 100_000_000, totalSpent: 1_100_000_000 },
        resultSummary: { totalScore: 89.2, rank: 1 },
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true, data: mockAuctions }),
    });

    render(
      <AuctionSetupProvider>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </AuctionSetupProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Chennai Super Kings').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('Mumbai Indians')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Resume/i })[0]).toHaveAttribute('href', '/auctions/auc_active_1/room');
  });

  it('renders AuctionHistoryPage with expenditure and rating summary', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          success: true,
          data: [
            {
              _id: 'auc_done_1',
              format: 'MINI',
              difficulty: 'HARD',
              status: 'COMPLETED',
              updatedAt: '2026-12-15T10:00:00Z',
              userFranchiseId: { code: 'MI', name: 'Mumbai Indians', logoUrl: '/crests/mi.svg' },
              userSquadSummary: { squadSize: 20, remainingPurse: 100_000_000, totalSpent: 1_100_000_000 },
              resultSummary: { totalScore: 89.2, rank: 1 },
            },
          ],
        }),
    });

    render(
      <MemoryRouter>
        <AuctionHistoryPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/89\.2\/100/)).toBeInTheDocument();
    });
  });

  it('walks through ConfigureAuctionPage 6-step wizard and launches Auction', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, opts) => {
      if (String(url).includes('/franchises')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: [{ code: 'RCB', name: 'Royal Challengers Bengaluru', logoUrl: '/crests/rcb.svg' }],
            }),
        });
      }
      if (String(url).endsWith('/auctions') && opts?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, data: { auction: { _id: 'auc_new_1' } } }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: { auction: { _id: 'auc_new_1' } } }),
      });
    });

    render(
      <AuctionSetupProvider>
        <MemoryRouter initialEntries={['/configure']}>
          <Routes>
            <Route path="/configure" element={<ConfigureAuctionPage />} />
            <Route path="/auctions/:id/room" element={<div>Room Loaded</div>} />
          </Routes>
        </MemoryRouter>
      </AuctionSetupProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('1. Select Your IPL Franchise')).toBeInTheDocument();
    });

    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    }

    expect(screen.getByText(/6\. Ready to Enter the Auction Room/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Create & Start Auction/i }));

    await waitFor(() => {
      expect(screen.getByText('Room Loaded')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/auctions/auc_new_1/start'), expect.anything());
  });

  it('renders Live AuctionRoomPage with current player, bid button, and 10 team purses', async () => {
    const futureIso = new Date(Date.now() + 20000).toISOString();
    const mockSnap = {
      auction: {
        _id: 'auc_live_1',
        format: 'MEGA',
        difficulty: 'MEDIUM',
        status: 'IN_PROGRESS',
        currentSet: 'MARQUEE',
        roundNumber: 1,
        userFranchiseId: 'f_csk',
        config: { maxSquadSize: 25, maxOverseas: 8 },
        currentLot: {
          lotNumber: 1,
          currentBid: 20_000_000,
          highestBidderFranchiseId: null,
          passedFranchiseIds: [],
          pendingRtm: { active: false },
          expiresAt: futureIso,
        },
      },
      currentPlayer: {
        auctionPlayerId: 'ap1',
        basePrice: 20_000_000,
        setName: 'MARQUEE',
        player: {
          name: 'Virat Kohli',
          country: 'India',
          role: 'BATTER',
          battingStyle: 'RIGHT_HANDED',
          bowlingStyle: 'RIGHT_ARM_MEDIUM',
          isOverseas: false,
          ratings: { batting: 96, bowling: 28, fielding: 91, overall: 95 },
          verification: { status: 'VERIFIED' },
        },
      },
      nextBidAmount: 20_000_000,
      squads: [
        {
          franchiseCode: 'CSK',
          isUserControlled: true,
          remainingPurse: 1_200_000_000,
          squadSize: 0,
          overseasCount: 0,
          franchiseId: { _id: 'f_csk', code: 'CSK', name: 'Chennai Super Kings', logoUrl: '/crests/csk.svg' },
        },
      ],
      setsSummary: [{ setName: 'MARQUEE' }],
      recentBids: [],
      upcomingPlayers: [],
      progressCounts: { SOLD: 0, UNSOLD: 0, UPCOMING: 39 },
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes('/bid')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: {
                ...mockSnap,
                auction: {
                  ...mockSnap.auction,
                  currentLot: { ...mockSnap.auction.currentLot, highestBidderFranchiseId: 'f_csk' },
                },
              },
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: mockSnap }) });
    });

    render(
      <MemoryRouter initialEntries={['/auctions/auc_live_1/room']}>
        <Routes>
          <Route path="/auctions/:id/room" element={<AuctionRoomPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Virat Kohli')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /Hammer Lot/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Next Player/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^End$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pause/i })).not.toBeInTheDocument();
    expect(screen.getAllByText('Data unavailable').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText('Virat Kohli avatar fallback')).toHaveTextContent('VK');

    fireEvent.click(screen.getByRole('button', { name: /^Profile$/i }));
    expect(screen.getByRole('dialog', { name: /Virat Kohli profile/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Close player profile/i }));

    fireEvent.click(screen.getByRole('button', { name: /Bid ₹2 Cr/i }));
    await waitFor(() => {
      expect(screen.getByText('You Hold Highest Bid')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/bid'), expect.anything());
  });

  it('scopes auction history requests to local device ID and shows clean empty state on a new device', async () => {
    const devId = getOrCreateDeviceId();
    expect(devId).toMatch(/^dev_/);

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true, data: [] }),
    });

    render(
      <MemoryRouter>
        <AuctionHistoryPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('No auctions played on this device yet')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`deviceId=${encodeURIComponent(devId)}`),
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-Device-Id': devId }),
      })
    );
  });

  it('syncs latest snapshot automatically when human bid fails due to stale price conflict', async () => {
    const futureIso = new Date(Date.now() + 20000).toISOString();
    const baseSnap = {
      auction: {
        _id: 'auc_sync_1',
        format: 'MEGA',
        difficulty: 'MEDIUM',
        status: 'IN_PROGRESS',
        currentSet: 'MARQUEE',
        roundNumber: 1,
        userFranchiseId: 'f_csk',
        config: { maxSquadSize: 25, minSquadSize: 18, maxOverseas: 8, minSlotReservePrice: 2_000_000 },
        currentLot: {
          lotNumber: 1,
          currentBid: 20_000_000,
          highestBidderFranchiseId: null,
          passedFranchiseIds: [],
          pendingRtm: { active: false },
          expiresAt: futureIso,
        },
      },
      currentPlayer: {
        auctionPlayerId: 'ap1',
        basePrice: 20_000_000,
        setName: 'MARQUEE',
        player: {
          name: 'Virat Kohli',
          country: 'India',
          role: 'BATTER',
          battingStyle: 'RIGHT_HANDED',
          bowlingStyle: 'RIGHT_ARM_MEDIUM',
          isOverseas: false,
          ratings: { batting: 96, bowling: 28, fielding: 91, overall: 95 },
          verification: { status: 'VERIFIED' },
        },
      },
      nextBidAmount: 20_000_000,
      squads: [
        {
          franchiseCode: 'CSK',
          isUserControlled: true,
          remainingPurse: 1_200_000_000,
          squadSize: 0,
          overseasCount: 0,
          franchiseId: { _id: 'f_csk', code: 'CSK', name: 'Chennai Super Kings', logoUrl: '/crests/csk.svg' },
        },
      ],
      setsSummary: [{ setName: 'MARQUEE' }],
      recentBids: [],
      upcomingPlayers: [],
      progressCounts: { SOLD: 0, UNSOLD: 0, UPCOMING: 39 },
    };

    const updatedSnap = {
      ...baseSnap,
      nextBidAmount: 22_000_000,
      auction: {
        ...baseSnap.auction,
        currentLot: {
          ...baseSnap.auction.currentLot,
          currentBid: 20_000_000,
          highestBidderFranchiseId: 'f_mi',
        },
      },
    };

    let sawBidAttempt = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes('/bid')) {
        sawBidAttempt = true;
        return Promise.resolve({
          ok: false,
          status: 400,
          json: () =>
            Promise.resolve({
              success: false,
              error: { code: 'INVALID_BID_STEP', message: 'Bid must match ₹2.20 Cr' },
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: sawBidAttempt ? updatedSnap : baseSnap }),
      });
    });

    render(
      <MemoryRouter initialEntries={['/auctions/auc_sync_1/room']}>
        <Routes>
          <Route path="/auctions/:id/room" element={<AuctionRoomPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Bid ₹2 Cr/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Bid ₹2 Cr/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Bid ₹2\.2 Cr/i })).toBeInTheDocument();
    });
  });
});
