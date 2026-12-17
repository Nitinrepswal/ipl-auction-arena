import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuctionSetupProvider } from '../context/AuctionSetupContext.jsx';
import { FranchiseSelectionPage } from '../pages/FranchiseSelectionPage.jsx';
import { LandingPage } from '../pages/LandingPage.jsx';
import { formatINR } from '../utils/currency.js';

describe('Currency formatting', () => {
  it('formats crores and lakhs cleanly', () => {
    expect(formatINR(1200000000)).toBe('₹120 Cr');
    expect(formatINR(20000000)).toBe('₹2 Cr');
    expect(formatINR(5000000)).toBe('₹50 L');
  });
});

describe('LandingPage & FranchiseSelectionPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders LandingPage game launch screen with modes and 10-team emblems strip', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes('/franchises')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: [{ code: 'CSK', name: 'Chennai Super Kings', logoUrl: '/crests/csk.svg', defaultMegaPurse: 1200000000 }],
            }),
        });
      }
      if (String(url).includes('/seasons')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: [{ defaultFormat: 'MEGA', rulePreset: { startingPurse: 1200000000 } }],
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: [], meta: { total: 40 } }),
      });
    });

    render(
      <AuctionSetupProvider>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </AuctionSetupProvider>
    );

    expect(screen.getByRole('heading', { name: /IPL AUCTION ARENA/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Play Now \/ Enter Auction/i })).toHaveAttribute('href', '/franchises');
    expect(screen.getByText(/Custom Fantasy Mega Auction/i)).toBeInTheDocument();
    expect(screen.getByText(/2027 Official Mini Auction/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /CSK/i })).toBeInTheDocument();
    });
  });

  it('loads franchises and lets user select a team from the spotlight panel', async () => {
    const mockFranchises = [
      {
        code: 'CSK',
        name: 'Chennai Super Kings',
        city: 'Chennai',
        homeVenue: 'M. A. Chidambaram Stadium',
        primaryColor: '#F9CD05',
        accentColor: '#FBBF24',
        logoUrl: '/crests/csk.svg',
        defaultAiPersonality: 'STRATEGIC',
        aiProfileSummary: 'Values experienced match-winners.',
        defaultMegaPurse: 1200000000,
        championshipYears: [2010, 2011, 2018, 2021, 2023],
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true, data: mockFranchises }),
    });

    render(
      <AuctionSetupProvider>
        <MemoryRouter>
          <FranchiseSelectionPage />
        </MemoryRouter>
      </AuctionSetupProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Chennai Super Kings/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Chennai Super Kings/i }));
    fireEvent.click(screen.getByRole('button', { name: /Select Team/i }));

    await waitFor(() => {
      expect(screen.getByText(/Team Selected/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Continue to Setup/i })).toBeInTheDocument();
  });
});
