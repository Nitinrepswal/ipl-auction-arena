import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Globe2,
  LayoutGrid,
  Plus,
  Save,
  Search,
  Sparkles,
  Table2,
  Trophy,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { FranchiseBadge } from '../components/FranchiseBadge.jsx';
import { GameBackdrop } from '../components/GameBackdrop.jsx';
import { GameTopBar } from '../components/GameTopBar.jsx';
import { PitchFormation } from '../components/PitchFormation.jsx';
import { getCountryFlag, PlayerAvatar } from '../components/PlayerAvatar.jsx';
import { PlayerProfileModal } from '../components/PlayerProfileModal.jsx';
import { CardGridSkeleton, EmptyState, ErrorState } from '../components/StateBlocks.jsx';
import { formatINR, formatRoleLabel } from '../utils/currency.js';

const ROLE_TABS = [
  { value: '', label: 'All' },
  { value: 'BATTER', label: 'Batters' },
  { value: 'WICKETKEEPER', label: 'Wicketkeepers' },
  { value: 'ALL_ROUNDER', label: 'All-Rounders' },
  { value: 'FAST_BOWLER', label: 'Fast Bowlers' },
  { value: 'SPIN_BOWLER', label: 'Spinners' },
];

export function SquadPage() {
  const { id: auctionId, franchiseCode: routeCode } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeCode, setActiveCode] = useState(routeCode?.toUpperCase() || '');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [sortBy, setSortBy] = useState('RATING');
  const [viewMode, setViewMode] = useState('CARDS');

  const [xiDraftIds, setXiDraftIds] = useState([]);
  const [savingXi, setSavingXi] = useState(false);
  const [xiFeedback, setXiFeedback] = useState(null);
  const [selectedProfile, setSelectedProfile] = useState(null);

  const loadSquads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAuctionSquads(auctionId);
      setData(res.data);
      const squads = res.data?.squads || [];
      const userSquad = squads.find((s) => s.isUserControlled) || squads[0];
      let resolvedCode = routeCode?.toUpperCase() || userSquad?.franchiseCode || '';
      setActiveCode((prev) => {
        resolvedCode = routeCode?.toUpperCase() || prev || userSquad?.franchiseCode || '';
        return resolvedCode;
      });
      const target = squads.find((s) => s.franchiseCode === resolvedCode) || userSquad;
      if (target) {
        setXiDraftIds((target.playingXI || []).map((pid) => String(pid)));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [auctionId, routeCode]);

  useEffect(() => {
    loadSquads();
  }, [loadSquads]);

  const activeSquad = useMemo(() => {
    if (!data?.squads) return null;
    return data.squads.find((s) => s.franchiseCode === activeCode) || data.squads[0] || null;
  }, [data, activeCode]);

  const handleSelectFranchiseTab = (code) => {
    setActiveCode(code);
    const target = data?.squads?.find((s) => s.franchiseCode === code);
    setXiDraftIds((target?.playingXI || []).map((pid) => String(pid)));
    setXiFeedback(null);
  };

  const xiIdSet = useMemo(() => new Set(xiDraftIds), [xiDraftIds]);
  const xiPlayers = useMemo(
    () => (activeSquad?.players || []).filter((p) => xiIdSet.has(String(p.playerId))),
    [activeSquad, xiIdSet]
  );
  const benchPlayers = useMemo(
    () => (activeSquad?.players || []).filter((p) => !xiIdSet.has(String(p.playerId))),
    [activeSquad, xiIdSet]
  );
  const xiOverseasCount = useMemo(() => xiPlayers.filter((p) => p.isOverseas).length, [xiPlayers]);

  const filteredPlayers = useMemo(() => {
    const list = [...(activeSquad?.players || [])].filter((p) => {
      if (roleFilter && p.role !== roleFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return p.name.toLowerCase().includes(q) || p.country.toLowerCase().includes(q);
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'PRICE') return (b.purchasePrice || 0) - (a.purchasePrice || 0);
      if (sortBy === 'ROLE') return a.role.localeCompare(b.role);
      return (b.ratings?.overall || 0) - (a.ratings?.overall || 0);
    });
    return list;
  }, [activeSquad, roleFilter, search, sortBy]);

  const maxXiOverseas = data?.auction?.config?.maxPlayingXIOverseas || 4;

  const handleAddToXI = (player) => {
    const pid = String(player.playerId);
    if (xiIdSet.has(pid)) return;
    if (xiDraftIds.length >= 11) {
      setXiFeedback({ type: 'error', message: 'Playing XI already has 11 players. Remove one first.' });
      return;
    }
    if (player.isOverseas && xiOverseasCount >= maxXiOverseas) {
      setXiFeedback({
        type: 'error',
        message: `Maximum ${maxXiOverseas} overseas players allowed in Playing XI.`,
      });
      return;
    }
    setXiFeedback(null);
    setXiDraftIds((prev) => [...prev, pid]);
  };

  const handleRemoveFromXI = (pid) => {
    setXiFeedback(null);
    setXiDraftIds((prev) => prev.filter((id) => id !== pid));
  };

  const handleAutoPickXI = () => {
    if (!activeSquad) return;
    const sorted = [...activeSquad.players].sort(
      (a, b) => (b.ratings?.overall || 0) - (a.ratings?.overall || 0)
    );
    const chosen = [];
    let os = 0;
    const wk = sorted.find((p) => p.role === 'WICKETKEEPER');
    if (wk) {
      chosen.push(String(wk.playerId));
      if (wk.isOverseas) os += 1;
    }
    for (const p of sorted) {
      if (chosen.length >= 11) break;
      const pid = String(p.playerId);
      if (chosen.includes(pid)) continue;
      if (p.isOverseas && os >= maxXiOverseas) continue;
      chosen.push(pid);
      if (p.isOverseas) os += 1;
    }
    setXiDraftIds(chosen);
    setXiFeedback(null);
  };

  const handleSaveXI = async () => {
    if (!activeSquad) return;
    setSavingXi(true);
    setXiFeedback(null);
    try {
      const res = await api.updatePlayingXI(auctionId, activeSquad.franchiseCode, xiDraftIds);
      const updatedSquad = res.data.squad;
      setData((prev) => ({
        ...prev,
        squads: prev.squads.map((s) => (s.franchiseCode === updatedSquad.franchiseCode ? updatedSquad : s)),
      }));
      setXiFeedback({ type: 'success', message: 'Playing XI validated and saved to server.' });
    } catch (err) {
      setXiFeedback({ type: 'error', message: err.message });
    } finally {
      setSavingXi(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <CardGridSkeleton count={6} />
      </div>
    );
  }

  if (error || !activeSquad) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <ErrorState title="Could not load franchise squad" message={error} onRetry={loadSquads} />
      </div>
    );
  }

  const validation = activeSquad.validation || { status: 'INCOMPLETE', errors: [], warnings: [] };
  const franchise = activeSquad.franchiseId || {};
  const evaluation = activeSquad.evaluation || {};

  return (
    <div className="relative min-h-screen bg-[#04060d] text-slate-100">
      <GameBackdrop accentColor={franchise.primaryColor || '#f59e0b'} />
      <GameTopBar
        title="Squad Locker & Playing XI"
        backTo={`/auctions/${auctionId}/room`}
        backLabel="Live Arena"
        auctionId={auctionId}
      />
      <div className="relative z-10 mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* 10-Franchise Quick Switcher */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(data?.squads || []).map((sq) => (
          <button
            key={sq.franchiseCode}
            type="button"
            onClick={() => handleSelectFranchiseTab(sq.franchiseCode)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-display text-xs font-bold uppercase transition ${
              sq.franchiseCode === activeSquad.franchiseCode
                ? 'border-amber-400 bg-amber-400/15 text-white'
                : 'border-white/10 bg-[#090F20] text-slate-400 hover:text-white'
            }`}
          >
            <FranchiseBadge franchise={sq.franchiseId} code={sq.franchiseCode} size="xs" />
            <span className="text-[10px] text-slate-400 tabular-nums">({sq.squadSize})</span>
          </button>
        ))}
      </div>

      {/* Team Broadcast Header + Game Rating Shield */}
      <div
        className="border border-white/15 border-l-4 bg-[#070B16]/90 p-5"
        style={{
          borderTop: `3px solid ${franchise.primaryColor || '#F59E0B'}`,
          borderLeftColor: franchise.primaryColor || '#F59E0B',
        }}
      >
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex items-center gap-4">
            <FranchiseBadge franchise={franchise} code={activeSquad.franchiseCode} size="xl" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-3xl font-extrabold uppercase text-white">
                  My Squad – {franchise.name || activeSquad.franchiseCode}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    validation.status === 'VALID'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : validation.status === 'INVALID'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {validation.status === 'VALID' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <AlertTriangle className="h-3 w-3" />
                  )}
                  {validation.status}
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-300 tabular-nums">
                Purse Left: <strong className="text-amber-300">{formatINR(activeSquad.remainingPurse)}</strong> ·
                Spent: <strong className="text-white">{formatINR(activeSquad.totalSpent)}</strong> · Squad:{' '}
                <strong className="text-white">{activeSquad.squadSize}</strong> · Overseas:{' '}
                <strong className="text-purple-300">
                  {activeSquad.overseasCount}/{data?.auction?.config?.maxOverseas}
                </strong>
              </p>
            </div>
          </div>

          {/* Game Rating Shield + Links */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 rounded-lg border border-amber-400/40 bg-black/50 px-4 py-2">
              <div className="text-right">
                <p className="text-[9px] font-bold uppercase tracking-widest text-amber-400">Sim Squad Rating</p>
                <p className="font-display text-2xl font-extrabold text-white tabular-nums">
                  {evaluation.totalScore ?? activeSquad.averageRating}{' '}
                  <span className="text-xs text-slate-400">/ 100</span>
                </p>
              </div>
            </div>

            <Link
              to={`/auctions/${auctionId}/room`}
              className="rounded-lg border border-white/15 bg-white/5 px-3.5 py-2.5 font-display text-xs font-bold uppercase text-slate-200 hover:border-amber-400"
            >
              Auction Room
            </Link>
            <Link
              to={`/auctions/${auctionId}/results`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2.5 font-display text-xs font-extrabold uppercase text-slate-950"
            >
              <Trophy className="h-3.5 w-3.5" /> Results
            </Link>
            <Link
              to={`/auctions/${auctionId}/standings`}
              className="rounded-lg border border-white/15 bg-white/5 px-3.5 py-2.5 font-display text-xs font-bold uppercase text-slate-200 hover:border-blue-400"
            >
              Standings
            </Link>
          </div>
        </div>

        {/* Role Balance Strip */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center text-xs sm:grid-cols-6">
          {[
            { label: 'Batters', val: activeSquad.roleDistribution?.BATTER || 0 },
            { label: 'Keepers', val: activeSquad.roleDistribution?.WICKETKEEPER || 0 },
            { label: 'All-Rounders', val: activeSquad.roleDistribution?.ALL_ROUNDER || 0 },
            { label: 'Fast Bowlers', val: activeSquad.roleDistribution?.FAST_BOWLER || 0 },
            { label: 'Spinners', val: activeSquad.roleDistribution?.SPIN_BOWLER || 0 },
            { label: 'Avg OVR', val: activeSquad.averageRating },
          ].map((item) => (
            <div key={item.label} className="rounded bg-black/40 py-1.5">
              <span className="text-[10px] uppercase text-slate-400">{item.label}</span>
              <p className="font-display text-lg font-extrabold text-white tabular-nums">{item.val}</p>
            </div>
          ))}
        </div>

        {(validation.errors.length > 0 || validation.warnings.length > 0) && (
          <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
            {validation.errors.map((err) => (
              <p key={err} className="font-semibold text-rose-300">
                • Error: {err}
              </p>
            ))}
            {validation.warnings.map((warn) => (
              <p key={warn}>• {warn}</p>
            ))}
          </div>
        )}
      </div>

      {/* Main Split: Collectible Squad Cards + Pitch Formation & Substitutes */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 7 cols: Collectible Player Cards / Table */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-xl border border-white/10 bg-[#0A1020] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-extrabold uppercase text-white">
                Squad Cards ({filteredPlayers.length})
              </h2>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search squad..."
                    aria-label="Filter squad players"
                    className="w-36 rounded-lg border border-white/15 bg-black/50 py-1.5 pl-8 pr-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSortBy((s) => (s === 'RATING' ? 'PRICE' : s === 'PRICE' ? 'ROLE' : 'RATING'))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs font-bold text-slate-300"
                >
                  <ArrowUpDown className="h-3 w-3" /> {sortBy}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode((v) => (v === 'CARDS' ? 'TABLE' : 'CARDS'))}
                  aria-label="Toggle table or card view"
                  className="rounded-lg border border-white/15 bg-black/50 p-1.5 text-slate-300"
                >
                  {viewMode === 'CARDS' ? <Table2 className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {ROLE_TABS.map((tab) => (
                <button
                  key={tab.value || 'ALL'}
                  type="button"
                  onClick={() => setRoleFilter(tab.value)}
                  className={`rounded px-2.5 py-1 font-display text-xs font-bold uppercase tracking-wider ${
                    roleFilter === tab.value
                      ? 'bg-blue-600 text-white'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="mt-4">
              {filteredPlayers.length === 0 ? (
                <EmptyState
                  title="No players in this view"
                  message="No purchased players match the current filter."
                />
              ) : viewMode === 'CARDS' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {filteredPlayers.map((p) => {
                    const inXI = xiIdSet.has(String(p.playerId));
                    return (
                      <div
                        key={String(p.playerId)}
                        className={`relative flex flex-col justify-between rounded-xl border p-3.5 transition ${
                          inXI
                            ? 'border-emerald-400/60 bg-gradient-to-br from-[#0F2420] to-[#080E1C]'
                            : 'border-white/10 bg-gradient-to-br from-[#101830] to-[#070B16]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg border border-amber-400/40 bg-black/60">
                              <span className="font-display text-xl font-extrabold leading-none text-amber-300 tabular-nums">
                                {p.ratings?.overall}
                              </span>
                              <span className="text-[8px] font-bold uppercase text-slate-400">OVR</span>
                            </div>
                            <div>
                              <button
                                type="button"
                                onClick={() => setSelectedProfile(p)}
                                className="font-display text-base font-bold uppercase leading-tight text-white hover:text-amber-300 text-left"
                              >
                                {p.name}
                              </button>
                              <p className="text-[11px] text-slate-400">
                                {getCountryFlag(p.country)} {formatRoleLabel(p.role)} · {p.country}{' '}
                                {p.isOverseas && <Globe2 className="inline h-3 w-3 text-purple-300" />}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedProfile(p)}
                            aria-label={`Inspect ${p.name} profile`}
                            className="shrink-0 rounded-full transition hover:ring-2 hover:ring-amber-400"
                          >
                            <PlayerAvatar player={p} size="sm" />
                          </button>
                        </div>

                        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded bg-black/45 px-2 py-1.5 text-center text-[10px] tabular-nums">
                          <span>BAT <strong className="text-white">{p.ratings?.batting}</strong></span>
                          <span>BWL <strong className="text-white">{p.ratings?.bowling}</strong></span>
                          <span>FLD <strong className="text-white">{p.ratings?.fielding}</strong></span>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
                          <span className="font-display text-sm font-bold text-amber-300 tabular-nums">
                            {formatINR(p.purchasePrice)}
                          </span>
                          <button
                            type="button"
                            onClick={() => (inXI ? handleRemoveFromXI(String(p.playerId)) : handleAddToXI(p))}
                            className={`rounded px-2.5 py-1 font-display text-xs font-bold uppercase ${
                              inXI
                                ? 'bg-emerald-500/25 text-emerald-300 hover:bg-rose-500/25 hover:text-rose-200'
                                : 'bg-blue-600 text-white hover:bg-blue-500'
                            }`}
                          >
                            {inXI ? 'In XI' : '+ Add to XI'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 uppercase text-slate-400">
                      <tr>
                        <th className="py-2">Player</th>
                        <th className="py-2">Role</th>
                        <th className="py-2 text-center">OVR</th>
                        <th className="py-2 text-right">Price</th>
                        <th className="py-2 text-right">XI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {filteredPlayers.map((p) => {
                        const inXI = xiIdSet.has(String(p.playerId));
                        return (
                          <tr key={String(p.playerId)}>
                            <td className="py-2 font-semibold text-white">
                              {p.name} <span className="text-slate-400">({p.country})</span>
                            </td>
                            <td className="py-2 text-slate-300">{formatRoleLabel(p.role)}</td>
                            <td className="py-2 text-center font-display font-bold text-amber-300 tabular-nums">
                              {p.ratings?.overall}
                            </td>
                            <td className="py-2 text-right font-bold text-white tabular-nums">
                              {formatINR(p.purchasePrice)}
                            </td>
                            <td className="py-2 text-right">
                              <button
                                type="button"
                                onClick={() => (inXI ? handleRemoveFromXI(String(p.playerId)) : handleAddToXI(p))}
                                className={`rounded px-2 py-0.5 font-bold ${
                                  inXI ? 'bg-emerald-500/20 text-emerald-300' : 'bg-blue-600 text-white'
                                }`}
                              >
                                {inXI ? 'In XI' : '+ XI'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 5 cols: Cricket Ground Pitch Formation + Substitutes */}
        <div className="space-y-4 lg:col-span-5">
          <PitchFormation players={xiPlayers} editable onRemove={handleRemoveFromXI} />

          <div className="rounded-xl border border-white/10 bg-[#0A1020] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">
                XI Overseas: <strong className="text-white tabular-nums">{xiOverseasCount} / {maxXiOverseas}</strong>
              </span>
              <span className="text-slate-300">
                Lineup: <strong className="text-white tabular-nums">{xiDraftIds.length} / 11</strong>
              </span>
            </div>

            {xiFeedback && (
              <p
                role="status"
                className={`rounded px-3 py-2 text-xs font-semibold ${
                  xiFeedback.type === 'success'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                {xiFeedback.message}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleAutoPickXI}
                disabled={(activeSquad.players || []).length < 11}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-black/40 py-2.5 font-display text-xs font-bold uppercase text-slate-200 hover:border-amber-400 disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-400" /> Auto-Pick XI
              </button>
              <button
                type="button"
                onClick={handleSaveXI}
                disabled={savingXi || xiDraftIds.length !== 11}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2.5 font-display text-xs font-extrabold uppercase text-white hover:bg-blue-500 disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" /> {savingXi ? 'Saving...' : 'Save Playing XI'}
              </button>
            </div>
          </div>

          {/* Substitutes / Bench Side Panel */}
          <div className="rounded-xl border border-white/10 bg-[#0A1020] p-4">
            <h3 className="font-display text-sm font-bold uppercase tracking-widest text-slate-400">
              Substitutes ({benchPlayers.length})
            </h3>
            {benchPlayers.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">All squad players are in your XI.</p>
            ) : (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {benchPlayers.map((p) => (
                  <button
                    key={String(p.playerId)}
                    type="button"
                    onClick={() => handleAddToXI(p)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/45 px-2.5 py-1.5 text-xs text-slate-200 hover:border-blue-400"
                  >
                    <Plus className="h-3 w-3 text-blue-400" />
                    <span className="font-semibold">{p.name}</span>
                    <span className="font-bold text-amber-300 tabular-nums">{p.ratings?.overall}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      {selectedProfile && (
        <PlayerProfileModal player={selectedProfile} onClose={() => setSelectedProfile(null)} />
      )}
      </div>
    </div>
  );
}
