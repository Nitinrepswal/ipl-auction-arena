import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Gavel,
  Info,
  Play,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Waves,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { AuctionBroadcastStage } from '../components/auction/AuctionBroadcastStage.jsx';
import { checkWebGLAvailable } from '../components/auction3d/assetPreload.js';
import { AuctionHall3D } from '../components/auction3d/AuctionHall3D.jsx';
import { BROADCAST_CAMERAS } from '../components/auction3d/BroadcastCameraRig.jsx';
import { resolveFranchiseAsset } from '../config/franchiseRegistry.js';
import { FranchiseBadge, FranchiseLogo } from '../components/FranchiseBadge.jsx';
import { getCountryFlag, PlayerAvatar } from '../components/PlayerAvatar.jsx';
import { PlayerProfileModal } from '../components/PlayerProfileModal.jsx';
import { CardGridSkeleton, ErrorState } from '../components/StateBlocks.jsx';
import { formatINR, formatRoleLabel } from '../utils/currency.js';
import {
  getAmbiencePreference,
  getMutedPreference,
  getVolumePreference,
  playBidSound,
  playCountdownTickSound,
  playLotIntroSound,
  playSoldSound,
  playUnsoldSound,
  setAmbiencePreference,
  setMutedPreference,
  setVolumePreference,
  startHallAmbience,
  stopHallAmbience,
  updateHallAmbienceVolume,
} from '../utils/soundEffects.js';

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(s / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');
  return `00:${mins}:${secs}`;
}

function getIdStr(val) {
  if (!val) return '';
  if (typeof val === 'object') return String(val._id || val.id || '');
  return String(val);
}

const STALE_BID_ERROR_CODES = new Set([
  'CONCURRENT_BID_CONFLICT',
  'INVALID_BID_STEP',
  'BID_BELOW_INCREMENT',
  'INVALID_BID_AMOUNT',
  'LOT_EXPIRED',
  'AUCTION_NOT_IN_PROGRESS',
  'ALREADY_HIGHEST_BIDDER',
  'FRANCHISE_PASSED',
  'RTM_DECISION_PENDING',
]);

