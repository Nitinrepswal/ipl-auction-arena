import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gavel,
  MapPin,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { api } from '../api/client.js';
import { FranchiseBadge } from '../components/FranchiseBadge.jsx';
import { resolveFranchiseAsset } from '../config/franchiseRegistry.js';
import { useAuctionSetup } from '../context/AuctionSetupContext.jsx';
import { assetUrl } from '../utils/assetUrl.js';
import { formatINR, formatPersonalityLabel } from '../utils/currency.js';
import { getMutedPreference, playBidSound, setMutedPreference } from '../utils/soundEffects.js';

export function FranchiseSelectionPage() {
  const navigate = useNavigate();
  const { selectedFranchise, preferredFormat, selectFranchise, setPreferredFormat } =
    useAuctionSetup();

  const [franchises, setFranchises] = useState([]);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [muted, setMuted] = useState(() => getMutedPreference());

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getFranchises()
      .then((res) => {
        if (!active) return;
        const list = res.data || [];
        setFranchises(list);
        if (selectedFranchise && list.length > 0) {
          const idx = list.findIndex(
            (f) =>
              (f._id && selectedFranchise._id && f._id === selectedFranchise._id) ||
              (f.code && f.code === (selectedFranchise.code || selectedFranchise.shortName))
          );
          if (idx >= 0) setFocusedIndex(idx);
        }
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Unable to load franchises');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (franchises.length === 0) return undefined;
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFocusedIndex((prev) => (prev + 1) % franchises.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFocusedIndex((prev) => (prev - 1 + franchises.length) % franchises.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [franchises.length]);

  const focused = franchises[focusedIndex] || null;
  const focusedCode = focused ? focused.code || focused.shortName : '';
  const focusedAsset = focused ? resolveFranchiseAsset(focused, focusedCode) : null;

  const isLockedSelected = Boolean(
    focused &&
      selectedFranchise &&
      ((selectedFranchise._id && focused._id && selectedFranchise._id === focused._id) ||
        (selectedFranchise.code && selectedFranchise.code === focusedCode))
  );

  const toggleAudio = () => {
    const next = !muted;
    setMuted(next);
    setMutedPreference(next);
    if (!next) playBidSound(true);
  };

  const handleConfirmSelect = () => {
    if (!focused) return;
    selectFranchise(focused);
    if (!muted) playBidSound(true);
  };

  const handleContinue = () => {
    if (!focused) return;
    if (!isLockedSelected) {
      selectFranchise(focused);
    }
    if (!muted) playBidSound(true);
    navigate('/configure');
  };

  const primary = focusedAsset?.primaryColor || '#f59e0b';
  const secondary = focusedAsset?.secondaryColor || '#38bdf8';
  const titlesCount = focused?.championshipYears?.length ?? focused?.titlesWon ?? 0;
  const startingPurse = focused?.defaultMegaPurse || focused?.startingPurse || 1200000000;
  const personality = focused?.defaultAiPersonality || focused?.aiPersonality || 'BALANCED';

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-x-hidden bg-[#04060d] text-slate-100 lg:h-screen lg:overflow-hidden">
      {/* Dynamic Team-Colored Arena Spotlight Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <img
          src={assetUrl('/stadium/eden-gardens-night.jpg')}
          alt="Cricket stadium floodlight atmosphere"
          className="h-full w-full object-cover object-center opacity-25 animate-stadium-pan"
        />
        <div
          className="absolute inset-0 transition-all duration-500"
          style={{
            background: `radial-gradient(ellipse 68% 58% at 50% 40%, ${primary}2e, transparent 68%), radial-gradient(ellipse 50% 45% at 75% 25%, ${secondary}22, transparent 60%), linear-gradient(180deg, rgba(4,6,13,0.82) 0%, rgba(4,6,13,0.55) 45%, rgba(4,6,13,0.97) 100%)`,
          }}
        />
      </div>

      {/* Slim Top Game HUD Strip */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/55 px-5 py-3.5 backdrop-blur-md sm:px-8">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 border border-white/15 bg-black/50 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-200 transition hover:border-white/35 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Main Menu
          </Link>
          <span className="hidden text-xs font-black uppercase tracking-[0.22em] text-amber-300 sm:inline">
            Franchise Select
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="flex border border-white/15 bg-black/60 p-0.5 text-[11px] font-bold uppercase tracking-wider"
            role="group"
            aria-label="Auction Format Switcher"
          >
            <button
              type="button"
              onClick={() => setPreferredFormat('MINI')}
              className={`px-3 py-1 transition ${
                preferredFormat === 'MINI'
                  ? 'bg-sky-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              2027 Official Mini
            </button>
            <button
              type="button"
              onClick={() => setPreferredFormat('MEGA')}
              className={`px-3 py-1 transition ${
                preferredFormat === 'MEGA'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Custom Mega
            </button>
          </div>

          <button
            type="button"
            onClick={toggleAudio}
            aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
            className="inline-flex items-center gap-1.5 border border-white/15 bg-black/50 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300 transition hover:text-white"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* Main Spotlight Showcase */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-5 py-6 sm:px-8">
        {loading && (
          <div className="mx-auto flex max-w-md flex-col items-center gap-3 border border-white/10 bg-black/50 p-10 text-center">
            <Gavel className="h-8 w-8 animate-pulse text-amber-400" />
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-300">
              Loading Franchise Locker Rooms...
            </p>
          </div>
        )}

        {!loading && error && (
          <div className="mx-auto max-w-md border border-rose-500/40 bg-rose-950/50 p-6 text-center">
            <p className="text-sm font-bold text-rose-200">{error}</p>
            <p className="mt-1 text-xs text-slate-300">
              Ensure the auction server is running, then reload this screen.
            </p>
          </div>
        )}

        {!loading && !error && focused && (
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            {/* Left/Center Hero Crest & Identity */}
            <div className="flex flex-col items-start lg:col-span-7">
              <div className="flex items-center gap-3">
                <span
                  className="px-2.5 py-1 text-[11px] font-black uppercase tracking-[0.22em]"
                  style={{
                    backgroundColor: `${primary}28`,
                    color: focusedAsset?.displayColor || primary,
                    borderLeft: `3px solid ${primary}`,
                  }}
                >
                  {focusedCode} • War Room Ready
                </span>
                {isLockedSelected && (
                  <span className="inline-flex items-center gap-1.5 border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Team Selected
                  </span>
                )}
              </div>

              <div className="mt-5 flex items-center gap-5 sm:gap-7">
                <div
                  className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border-2 bg-slate-950/80 shadow-2xl sm:h-32 sm:w-32"
                  style={{
                    borderColor: primary,
                    boxShadow: `0 0 55px ${primary}40`,
                  }}
                >
                  <FranchiseBadge franchise={focused} code={focusedCode} size="lg" />
                </div>

                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-amber-300" />
                    {focused.city || focusedAsset?.city || 'India'} •{' '}
                    {focused.homeVenue || focused.homeStadium || focusedAsset?.homeVenue || 'Home Ground'}
                  </p>
                  <h1 className="mt-1 text-3xl font-black uppercase italic tracking-tight text-white sm:text-5xl">
                    {focused.name}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-300">
                    <span className="inline-flex items-center gap-1.5 text-amber-300">
                      <Trophy className="h-3.5 w-3.5" />
                      {titlesCount} IPL Titles
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-sky-300">
                      <Shield className="h-3.5 w-3.5" />
                      AI Style: {formatPersonalityLabel(personality)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Cycle & Confirm Controls */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setFocusedIndex((prev) => (prev - 1 + franchises.length) % franchises.length)
                  }
                  aria-label="Previous franchise"
                  className="border border-white/15 bg-black/50 p-3.5 text-slate-200 transition hover:border-white/40 hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handleConfirmSelect}
                  className={`inline-flex items-center gap-2 border px-5 py-3.5 text-xs font-black uppercase tracking-[0.16em] transition ${
                    isLockedSelected
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/25 bg-slate-900/90 text-white hover:border-amber-300'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {isLockedSelected ? 'Locked In' : 'Select Team'}
                </button>

                <button
                  type="button"
                  onClick={handleContinue}
                  className="inline-flex items-center gap-2.5 bg-gradient-to-r from-amber-400 to-yellow-300 px-7 py-3.5 text-xs font-black uppercase tracking-[0.16em] text-slate-950 shadow-[0_12px_35px_rgba(245,158,11,0.35)] transition hover:brightness-105"
                >
                  Continue to Setup
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setFocusedIndex((prev) => (prev + 1) % franchises.length)}
                  aria-label="Next franchise"
                  className="border border-white/15 bg-black/50 p-3.5 text-slate-200 transition hover:border-white/40 hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Right Locker Telemetry Strip */}
            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              <div className="border-l-2 border-amber-400 bg-black/60 p-4 backdrop-blur-md">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                  <Wallet className="h-3.5 w-3.5 text-amber-300" />
                  Starting / Base Purse
                </p>
                <p className="mt-1 text-2xl font-black tabular-nums text-amber-300">
                  {formatINR(startingPurse)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {preferredFormat === 'MINI'
                    ? 'Adjusted by 2027 retained contracts in arena'
                    : 'Full custom mega auction salary cap'}
                </p>
              </div>

              <div className="border-l-2 border-sky-400 bg-black/60 p-4 backdrop-blur-md">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                  Selected Game Mode
                </p>
                <p className="mt-1 text-lg font-black uppercase text-white">
                  {preferredFormat === 'MINI' ? '2027 Official Mini' : 'Custom Mega'}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {preferredFormat === 'MINI'
                    ? '296 official lots • Retained squads intact'
                    : 'Retention slabs + RTM card enabled'}
                </p>
              </div>

              <div className="col-span-2 border-l-2 border-white/25 bg-black/55 p-4 backdrop-blur-md space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
                  Verified Delegation Leadership
                </p>
                <div className="grid gap-1 text-xs text-slate-200">
                  <p>
                    <span className="text-slate-400">Owners:</span>{' '}
                    <strong className="text-white">{focusedAsset?.owners}</strong>
                  </p>
                  <p>
                    <span className="text-slate-400">Head Coach:</span>{' '}
                    <strong className="text-white">{focusedAsset?.headCoach}</strong>{' '}
                    <span className="text-slate-500">·</span>{' '}
                    <span className="text-slate-400">{focusedAsset?.managementLead}</span>
                  </p>
                </div>
                <p className="pt-1 text-[11px] leading-relaxed text-slate-400">
                  {focused.aiProfileSummary ||
                    `Taking command of ${focused.name} places you at the ${focusedCode} bidding table against nine rival franchises.`}
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom 10-Franchise Horizontal Selector Dock */}
      <footer className="relative z-20 border-t border-white/10 bg-black/80 px-4 py-3 backdrop-blur-md sm:px-8">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-1.5 sm:grid-cols-5 lg:grid-cols-10">
          {franchises.map((team, idx) => {
            const code = team.code || team.shortName;
            const asset = resolveFranchiseAsset(team, code);
            const isFocused = idx === focusedIndex;
            const isLocked =
              selectedFranchise &&
              ((selectedFranchise._id && team._id && selectedFranchise._id === team._id) ||
                (selectedFranchise.code && selectedFranchise.code === code));
            return (
              <button
                key={team._id || code}
                type="button"
                aria-label={`${team.name} (${code})`}
                onClick={() => {
                  setFocusedIndex(idx);
                  if (!muted) playBidSound(true);
                }}
                className={`group relative flex items-center gap-2 border px-2 py-2 text-left transition ${
                  isFocused
                    ? 'border-white/50 bg-slate-900 shadow-lg'
                    : 'border-white/10 bg-slate-950/75 opacity-80 hover:opacity-100 hover:border-white/25'
                }`}
                style={{
                  borderBottomWidth: '3px',
                  borderBottomColor: asset.primaryColor,
                }}
              >
                <FranchiseBadge franchise={team} code={code} size="xs" />
                <span className="truncate text-[10px] text-slate-400">
                  {team.championshipYears?.length ?? team.titlesWon ?? 0}T
                </span>
                {isLocked && (
                  <span
                    className="ml-auto h-2 w-2 shrink-0 rounded-full bg-emerald-400"
                    title="Locked Team"
                  />
                )}
              </button>
            );
          })}
        </div>
      </footer>
    </div>
  );
}
