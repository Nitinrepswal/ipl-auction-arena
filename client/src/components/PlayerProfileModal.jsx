import { Calendar, ExternalLink, ShieldCheck, X } from 'lucide-react';
import { formatINR, formatRoleLabel } from '../utils/currency.js';
import { FranchiseBadge } from './FranchiseBadge.jsx';
import { getCountryFlag, PlayerAvatar } from './PlayerAvatar.jsx';

function StatCell({ label, value }) {
  const isMissing = value === null || value === undefined || value === '' || value === 'Data unavailable';
  const display = isMissing ? 'Data unavailable' : value;
  return (
    <div className="rounded-lg border border-white/10 bg-black/40 px-3 py-2">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p
        className={
          isMissing
            ? 'mt-1 text-xs font-semibold text-slate-400'
            : 'mt-0.5 font-display text-lg font-extrabold text-white tabular-nums'
        }
      >
        {display}
      </p>
    </div>
  );
}

export function PlayerProfileModal({ player, basePriceOverride = null, onClose }) {
  if (!player) return null;

  const batCareer = player.stats?.batting?.overall || {};
  const batPrev = player.stats?.batting?.previousSeason || {};
  const bowlCareer = player.stats?.bowling?.overall || {};
  const bowlPrev = player.stats?.bowling?.previousSeason || {};
  const fielding = player.stats?.fielding || {};
  const previousFranchises = Array.isArray(player.previousFranchises) ? player.previousFranchises : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${player.name} profile`}
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-[#090F20] p-6 text-slate-100 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex flex-wrap items-center gap-4">
            <PlayerAvatar player={player} size="xl" className="border-2 border-amber-400/70" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-3xl font-extrabold uppercase text-white">{player.name}</h2>
                {player.currentFranchiseCode ? (
                  <FranchiseBadge code={player.currentFranchiseCode} size="xs" />
                ) : (
                  <span className="rounded bg-blue-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-300">
                    Auction Pool
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-300">
                {getCountryFlag(player.country)} {player.nationality || player.country} ·{' '}
                {formatRoleLabel(player.role)} ·{' '}
                {player.classification || (player.isCapped === false ? 'Uncapped' : 'Capped')}
                {player.stateAssociation ? ` · ${player.stateAssociation}` : ''}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Batting: <strong className="text-slate-200">{player.battingStyle?.replace(/_/g, ' ')}</strong> ·{' '}
                Bowling: <strong className="text-slate-200">{player.bowlingStyle?.replace(/_/g, ' ')}</strong>
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-amber-300" />
                  DOB: {player.dateOfBirth || 'Data unavailable'}
                  {player.age ? ` (Age ${player.age})` : ''}
                </span>
                <span>·</span>
                <span>IPL Debut: {player.iplDebutSeason || 'Data unavailable'}</span>
                {player.uniquePlayerId && (
                  <>
                    <span>·</span>
                    <span className="font-mono text-[11px] text-slate-300">{player.uniquePlayerId}</span>
                  </>
                )}
                {player.auctionSetCode && (
                  <>
                    <span>·</span>
                    <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      Set {player.auctionSetNo || '—'}: {player.auctionSetCode}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close player profile"
            className="rounded-lg border border-white/15 bg-white/5 p-2 text-slate-300 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Franchise History & Auction Status */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-black/40 p-3.5 sm:col-span-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Verified IPL Teams Represented
            </p>
            {previousFranchises.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {previousFranchises.map((team) => (
                  <span
                    key={team}
                    className="rounded border border-white/10 bg-[#101830] px-2.5 py-1 text-xs font-medium text-slate-200"
                  >
                    {team}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-400">Data unavailable</p>
            )}
          </div>
          <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              {player.contractStatus === 'RETAINED' ? '2025 Status' : 'Base Price'}
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
              {player.contractStatus === 'RETAINED' && player.currentFranchiseCode
                ? `Retained (${player.currentFranchiseCode})`
                : formatINR(basePriceOverride ?? player.basePrice ?? 0)}
            </p>
          </div>
        </div>

        {/* IPL Career Batting & Bowling */}
        <div className="space-y-3">
          <h3 className="font-display text-sm font-bold uppercase tracking-widest text-amber-300">
            IPL Career Statistics
          </h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <StatCell label="Matches" value={batCareer.matches} />
            <StatCell label="Runs" value={batCareer.runs} />
            <StatCell label="Bat Avg" value={batCareer.average} />
            <StatCell label="Strike Rate" value={batCareer.strikeRate} />
            <StatCell
              label="100s / 50s"
              value={
                batCareer.hundreds !== null && batCareer.fifties !== null
                  ? `${batCareer.hundreds} / ${batCareer.fifties}`
                  : 'Data unavailable'
              }
            />
            <StatCell label="Highest" value={batCareer.highestScore} />
            <StatCell label="Wickets" value={bowlCareer.wickets} />
            <StatCell label="Bowl Avg" value={bowlCareer.average} />
            <StatCell label="Economy" value={bowlCareer.economy} />
            <StatCell label="Best Bowl" value={bowlCareer.bestFigures} />
          </div>
        </div>

        {/* Previous Season Breakdown */}
        <div className="space-y-3">
          <h3 className="font-display text-sm font-bold uppercase tracking-widest text-blue-300">
            Latest Completed IPL Season
          </h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
            <StatCell label="Season Mat" value={batPrev.matches} />
            <StatCell label="Season Runs" value={batPrev.runs} />
            <StatCell label="Season SR" value={batPrev.strikeRate} />
            <StatCell label="Season Wkts" value={bowlPrev.wickets} />
            <StatCell label="Season Econ" value={bowlPrev.economy} />
            <StatCell
              label="Catches / St"
              value={
                fielding.catches !== null && fielding.catches !== undefined
                  ? `${fielding.catches} / ${fielding.stumpings || 0}`
                  : 'Data unavailable'
              }
            />
          </div>
        </div>

        {/* Official Caps & Reserve Provenance when available */}
        {player.internationalCaps && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <StatCell label="Test Caps" value={player.internationalCaps.test} />
            <StatCell label="ODI Caps" value={player.internationalCaps.odi} />
            <StatCell label="T20I Caps" value={player.internationalCaps.t20} />
            <StatCell label="Total IPL Mat" value={player.internationalCaps.ipl} />
            <StatCell
              label="2026 Team / Mat"
              value={
                player.previous2026Team
                  ? `${player.previous2026Team} (${player.internationalCaps.previousIpl2026 ?? 0})`
                  : player.internationalCaps.previousIpl2026
              }
            />
          </div>
        )}

        {/* Verification Provenance & External ESPNcricinfo Reference */}
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-950/20 p-4 text-xs sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              {player.sourceDocument || player.stats?.source || player.verification?.dataSource}
            </p>
            <p className="text-slate-400">
              {player.stats?.seasonContext || 'Career'} · Last verified:{' '}
              {player.lastVerifiedDate ||
                (player.stats?.lastUpdated
                  ? new Date(player.stats.lastUpdated).toLocaleDateString()
                  : 'Seed Snapshot')}
            </p>
            {player.imageAttribution && (
              <p className="text-[11px] text-slate-400">
                Portrait License ({player.imageSource}): {player.imageAttribution}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {player.sourceUrl && (
              <a
                href={player.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-2 font-display text-xs font-extrabold uppercase tracking-wider text-amber-300 hover:bg-amber-400/25"
              >
                Official PDF <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {player.espncricinfoUrl && (
              <a
                href={player.espncricinfoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 font-display text-xs font-extrabold uppercase tracking-wider text-white hover:bg-blue-500"
              >
                ESPNcricinfo Profile <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
