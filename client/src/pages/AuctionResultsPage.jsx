import { ArrowRight, BarChart3, Shield, Trophy, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { FranchiseBadge } from '../components/FranchiseBadge.jsx';
import { GameBackdrop } from '../components/GameBackdrop.jsx';
import { GameTopBar } from '../components/GameTopBar.jsx';
import { PitchFormation } from '../components/PitchFormation.jsx';
import { CardGridSkeleton, ErrorState } from '../components/StateBlocks.jsx';
import { formatINR, formatRoleLabel } from '../utils/currency.js';

const CATEGORY_META = [
  { key: 'battingScore', label: 'Batting Strength', weight: '25%', bar: 'bg-blue-500' },
  { key: 'bowlingScore', label: 'Bowling Strength', weight: '25%', bar: 'bg-purple-500' },
  { key: 'allRounderScore', label: 'All-Rounders', weight: '15%', bar: 'bg-amber-400' },
  { key: 'wicketkeepingScore', label: 'Wicketkeeping', weight: '10%', bar: 'bg-cyan-400' },
  { key: 'benchScore', label: 'Bench Strength', weight: '10%', bar: 'bg-emerald-400' },
  { key: 'budgetEfficiencyScore', label: 'Budget Efficiency', weight: '15%', bar: 'bg-indigo-400' },
];

export function AuctionResultsPage() {
  const { id: auctionId } = useParams();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadResults = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAuctionResults(auctionId);
      setPayload(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [auctionId]);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <CardGridSkeleton count={4} />
      </div>
    );
  }

  if (error || !payload?.userSquad) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <ErrorState title="Could not load auction results" message={error} onRetry={loadResults} />
      </div>
    );
  }

  const { auction, result, userSquad, unsoldPlayers } = payload;
  const evaluation = userSquad.evaluation || {};
  const franchise = userSquad.franchiseId || {};
  const xiDisplay =
    userSquad.playingXIPlayers?.length === 11
      ? userSquad.playingXIPlayers
      : userSquad.players.filter((p) =>
          (userSquad.suggestedPlayingXIIds || []).some((id) => String(id) === String(p.playerId))
        );

  return (
    <div className="relative min-h-screen bg-[#04060d] text-slate-100">
      <GameBackdrop accentColor={franchise.primaryColor || '#f59e0b'} />
      <GameTopBar
        title="Auction Trophy & Evaluation"
        backTo={`/auctions/${auctionId}/squad`}
        backLabel="Squad Locker"
        auctionId={auctionId}
      />
      <div className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Trophy Celebration Stage */}
      <div
        className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#121C3A] via-[#090F22] to-[#050811] p-7 shadow-stadium"
        style={{ borderTop: `4px solid ${franchise.primaryColor || '#F59E0B'}` }}
      >
        <div className="flex flex-col items-center justify-between gap-6 md:flex-row">
          <div className="flex items-center gap-5">
            <FranchiseBadge franchise={franchise} code={userSquad.franchiseCode} size="xl" />
            <div>
              <span className="inline-flex items-center gap-1.5 rounded bg-amber-400/15 px-2.5 py-0.5 font-display text-xs font-extrabold uppercase tracking-wider text-amber-300">
                <Trophy className="h-3.5 w-3.5" />
                {auction.status === 'COMPLETED' ? 'Auction Complete!' : 'Live Evaluation Snapshot'}
              </span>
              <h1 className="mt-1 font-display text-4xl font-extrabold uppercase text-white">
                {franchise.name || userSquad.franchiseCode}
              </h1>
              <p className="mt-1 text-xs font-semibold text-slate-300 tabular-nums">
                {userSquad.squadSize} Players · {userSquad.overseasCount} Overseas · Purse Left{' '}
                <strong className="text-emerald-300">{formatINR(userSquad.remainingPurse)}</strong>
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <Link
                  to={`/auctions/${auctionId}/squad`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 font-display text-sm font-bold uppercase text-white"
                >
                  View Full Squad <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to={`/auctions/${auctionId}/standings`}
                  className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 font-display text-sm font-bold uppercase text-slate-200 hover:border-amber-400"
                >
                  League Standings
                </Link>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-black/50 p-4 text-center">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Total Spent</p>
              <p className="mt-1 font-display text-3xl font-extrabold text-amber-300 tabular-nums">
                {formatINR(userSquad.totalSpent)}
              </p>
            </div>
            <div className="rounded-xl border border-amber-400/50 bg-black/50 p-4 text-center">
              <p className="text-[10px] font-bold uppercase tracking-widest text-amber-400">Game Rating</p>
              <p className="mt-1 font-display text-3xl font-extrabold text-white tabular-nums">
                {evaluation.totalScore} <span className="text-sm text-slate-400">/ 100</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Category Ratings + Pitch XI */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-white/10 bg-[#0A1020] p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold uppercase text-white">
              <BarChart3 className="h-5 w-5 text-blue-400" />
              Squad Strength Breakdown
            </h2>
            <span className="rounded bg-white/10 px-2.5 py-0.5 text-[11px] font-bold uppercase text-slate-200">
              {userSquad.validation?.status}
            </span>
          </div>

          <div className="mt-5 space-y-3.5">
            {CATEGORY_META.map((cat) => {
              const score = evaluation[cat.key] ?? 0;
              return (
                <div key={cat.key}>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold uppercase tracking-wide text-slate-200">
                      {cat.label} <span className="text-slate-500">({cat.weight})</span>
                    </span>
                    <span className="font-display text-base font-bold text-white tabular-nums">{score} / 100</span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className={`h-full rounded-full ${cat.bar}`}
                      style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-5 text-xs text-slate-400">{result?.simulationDisclaimer}</p>
        </div>

        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-xl border border-white/10 bg-[#0A1020] p-5 space-y-2.5 text-xs">
            <h2 className="flex items-center gap-2 font-display text-lg font-extrabold uppercase text-white">
              <Shield className="h-4 w-4 text-amber-400" /> Auction Summary
            </h2>
            <div className="flex justify-between">
              <span className="text-slate-400">Players Acquired</span>
              <strong className="text-white tabular-nums">{result?.totalPlayersSold || 0}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Unsold Pool</span>
              <strong className="text-white tabular-nums">{result?.totalPlayersUnsold || 0}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">League Spend</span>
              <strong className="text-amber-300 tabular-nums">{formatINR(result?.totalMoneySpent || 0)}</strong>
            </div>
            {result?.mostExpensivePlayer?.name && (
              <div className="rounded-lg bg-black/45 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">Top Acquisition</p>
                <p className="font-display text-base font-bold text-white">
                  {result.mostExpensivePlayer.name} ({result.mostExpensivePlayer.franchiseCode})
                </p>
                <p className="font-display text-sm font-bold text-amber-300 tabular-nums">
                  {formatINR(result.mostExpensivePlayer.price)}
                </p>
              </div>
            )}
          </div>

          <PitchFormation players={xiDisplay} editable={false} />
        </div>
      </div>

      {/* Unsold Players */}
      <div className="rounded-xl border border-white/10 bg-[#0A1020] p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-extrabold uppercase text-white">
          <Users className="h-4 w-4 text-slate-400" />
          Unsold Players ({unsoldPlayers?.length || 0})
        </h2>
        {(!unsoldPlayers || unsoldPlayers.length === 0) ? (
          <p className="mt-2 text-xs text-slate-400">No players currently marked unsold.</p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2 md:grid-cols-4">
            {unsoldPlayers.map((p) => (
              <div
                key={String(p.playerId)}
                className="rounded-lg border border-white/5 bg-black/40 px-3 py-2 text-xs"
              >
                <p className="font-bold text-white">{p.name}</p>
                <p className="text-[11px] text-slate-400">
                  {formatRoleLabel(p.role)} · {formatINR(p.basePrice)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
