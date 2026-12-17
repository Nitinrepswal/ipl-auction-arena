import { Gavel, History, LayoutDashboard, Menu, Shield, Users, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuctionSetup } from '../context/AuctionSetupContext.jsx';
import { FranchiseBadge } from './FranchiseBadge.jsx';

export function Navbar({ apiOnline }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { selectedFranchise } = useAuctionSetup();

  const navLinks = [
    { to: '/', label: 'Arena', icon: Gavel },
    { to: '/dashboard', label: 'Career Hub', icon: LayoutDashboard },
    { to: '/franchises', label: 'Teams', icon: Shield },
    { to: '/players', label: 'Players', icon: Users },
    { to: '/history', label: 'Archive', icon: History },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050811]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 shadow-md">
            <Gavel className="h-4.5 w-4.5 text-slate-950" />
          </div>
          <div className="leading-none">
            <span className="font-display text-xl font-extrabold uppercase tracking-wider text-white">
              IPL AUCTION <span className="text-amber-400">ARENA</span>
            </span>
            <p className="text-[9px] font-semibold uppercase tracking-[0.26em] text-slate-400">
              Official Sim Broadcast
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Game navigation">
          {navLinks.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `px-3.5 py-1.5 font-display text-sm font-bold uppercase tracking-wider transition ${
                  isActive
                    ? 'border-b-2 border-amber-400 text-amber-300'
                    : 'text-slate-300 hover:text-white'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <div
            className="flex items-center gap-1.5 rounded bg-white/5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-300"
            title="Server Engine Status"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                apiOnline === true
                  ? 'bg-emerald-400'
                  : apiOnline === false
                    ? 'bg-rose-400'
                    : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span>{apiOnline === true ? 'Live' : apiOnline === false ? 'Offline' : 'Sync'}</span>
          </div>

          {selectedFranchise ? (
            <Link
              to="/configure"
              className="flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white hover:border-amber-400/60"
            >
              <FranchiseBadge franchise={selectedFranchise} size="xs" />
              <span className="text-amber-400">· Play</span>
            </Link>
          ) : (
            <Link
              to="/franchises"
              className="rounded-md bg-amber-400 px-3.5 py-1.5 font-display text-sm font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-300"
            >
              Play Now
            </Link>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-md border border-white/15 bg-white/5 p-2 text-slate-200 md:hidden"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#070B16] px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {navLinks.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-md px-3 py-2 font-display text-sm font-bold uppercase tracking-wider ${
                    isActive ? 'bg-amber-400/15 text-amber-300' : 'text-slate-300 hover:bg-white/5'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