export function AuctionRoomPage() {
  const { id: auctionId } = useParams();

  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Audio & Atmosphere controls
  const [muted, setMuted] = useState(getMutedPreference);
  const [volume, setVolume] = useState(getVolumePreference);
  const [ambienceOn, setAmbienceOn] = useState(getAmbiencePreference);
  const [bidPulse, setBidPulse] = useState(false);

  // Slide-over Feed Drawer + Player Profile Modal + Broadcast Camera Director
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profilePlayer, setProfilePlayer] = useState(null);
  const [cameraMode, setCameraMode] = useState('ACTION');
  const [webglReady] = useState(() => checkWebGLAvailable());

  // Pre-start setup (Mega Retentions / Mini Releases)
  const [setupPlayers, setSetupPlayers] = useState([]);
  const [selectedSetupIds, setSelectedSetupIds] = useState([]);

  const tickInFlight = useRef(false);
  const resolvedLotRef = useRef(-1);
  const prevStateRef = useRef({ bidCount: 0, status: null, lotNumber: 0 });
  const lastUrgentTickRef = useRef(-1);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  const loadSnapshot = useCallback(async () => {
    setError(null);
    try {
      const res = await api.getAuction(auctionId);
      setSnapshot(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [auctionId]);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => () => stopHallAmbience(), []);

  useEffect(() => {
    if (snapshot?.auction?.status === 'READY' && snapshot?.auction?.format === 'MEGA') {
      api
        .getPlayers({ limit: 30, sortBy: 'rating', season: snapshot?.season?.code || 'CUSTOM_MEGA' })
        .then((res) => setSetupPlayers(res.data || []))
        .catch(() => {});
    }
  }, [snapshot?.auction?.status, snapshot?.auction?.format, snapshot?.season?.code]);

  useEffect(() => {
    if (!snapshot?.auction) return;
    const bidCount = snapshot.recentBids?.length || 0;
    const status = snapshot.auction.status;
    const lotNumber = snapshot.auction.currentLot?.lotNumber || 0;
    const prev = prevStateRef.current;

    if (prev.status !== null) {
      if (lotNumber > prev.lotNumber && status === 'IN_PROGRESS') {
        playLotIntroSound(muted, volume);
      } else if (status === 'PLAYER_SOLD' && prev.status !== 'PLAYER_SOLD') {
        playSoldSound(muted, volume);
      } else if (status === 'PLAYER_UNSOLD' && prev.status !== 'PLAYER_UNSOLD') {
        playUnsoldSound(muted, volume);
      } else if (bidCount > prev.bidCount && status === 'IN_PROGRESS') {
        playBidSound(muted, volume);
      }
    }
    prevStateRef.current = { bidCount, status, lotNumber };
  }, [snapshot, muted, volume]);

  useEffect(() => {
    if (
      snapshot?.auction?.status === 'IN_PROGRESS' &&
      secondsLeft > 0 &&
      secondsLeft <= 5 &&
      lastUrgentTickRef.current !== secondsLeft
    ) {
      lastUrgentTickRef.current = secondsLeft;
      playCountdownTickSound(muted, volume);
    } else if (secondsLeft > 5) {
      lastUrgentTickRef.current = -1;
    }
  }, [secondsLeft, snapshot?.auction?.status, muted, volume]);

  useEffect(() => {
    const auc = snapshot?.auction;
    if (!auc) return undefined;

    if (auc.status === 'PAUSED') {
      setSecondsLeft(Math.ceil((auc.remainingMsOnPause || 0) / 1000));
      return undefined;
    }

    if (auc.status !== 'IN_PROGRESS' || !auc.currentLot?.expiresAt) {
      setSecondsLeft(0);
      return undefined;
    }

    const updateTimer = () => {
      const diffMs = new Date(auc.currentLot.expiresAt).getTime() - Date.now();
      setSecondsLeft(Math.max(0, Math.ceil(diffMs / 1000)));
    };
    updateTimer();
    const timer = window.setInterval(updateTimer, 350);
    return () => window.clearInterval(timer);
  }, [snapshot?.auction]);

  useEffect(() => {
    const status = snapshot?.auction?.status;
    if (status !== 'IN_PROGRESS') return undefined;

    const interval = window.setInterval(async () => {
      if (tickInFlight.current) return;
      const auc = snapshotRef.current?.auction;
      if (!auc || auc.status !== 'IN_PROGRESS') return;

      const pendingRtm = auc.currentLot?.pendingRtm;
      const userIdStr = getIdStr(auc.userFranchiseId);
      const rtmActorId =
        pendingRtm?.stage === 'COUNTER_RAISE'
          ? pendingRtm?.winningFranchiseId
          : pendingRtm?.eligibleFranchiseId;
      if (pendingRtm?.active && getIdStr(rtmActorId) === userIdStr) {
        return;
      }

      tickInFlight.current = true;
      const lotNum = auc.currentLot?.lotNumber || 0;
      let attemptedResolve = false;
      try {
        const expiresMs = auc.currentLot?.expiresAt ? new Date(auc.currentLot.expiresAt).getTime() : Infinity;
        if (Date.now() >= expiresMs && !pendingRtm?.active) {
          if (resolvedLotRef.current !== lotNum) {
            attemptedResolve = true;
            resolvedLotRef.current = lotNum;
            const res = await api.resolveLot(auctionId);
            if (res?.data?.auction) {
              setSnapshot(res.data);
              setActionError('');
            }
          }
        } else if (resolvedLotRef.current !== lotNum) {
          const res = await api.tickAuction(auctionId);
          const nextSnap = res?.data?.snapshot || (res?.data?.auction ? res.data : null);
          if (nextSnap?.auction) {
            setSnapshot(nextSnap);
            setActionError('');
          }
        }
      } catch {
        if (attemptedResolve && resolvedLotRef.current === lotNum) {
          resolvedLotRef.current = -1;
        }
      } finally {
        tickInFlight.current = false;
      }
    }, 1500);

    return () => window.clearInterval(interval);
  }, [auctionId, snapshot?.auction?.status]);

  useEffect(() => {
    const auc = snapshot?.auction;
    if (!auc || auc.status !== 'IN_PROGRESS' || secondsLeft > 0 || auc.currentLot?.pendingRtm?.active) {
      return undefined;
    }
    const lotNum = auc.currentLot?.lotNumber || 0;
    const expiresMs = auc.currentLot?.expiresAt ? new Date(auc.currentLot.expiresAt).getTime() : Infinity;
    if (Date.now() < expiresMs || tickInFlight.current || resolvedLotRef.current === lotNum) return undefined;

    resolvedLotRef.current = lotNum;
    tickInFlight.current = true;
    api
      .resolveLot(auctionId)
      .then((res) => {
        if (res?.data?.auction) setSnapshot(res.data);
      })
      .catch(() => {
        resolvedLotRef.current = -1;
      })
      .finally(() => {
        tickInFlight.current = false;
      });
    return undefined;
  }, [auctionId, secondsLeft, snapshot?.auction]);

  useEffect(() => {
    const auc = snapshot?.auction;
    if (!auc || !['PLAYER_SOLD', 'PLAYER_UNSOLD'].includes(auc.status)) return undefined;

    const timer = window.setTimeout(async () => {
      if (tickInFlight.current) return;
      tickInFlight.current = true;
      try {
        const res = await api.nextPlayer(auctionId);
        if (res?.data?.auction) setSnapshot(res.data);
      } catch {
        // Ignore transient advance errors
      } finally {
        tickInFlight.current = false;
      }
    }, 2600);

    return () => window.clearTimeout(timer);
  }, [auctionId, snapshot?.auction]);

  const userSquad = useMemo(
    () => (snapshot?.squads || []).find((s) => s.isUserControlled) || null,
    [snapshot]
  );

  const highestBidderSquad = useMemo(() => {
    const highId = getIdStr(snapshot?.auction?.currentLot?.highestBidderFranchiseId);
    if (!highId) return null;
    return (snapshot?.squads || []).find((s) => getIdStr(s.franchiseId) === highId) || null;
  }, [snapshot]);

  const runAction = useCallback(async (fn, { isHumanBid = false } = {}) => {
    setBusyAction(true);
    setActionError('');
    try {
      const res = await fn();
      if (res?.data?.auction) {
        setSnapshot(res.data);
      } else if (res?.data?.snapshot) {
        setSnapshot(res.data.snapshot);
      }
      if (isHumanBid) {
        setBidPulse(true);
        window.setTimeout(() => setBidPulse(false), 650);
      }
    } catch (err) {
      setActionError(err.message);
      if (isHumanBid && STALE_BID_ERROR_CODES.has(err?.code)) {
        try {
          const latest = await api.getAuction(auctionId);
          if (latest?.data?.auction) {
            setSnapshot(latest.data);
          }
        } catch {
          // Keep original action error
        }
      }
    } finally {
      setBusyAction(false);
    }
  }, [auctionId]);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      setMutedPreference(next);
      updateHallAmbienceVolume(volume, next);
      if (next) stopHallAmbience();
      else if (ambienceOn) startHallAmbience(volume);
      return next;
    });
  };

  const toggleAmbience = () => {
    setAmbienceOn((prev) => {
      const next = !prev;
      setAmbiencePreference(next);
      if (next && !muted) startHallAmbience(volume);
      else stopHallAmbience();
      return next;
    });
  };

  const handleVolumeChange = (e) => {
    const next = Number(e.target.value);
    setVolume(next);
    setVolumePreference(next);
    updateHallAmbienceVolume(next, muted);
  };

  const toggleSetupId = (pid) => {
    setSelectedSetupIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
    );
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (profilePlayer || busyAction) return;
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const auc = snapshot?.auction;
      if (!auc || auc.status !== 'IN_PROGRESS' || auc.currentLot?.pendingRtm?.active) return;

      const uId = getIdStr(auc.userFranchiseId);
      const isHighest =
        auc.currentLot?.highestBidderFranchiseId && getIdStr(auc.currentLot.highestBidderFranchiseId) === uId;
      const hasPassed = (auc.currentLot?.passedFranchiseIds || []).some((id) => getIdStr(id) === uId);
      const nextAmt = snapshot?.nextBidAmount;
      const maxSq = auc.config?.maxSquadSize ?? 25;
      const minSq = auc.config?.minSquadSize ?? 18;
      const maxOs = auc.config?.maxOverseas ?? 8;
      const minReserve = auc.config?.minSlotReservePrice ?? 2_000_000;
      const curSize = userSquad?.squadSize ?? 0;
      const reqReserve = curSize + 1 >= minSq ? 0 : (minSq - (curSize + 1)) * minReserve;
      const isOverseasBlocked = Boolean(snapshot?.currentPlayer?.player?.isOverseas) && (userSquad?.overseasCount ?? 0) >= maxOs;
      const eligibleToBid =
        !isHighest &&
        !hasPassed &&
        nextAmt !== null &&
        curSize < maxSq &&
        !isOverseasBlocked &&
        (userSquad?.remainingPurse ?? 0) - nextAmt >= reqReserve;

      const key = e.key.toLowerCase();

      if ((key === 'b' || e.code === 'Space') && eligibleToBid) {
        e.preventDefault();
        runAction(() => api.placeBid(auctionId, nextAmt), { isHumanBid: true });
      } else if (key === 'p' && !isHighest && !hasPassed) {
        e.preventDefault();
        runAction(() => api.passLot(auctionId));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [auctionId, busyAction, profilePlayer, runAction, snapshot, userSquad]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <CardGridSkeleton count={6} />
      </div>
    );
  }

  if (error || !snapshot?.auction) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <ErrorState title="Could not load auction hall" message={error} onRetry={loadSnapshot} />
      </div>
    );
  }

  const {
    auction,
    season,
    currentPlayer,
    nextBidAmount,
    squads,
    setsSummary,
    recentBids,
    upcomingPlayers,
    unsoldPlayers,
    progressCounts,
  } = snapshot;

  const userIdStr = getIdStr(auction.userFranchiseId) || getIdStr(userSquad?.franchiseId);
  const currentLot = auction.currentLot || {};
  const userIsHighest =
    currentLot.highestBidderFranchiseId && getIdStr(currentLot.highestBidderFranchiseId) === userIdStr;
  const userPassed = (currentLot.passedFranchiseIds || []).some((id) => getIdStr(id) === userIdStr);
  const pendingRtm = currentLot.pendingRtm;
  const rtmStage = pendingRtm?.stage || 'RTM_CLAIM';
  const userOwnsRtm =
    pendingRtm?.active &&
    rtmStage !== 'COUNTER_RAISE' &&
    getIdStr(pendingRtm.eligibleFranchiseId) === userIdStr;
  const userMustCounterRaise =
    pendingRtm?.active &&
    rtmStage === 'COUNTER_RAISE' &&
    getIdStr(pendingRtm.winningFranchiseId) === userIdStr;

  const maxSquadSize = auction.config?.maxSquadSize ?? 25;
  const minSquadSize = auction.config?.minSquadSize ?? 18;
  const maxOverseas = auction.config?.maxOverseas ?? 8;
  const minSlotReserve = auction.config?.minSlotReservePrice ?? 2_000_000;
  const currentSquadSize = userSquad?.squadSize ?? 0;
  const requiredReserve =
    currentSquadSize + 1 >= minSquadSize ? 0 : (minSquadSize - (currentSquadSize + 1)) * minSlotReserve;
  const squadFull = currentSquadSize >= maxSquadSize;
  const overseasBlocked =
    Boolean(currentPlayer?.player?.isOverseas) && (userSquad?.overseasCount ?? 0) >= maxOverseas;
  const insufficientPurse =
    nextBidAmount !== null && (userSquad?.remainingPurse ?? 0) < nextBidAmount;
  const reserveBlocked =
    nextBidAmount !== null &&
    !insufficientPurse &&
    (userSquad?.remainingPurse ?? 0) - nextBidAmount < requiredReserve;

  const canBid =
    auction.status === 'IN_PROGRESS' &&
    !pendingRtm?.active &&
    !userIsHighest &&
    !userPassed &&
    nextBidAmount !== null &&
    !squadFull &&
    !overseasBlocked &&
    !insufficientPurse &&
    !reserveBlocked;

  const bidButtonLabel = userIsHighest
    ? 'You Hold Highest Bid'
    : userPassed
      ? 'Passed on Current Lot'
      : auction.status === 'PAUSED'
        ? 'Auction Paused'
        : squadFull
          ? 'Squad Full'
          : overseasBlocked
            ? 'Overseas Limit Reached'
            : insufficientPurse
              ? 'Insufficient Purse'
              : reserveBlocked
                ? `Reserve Required (${formatINR(requiredReserve)})`
                : `Bid ${formatINR(nextBidAmount || 0)} [B]`;

  const lotDuration = auction.config?.lotDurationSeconds || 25;
  const urgencyPct = Math.min(100, Math.max(0, (secondsLeft / lotDuration) * 100));
  const isUrgent = auction.status === 'IN_PROGRESS' && secondsLeft > 0 && secondsLeft <= 5;
  const slotsRemaining = Math.max(0, (auction.config?.maxSquadSize || 25) - (userSquad?.squadSize || 0));
  const isLiveHall = ['IN_PROGRESS', 'PAUSED', 'PLAYER_SOLD', 'PLAYER_UNSOLD'].includes(auction.status);

  // Full-Viewport Game Arena Shell
  return (
    <div
      className={`relative flex flex-col bg-[#040814] text-slate-100 ${
        isLiveHall ? 'min-h-screen lg:h-screen lg:overflow-hidden' : 'min-h-screen'
      }`}
    >
      {/* Compact Game Telemetry Top Bar */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#070D1D]/95 px-4 py-2 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1 rounded border border-white/15 bg-black/45 px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-300 transition hover:border-white/35 hover:text-white"
          >
            <ArrowLeft className="h-3 w-3" /> Menu
          </Link>
          {userSquad && (
            <FranchiseBadge
              franchise={userSquad.franchiseId}
              code={userSquad.franchiseCode}
              size="sm"
              showFullName
            />
          )}
          <span className="inline-flex items-center gap-1 rounded bg-amber-400 px-2 py-0.5 font-display text-xs font-extrabold uppercase text-slate-950">
            <Gavel className="h-3 w-3" /> {auction.format} · {auction.difficulty}
          </span>
          {season?.code && (
            <span className="hidden rounded bg-blue-600/25 px-2 py-0.5 text-[11px] font-bold text-blue-300 sm:inline">
              {season.code}
            </span>
          )}
          <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-300 tabular-nums">
            LOT #{currentLot.lotNumber || 0} · SOLD {progressCounts?.SOLD || 0} · LEFT {progressCounts?.UPCOMING || 0}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {userSquad && (
            <div className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-black/50 px-3 py-1 text-xs tabular-nums">
              <span>
                Purse: <strong className="text-amber-300">{formatINR(userSquad.remainingPurse)}</strong>
              </span>
              <span className="text-slate-600">|</span>
              <span>
                Squad: <strong className="text-white">{userSquad.squadSize}</strong>
              </span>
              <span className="text-slate-600">|</span>
              <span>
                Slots: <strong className="text-blue-300">{slotsRemaining}</strong>
              </span>
              <span className="text-slate-600">|</span>
              <span>
                OS: <strong className="text-purple-300">{userSquad.overseasCount}/{auction.config.maxOverseas}</strong>
              </span>
            </div>
          )}

          {['IN_PROGRESS', 'PAUSED'].includes(auction.status) && (
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-display text-sm font-extrabold tabular-nums ${
                isUrgent
                  ? 'border-rose-500 bg-rose-600/20 text-rose-300 animate-pulse'
                  : 'border-amber-400/40 bg-amber-400/10 text-amber-300'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {formatClock(secondsLeft)}
            </div>
          )}

          {isLiveHall && currentPlayer?.player && (
            <button
              type="button"
              onClick={() => setProfilePlayer(currentPlayer.player)}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-400/40 bg-blue-600/20 px-2.5 py-1 text-xs font-bold uppercase text-blue-200 hover:bg-blue-600/35"
            >
              <Info className="h-3.5 w-3.5" /> Profile
            </button>
          )}

          {isLiveHall && (
            <button
              type="button"
              onClick={() => setDrawerOpen((o) => !o)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-bold uppercase text-slate-200 hover:border-amber-400"
            >
              <Activity className="h-3.5 w-3.5 text-emerald-300" /> Feed ({recentBids?.length || 0})
            </button>
          )}

          <button
            type="button"
            onClick={toggleAmbience}
            aria-label={ambienceOn ? 'Disable hall ambience sound' : 'Enable hall ambience sound'}
            className={`rounded-lg border px-2 py-1 text-xs ${
              ambienceOn && !muted
                ? 'border-blue-400/50 bg-blue-500/20 text-blue-200'
                : 'border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            <Waves className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute auction sound effects' : 'Mute auction sound effects'}
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:text-white"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-amber-300" />}
          </button>

          <input
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={volume}
            onChange={handleVolumeChange}
            aria-label="Audio volume"
            className="hidden w-14 accent-amber-400 xl:block"
          />

          <Link
            to={`/auctions/${auctionId}/squad`}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-display text-xs font-bold uppercase text-slate-200 hover:border-blue-400"
          >
            <Users className="h-3.5 w-3.5 text-blue-400" /> My Squad
          </Link>
        </div>
      </header>

      {/* Urgency Strip */}
      {['IN_PROGRESS', 'PAUSED'].includes(auction.status) && (
        <div className="h-1 w-full shrink-0 bg-slate-900">
          <div
            className={`h-full transition-all duration-300 ${
              isUrgent ? 'bg-rose-500' : 'bg-gradient-to-r from-blue-500 to-amber-400'
            }`}
            style={{ width: `${urgencyPct}%` }}
          />
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="mx-4 mt-2 shrink-0 rounded-lg border border-rose-500/40 bg-rose-950/70 px-4 py-2 text-xs font-semibold text-rose-200"
        >
          {actionError}
        </div>
      )}

      {/* Pre-Start READY Screen */}
      {auction.status === 'READY' && (
        <div className="mx-auto my-8 w-full max-w-5xl rounded-2xl border border-amber-400/35 bg-[#0A1020] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
                Franchise Pre-Auction Briefing
              </p>
              <h1 className="font-display text-3xl font-extrabold uppercase text-white">
                {userSquad?.franchiseId?.name} — Table Ready
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                {auction.format === 'MEGA'
                  ? `Pre-assigned retained roster: ${userSquad?.squadSize || 0} players. Step into the auction hall when ready.`
                  : 'Review contracted squad or release players before the auctioneer opens bidding.'}
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => runAction(() => api.startAuction(auctionId))}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-7 py-3.5 font-display text-lg font-extrabold uppercase tracking-wider text-slate-950 shadow-lg hover:bg-amber-300"
            >
              <Play className="h-5 w-5 fill-slate-950" /> Take Seat at Auction Table
            </button>
          </div>

          {auction.format === 'MEGA' && (userSquad?.squadSize || 0) === 0 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Optional Custom Retentions ({selectedSetupIds.length} / {auction.config.maxRetentions})
                </p>
                <button
                  type="button"
                  disabled={busyAction || selectedSetupIds.length === 0}
                  onClick={() =>
                    runAction(async () => {
                      const res = await api.configureRetentions(auctionId, selectedSetupIds);
                      setSelectedSetupIds([]);
                      return res;
                    })
                  }
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold uppercase text-white disabled:opacity-40"
                >
                  Confirm Retentions
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-4">
                {setupPlayers.slice(0, 16).map((p) => {
                  const checked = selectedSetupIds.includes(p._id);
                  return (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => toggleSetupId(p._id)}
                      className={`rounded-lg border p-3 text-left text-xs transition ${
                        checked
                          ? 'border-amber-400 bg-amber-400/15 text-white'
                          : 'border-white/10 bg-black/40 text-slate-300 hover:border-white/30'
                      }`}
                    >
                      <p className="font-bold">{p.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {formatRoleLabel(p.role)} · OVR {p.ratings?.overall}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Your Franchise Contracted / Retained Players ({userSquad?.players?.length || 0})
                </p>
                {auction.format === 'MINI' && (
                  <button
                    type="button"
                    disabled={busyAction || selectedSetupIds.length === 0}
                    onClick={() =>
                      runAction(async () => {
                        const res = await api.releaseMiniPlayers(auctionId, selectedSetupIds);
                        setSelectedSetupIds([]);
                        return res;
                      })
                    }
                    className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold uppercase text-white disabled:opacity-40"
                  >
                    Release Selected ({selectedSetupIds.length})
                  </button>
                )}
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                {(userSquad?.players || []).map((p) => {
                  const checked = selectedSetupIds.includes(String(p.playerId));
                  return (
                    <button
                      key={String(p.playerId)}
                      type="button"
                      disabled={auction.format !== 'MINI'}
                      onClick={() => auction.format === 'MINI' && toggleSetupId(String(p.playerId))}
                      className={`flex items-center justify-between rounded-lg border p-3 text-left text-xs ${
                        checked ? 'border-rose-400 bg-rose-500/15' : 'border-white/10 bg-black/40'
                      }`}
                    >
                      <div>
                        <p className="font-bold text-white">{p.name}</p>
                        <p className="text-slate-400">{formatRoleLabel(p.role)}</p>
                      </div>
                      <span className="font-display text-sm font-bold text-amber-300 tabular-nums">
                        {formatINR(p.purchasePrice)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* COMPLETED Stage */}
      {auction.status === 'COMPLETED' && (
        <div className="mx-auto my-12 w-full max-w-3xl rounded-2xl border border-amber-400/40 bg-gradient-to-r from-[#111A38] to-[#080E1F] p-8 text-center space-y-4">
          <Trophy className="mx-auto h-12 w-12 text-amber-400" />
          <h1 className="font-display text-4xl font-extrabold uppercase text-white">Auction Complete!</h1>
          <p className="mx-auto max-w-lg text-sm text-slate-300">
            The auctioneer has closed all active lots. Review your final squad rating, Playing XI, and league
            standings.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to={`/auctions/${auctionId}/results`}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-6 py-3 font-display text-base font-extrabold uppercase text-slate-950"
            >
              View Auction Results <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to={`/auctions/${auctionId}/squad`}
              className="rounded-lg border border-white/15 bg-white/5 px-5 py-3 font-display text-base font-bold uppercase text-white"
            >
              Manage Squad &amp; XI
            </Link>
          </div>
        </div>
      )}

      {/* FULL-SCREEN 3D BROADCAST AUCTION VENUE + TV GRAPHICS HUD */}
      {isLiveHall && (
        <div className="relative flex flex-1 min-h-0 flex-col justify-between overflow-hidden">
          {/* Top Broadcast Camera Switcher & 10-Team Purse Ribbon over 3D Arena */}
          <div className="pointer-events-none relative z-20 shrink-0 flex flex-col gap-1.5 border-b border-white/10 bg-[#050A17]/80 px-3 py-2 backdrop-blur-md sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="pointer-events-auto flex flex-wrap items-center gap-1" role="group" aria-label="Broadcast camera presets">
                <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  <Camera className="h-3 w-3" /> Cam:
                </span>
                {BROADCAST_CAMERAS.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => setCameraMode(cam.id)}
                    className={`border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider transition ${
                      cameraMode === cam.id
                        ? 'border-amber-400 bg-amber-400 text-slate-950'
                        : 'border-white/15 bg-black/55 text-slate-300 hover:border-white/40 hover:text-white'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>

              <span className="hidden text-[10px] font-bold uppercase tracking-widest text-emerald-300 md:inline">
                <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                TV Broadcast Feed • {currentPlayer?.setName || auction.currentSet || 'Auction Hall'}
              </span>
            </div>

            {/* Compact 10-Franchise Live Purse Scorebug */}
            <div className="pointer-events-auto grid grid-cols-5 gap-1 lg:grid-cols-10" aria-label="Live franchise purses strip">
              {squads.map((sq) => {
                const fId = getIdStr(sq.franchiseId) || sq.franchiseCode;
                const isHighest =
                  currentLot.highestBidderFranchiseId &&
                  getIdStr(currentLot.highestBidderFranchiseId) === fId;
                const isPassed = (currentLot.passedFranchiseIds || []).some(
                  (id) => getIdStr(id) === fId
                );
                const asset = resolveFranchiseAsset(sq.franchiseId, sq.franchiseCode);
                return (
                  <div
                    key={sq.franchiseCode}
                    className={`flex items-center justify-between border px-1.5 py-1 text-[10px] tabular-nums transition ${
                      isHighest
                        ? 'border-amber-400 bg-amber-500/20 text-white'
                        : isPassed
                          ? 'border-white/5 bg-black/45 opacity-45'
                          : sq.isUserControlled
                            ? 'border-blue-400/70 bg-blue-950/75 text-white'
                            : 'border-white/10 bg-black/55 text-slate-200'
                    }`}
                    style={{ borderLeft: `3px solid ${asset.primaryColor}` }}
                  >
                    <span className="flex items-center gap-1 font-black">
                      <FranchiseLogo franchise={sq.franchiseId} code={sq.franchiseCode} className="h-3.5 w-auto" />
                      {asset.code}
                    </span>
                    <span className="font-bold text-emerald-300">{formatINR(sq.remainingPurse)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3D Venue Canvas (with graceful WebGL fallback to 2D Stage) */}
          <div
            className={`relative flex-1 min-h-[260px] lg:min-h-0 w-full ${
              webglReady ? 'overflow-hidden' : 'overflow-y-auto'
            }`}
          >
            <AuctionHall3D
              auction={auction}
              currentPlayer={currentPlayer}
              squads={squads}
              highestBidderSquad={highestBidderSquad}
              recentBids={recentBids}
              secondsLeft={secondsLeft}
              lotDuration={lotDuration}
              userFranchiseCode={userSquad?.franchiseCode || ''}
              cameraMode={cameraMode}
              fallback={
                <AuctionBroadcastStage
                  auction={auction}
                  currentPlayer={currentPlayer}
                  squads={squads}
                  highestBidderSquad={highestBidderSquad}
                  recentBids={recentBids}
                  secondsLeft={secondsLeft}
                  lotDuration={lotDuration}
                  onInspectPlayer={setProfilePlayer}
                />
              }
            />

            {/* Floating Lower-Left TV Player Identity Graphic over 3D Scene */}
            {webglReady && currentPlayer?.player && (
              <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden max-w-md border-l-4 border-amber-400 bg-[#050A17]/88 px-3.5 py-2.5 shadow-2xl backdrop-blur-md sm:block">
                <div className="flex items-center gap-3">
                  <PlayerAvatar player={currentPlayer.player} size="md" shape="square" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-300">
                      <span>{formatRoleLabel(currentPlayer.player.role)}</span>
                      <span>•</span>
                      <span>
                        {getCountryFlag(currentPlayer.player.country)} {currentPlayer.player.country}
                      </span>
                    </div>
                    <p className="truncate font-display text-lg font-black uppercase text-white">
                      {currentPlayer.player.name}
                    </p>
                    <p className="text-[11px] font-semibold text-amber-300 tabular-nums">
                      Base: {formatINR(currentPlayer.basePrice)} · Sim OVR {currentPlayer.player.ratings?.overall ?? '—'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Floating Lower-Right Delegation Leadership TV Card */}
            {webglReady && (highestBidderSquad || userSquad) && (() => {
              const spotSquad = highestBidderSquad || userSquad;
              const spotAsset = resolveFranchiseAsset(spotSquad.franchiseId, spotSquad.franchiseCode);
              return (
                <div
                  className="pointer-events-none absolute bottom-3 right-3 z-10 hidden max-w-sm border-r-4 bg-[#050A17]/88 px-3.5 py-2.5 text-right shadow-2xl backdrop-blur-md lg:block"
                  style={{ borderRightColor: spotAsset.primaryColor }}
                >
                  <div className="flex items-center justify-end gap-2">
                    <div className="min-w-0">
                      <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-amber-300">
                        {highestBidderSquad ? 'Leading Delegation Desk' : 'Your Franchise Desk'}
                      </p>
                      <p className="truncate font-display text-sm font-black uppercase text-white">
                        {spotAsset.officialName}
                      </p>
                    </div>
                    <FranchiseLogo franchise={spotSquad.franchiseId} code={spotSquad.franchiseCode} className="h-7 w-auto" />
                  </div>
                  <p className="mt-1 truncate text-[10px] text-slate-300">
                    Owners: <strong className="text-white">{spotAsset.owners}</strong>
                  </p>
                  <p className="truncate text-[10px] text-slate-400">
                    Head Coach: <strong className="text-slate-200">{spotAsset.headCoach}</strong> · {spotAsset.managementLead}
                  </p>
                </div>
              );
            })()}
          </div>

          {/* Bottom Floating Franchise Bidding Console (STRICTLY BID / PASS / RTM ONLY) */}
          <div
            className={`relative z-20 shrink-0 border-t bg-[#070D1D]/95 px-4 py-3 backdrop-blur-md transition sm:px-6 ${
              bidPulse ? 'border-amber-400 shadow-[0_-6px_32px_rgba(251,191,36,0.28)]' : 'border-white/15'
            }`}
          >
            <div className="mx-auto max-w-7xl">
              {pendingRtm?.active ? (
                <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
                  <div>
                    <div className="inline-flex items-center gap-2 font-display text-lg font-extrabold uppercase text-purple-200">
                      <Sparkles className="h-5 w-5 text-amber-300" /> Right-to-Match ({rtmStage.replace('_', ' ')})
                    </div>
                    <p className="text-xs text-slate-300">
                      Current RTM Match Price:{' '}
                      <strong className="text-amber-300">{formatINR(pendingRtm.matchAmount)}</strong>
                    </p>
                  </div>

                  {userOwnsRtm ? (
                    <div className="flex w-full gap-3 sm:w-auto">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => runAction(() => api.resolveRtm(auctionId, 'USE'), { isHumanBid: true })}
                        className="flex-1 rounded-xl bg-purple-600 px-6 py-3 font-display text-base font-extrabold uppercase tracking-wider text-white hover:bg-purple-500 sm:flex-initial"
                      >
                        Confirm RTM
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => runAction(() => api.resolveRtm(auctionId, 'DECLINE'))}
                        className="flex-1 rounded-xl border border-white/20 bg-black/40 px-6 py-3 font-display text-base font-bold uppercase tracking-wider text-slate-200 sm:flex-initial"
                      >
                        Decline RTM
                      </button>
                    </div>
                  ) : userMustCounterRaise ? (
                    <div className="flex w-full gap-3 sm:w-auto">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          runAction(
                            () => api.resolveRtm(auctionId, 'COUNTER_RAISE', pendingRtm.matchAmount + 5_000_000),
                            { isHumanBid: true }
                          )
                        }
                        className="flex-1 rounded-xl bg-amber-400 px-6 py-3 font-display text-base font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-300 sm:flex-initial"
                      >
                        Counter-Raise (+₹50 L)
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => runAction(() => api.resolveRtm(auctionId, 'PASS_RAISE'))}
                        className="flex-1 rounded-xl border border-white/20 bg-black/40 px-6 py-3 font-display text-base font-bold uppercase tracking-wider text-slate-200 sm:flex-initial"
                      >
                        Pass Raise
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs font-semibold text-purple-200 animate-pulse">
                      Rival franchise reviewing RTM decision with the auctioneer...
                    </p>
                  )}
                </div>
              ) : auction.status === 'PLAYER_SOLD' ? (
                <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
                  <div className="inline-flex items-center gap-2 font-display text-2xl font-extrabold uppercase text-emerald-300">
                    <CheckCircle2 className="h-6 w-6" /> SOLD to {highestBidderSquad?.franchiseCode} ·{' '}
                    {formatINR(currentLot.currentBid)}
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 animate-pulse">
                    Auctioneer bringing next player onto the stage...
                  </span>
                </div>
              ) : auction.status === 'PLAYER_UNSOLD' ? (
                <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
                  <div className="inline-flex items-center gap-2 font-display text-2xl font-extrabold uppercase text-rose-300">
                    <XCircle className="h-6 w-6" /> UNSOLD · {currentPlayer?.player?.name}
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 animate-pulse">
                    Auctioneer advancing to next lot automatically...
                  </span>
                </div>
              ) : (
                <div className="grid items-center gap-4 lg:grid-cols-12">
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-black/50 px-4 py-2.5 lg:col-span-5">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Current Highest Bid
                      </p>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="font-display text-3xl font-extrabold text-amber-300 tabular-nums">
                          {formatINR(currentLot.currentBid || 0)}
                        </span>
                        {highestBidderSquad && (
                          <FranchiseBadge
                            franchise={highestBidderSquad.franchiseId}
                            code={highestBidderSquad.franchiseCode}
                            size="xs"
                          />
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Next Valid Bid
                      </p>
                      <p className="font-display text-2xl font-extrabold text-blue-300 tabular-nums">
                        {nextBidAmount ? formatINR(nextBidAmount) : '—'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-12 gap-3 lg:col-span-7">
                    <button
                      type="button"
                      disabled={!canBid || busyAction}
                      onClick={() => runAction(() => api.placeBid(auctionId, nextBidAmount), { isHumanBid: true })}
                      className="col-span-8 rounded-xl bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 py-3.5 font-display text-xl font-extrabold uppercase tracking-wider text-white shadow-[0_10px_28px_-8px_rgba(37,99,235,0.65)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 sm:text-2xl"
                    >
                      {bidButtonLabel}
                    </button>

                    <button
                      type="button"
                      disabled={busyAction || userIsHighest || userPassed || auction.status !== 'IN_PROGRESS'}
                      onClick={() => runAction(() => api.passLot(auctionId))}
                      className="col-span-4 rounded-xl border border-white/20 bg-black/50 py-3.5 font-display text-base font-extrabold uppercase tracking-wider text-slate-200 hover:border-rose-400 hover:text-rose-200 disabled:opacity-40"
                    >
                      Pass [P]
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Slide-Over Hall Activity & On-Deck Drawer */}
          {drawerOpen && (
            <aside
              className="fixed inset-y-0 right-0 z-40 w-full max-w-md overflow-y-auto border-l border-white/15 bg-[#070D1D]/98 p-5 shadow-2xl backdrop-blur-md space-y-5"
              aria-label="Hall feed and upcoming players"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h2 className="font-display text-lg font-extrabold uppercase text-white">
                  Hall Feed &amp; On Deck
                </h2>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close feed drawer"
                  className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <h3 className="font-display text-xs font-bold uppercase tracking-widest text-slate-400">
                  Recent Bids
                </h3>
                {!recentBids || recentBids.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">Awaiting first paddle raise...</p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {recentBids.map((b) => (
                      <div
                        key={b._id}
                        className="flex items-center justify-between rounded-lg border border-white/5 bg-black/45 px-3 py-1.5 text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-display text-sm font-bold text-white">{b.franchiseCode}</span>{' '}
                          <span className="text-[10px] uppercase text-slate-400">
                            {b.isHuman ? 'YOUR TABLE' : b.bidType === 'RTM_MATCH' ? 'RTM' : 'AI TABLE'}
                          </span>
                          {b.aiReasoning && <p className="truncate text-[10px] text-slate-500">{b.aiReasoning}</p>}
                        </div>
                        <span className="font-display text-base font-bold text-amber-300 tabular-nums">
                          {formatINR(b.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-display text-xs font-bold uppercase tracking-widest text-slate-400">
                  On Deck ({setsSummary?.length || 0} Sets)
                </h3>
                <div className="mt-2 space-y-1.5">
                  {(upcomingPlayers || []).map((up) => (
                    <button
                      key={up.auctionPlayerId}
                      type="button"
                      onClick={() => setProfilePlayer(up.player)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/5 bg-black/45 px-3 py-2 text-left text-xs hover:border-blue-400"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <PlayerAvatar player={up.player} size="xs" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{up.player?.name}</p>
                          <p className="text-[10px] text-slate-400">
                            {getCountryFlag(up.player?.country)} {formatRoleLabel(up.player?.role)} · {up.setName}
                          </p>
                        </div>
                      </div>
                      <span className="font-display text-sm font-bold text-amber-300 tabular-nums">
                        {formatINR(up.basePrice)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {Array.isArray(unsoldPlayers) && unsoldPlayers.length > 0 && (
                <div>
                  <h3 className="font-display text-xs font-bold uppercase tracking-widest text-rose-300">
                    Unsold List ({progressCounts?.UNSOLD || unsoldPlayers.length})
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {unsoldPlayers.map((up) => (
                      <button
                        key={up.auctionPlayerId}
                        type="button"
                        onClick={() => setProfilePlayer(up.player)}
                        className="inline-flex items-center gap-1.5 rounded border border-rose-500/20 bg-rose-950/25 px-2 py-1 text-[11px] text-rose-200 hover:border-rose-400"
                      >
                        {up.player?.name} ({formatINR(up.basePrice)})
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {profilePlayer && (
        <PlayerProfileModal
          player={profilePlayer}
          basePriceOverride={
            profilePlayer._id === currentPlayer?.player?._id ? currentPlayer.basePrice : null
          }
          onClose={() => setProfilePlayer(null)}
        />
      )}
    </div>
  );
}
