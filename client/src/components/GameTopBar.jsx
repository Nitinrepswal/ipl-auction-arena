import { ArrowLeft, Gavel, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { getMutedPreference, playBidSound, setMutedPreference } from '../utils/soundEffects.js';

const CONSOLE_TABS = [
  { to: '/', label: 'Main Menu', end: true },
  { to: '/franchises', label: 'Franchises' },
  { to: '/dashboard', label: 'Career Locker' },
  { to: '/history', label: 'Archive' },
  { to: '/players', label: 'Scouting' },
];

export function GameTopBar({
  title,
  backTo = '/',
  backLabel = 'Main Menu',
  auctionId = null,
  rightSlot = null,
}) {
  const [muted, setMuted] = useState(() => getMutedPreference());

  const handleToggleAudio = () => {
    const next = !muted;
    setMuted(next);
    setMutedPreference(next);
    if (!next) playBidSound(true);
  };

  return (
    <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#050812]/90 px-4 py-2.5 backdrop-blur-xl sm:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to={backTo}
          onClick={() => !muted && playBidSound(true)}
          className="inline-flex items-center gap-1.5 border border-white/15 bg-black/65 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-slate-200 transition hover:border-amber-400/50 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {backLabel}
        </Link>

        <div className="flex items-center gap-2 border-l border-white/15 pl-3">
          <Gavel className="h-4 w-4 text-amber-400" />
          <span className="font-display text-xs font-black uppercase italic tracking-[0.18em] text-amber-300">
            {title}
          </span>
        </div>
      </div>

      {/* Console Game Tab Strip */}
      <nav aria-label="Game console navigation" className="hidden items-center gap-1 lg:flex">
        {CONSOLE_TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            onClick={() => !muted && playBidSound(true)}
            className={({ isActive }) =>
              `px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] transition ${
                isActive
                  ? 'border-b-2 border-amber-400 bg-amber-400/10 text-amber-300'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <div className="flex flex-wrap items-center gap-2">
        {rightSlot}
        {auctionId && (
          <Link
            to={`/auctions/${auctionId}/room`}
            onClick={() => !muted && playBidSound(true)}
            className="bg-gradient-to-r from-amber-400 to-yellow-300 px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wider text-slate-950 shadow-md transition hover:brightness-105"
            style={{ clipPath: 'polygon(0 0, 100% 0, 94% 100%, 0% 100%)' }}
          >
            Enter Live Arena
          </Link>
        )}
        <button
          type="button"
          onClick={handleToggleAudio}
          aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
          className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${
            muted
              ? 'border-white/10 bg-black/50 text-slate-400 hover:text-white'
              : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
          }`}
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </header>
  );
}
