import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuctionResultsPage } from '../pages/AuctionResultsPage.jsx';
import { SquadPage } from '../pages/SquadPage.jsx';
import { StandingsPage } from '../pages/StandingsPage.jsx';

const makePlayers = () =>
  Array.from({ length: 12 }).map((_, idx) => ({
    playerId: `p_${idx + 1}`,
    name: idx === 0 ? 'Sanju Samson' : `Player ${idx + 1}`,
    country: idx < 3 ? 'Australia' : 'India',
    role: idx === 0 ? 'WICKETKEEPER' : idx < 5 ? 'BATTER' : idx < 7 ? 'ALL_ROUNDER' : 'FAST_BOWLER',
    isOverseas: idx < 3,
    purchasePrice: 40_000_000,
    ratings: { batting: 85, bowling: 70, fielding: 82, overall: 86 - idx },
  }));

describe('Phase 5 Frontend Pages (Squad, Results, Standings)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders SquadPage with pitch formation and allows saving Playing XI', async () => {
    const players = makePlayers();
    const mockSquad = {
      franchiseCode: 'RR',
      franchiseId: { code: 'RR', name: 'Rajasthan Royals', logoUrl: '/crests/rr.svg' },
      isUserControlled: true,
      remainingPurse: 245_000_000,
      totalSpent: 955_000_000,
      squadSize: 12,
      overseasCount: 3,
      averageRating: 82.4,
      roleDistribution: { BATTER: 4, WICKETKEEPER: 1, ALL_ROUNDER: 2, FAST_BOWLER: 5, SPIN_BOWLER: 0 },
      validation: { status: 'INCOMPLETE', errors: [], warnings: ['Needs 6 more players'] },
      players,
      playingXI: players.slice(0, 11).map((p) => p.playerId),
      playingXIPlayers: players.slice(0, 11),
      benchPlayers: players.slice(11),
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, opts) => {
      if (opts?.method === 'PUT') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: { auction: { config: { maxOverseas: 8, maxPlayingXIOverseas: 4 } }, squad: mockSquad },
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            data: {
              auction: { config: { maxOverseas: 8, maxPlayingXIOverseas: 4 } },
              squads: [mockSquad],
              unsoldPlayers: [],
            },
          }),
      });
    });

    render(
      <MemoryRouter initialEntries={['/auctions/auc1/squad']}>
        <Routes>
          <Route path="/auctions/:id/squad" element={<SquadPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/My Squad – Rajasthan Royals/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Playing XI Formation')).toBeInTheDocument();
    expect(screen.getByText('11 / 11 Selected')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Save Playing XI/i }));
    await waitFor(() => {
      expect(screen.getByText(/Playing XI validated and saved/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/playing-xi'),
      expect.objectContaining({ method: 'PUT' })
    );
  });

  it('renders AuctionResultsPage and StandingsPage cleanly', async () => {
    const mockResults = {
      auction: { status: 'COMPLETED', config: { maxPlayingXIOverseas: 4 } },
      result: {
        totalPlayersSold: 25,
        totalPlayersUnsold: 15,
        totalMoneySpent: 945_000_000,
        mostExpensivePlayer: { name: 'Sanju Samson', franchiseCode: 'RR', price: 140_000_000 },
        simulationDisclaimer: 'Simulation-generated evaluation only.',
      },
      userSquad: {
        franchiseCode: 'RR',
        franchiseId: { name: 'Rajasthan Royals', logoUrl: '/crests/rr.svg' },
        squadSize: 25,
        overseasCount: 8,
        totalSpent: 945_000_000,
        remainingPurse: 255_000_000,
        players: makePlayers(),
        playingXIPlayers: makePlayers().slice(0, 11),
        validation: { status: 'VALID' },
        evaluation: {
          totalScore: 88.5,
          battingScore: 90,
          bowlingScore: 87,
          allRounderScore: 85,
          wicketkeepingScore: 92,
          benchScore: 81,
          budgetEfficiencyScore: 89,
        },
      },
      standings: [
        {
          rank: 1,
          franchiseCode: 'RR',
          franchiseName: 'Rajasthan Royals',
          isUserControlled: true,
          totalScore: 88.5,
          battingScore: 90,
          bowlingScore: 87,
          totalSpent: 945_000_000,
          remainingPurse: 255_000_000,
          squadSize: 25,
          validationStatus: 'VALID',
          isValidSquad: true,
          franchise: { logoUrl: '/crests/rr.svg' },
        },
      ],
      unsoldPlayers: [],
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true, data: mockResults }),
    });

    render(
      <MemoryRouter initialEntries={['/auctions/auc1/results']}>
        <Routes>
          <Route path="/auctions/:id/results" element={<AuctionResultsPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Auction Complete!')).toBeInTheDocument();
    });
    expect(screen.getByText(/88\.5/)).toBeInTheDocument();
    expect(screen.getByText(/Batting Strength/i)).toBeInTheDocument();

    render(
      <MemoryRouter initialEntries={['/auctions/auc1/standings']}>
        <Routes>
          <Route path="/auctions/:id/standings" element={<StandingsPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('10-Franchise Standings')).toBeInTheDocument();
    });
    expect(screen.getByText('Rank #1')).toBeInTheDocument();
  });
});
