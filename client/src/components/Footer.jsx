import { Gavel, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-slate-800/80 bg-arena-bg/90 py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-white font-display font-bold">
              <Gavel className="h-4 w-4 text-blue-400" />
              <span>IPL AUCTION ARENA</span>
            </div>
            <p className="max-w-xl text-xs leading-relaxed text-slate-400">
              Independent IPL cricket auction simulation. Franchise identities use official names and team colors;
              proprietary trademarked logos are omitted without synthetic substitutes. Statistics follow Cricsheet ODbL records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-sm text-slate-400">
            <Link to="/dashboard" className="hover:text-white transition">
              Dashboard
            </Link>
            <Link to="/franchises" className="hover:text-white transition">
              Franchises
            </Link>
            <Link to="/players" className="hover:text-white transition">
              Player Pool
            </Link>
            <Link to="/history" className="hover:text-white transition">
              History
            </Link>
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              Authoritative Engine
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
