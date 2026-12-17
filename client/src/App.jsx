import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppErrorBoundary } from './components/AppErrorBoundary.jsx';
import { AuctionSetupProvider } from './context/AuctionSetupContext.jsx';
import { AuctionHistoryPage } from './pages/AuctionHistoryPage.jsx';
import { AuctionResultsPage } from './pages/AuctionResultsPage.jsx';
import { AuctionRoomPage } from './pages/AuctionRoomPage.jsx';
import { ConfigureAuctionPage } from './pages/ConfigureAuctionPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { FranchiseSelectionPage } from './pages/FranchiseSelectionPage.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { PlayerPoolPage } from './pages/PlayerPoolPage.jsx';
import { SquadPage } from './pages/SquadPage.jsx';
import { StandingsPage } from './pages/StandingsPage.jsx';

const useHashRouter =
  import.meta.env.VITE_STATIC_MODE === 'true' ||
  (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io'));

export function AppShell() {
  return (
    <div className="flex min-h-screen flex-col">
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/configure" element={<ConfigureAuctionPage />} />
          <Route path="/franchises" element={<FranchiseSelectionPage />} />
          <Route path="/players" element={<PlayerPoolPage />} />
          <Route path="/history" element={<AuctionHistoryPage />} />
          <Route path="/auctions/:id/room" element={<AuctionRoomPage />} />
          <Route path="/auctions/:id/squad" element={<SquadPage />} />
          <Route path="/auctions/:id/squad/:franchiseCode" element={<SquadPage />} />
          <Route path="/auctions/:id/results" element={<AuctionResultsPage />} />
          <Route path="/auctions/:id/standings" element={<StandingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  const Router = useHashRouter ? HashRouter : BrowserRouter;
  return (
    <AppErrorBoundary>
      <AuctionSetupProvider>
        <Router>
          <AppShell />
        </Router>
      </AuctionSetupProvider>
    </AppErrorBoundary>
  );
}
