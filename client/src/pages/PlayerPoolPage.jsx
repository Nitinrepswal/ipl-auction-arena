import { BarChart3, ChevronLeft, ChevronRight, Globe2, Search, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { FranchiseBadge } from '../components/FranchiseBadge.jsx';
import { GameBackdrop } from '../components/GameBackdrop.jsx';
import { GameTopBar } from '../components/GameTopBar.jsx';
import { formatVerifiedStatsSummary, getCountryFlag, PlayerAvatar } from '../components/PlayerAvatar.jsx';
import { PlayerProfileModal } from '../components/PlayerProfileModal.jsx';
import { PoolPreviewPanel } from '../components/PoolPreviewPanel.jsx';
import { CardGridSkeleton, EmptyState, ErrorState } from '../components/StateBlocks.jsx';
import { formatINR, formatRoleLabel } from '../utils/currency.js';

const SEASON_TABS = [
  { value: 'IPL_2027_OFFICIAL', label: 'TATA IPL 2027 Auction List' },
  { value: 'CUSTOM_MEGA', label: 'Custom Fantasy All-Era Pool' },
  { value: 'IPL_2027_RETAINED', label: '2027 Retained Players' },
];

const ROLE_FILTERS = [
  { value: '', label: 'All Roles' },
  { value: 'BATTER', label: 'Batters' },
  { value: 'WICKETKEEPER', label: 'Wicketkeepers' },
  { value: 'ALL_ROUNDER', label: 'All-Rounders' },
  { value: 'FAST_BOWLER', label: 'Fast Bowlers' },
  { value: 'SPIN_BOWLER', label: 'Spin Bowlers' },
];

const RESERVE_TIERS = [
  { value: '', label: 'All Reserve Prices' },
  { value: '200', label: '₹2 Cr' },
  { value: '150', label: '₹1.5 Cr' },
  { value: '125', label: '₹1.25 Cr' },
  { value: '100', label: '₹1 Cr' },
  { value: '75', label: '₹75 L' },
  { value: '50', label: '₹50 L' },
  { value: '40', label: '₹40 L' },
  { value: '30', label: '₹30 L' },
];

export function PlayerPoolPage() {
  const [seasonFilter, setSeasonFilter] = useState('IPL_2027_OFFICIAL');
  const [players, setPlayers] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [role, setRole] = useState('');
  const [overseasFilter, setOverseasFilter] = useState('ALL');
  const [classification, setClassification] = useState('');
  const [basePriceLakhs, setBasePriceLakhs] = useState('');
  const [auctionSet, setAuctionSet] = useState('');
  const [sortBy, setSortBy] = useState('setOrder');
  const [search, setSearch] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [setsOptions, setSetsOptions] = useState([]);
  const [selectedProfile, setSelectedProfile] = useState(null);

  useEffect(() => {
    api
      .getPoolSummary(seasonFilter === 'IPL_2027_RETAINED' ? 'IPL_2027_OFFICIAL' : seasonFilter)
      .then((res) => setSetsOptions(res.data?.sets || []))
      .catch(() => setSetsOptions([]));
  }, [seasonFilter]);

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = { page, limit: 24, season: seasonFilter, sortBy };
      if (role) params.role = role;
      if (overseasFilter === 'INDIAN') params.isOverseas = 'false';
      if (overseasFilter === 'OVERSEAS') params.isOverseas = 'true';
      if (classification) params.classification = classification;
      if (basePriceLakhs) params.basePriceLakhs = basePriceLakhs;
      if (auctionSet) params.auctionSet = auctionSet;
      if (search.trim()) params.search = search.trim();

      const res = await api.getPlayers(params);
      setPlayers(res.data || []);
      setTotal(res.meta?.total ?? (res.data?.length || 0));
      setTotalPages(Math.max(1, res.meta?.totalPages || 1));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [seasonFilter, page, sortBy, role, overseasFilter, classification, basePriceLakhs, auctionSet, search]);

  useEffect(() => {
    const timer = setTimeout(loadPlayers, 180);
    return () => clearTimeout(timer);
  }, [loadPlayers]);

  const resetAllFilters = () => {
    setRole('');
    setOverseasFilter('ALL');
    setClassification('');
    setBasePriceLakhs('');
    setAuctionSet('');
    setSearch('');
    setPage(1);
  };

  return (
    <div className="relative min-h-screen bg-[#04060d] text-slate-100">
      <GameBackdrop />
      <GameTopBar title="Player Scouting Hub" backTo="/" backLabel="Main Menu" />
      <div className="relative z-10 mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-white/15 pb-5 md:flex-row md:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-400">
            Verified Repository · {total} Cricketers Matching
          </p>
          <h1 className="mt-1 font-display text-4xl font-extrabold uppercase tracking-tight text-white">
            IPL Player Database
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-slate-400 sm:text-sm">
            Populated from the official TATA IPL 2027 Auction List (15 Dec updated release) &amp; Retained List,
            enriched with Cricsheet IPL career statistics (ODbL).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className={`inline-flex items-center gap-1.5 border px-3.5 py-2.5 font-display text-xs font-extrabold uppercase tracking-wider transition ${
              showPreview
                ? 'border-amber-400 bg-amber-400 text-slate-950'
                : 'border-amber-400/40 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            {showPreview ? 'Hide Pool Preview' : 'Auction Pool Preview'}
          </button>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, country, team..."
              aria-label="Search players by name or country"
              className="w-full border border-white/15 bg-[#070D1D] py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Season Pool Mode Selector */}
      <div className="mt-5 flex flex-wrap gap-2">
        {SEASON_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setSeasonFilter(tab.value);
              setAuctionSet('');
              setPage(1);
            }}
            className={`border px-4 py-2 font-display text-xs font-extrabold uppercase tracking-wider transition ${
              seasonFilter === tab.value
                ? 'border-amber-400 bg-amber-400 text-slate-950'
                : 'border-white/15 bg-[#070D1D] text-slate-300 hover:border-white/30'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Collapsible Pre-Auction Pool Breakdown Preview */}
      {showPreview && (
        <div className="mt-5">
          <PoolPreviewPanel
            seasonCode={seasonFilter === 'IPL_2027_RETAINED' ? 'IPL_2027_OFFICIAL' : seasonFilter}
            activeSet={auctionSet}
            onSelectSet={(setCode) => {
              setAuctionSet(setCode);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Comprehensive Part E Filters */}
      <div className="mt-5 space-y-3 border border-white/10 bg-[#070D1D]/90 p-4">
        <div className="flex flex-wrap gap-1.5">
          {ROLE_FILTERS.map((item) => (
            <button
              key={item.value || 'ALL'}
              type="button"
              onClick={() => {
                setRole(item.value);
                setPage(1);
              }}
              className={`border px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition ${
                role === item.value
                  ? 'border-blue-400 bg-blue-600 text-white'
                  : 'border-white/10 bg-black/45 text-slate-300 hover:border-white/30'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {/* Indian / Overseas */}
          <select
            aria-label="Filter by Indian or Overseas"
            value={overseasFilter}
            onChange={(e) => {
              setOverseasFilter(e.target.value);
              setPage(1);
            }}
            className="border border-white/15 bg-black/60 px-3 py-2 text-xs font-semibold text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="ALL">All Origins (Indian &amp; OS)</option>
            <option value="INDIAN">Indian Only</option>
            <option value="OVERSEAS">Overseas Only</option>
          </select>

          {/* Capped / Uncapped / Associate */}
          <select
            aria-label="Filter by Capped or Uncapped classification"
            value={classification}
            onChange={(e) => {
              setClassification(e.target.value);
              setPage(1);
            }}
            className="border border-white/15 bg-black/60 px-3 py-2 text-xs font-semibold text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="">All Classifications</option>
            <option value="Capped">Capped</option>
            <option value="Uncapped">Uncapped</option>
            <option value="Associate">Associate Nation</option>
          </select>

          {/* Base Price Category */}
          <select
            aria-label="Filter by Base Price category"
            value={basePriceLakhs}
            onChange={(e) => {
              setBasePriceLakhs(e.target.value);
              setPage(1);
            }}
            className="border border-white/15 bg-black/60 px-3 py-2 text-xs font-semibold text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            {RESERVE_TIERS.map((tier) => (
              <option key={tier.value || 'ALL'} value={tier.value}>
                {tier.label}
              </option>
            ))}
          </select>

          {/* Auction Set */}
          <select
            aria-label="Filter by Auction Set"
            value={auctionSet}
            onChange={(e) => {
              setAuctionSet(e.target.value);
              setPage(1);
            }}
            className="border border-white/15 bg-black/60 px-3 py-2 text-xs font-semibold text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="">All Auction Sets</option>
            {setsOptions.map((s) => (
              <option key={s.setCode} value={s.setCode}>
                Set {s.setNo}: {s.setCode} ({s.count})
              </option>
            ))}
          </select>

          {/* Sort */}
          <select
            aria-label="Sort players"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className="border border-white/15 bg-black/60 px-3 py-2 text-xs font-semibold text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="setOrder">Sort: Official Set Order</option>
            <option value="rating">Sort: Sim Overall Rating</option>
            <option value="priceDesc">Sort: Reserve Price (High→Low)</option>
            <option value="priceAsc">Sort: Reserve Price (Low→High)</option>
            <option value="name">Sort: Name (A→Z)</option>
          </select>
        </div>
      </div>

      {/* Paginated Player Rows */}
      <div className="mt-6">
        {loading && <CardGridSkeleton count={6} />}

        {!loading && error && (
          <ErrorState title="Could not load player pool" message={error} onRetry={loadPlayers} />
        )}

        {!loading && !error && players.length === 0 && (
          <EmptyState
            title="No players match your filters"
            message="Try clearing the search query or switching role, reserve price, or set filters."
            action={
              <button
                type="button"
                onClick={resetAllFilters}
                className="bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
              >
                Reset Filters
              </button>
            }
          />
        )}

        {!loading && !error && players.length > 0 && (
          <div className="space-y-2.5">
            {players.map((player) => {
              const statsInfo = formatVerifiedStatsSummary(player);
              return (
                <div
                  key={player.slug}
                  onClick={() => setSelectedProfile(player)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && setSelectedProfile(player)}
                  className="flex cursor-pointer flex-col justify-between gap-4 border border-white/10 bg-[#070E1F]/95 px-5 py-3.5 text-left transition hover:border-amber-400/60 hover:bg-[#0B152E] sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-4">
                    <PlayerAvatar player={player} size="md" lazy />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg font-bold text-white">{player.name}</h2>
                        {player.auctionSetCode && (
                          <span className="border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            #{player.listSrNo || '—'} · {player.auctionSetCode}
                          </span>
                        )}
                        {seasonFilter === 'IPL_2027_RETAINED' && player.currentFranchiseCode ? (
                          <FranchiseBadge code={player.currentFranchiseCode} size="xs" />
                        ) : (
                          <span className="bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                            {player.classification || (player.isCapped ? 'Capped' : 'Uncapped')}
                          </span>
                        )}
                        {player.isOverseas && (
                          <span className="inline-flex items-center gap-1 bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                            <Globe2 className="h-3 w-3" /> OS
                          </span>
                        )}
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400"
                          title={player.sourceDocument || player.verification?.dataSource}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> {player.verification?.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {getCountryFlag(player.country)} {player.country}
                        {player.age ? ` · Age ${player.age}` : ''} · {formatRoleLabel(player.role)} ·{' '}
                        {player.battingStyle?.replace(/_/g, ' ')}
                        {player.previous2026Team ? ` · 2026: ${player.previous2026Team}` : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        IPL Stats: <span className="text-slate-200">{statsInfo.label}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-6 sm:justify-end">
                    <div className="text-left sm:text-center">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">Sim OVR</p>
                      <p className="font-display text-xl font-bold text-white tabular-nums">
                        {player.ratings.overall}
                      </p>
                    </div>

                    <div className="text-left sm:text-center">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">BAT / BWL / FLD</p>
                      <p className="font-display text-sm font-semibold text-slate-200 tabular-nums">
                        {player.ratings.batting} / {player.ratings.bowling} / {player.ratings.fielding}
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">Reserve Base</p>
                      <p className="font-display text-base font-bold text-amber-300 tabular-nums">
                        {formatINR(player.basePrice)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-slate-300">
              <span className="tabular-nums">
                Page <strong className="text-white">{page}</strong> of <strong className="text-white">{totalPages}</strong> ({total} players)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 border border-white/15 bg-[#070D1D] px-3 py-1.5 font-bold uppercase text-white hover:border-amber-400 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 border border-white/15 bg-[#070D1D] px-3 py-1.5 font-bold uppercase text-white hover:border-amber-400 disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {selectedProfile && (
        <PlayerProfileModal player={selectedProfile} onClose={() => setSelectedProfile(null)} />
      )}
      </div>
    </div>
  );
}
