import { CheckCircle2, Gavel, Globe2, Info, Sparkles, Volume2, XCircle } from 'lucide-react';
import { resolveFranchiseAsset } from '../../config/franchiseRegistry.js';
import { assetUrl } from '../../utils/assetUrl.js';
import { formatINR, formatRoleLabel } from '../../utils/currency.js';
import { FranchiseBadge, FranchiseLogo } from '../FranchiseBadge.jsx';
import { getCountryFlag, PlayerAvatar } from '../PlayerAvatar.jsx';

function formatStatSummary(bat = {}, bowl = {}) {
  if (bat.matches === null || bat.matches === undefined) {
    if (bowl.matches === null || bowl.matches === undefined) return null;
  }
  const parts = [];
  const matches = bat.matches ?? bowl.matches;
  if (matches !== null && matches !== undefined) parts.push(`Mat ${matches}`);
  if (bat.runs !== null && bat.runs !== undefined && (bat.runs > 0 || !bowl.wickets)) {
    parts.push(`Runs ${bat.runs}`);
    if (bat.average !== null && bat.average !== undefined) parts.push(`Avg ${bat.average}`);
    if (bat.strikeRate !== null && bat.strikeRate !== undefined) parts.push(`SR ${bat.strikeRate}`);
  }
  if (bowl.wickets !== null && bowl.wickets !== undefined && bowl.wickets > 0) {
    parts.push(`Wkts ${bowl.wickets}`);
    if (bowl.economy !== null && bowl.economy !== undefined) parts.push(`Econ ${bowl.economy}`);
    if (bowl.bestFigures) parts.push(`Best ${bowl.bestFigures}`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function AuctionBroadcastStage({
  auction,
  currentPlayer,
  squads = [],
  highestBidderSquad,
  recentBids = [],
  secondsLeft = 0,
  lotDuration = 25,
  onInspectPlayer,
}) {
  const currentLot = auction?.currentLot || {};
  const player = currentPlayer?.player;
  const highestId = currentLot.highestBidderFranchiseId ? String(currentLot.highestBidderFranchiseId) : null;
  const passedSet = new Set((currentLot.passedFranchiseIds || []).map((id) => String(id)));

  const isSold = auction?.status === 'PLAYER_SOLD';
  const isUnsold = auction?.status === 'PLAYER_UNSOLD';
  const isUrgent = auction?.status === 'IN_PROGRESS' && secondsLeft > 0 && secondsLeft <= 5;
  const maxSquadSize = auction?.config?.maxSquadSize || 25;

  const careerLine = formatStatSummary(player?.stats?.batting?.overall, player?.stats?.bowling?.overall);
  const seasonLine = formatStatSummary(
    player?.stats?.batting?.previousSeason,
    player?.stats?.bowling?.previousSeason
  );

  const highestAsset = highestBidderSquad
    ? resolveFranchiseAsset(highestBidderSquad.franchiseId, highestBidderSquad.franchiseCode)
    : null;

  const latestBid = recentBids?.[0] || null;
  const progressRatio = Math.min(1, Math.max(0, secondsLeft / Math.max(1, lotDuration)));
  const ringCircumference = 2 * Math.PI * 38;
  const ringOffset = ringCircumference * (1 - progressRatio);

  const auctioneerHeadline = isSold
    ? `Gavel Down! Sold to ${highestAsset?.officialName || highestBidderSquad?.franchiseCode} for ${formatINR(currentLot.currentBid || 0)}`
    : isUnsold
      ? `No bids received — ${player?.name || 'Player'} passes unsold.`
      : currentLot.pendingRtm?.active
        ? `RTM Window Active (${(currentLot.pendingRtm.stage || 'RTM_CLAIM').replace('_', ' ')})`
        : isUrgent && secondsLeft <= 2
          ? highestAsset
            ? `Going twice... FINAL CALL! ${highestAsset.officialName} holds at ${formatINR(currentLot.currentBid)}`
            : `Going twice... FINAL CALL! Opening paddle at ${formatINR(currentPlayer?.basePrice || 0)}`
          : isUrgent
            ? highestAsset
              ? `Going once! ${highestAsset.officialName} leads at ${formatINR(currentLot.currentBid)}`
              : `Going once! Lot at ${formatINR(currentPlayer?.basePrice || 0)} — any bid?`
            : highestAsset
              ? `${highestAsset.officialName} holds the bid at ${formatINR(currentLot.currentBid)}`
              : `Lot opened at base price ${formatINR(currentPlayer?.basePrice || 0)} — awaiting first bid`;

  return (
    <div className="relative flex flex-1 flex-col justify-between overflow-hidden bg-[#040814]">
      {/* Real Floodlit IPL Stadium Atmosphere Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25"
        style={{ backgroundImage: `url('${assetUrl('/stadium/eden-gardens-night.jpg')}')` }}
        aria-hidden="true"
      />
      {/* Broadcast Lighting Cones & Depth Vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 58% at 50% 42%, rgba(29, 78, 216, 0.24), rgba(5, 9, 20, 0.88) 70%, #03060F 100%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-64 opacity-45"
        style={{
          background:
            'conic-gradient(from 180deg at 50% -15%, transparent 130deg, rgba(251, 191, 36, 0.16) 175deg, rgba(96, 165, 250, 0.2) 185deg, transparent 230deg)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-between gap-3 px-3 py-3 sm:px-5 lg:py-4">
        {/* 10-Franchise Stadium Table Perimeter Bar (Below Player Stage on Mobile, Perimeter Wing on Desktop) */}
        <section
          aria-label="All ten IPL franchise auction tables"
          className="order-2 grid grid-cols-2 gap-1.5 sm:grid-cols-5 lg:order-1 lg:grid-cols-10"
        >
          {squads.map((sq) => {
            const fId = String(sq.franchiseId?._id || sq.franchiseCode);
            const asset = resolveFranchiseAsset(sq.franchiseId, sq.franchiseCode);
            const isHighest = highestId === fId;
            const isPassed = passedSet.has(fId);
            const isLastActor = latestBid?.franchiseCode === sq.franchiseCode;

            return (
              <div
                key={sq.franchiseCode}
                className={`relative flex flex-col justify-between border px-2.5 py-2 transition-all duration-200 ${
                  isHighest
                    ? 'z-10 -translate-y-0.5 border-amber-400 bg-[#171204]/95 shadow-[0_0_24px_rgba(251,191,36,0.35)]'
                    : isPassed
                      ? 'border-white/5 bg-[#060A16]/75 opacity-45'
                      : isLastActor && !isSold && !isUnsold
                        ? 'animate-bid-flash border-amber-300/60 bg-[#141108]/95'
                        : sq.isUserControlled
                          ? 'border-blue-400/70 bg-[#0B1734]/95'
                          : 'border-white/10 bg-[#080E1F]/90'
                }`}
                style={{ borderTop: `3px solid ${asset.primaryColor}` }}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FranchiseLogo franchise={sq.franchiseId} code={sq.franchiseCode} className="h-4 w-auto" />
                    <span
                      className="font-display text-sm font-extrabold uppercase tracking-wider"
                      style={{ color: asset.displayColor }}
                    >
                      {asset.code}
                    </span>
                  </div>
                  {isHighest ? (
                    <span className="bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-slate-950">
                      LEADING
                    </span>
                  ) : isPassed ? (
                    <span className="text-[9px] font-bold uppercase text-rose-400">PASSED</span>
                  ) : sq.isUserControlled ? (
                    <span className="bg-blue-500 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-white">
                      YOUR DESK
                    </span>
                  ) : isLastActor && !isSold && !isUnsold ? (
                    <span className="bg-amber-500/20 px-1 py-0.5 text-[9px] font-extrabold uppercase text-amber-300">
                      RAISED!
                    </span>
                  ) : (
                    <span className="text-[9px] font-semibold uppercase text-slate-500">AI</span>
                  )}
                </div>

                <p className="mt-0.5 truncate text-[10px] font-medium text-slate-300">{asset.officialName}</p>

                <div className="mt-1.5 border-t border-white/10 pt-1 tabular-nums">
                  <p className="truncate font-display text-xs font-extrabold text-emerald-300 xl:text-sm">
                    {formatINR(sq.remainingPurse)}
                  </p>
                  <p className="truncate text-[9px] font-semibold text-slate-400">
                    {sq.squadSize}/{maxSquadSize} · OS {sq.overseasCount}
                  </p>
                </div>
              </div>
            );
          })}
        </section>

        {/* Central Illuminated Auction Stage */}
        <section
          aria-label="Center broadcast auction stage"
          className={`order-1 relative flex-1 overflow-hidden border bg-[#060C1B]/92 shadow-[0_30px_90px_-20px_rgba(0,0,0,0.95)] transition-colors duration-300 lg:order-2 ${
            isSold
              ? 'border-emerald-400/80'
              : isUnsold
                ? 'border-rose-500/70'
                : isUrgent
                  ? 'border-rose-500/80'
                  : 'border-amber-400/35'
          }`}
        >
          {/* Top Broadcast Stage Header Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/55 px-4 py-2">
            <div className="flex items-center gap-2.5">
              <span className="bg-amber-400 px-2.5 py-0.5 font-display text-xs font-extrabold uppercase tracking-wider text-slate-950">
                SET: {currentPlayer?.setName || auction?.currentSet || 'AUCTION POOL'}
              </span>
              <span className="font-display text-xs font-bold uppercase tracking-widest text-blue-300">
                {auction?.format} AUCTION · LOT #{currentLot.lotNumber || 0}
              </span>
            </div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Volume2 className="h-3.5 w-3.5 text-amber-400" />
              <span>{auctioneerHeadline}</span>
            </p>
          </div>

          {currentPlayer && player ? (
            <div
              key={currentLot.lotNumber || player._id || player.name}
              className="animate-lot-slide-in grid h-full items-center gap-6 p-4 sm:p-6 lg:grid-cols-12"
            >
              {/* Left Stage Showcase: Player Portrait, Identity & Verified IPL Records */}
              <div className="flex flex-col justify-center gap-4 lg:col-span-7 lg:border-r lg:border-white/10 lg:pr-7">
                <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
                  {/* Spotlight Portrait Frame */}
                  <div className="relative shrink-0">
                    <div
                      className="pointer-events-none absolute -inset-3 rounded-xl opacity-55 blur-xl"
                      style={{
                        background: highestAsset
                          ? `radial-gradient(circle, ${highestAsset.primaryColor}55 0%, transparent 70%)`
                          : 'radial-gradient(circle, rgba(245,158,11,0.32) 0%, transparent 70%)',
                      }}
                    />
                    <PlayerAvatar
                      player={player}
                      size="2xl"
                      shape="portrait"
                      className="relative border-2 border-amber-400/75 shadow-2xl"
                    />
                    <div className="relative mt-2 flex items-center justify-center gap-1.5">
                      <span className="border border-white/15 bg-black/80 px-2 py-0.5 font-display text-xs font-extrabold uppercase text-amber-300 tabular-nums">
                        SIM OVR {player.ratings?.overall ?? '—'}
                      </span>
                      <span className="border border-white/15 bg-black/80 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                        {player.verification?.status || 'VERIFIED'}
                      </span>
                    </div>
                  </div>

                  {/* Player Bio & Playing Role */}
                  <div className="min-w-0 flex-1 text-center sm:text-left">
                    <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                      <span className="bg-blue-600/35 px-2.5 py-0.5 font-display text-xs font-bold uppercase tracking-wider text-blue-200">
                        {formatRoleLabel(player.role)}
                      </span>
                      {player.isOverseas ? (
                        <span className="inline-flex items-center gap-1 bg-purple-600/30 px-2.5 py-0.5 font-display text-xs font-bold uppercase text-purple-200">
                          <Globe2 className="h-3 w-3" /> Overseas
                        </span>
                      ) : (
                        <span className="bg-emerald-600/25 px-2.5 py-0.5 font-display text-xs font-bold uppercase text-emerald-300">
                          Indian Capped/Uncapped
                        </span>
                      )}
                      {player.iplDebutSeason && (
                        <span className="bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                          IPL Debut {player.iplDebutSeason}
                        </span>
                      )}
                    </div>

                    <h1 className="mt-2 font-display text-4xl font-extrabold uppercase leading-none tracking-wide text-white sm:text-5xl">
                      {player.name}
                    </h1>

                    <p className="mt-2 text-sm font-semibold text-slate-200">
                      {getCountryFlag(player.country)} {player.country}
                      {player.age ? ` · Age ${player.age}` : ''}
                      {' · '}
                      {player.classification || (player.isCapped ? 'Capped' : 'Uncapped')}
                      {' · '}
                      {player.battingStyle?.replace(/_/g, ' ')}
                      {player.bowlingStyle && player.bowlingStyle !== 'NONE'
                        ? ` · ${player.bowlingStyle.replace(/_/g, ' ')}`
                        : ''}
                    </p>

                    {(player.internationalCaps || player.previous2026Team) && (
                      <p className="mt-1.5 text-xs font-medium text-slate-400 tabular-nums">
                        {player.internationalCaps?.test ? `Test ${player.internationalCaps.test} · ` : ''}
                        {player.internationalCaps?.odi ? `ODI ${player.internationalCaps.odi} · ` : ''}
                        {player.internationalCaps?.t20 ? `T20I ${player.internationalCaps.t20} · ` : ''}
                        {player.internationalCaps?.ipl !== null && player.internationalCaps?.ipl !== undefined
                          ? `IPL ${player.internationalCaps.ipl} Mat`
                          : ''}
                        {player.previous2026Team ? ` · 2026 Team: ${player.previous2026Team}` : ''}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                      <span className="border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-200 tabular-nums">
                        Base Price: {formatINR(currentPlayer.basePrice)}
                      </span>
                      {onInspectPlayer && (
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(player)}
                          className="inline-flex items-center gap-1.5 border border-blue-400/45 bg-blue-600/20 px-3 py-1 text-xs font-bold uppercase text-blue-200 transition hover:bg-blue-600/40"
                        >
                          <Info className="h-3.5 w-3.5" /> Inspect Profile &amp; Stats
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Verified Statistical Ledger */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="border-l-2 border-amber-400 bg-black/55 px-3.5 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                      IPL Career (Cricsheet ODbL)
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-100 tabular-nums">
                      {careerLine || 'Data unavailable'}
                    </p>
                  </div>
                  <div className="border-l-2 border-blue-400 bg-black/55 px-3.5 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-blue-300">
                      Previous Season Snapshot
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-100 tabular-nums">
                      {seasonLine || 'Data unavailable'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Right Stage Telemetry: Live Bid Podium, Countdown Dial & Bid Pulse */}
              <div className="flex flex-col items-center justify-center gap-4 text-center lg:col-span-5">
                <div className="flex items-center justify-center gap-6">
                  {/* SVG Countdown Gauge */}
                  <div className="relative flex h-24 w-24 items-center justify-center">
                    <svg className="h-24 w-24 -rotate-90" viewBox="0 0 90 90" aria-hidden="true">
                      <circle cx="45" cy="45" r="38" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="6" />
                      <circle
                        cx="45"
                        cy="45"
                        r="38"
                        fill="none"
                        stroke={isUrgent ? '#F43F5E' : '#FBBF24'}
                        strokeWidth="6"
                        strokeLinecap="butt"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        className="transition-all duration-300"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span
                        className={`font-display text-3xl font-extrabold leading-none tabular-nums ${
                          isUrgent ? 'text-rose-400 animate-pulse' : 'text-white'
                        }`}
                      >
                        {secondsLeft}s
                      </span>
                      <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                        Clock
                      </span>
                    </div>
                  </div>

                  {/* Active Bid Value */}
                  <div className="text-left">
                    <p className="font-display text-xs font-bold uppercase tracking-[0.22em] text-slate-400">
                      {highestBidderSquad ? 'Current Highest Bid' : 'Opening Base Price'}
                    </p>
                    <p
                      key={currentLot.currentBid || currentPlayer.basePrice}
                      className="animate-bid-flash mt-0.5 font-display text-5xl font-extrabold leading-none text-amber-300 tabular-nums sm:text-6xl"
                    >
                      {formatINR(currentLot.currentBid || currentPlayer.basePrice)}
                    </p>
                  </div>
                </div>

                {/* Highest Bidding Franchise Plate */}
                <div className="w-full max-w-sm border border-white/10 bg-black/60 px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Highest Bidding Franchise
                  </p>
                  <div className="mt-2 flex justify-center">
                    {highestBidderSquad ? (
                      <FranchiseBadge
                        franchise={highestBidderSquad.franchiseId}
                        code={highestBidderSquad.franchiseCode}
                        size="lg"
                        showFullName
                      />
                    ) : (
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Awaiting Opening Bid
                      </span>
                    )}
                  </div>
                </div>

                {/* Live Mini Paddles Ticker */}
                <div className="w-full max-w-sm space-y-1 text-left">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                    Recent Table Paddles
                  </p>
                  {recentBids.length === 0 ? (
                    <p className="text-xs text-slate-500">No paddles raised on this lot yet.</p>
                  ) : (
                    recentBids.slice(0, 3).map((b) => (
                      <div
                        key={b._id}
                        className="flex items-center justify-between border-b border-white/5 py-1 text-xs"
                      >
                        <span className="font-bold text-slate-200">
                          {b.franchiseCode}{' '}
                          <span className="text-[10px] font-normal text-slate-400">
                            {b.isHuman ? '(Your Table)' : '(AI)'}
                          </span>
                        </span>
                        <span className="font-display text-sm font-bold text-amber-300 tabular-nums">
                          {formatINR(b.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              Auctioneer preparing next lot...
            </div>
          )}

          {/* SOLD / UNSOLD Dramatic Broadcast Stamp Overlay */}
          {(isSold || isUnsold) && (
            <div
              className={`pointer-events-none absolute inset-0 z-20 flex items-center justify-center backdrop-blur-[2px] ${
                isSold ? 'bg-emerald-950/65' : 'bg-rose-950/65'
              }`}
            >
              <div
                className={`animate-gavel-impact border-4 px-8 py-5 text-center shadow-2xl ${
                  isSold
                    ? 'border-emerald-300 bg-[#051811]/95 text-emerald-200'
                    : 'border-rose-400 bg-[#1B070C]/95 text-rose-200'
                }`}
              >
                <div className="flex items-center justify-center gap-3 font-display text-5xl font-extrabold uppercase tracking-widest sm:text-6xl">
                  {isSold ? (
                    <>
                      <Gavel className="h-10 w-10 text-amber-300" />
                      <span>SOLD!</span>
                      <CheckCircle2 className="h-10 w-10 text-emerald-300" />
                    </>
                  ) : (
                    <>
                      <XCircle className="h-11 w-11" />
                      <span>UNSOLD</span>
                    </>
                  )}
                </div>
                {isSold && highestAsset && (
                  <div className="mt-3 flex items-center justify-center gap-2.5">
                    <FranchiseLogo
                      franchise={highestBidderSquad?.franchiseId}
                      code={highestBidderSquad?.franchiseCode}
                      className="h-7 w-auto"
                    />
                    <p className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                      {highestAsset.officialName} ({highestAsset.code}) · {formatINR(currentLot.currentBid || 0)}
                    </p>
                  </div>
                )}
                {isUnsold && (
                  <p className="mt-2 text-sm font-semibold uppercase tracking-wider text-rose-300">
                    {player?.name} remains eligible for the Unsold Round
                  </p>
                )}
              </div>
            </div>
          )}

          {/* RTM Spotlight Ribbon */}
          {currentLot.pendingRtm?.active && !isSold && !isUnsold && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-2 border-t border-purple-400/50 bg-purple-950/90 py-1.5 text-xs font-bold uppercase tracking-wider text-purple-100">
              <Sparkles className="h-4 w-4 text-amber-300" />
              Right-to-Match Stage: {(currentLot.pendingRtm.stage || 'RTM_CLAIM').replace('_', ' ')} ·{' '}
              {formatINR(currentLot.pendingRtm.matchAmount)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
