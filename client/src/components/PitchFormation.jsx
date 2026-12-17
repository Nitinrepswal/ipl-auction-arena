import { Globe2, X } from 'lucide-react';
import { formatRoleLabel } from '../utils/currency.js';
import { PlayerAvatar } from './PlayerAvatar.jsx';

function shortName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}

export function PitchFormation({ players = [], editable = false, onRemove }) {
  const keepers = players.filter((p) => p.role === 'WICKETKEEPER');
  const batters = players.filter((p) => p.role === 'BATTER');
  const allRounders = players.filter((p) => p.role === 'ALL_ROUNDER');
  const bowlers = players.filter((p) => p.role === 'FAST_BOWLER' || p.role === 'SPIN_BOWLER');

  const rows = [
    { label: 'Top & Batting Unit', items: batters },
    { label: 'Wicketkeeper & Middle', items: keepers },
    { label: 'All-Rounders', items: allRounders },
    { label: 'Bowling Attack', items: bowlers },
  ].filter((r) => r.items.length > 0);

  return (
    <div className="relative overflow-hidden rounded-3xl border-2 border-emerald-500/35 bg-gradient-to-b from-[#0C3B24] via-[#115031] to-[#0A301D] p-5 shadow-inner">
      {/* 30-yard oval & central pitch strip */}
      <div className="pointer-events-none absolute inset-4 rounded-[50%] border border-dashed border-emerald-300/25" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-36 w-14 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-amber-200/30 bg-[#B69362]/25" />

      <div className="relative z-10 flex items-center justify-between text-[11px] font-bold uppercase tracking-widest text-emerald-200/90">
        <span>Playing XI Formation</span>
        <span className="tabular-nums">{players.length} / 11 Selected</span>
      </div>

      {players.length === 0 ? (
        <div className="relative z-10 flex h-64 flex-col items-center justify-center text-center">
          <p className="font-display text-base font-bold text-white">No Playing XI Selected</p>
          <p className="mt-1 max-w-xs text-xs text-emerald-100/80">
            Pick 11 players from your squad below (max 4 overseas) to position them on the field.
          </p>
        </div>
      ) : (
        <div className="relative z-10 mt-4 space-y-4">
          {rows.map((row) => (
            <div key={row.label} className="space-y-1.5">
              <p className="text-center text-[10px] font-semibold uppercase tracking-wider text-emerald-200/75">
                {row.label}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {row.items.map((player) => (
                  <div
                    key={String(player.playerId)}
                    className="group relative flex min-w-[96px] flex-col items-center rounded-xl border border-white/20 bg-slate-950/75 px-2.5 py-2 text-center shadow-lg backdrop-blur-sm"
                  >
                    {editable && onRemove && (
                      <button
                        type="button"
                        onClick={() => onRemove(String(player.playerId))}
                        aria-label={`Remove ${player.name} from Playing XI`}
                        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white opacity-90 shadow hover:bg-rose-500"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}

                    <PlayerAvatar player={player} size="xs" />
                    <p className="mt-1 text-xs font-bold text-white leading-tight">{shortName(player.name)}</p>
                    <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-300">
                      <span>{formatRoleLabel(player.role).split(' ')[0]}</span>
                      <span>·</span>
                      <span className="font-bold text-amber-300 tabular-nums">{player.ratings?.overall}</span>
                      {player.isOverseas && <Globe2 className="h-2.5 w-2.5 text-purple-300" />}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
