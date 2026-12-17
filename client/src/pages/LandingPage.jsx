import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Database,
  Gavel,
  History,
  Play,
  Radio,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../api/client.js';
import { FranchiseBadge } from '../components/FranchiseBadge.jsx';
import { FRANCHISE_ASSET_REGISTRY } from '../config/franchiseRegistry.js';
import { useAuctionSetup } from '../context/AuctionSetupContext.jsx';
import { assetUrl } from '../utils/assetUrl.js';
import {
  getAmbiencePreference,
  getMutedPreference,
  getVolumePreference,
  playBidSound,
  setAmbiencePreference,
  setMutedPreference,
  startHallAmbience,
  stopHallAmbience,
} from '../utils/soundEffects.js';

const FALLBACK_FRANCHISES = Object.values(FRANCHISE_ASSET_REGISTRY);

export function LandingPage() {
  const navigate = useNavigate();
  const { setPreferredFormat, selectFranchise } = useAuctionSetup();
  const [franchises, setFranchises] = useState(FALLBACK_FRANCHISES);
  const [resumableAuction, setResumableAuction] = useState(null);
  const [hoveredTeam, setHoveredTeam] = useState(null);
  const [muted, setMuted] = useState(() => getMutedPreference());
  const [ambienceOn, setAmbienceOn] = useState(() => getAmbiencePreference());

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.getFranchises(), api.getAuctions()]).then(([fRes, aRes]) => {
      if (!active) return;
      if (fRes.status === 'fulfilled' && Array.isArray(fRes.value?.data) && fRes.value.data.length > 0) {
        setFranchises(fRes.value.data);
      }
      if (aRes.status === 'fulfilled' && Array.isArray(aRes.value?.data)) {
        const live = aRes.value.data.find((a) =>
          ['IN_PROGRESS', 'PAUSED', 'PLAYER_SOLD', 'PLAYER_UNSOLD', 'READY'].includes(a.status)
        );
        if (live) setResumableAuction(live);
      }
    });
    return () => {
      active = false;
      stopHallAmbience();
    };
  }, []);

  const toggleSound = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    setMutedPreference(nextMuted);
    if (nextMuted) {
      stopHallAmbience();
    } else {
      playBidSound(true);
      if (ambienceOn) {
        startHallAmbience(getVolumePreference());
      }
    }
  };

  const toggleAmbience = () => {
    const next = !ambienceOn;
    setAmbienceOn(next);
    setAmbiencePreference(next);
    if (next && !muted) {
      startHallAmbience(getVolumePreference());
    } else {
      stopHallAmbience();
    }
  };

  const handleModeStart = (format) => {
    setPreferredFormat(format);
    if (!muted) playBidSound(true);
    navigate('/franchises');
  };

  const handleQuickTeamSelect = (team) => {
    selectFranchise(team);
    if (!muted) playBidSound(true);
    navigate('/franchises');
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-x-hidden bg-[#04060d] text-slate-100 lg:h-screen lg:overflow-hidden">
      {/* Animated Night Stadium Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <img
          src={assetUrl('/stadium/wankhede-night.jpg')}
          alt="Illuminated floodlit cricket stadium at night"
          className="h-full w-full object-cover object-center opacity-50 animate-stadium-pan"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 80% 55% at 32% 28%, rgba(245,158,11,0.14), transparent 65%), radial-gradient(ellipse 70% 60% at 85% 20%, rgba(56,189,248,0.16), transparent 60%), linear-gradient(180deg, rgba(4,6,13,0.72) 0%, rgba(4,6,13,0.42) 45%, rgba(4,6,13,0.96) 100%)',
          }}
        />
        <div className="animate-spotlight-pulse absolute -top-24 left-1/4 h-[460px] w-[420px] -translate-x-1/2 rounded-full bg-amber-300/10 blur-[120px]" />
        <div className="animate-spotlight-pulse absolute -top-24 right-1/4 h-[460px] w-[420px] translate-x-1/2 rounded-full bg-sky-400/10 blur-[120px]" />
        <div
          className="absolute inset-x-0 bottom-0 h-48"
          style={{
            background: 'linear-gradient(180deg, transparent 0%, #04060d 92%)',
          }}
        />
      </div>

      {/* Slim Game Top HUD Strip (No Website Navbar) */}
      <header className="relative z-20 flex items-center justify-between px-5 pt-4 sm:px-8 sm:pt-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-lg shadow-amber-500/25">
            <Gavel className="h-4.5 w-4.5" />
          </div>
          <div className="leading-none">
            <p className="text-[10px] font-bold uppercase tracking-[0.26em] text-amber-300/90">
              TATA IPL 2027 • 3D Broadcast Edition
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-slate-400">
              296 Auction Lots • 10 Franchise Desks • Open &amp; Play
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleAmbience}
            className={`hidden items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition sm:inline-flex ${
              ambienceOn && !muted
                ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                : 'border-white/10 bg-black/40 text-slate-400 hover:text-white'
            }`}
            aria-label="Toggle stadium ambience"
          >
            <Radio className="h-3.5 w-3.5" />
            Ambience {ambienceOn && !muted ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={toggleSound}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition ${
              muted
                ? 'border-white/10 bg-black/50 text-slate-300 hover:border-white/25 hover:text-white'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
            }`}
            aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {muted ? 'Audio Muted' : 'Audio Live'}
          </button>
        </div>
      </header>

      {/* Center Stage: Title Lockup + Main Menu Game Rail */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-center gap-8 px-5 py-6 sm:px-8 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-2 border-l-2 border-amber-400 bg-black/50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300 backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5" />
            Live 3D Broadcast Auction Arena
          </div>

          <h1 className="mt-4 text-5xl font-black uppercase italic leading-[0.94] tracking-tight text-white drop-shadow-[0_10px_35px_rgba(0,0,0,0.9)] sm:text-6xl lg:text-7xl">
            IPL AUCTION{' '}
            <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-300 bg-clip-text text-transparent">
              ARENA
            </span>
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-200/90 sm:text-base">
            Take your seat at the franchise bidding desk inside a floodlit arena. Outbid nine rival
            owners in real time, defend your purse, and build a balanced championship Playing XI.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              to="/franchises"
              onClick={() => {
                if (!muted) playBidSound(true);
              }}
              className="group inline-flex items-center gap-3 bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-400 px-7 py-4 text-sm font-black uppercase tracking-[0.14em] text-slate-950 shadow-[0_16px_40px_rgba(245,158,11,0.35)] transition hover:brightness-105 active:translate-y-0.5"
              style={{ clipPath: 'polygon(0 0, 100% 0, 96% 100%, 0% 100%)' }}
            >
              <Play className="h-4 w-4 fill-slate-950" />
              Play Now / Enter Auction
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>

            {resumableAuction && (
              <Link
                to={`/auctions/${resumableAuction._id}/room`}
                className="inline-flex items-center gap-2.5 border border-emerald-400/45 bg-emerald-950/60 px-5 py-4 text-xs font-extrabold uppercase tracking-[0.14em] text-emerald-200 backdrop-blur-md transition hover:border-emerald-300 hover:bg-emerald-900/60"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Resume {resumableAuction.userFranchise?.code || 'Active'} Room
              </Link>
            )}
          </div>

          <div className="mt-6 min-h-[24px] text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
            {hoveredTeam ? (
              <span style={{ color: hoveredTeam.primaryColor }}>
                Select {hoveredTeam.name || hoveredTeam.officialName} ({hoveredTeam.code}) • Starting table ready
              </span>
            ) : (
              <span>Select a mode on the right or pick a franchise below to enter</span>
            )}
          </div>
        </div>

        {/* Right Vertical Video-Game Main Menu Rail */}
        <nav aria-label="Game modes" className="flex flex-col gap-2.5 lg:col-span-5">
          <button
            type="button"
            onClick={() => handleModeStart('MINI')}
            className="group relative flex items-center justify-between border-l-4 border-sky-400 bg-slate-950/80 px-5 py-4 text-left backdrop-blur-md transition hover:translate-x-1 hover:bg-slate-900/95"
          >
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">
                Season Simulation Mode
              </p>
              <p className="mt-0.5 text-base font-black uppercase tracking-wide text-white">
                2027 Official Mini Auction
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                296 official lots • Retained rosters locked • Real remaining purses
              </p>
            </div>
            <Trophy className="h-5 w-5 shrink-0 text-sky-300 transition-transform group-hover:scale-110" />
          </button>

          <button
            type="button"
            onClick={() => handleModeStart('MEGA')}
            className="group relative flex items-center justify-between border-l-4 border-amber-400 bg-slate-950/80 px-5 py-4 text-left backdrop-blur-md transition hover:translate-x-1 hover:bg-slate-900/95"
          >
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
                Full Rebuild Mode
              </p>
              <p className="mt-0.5 text-base font-black uppercase tracking-wide text-white">
                Custom Fantasy Mega Auction
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                ₹120 Cr purse • 488-player pool • Retentions &amp; RTM active
              </p>
            </div>
            <Gavel className="h-5 w-5 shrink-0 text-amber-300 transition-transform group-hover:scale-110" />
          </button>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <Link
              to="/players"
              className="flex items-center gap-2.5 border-l-2 border-slate-600 bg-black/55 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-200 backdrop-blur-sm transition hover:border-amber-400 hover:bg-slate-900/85 hover:text-white"
            >
              <Database className="h-4 w-4 text-amber-300" />
              Scout Pool
            </Link>
            <Link
              to="/history"
              className="flex items-center gap-2.5 border-l-2 border-slate-600 bg-black/55 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-200 backdrop-blur-sm transition hover:border-sky-400 hover:bg-slate-900/85 hover:text-white"
            >
              <History className="h-4 w-4 text-sky-300" />
              Past Auctions
            </Link>
          </div>

          <Link
            to="/dashboard"
            className="flex items-center justify-between border-l-2 border-white/15 bg-black/45 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 transition hover:border-white/40 hover:text-slate-200"
          >
            <span className="flex items-center gap-2">
              <Shield className="h-3.5 w-3.5 text-slate-400" />
              Career Locker &amp; Saved Sessions
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </nav>
      </main>

      {/* Bottom 10-Franchise Emblem Strip */}
      <footer className="relative z-10 border-t border-white/10 bg-black/75 px-4 py-3 backdrop-blur-md sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2 sm:justify-between">
          <span className="hidden text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400 xl:inline">
            10 Participating Franchises
          </span>
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
            {franchises.map((team) => {
              const code = team.code || team.shortName;
              return (
                <button
                  key={code}
                  type="button"
                  aria-label={code}
                  onClick={() => handleQuickTeamSelect(team)}
                  onMouseEnter={() => setHoveredTeam(team)}
                  onMouseLeave={() => setHoveredTeam(null)}
                  className="group flex items-center gap-1.5 border border-white/10 bg-slate-950/80 px-2 py-1 text-[11px] font-black tracking-wider text-slate-200 transition hover:-translate-y-0.5 hover:border-white/30 hover:text-white"
                  style={{
                    borderBottomWidth: '2px',
                    borderBottomColor: team.primaryColor,
                  }}
                >
                  <FranchiseBadge franchise={team} code={code} size="xs" />
                </button>
              );
            })}
          </div>
        </div>
      </footer>
    </div>
  );
}
