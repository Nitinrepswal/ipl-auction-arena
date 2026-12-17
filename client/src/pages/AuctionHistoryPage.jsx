import { ArrowRight, Calendar, Gavel, Play, Trash2, Trophy, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { FranchiseBadge } from '../components/FranchiseBadge.jsx';
import { GameBackdrop } from '../components/GameBackdrop.jsx';
import { GameTopBar } from '../components/GameTopBar.jsx';
import { CardGridSkeleton, EmptyState, ErrorState } from '../components/StateBlocks.jsx';
import { formatINR } from '../utils/currency.js';

export function AuctionHistoryPage() {
  const [auctions, setAuctions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState(null);

  const loadHistory = useCallback(async () => {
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
    loadHistory();
  }, [loadHistory]);

  const handleClearHistory = async () => {
    setClearing(true);
    try {
      await api.clearDeviceHistory();
      setAuctions([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#04060d] text-slate-100">
      <GameBackdrop />
      <GameTopBar title="Career Match Archive" backTo="/" backLabel="Main Menu" />
      <div className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-sky-400">
            Local Save Slots • This Device Only
          </p>
          <h1 className="mt-1 font-display text-4xl font-black uppercase italic text-white">Auction History</h1>
          <p className="mt-1 text-xs text-slate-400">
            History is saved privately on this device. Opening on another device starts with a clean slate.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {auctions.length > 0 && (
            <button
              type="button"
              onClick={handleClearHistory}
              disabled={clearing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-2.5 text-xs font-bold text-rose-200 transition hover:bg-rose-900/40 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> {clearing ? 'Clearing...' : 'Clear Device History'}
            </button>
          )}
          <Link
            to="/configure"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-2.5 text-xs font-extrabold text-slate-950"
          >
            <Gavel className="h-4 w-4" /> Start New Auction
          </Link>
        </div>
      </div>

      {loading && <CardGridSkeleton count={4} />}
      {!loading && error && <ErrorState title="Could not load auction history" message={error} onRetry={loadHistory} />}
      {!loading && !error && auctions.length === 0 && (
        <EmptyState
          title="No auctions played on this device yet"
          message="Create a Mega or Mini Auction on this device to build your local career history."
          action={
            <Link
              to="/configure"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white"
            >
              Launch Auction Wizard
            </Link>
          }
        />
      )}

      {!loading && !error && auctions.length > 0 && (
        <div className="space-y-3.5">
          {auctions.map((auc) => {
            const isCompleted = auc.status === 'COMPLETED';
            return (
              <div
                key={auc._id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0C1327] p-5 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-4">
                  <FranchiseBadge franchise={auc.userFranchiseId} size="md" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-bold text-white">
                        {auc.userFranchiseId?.name || 'Franchise'}
                      </h2>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                        {auc.format} · {auc.difficulty}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          isCompleted
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-blue-500/20 text-blue-300'
                        }`}
                      >
                        {auc.status}
                      </span>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400 tabular-nums">
                      <span>ID: {auc._id.slice(-8)}</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> {new Date(auc.updatedAt).toLocaleDateString()}
                      </span>
                      <span>Spent: {formatINR(auc.userSquadSummary?.totalSpent || 0)}</span>
                      <span>Squad: {auc.userSquadSummary?.squadSize || 0}</span>
                      {auc.resultSummary && (
                        <span className="font-bold text-amber-300">
                          Rating: {auc.resultSummary.totalScore}/100 (#{auc.resultSummary.rank})
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isCompleted && (
                    <Link
                      to={`/auctions/${auc._id}/room`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-500"
                    >
                      <Play className="h-3.5 w-3.5" /> Resume
                    </Link>
                  )}
                  <Link
                    to={`/auctions/${auc._id}/squad`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#070B16] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-blue-400"
                  >
                    <Users className="h-3.5 w-3.5" /> Squad
                  </Link>
                  <Link
                    to={`/auctions/${auc._id}/results`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#070B16] px-3 py-2 text-xs font-semibold text-amber-300 hover:border-amber-400"
                  >
                    <Trophy className="h-3.5 w-3.5" /> Results <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
}
