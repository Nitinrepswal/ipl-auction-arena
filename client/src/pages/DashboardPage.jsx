import {
  ArrowRight,
  Award,
  Gavel,
  Play,
  RefreshCw,
  Shield,
  Trophy,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { FranchiseBadge } from '../components/FranchiseBadge.jsx';
import { GameBackdrop } from '../components/GameBackdrop.jsx';
import { GameTopBar } from '../components/GameTopBar.jsx';
import { CardGridSkeleton, EmptyState, ErrorState } from '../components/StateBlocks.jsx';
import { useAuctionSetup } from '../context/AuctionSetupContext.jsx';
import { formatINR, formatPersonalityLabel } from '../utils/currency.js';

const RESUMABLE_STATES = ['READY', 'IN_PROGRESS', 'PAUSED', 'PLAYER_SOLD', 'PLAYER_UNSOLD'];

export function DashboardPage() {
  const navigate = useNavigate();
  const { selectedFranchise, setPreferredFormat } = useAuctionSetup();
  const [auctions, setAuctions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAuctions();
      setAuctions(res.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const resumable = useMemo(
    () => auctions.filter((a) => RESUMABLE_STATES.includes(a.status)),
    [auctions]
  );
  const completed = useMemo(
    () => auctions.filter((a) => a.status === 'COMPLETED'),
    [auctions]
  );
  const activeContinue = resumable[0] || null;

  const careerStats = useMemo(() => {
    const playersSigned = auctions.reduce((sum, a) => sum + (a.userSquadSummary?.squadSize || 0), 0);
    const rated = auctions
      .map((a) => a.resultSummary?.totalScore)
      .filter((s) => typeof s === 'number');
    const bestRating = rated.length > 0 ? Math.max(...rated) : null;
    return {
      totalAuctions: auctions.length,
      completedCount: completed.length,
      playersSigned,
      bestRating,
    };
  }, [auctions, completed]);

  const handleLaunchFormat = (format) => {
    setPreferredFormat(format);
    navigate(`/configure?format=${format}`);
  };

  return (
    <div className="relative min-h-screen bg-[#04060d] text-slate-100">
      <GameBackdrop />
      <GameTopBar title="Career Locker & Saved Sessions" backTo="/" backLabel="Main Menu" />
      <div className="relative z-10 mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8">
      {/* Top Career Hub Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-400">
            Franchise Career Mode
          </p>
          <h1 className="font-display text-4xl font-black uppercase italic tracking-tight text-white">
            Career Locker
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Open &amp; play — sessions and history are saved privately on this device only.
          </p>
        </div>
        <Link
          to="/configure"
          className="inline-flex items-center gap-2 bg-gradient-to-r from-amber-400 to-yellow-300 px-6 py-3 font-display text-base font-black uppercase tracking-wider text-slate-950 shadow-[0_12px_30px_rgba(245,158,11,0.3)] hover:brightness-105"
          style={{ clipPath: 'polygon(0 0, 100% 0, 95% 100%, 0% 100%)' }}
        >
          <Gavel className="h-4 w-4" /> Start New Auction
        </Link>
      </div>

      {/* Primary Game Hub Grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Continue Auction Panel */}
        <div className="flex flex-col justify-between rounded-xl border border-amber-400/30 bg-gradient-to-br from-[#0F1834] to-[#080D1C] p-6 lg:col-span-5">
          {activeContinue ? (
            <>
              <div>
                <span className="inline-flex items-center gap-1.5 rounded bg-amber-400/15 px-2.5 py-1 font-display text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  <Play className="h-3.5 w-3.5" /> Continue Auction
                </span>
                <div className="mt-4 flex items-center gap-4">
                  <FranchiseBadge franchise={activeContinue.userFranchiseId} size="lg" />
                  <div>
                    <h2 className="font-display text-2xl font-extrabold uppercase text-white">
                      {activeContinue.userFranchiseId?.name}
                    </h2>
                    <p className="text-xs font-semibold uppercase text-blue-300">
                      {activeContinue.format} · {activeContinue.difficulty} · {activeContinue.status}
                    </p>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-black/45 p-3">
                    <span className="text-slate-400">Remaining Purse</span>
                    <p className="font-display text-xl font-bold text-amber-300 tabular-nums">
                      {formatINR(
                        activeContinue.userSquadSummary?.remainingPurse ??
                          activeContinue.config?.startingPurse ??
                          0
                      )}
                    </p>
                  </div>
                  <div className="rounded-lg bg-black/45 p-3">
                    <span className="text-slate-400">Squad Signed</span>
                    <p className="font-display text-xl font-bold text-white tabular-nums">
                      {activeContinue.userSquadSummary?.squadSize ?? 0} Players
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-5 flex gap-2.5">
                <Link
                  to={`/auctions/${activeContinue._id}/room`}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-amber-400 py-3 font-display text-base font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-300"
                >
                  <Play className="h-4 w-4 fill-slate-950" /> Resume
                </Link>
                <Link
                  to={`/auctions/${activeContinue._id}/squad`}
                  className="rounded-lg border border-white/15 bg-white/5 px-4 py-3 font-display text-sm font-bold uppercase text-white hover:border-blue-400"
                >
                  Squad
                </Link>
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center py-4 text-center">
              <Gavel className="h-10 w-10 text-amber-400/70" />
              <h2 className="mt-3 font-display text-2xl font-extrabold uppercase text-white">
                No Active Auction
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Launch a new Mega or Mini Auction to enter the stadium floor.
              </p>
              <Link
                to="/configure"
                className="mt-4 rounded-lg bg-amber-400 px-5 py-2.5 font-display text-sm font-extrabold uppercase text-slate-950"
              >
                New Auction →
              </Link>
            </div>
          )}
        </div>

        {/* New Mega / New Mini Mode Tiles + Career Stats */}
        <div className="space-y-5 lg:col-span-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleLaunchFormat('MEGA')}
              className="flex items-center justify-between rounded-xl border border-white/10 border-l-4 border-l-amber-400 bg-[#0A1020] p-5 text-left transition hover:bg-[#101A33]"
            >
              <div>
                <p className="font-display text-2xl font-extrabold uppercase text-white">New Mega Auction</p>
                <p className="mt-1 text-xs text-slate-400">₹120 Cr · Retentions &amp; RTM · Sets</p>
              </div>
              <Trophy className="h-8 w-8 shrink-0 text-amber-400" />
            </button>

            <button
              type="button"
              onClick={() => handleLaunchFormat('MINI')}
              className="flex items-center justify-between rounded-xl border border-white/10 border-l-4 border-l-blue-400 bg-[#0A1020] p-5 text-left transition hover:bg-[#101A33]"
            >
              <div>
                <p className="font-display text-2xl font-extrabold uppercase text-white">New Mini Auction</p>
                <p className="mt-1 text-xs text-slate-400">Retained Core · Releases · Vacancies</p>
              </div>
              <RefreshCw className="h-8 w-8 shrink-0 text-blue-400" />
            </button>
          </div>

          {/* Career Statistics Strip */}
          <div className="rounded-xl border border-white/10 bg-[#0A1020] p-5">
            <p className="font-display text-xs font-bold uppercase tracking-[0.2em] text-slate-400">
              Career Statistics
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg bg-black/40 p-3">
                <span className="text-[11px] text-slate-400">Auctions</span>
                <p className="font-display text-2xl font-extrabold text-white tabular-nums">
                  {careerStats.totalAuctions}
                </p>
              </div>
              <div className="rounded-lg bg-black/40 p-3">
                <span className="text-[11px] text-slate-400">Completed</span>
                <p className="font-display text-2xl font-extrabold text-emerald-300 tabular-nums">
                  {careerStats.completedCount}
                </p>
              </div>
              <div className="rounded-lg bg-black/40 p-3">
                <span className="text-[11px] text-slate-400">Players Signed</span>
                <p className="font-display text-2xl font-extrabold text-blue-300 tabular-nums">
                  {careerStats.playersSigned}
                </p>
              </div>
              <div className="rounded-lg bg-black/40 p-3">
                <span className="text-[11px] text-slate-400">Best Rating</span>
                <p className="font-display text-2xl font-extrabold text-amber-300 tabular-nums">
                  {careerStats.bestRating !== null ? `${careerStats.bestRating}` : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* My Teams Panel */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0A1020] p-5">
            <div className="flex items-center gap-3.5">
              {selectedFranchise ? (
                <>
                  <FranchiseBadge franchise={selectedFranchise} size="md" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-amber-400">My Team</p>
                    <p className="font-display text-xl font-extrabold uppercase text-white">
                      {selectedFranchise.name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {formatPersonalityLabel(selectedFranchise.defaultAiPersonality)}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <Shield className="h-10 w-10 text-slate-500" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">My Team</p>
                    <p className="font-display text-lg font-bold text-white">No Franchise Selected</p>
                  </div>
                </>
              )}
            </div>
            <div className="flex gap-2">
              <Link
                to="/franchises"
                className="rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 font-display text-xs font-bold uppercase tracking-wider text-white hover:border-amber-400"
              >
                {selectedFranchise ? 'Switch Team' : 'Select Team'}
              </Link>
              <Link
                to="/players"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 font-display text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-blue-400"
              >
                <Users className="h-3.5 w-3.5" /> Scout
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Auctions */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white">
            Recent Auctions
          </h2>
          <Link to="/history" className="text-xs font-bold uppercase tracking-wider text-amber-300 hover:underline">
            Full Archive →
          </Link>
        </div>

        {loading && <CardGridSkeleton count={3} />}
        {!loading && error && <ErrorState title="Could not load career auctions" message={error} onRetry={loadDashboard} />}
        {!loading && !error && auctions.length === 0 && (
          <EmptyState
            title="No auctions played yet"
            message="Start your first Mega or Mini Auction to track your franchise career."
          />
        )}

        {!loading && !error && auctions.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {auctions.slice(0, 6).map((auc) => {
              const isDone = auc.status === 'COMPLETED';
              return (
                <div
                  key={auc._id}
                  className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0A1020] p-4"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <FranchiseBadge franchise={auc.userFranchiseId} size="sm" />
                        <div>
                          <p className="font-display text-lg font-bold uppercase text-white">
                            {auc.userFranchiseId?.name || 'Franchise'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {auc.format} · {auc.difficulty}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isDone ? 'bg-emerald-500/20 text-emerald-300' : 'bg-blue-500/20 text-blue-300'
                        }`}
                      >
                        {auc.status}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs text-slate-300 tabular-nums">
                      <span>Squad: {auc.userSquadSummary?.squadSize ?? 0}</span>
                      <span>
                        Purse: {formatINR(auc.userSquadSummary?.remainingPurse ?? auc.config?.startingPurse ?? 0)}
                      </span>
                      {auc.resultSummary && (
                        <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                          <Award className="h-3.5 w-3.5" /> {auc.resultSummary.totalScore}/100
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex gap-2">
                    {!isDone && (
                      <Link
                        to={`/auctions/${auc._id}/room`}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 py-2 font-display text-xs font-bold uppercase text-white"
                      >
                        <Play className="h-3 w-3" /> Resume
                      </Link>
                    )}
                    <Link
                      to={`/auctions/${auc._id}/squad`}
                      className="flex-1 rounded-lg border border-white/15 bg-white/5 py-2 text-center font-display text-xs font-bold uppercase text-slate-200"
                    >
                      Squad
                    </Link>
                    <Link
                      to={`/auctions/${auc._id}/results`}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 py-2 font-display text-xs font-bold uppercase text-amber-300"
                    >
                      Results <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
