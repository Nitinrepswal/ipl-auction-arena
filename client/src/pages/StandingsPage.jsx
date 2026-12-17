import { ArrowLeft, Crown, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { FranchiseBadge } from '../components/FranchiseBadge.jsx';
import { GameBackdrop } from '../components/GameBackdrop.jsx';
import { GameTopBar } from '../components/GameTopBar.jsx';
import { CardGridSkeleton, ErrorState } from '../components/StateBlocks.jsx';
import { formatINR } from '../utils/currency.js';

export function StandingsPage() {
  const { id: auctionId } = useParams();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadStandings = useCallback(async () => {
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
    loadStandings();
  }, [loadStandings]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <CardGridSkeleton count={4} />
      </div>
    );
  }

  if (error || !payload?.standings) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <ErrorState title="Could not load league standings" message={error} onRetry={loadStandings} />
      </div>
    );
  }

  const standings = payload.standings;

  return (
    <div className="relative min-h-screen bg-[#04060d] text-slate-100">
      <GameBackdrop />
      <GameTopBar
        title="League Leaderboard"
        backTo={`/auctions/${auctionId}/results`}
        backLabel="Results"
        auctionId={auctionId}
      />
      <div className="relative z-10 mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            League-Wide Evaluation
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-white">10-Franchise Standings</h1>
          <p className="mt-1 text-xs text-slate-400">
            Ranked deterministically by: Valid Squad Priority → Simulated Squad Score (0–100) → Average Rating →
            Remaining Purse.
          </p>
        </div>

        <Link
          to={`/auctions/${auctionId}/results`}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0D152B] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-blue-400"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Results
        </Link>
      </div>

      {/* Top 3 Podium */}
      <div className="grid gap-4 md:grid-cols-3">
        {standings.slice(0, 3).map((team) => (
          <div
            key={team.franchiseCode}
            className={`rounded-2xl border p-5 ${
              team.rank === 1
                ? 'border-amber-400/50 bg-gradient-to-b from-amber-400/15 to-[#0C1327]'
                : 'border-slate-800 bg-[#0C1327]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-amber-300">
                {team.rank === 1 ? <Crown className="h-4 w-4" /> : <Trophy className="h-4 w-4" />}
                Rank #{team.rank}
              </span>
              {team.isUserControlled && (
                <span className="rounded bg-blue-600/25 px-2 py-0.5 text-[10px] font-bold text-blue-300">
                  YOUR TEAM
                </span>
              )}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <FranchiseBadge franchise={team.franchise} code={team.franchiseCode} size="md" />
              <div>
                <h2 className="font-display text-lg font-bold text-white">{team.franchiseName}</h2>
                <p className="text-xs text-slate-400">
                  {team.squadSize} Players · {team.validationStatus}
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-baseline justify-between border-t border-slate-800 pt-3">
              <span className="text-xs text-slate-400">Squad Rating</span>
              <span className="font-display text-2xl font-bold text-white tabular-nums">
                {team.totalScore} / 100
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Full Table */}
      <div className="overflow-x-auto rounded-3xl border border-slate-800 bg-[#0C1327] p-5">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
            <tr>
              <th className="py-3 pr-3">Rank</th>
              <th className="py-3 pr-3">Franchise</th>
              <th className="py-3 text-center">Squad Rating</th>
              <th className="py-3 text-center">Batting</th>
              <th className="py-3 text-center">Bowling</th>
              <th className="py-3 text-right">Spent</th>
              <th className="py-3 text-right">Remaining</th>
              <th className="py-3 text-center">Squad</th>
              <th className="py-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {standings.map((row) => (
              <tr
                key={row.franchiseCode}
                className={row.isUserControlled ? 'bg-blue-600/10' : 'hover:bg-slate-800/25'}
              >
                <td className="py-3 pr-3 font-display font-bold text-amber-300 tabular-nums">#{row.rank}</td>
                <td className="py-3 pr-3">
                  <Link
                    to={`/auctions/${auctionId}/squad/${row.franchiseCode}`}
                    className="flex items-center gap-2.5 font-semibold text-white hover:text-blue-300"
                  >
                    <FranchiseBadge franchise={row.franchise} code={row.franchiseCode} size="xs" />
                    <span>{row.franchiseName}</span>
                  </Link>
                </td>
                <td className="py-3 text-center font-display font-bold text-white tabular-nums">
                  {row.totalScore}
                </td>
                <td className="py-3 text-center text-slate-200 tabular-nums">{row.battingScore}</td>
                <td className="py-3 text-center text-slate-200 tabular-nums">{row.bowlingScore}</td>
                <td className="py-3 text-right text-slate-200 tabular-nums">{formatINR(row.totalSpent)}</td>
                <td className="py-3 text-right text-emerald-300 tabular-nums">
                  {formatINR(row.remainingPurse)}
                </td>
                <td className="py-3 text-center text-slate-200 tabular-nums">{row.squadSize}</td>
                <td className="py-3 text-right">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      row.isValidSquad
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {row.validationStatus}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </div>
    </div>
  );
}
