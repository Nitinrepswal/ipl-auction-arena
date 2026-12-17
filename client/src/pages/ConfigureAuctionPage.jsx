import { ArrowLeft, ArrowRight, Check, CheckCircle2, Play, Shield, Sliders, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { FranchiseBadge } from '../components/FranchiseBadge.jsx';
import { GameBackdrop } from '../components/GameBackdrop.jsx';
import { GameTopBar } from '../components/GameTopBar.jsx';
import { PoolPreviewPanel } from '../components/PoolPreviewPanel.jsx';
import { CardGridSkeleton, ErrorState } from '../components/StateBlocks.jsx';
import { useAuctionSetup } from '../context/AuctionSetupContext.jsx';
import { CRORE, formatINR } from '../utils/currency.js';

const STEPS = [
  'Franchise',
  'Format',
  'AI Difficulty',
  'Rules',
  'Review',
  'Launch',
];

export function ConfigureAuctionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { selectedFranchise, preferredFormat, selectFranchise, setPreferredFormat } = useAuctionSetup();

  const [step, setStep] = useState(1);
  const [franchises, setFranchises] = useState([]);
  const [seasons, setSeasons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  // Wizard configuration state
  const [franchiseCode, setFranchiseCode] = useState(selectedFranchise?.code || '');
  const requestedSeason = searchParams.get('season')?.toUpperCase() || '';
  const initialFormat = searchParams.get('format')?.toUpperCase() === 'MINI' ? 'MINI' : preferredFormat || 'MINI';
  const [format, setFormat] = useState(initialFormat);
  const [seasonCode, setSeasonCode] = useState(
    requestedSeason || (initialFormat === 'MINI' ? 'IPL_2027_OFFICIAL' : 'CUSTOM_MEGA')
  );
  const [difficulty, setDifficulty] = useState('MEDIUM');
  const [rules, setRules] = useState({
    startingPurseCr: initialFormat === 'MINI' ? 130 : 120,
    minSquadSize: 18,
    maxSquadSize: 25,
    maxOverseas: 8,
    maxPlayingXIOverseas: 4,
    lotDurationSeconds: 15,
    bidExtensionSeconds: 8,
    rtmEnabled: initialFormat === 'MEGA',
  });

  const [validationError, setValidationError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.getFranchises(), api.getSeasons().catch(() => ({ data: [] }))])
      .then(([franRes, seasonRes]) => {
        if (!active) return;
        const list = Array.isArray(franRes.data) ? franRes.data : [];
        const seasonList = Array.isArray(seasonRes?.data) ? seasonRes.data : [];
        setFranchises(list);
        setSeasons(seasonList);
        if (!franchiseCode && list.length > 0) {
          setFranchiseCode(selectedFranchise?.code || list[0].code);
        }
      })
      .catch((err) => {
        if (active) setLoadError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [franchiseCode, selectedFranchise]);

  const activeSeason = seasons.find((s) => s.code === seasonCode) || null;

  const chosenFranchise = franchises.find((f) => f.code === franchiseCode) || selectedFranchise;

  const validateRules = () => {
    if (!franchiseCode) return 'Please select a franchise.';
    if (rules.startingPurseCr < 20 || rules.startingPurseCr > 300) {
      return 'Starting purse must be between ₹20 Cr and ₹300 Cr.';
    }
    if (rules.minSquadSize < 11 || rules.minSquadSize > rules.maxSquadSize) {
      return 'Minimum squad size must be at least 11 and <= maximum squad size.';
    }
    if (rules.maxSquadSize > 30) {
      return 'Maximum squad size cannot exceed 30.';
    }
    if (rules.maxOverseas < 1 || rules.maxOverseas > 12) {
      return 'Max overseas players must be between 1 and 12.';
    }
    if (rules.maxPlayingXIOverseas < 1 || rules.maxPlayingXIOverseas > rules.maxOverseas) {
      return 'Playing XI overseas limit must be between 1 and Max Squad Overseas.';
    }
    return '';
  };

  const handleNext = () => {
    if (step === 4) {
      const err = validateRules();
      if (err) {
        setValidationError(err);
        return;
      }
    }
    setValidationError('');
    setStep((s) => Math.min(6, s + 1));
  };

  const handleCreateAuction = async ({ autoStart = true } = {}) => {
    const err = validateRules();
    if (err) {
      setValidationError(err);
      return;
    }

    setSubmitting(true);
    setValidationError('');
    try {
      if (chosenFranchise) {
        selectFranchise(chosenFranchise);
      }
      setPreferredFormat(format);

      const createRes = await api.createAuction({
        userFranchiseCode: franchiseCode,
        seasonCode,
        format,
        difficulty,
        configOverrides: {
          startingPurse: Math.round(rules.startingPurseCr * CRORE),
          minSquadSize: Number(rules.minSquadSize),
          maxSquadSize: Number(rules.maxSquadSize),
          maxOverseas: Number(rules.maxOverseas),
          maxPlayingXIOverseas: Number(rules.maxPlayingXIOverseas),
          lotDurationSeconds: Number(rules.lotDurationSeconds),
          bidExtensionSeconds: Number(rules.bidExtensionSeconds),
          rtmEnabled: format === 'MEGA' ? Boolean(rules.rtmEnabled) : false,
        },
      });

      const auctionId = createRes.data.auction._id;
      if (autoStart) {
        await api.startAuction(auctionId);
      }
      navigate(`/auctions/${auctionId}/room`);
    } catch (apiErr) {
      setValidationError(apiErr.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <CardGridSkeleton count={6} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <ErrorState title="Could not load configuration data" message={loadError} />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#04060d] text-slate-100">
      <GameBackdrop accentColor={chosenFranchise?.primaryColor || '#f59e0b'} />
      <GameTopBar title="Pre-Auction Match Lobby" backTo="/franchises" backLabel="Franchise Select" />
      <div className="relative z-10 mx-auto max-w-5xl space-y-7 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-400">
          Pre-Auction War Room
        </p>
        <h1 className="mt-1 font-display text-4xl font-black uppercase italic text-white">Match Setup</h1>
      </div>

      {/* Stepper */}
      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {STEPS.map((label, idx) => {
          const num = idx + 1;
          const active = step === num;
          const done = step > num;
          return (
            <li key={label}>
              <button
                type="button"
                onClick={() => num <= step && setStep(num)}
                className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  active
                    ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                    : done
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-slate-800 bg-[#0B1224] text-slate-500'
                }`}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px]">
                  {done ? <Check className="h-3 w-3" /> : num}
                </span>
                <span className="truncate">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="rounded-3xl border border-slate-800 bg-[#0C1327] p-6 sm:p-8">
        {/* Step 1: Select Franchise */}
        {step === 1 && (
          <div className="space-y-5">
            <h2 className="font-display text-xl font-bold text-white">1. Select Your IPL Franchise</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {franchises.map((f) => {
                const selected = f.code === franchiseCode;
                return (
                  <button
                    key={f.code}
                    type="button"
                    onClick={() => setFranchiseCode(f.code)}
                    className={`flex flex-col items-center rounded-2xl border p-3.5 text-center transition ${
                      selected
                        ? 'border-amber-400 bg-[#152042] ring-2 ring-amber-400/40'
                        : 'border-slate-800 bg-[#070B16] hover:border-slate-600'
                    }`}
                  >
                    <FranchiseBadge franchise={f} size="md" />
                    <span className="mt-2 text-[11px] font-semibold text-slate-200 line-clamp-1">{f.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Select Format & Verified Season Ruleset */}
        {step === 2 && (
          <div className="space-y-5">
            <h2 className="font-display text-xl font-bold text-white">2. Choose Format &amp; IPL Season Ruleset</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                {
                  id: 'MINI',
                  defaultSeason: 'IPL_2027_OFFICIAL',
                  title: 'TATA IPL 2027 Official Season',
                  desc: 'Authentic 2027 Season Auction: 184 verified retained players locked on their franchises, exact BCCI remaining purses (₹297.95 Cr), and the official 296-player auction list.',
                },
                {
                  id: 'MEGA',
                  defaultSeason: 'CUSTOM_MEGA',
                  title: 'Custom Fantasy Mega Auction',
                  desc: 'Open fantasy draft combining the 296 IPL 2027 auction players with 184 retained & historical stars (450+ pool), ₹120 Cr purse, Retentions, and RTM.',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setFormat(opt.id);
                    const matched =
                      seasons.find((s) => s.code === opt.defaultSeason) ||
                      seasons.find((s) => s.defaultFormat === opt.id);
                    const nextCode = matched?.code || opt.defaultSeason;
                    setSeasonCode(nextCode);
                    setRules((r) => ({
                      ...r,
                      startingPurseCr: matched?.rulePreset?.startingPurse
                        ? Math.round(matched.rulePreset.startingPurse / CRORE)
                        : opt.id === 'MINI'
                          ? 125
                          : 120,
                      rtmEnabled: matched?.rulePreset?.rtmEnabled ?? opt.id === 'MEGA',
                    }));
                  }}
                  className={`rounded-2xl border p-5 text-left transition ${
                    format === opt.id
                      ? 'border-blue-500 bg-blue-600/15 ring-2 ring-blue-500/30'
                      : 'border-slate-800 bg-[#070B16] hover:border-slate-600'
                  }`}
                >
                  <p className="font-display text-lg font-bold text-white">{opt.title}</p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">{opt.desc}</p>
                </button>
              ))}
            </div>

            {seasons.filter((s) => s.defaultFormat === format).length > 0 && (
              <div className="space-y-2.5 pt-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Season Rule &amp; Roster Profile
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {seasons
                    .filter((s) => s.defaultFormat === format)
                    .map((s) => (
                      <button
                        key={s.code}
                        type="button"
                        onClick={() => {
                          setSeasonCode(s.code);
                          setRules((r) => ({
                            ...r,
                            startingPurseCr: Math.round((s.rulePreset?.startingPurse || 120 * CRORE) / CRORE),
                            rtmEnabled: Boolean(s.rulePreset?.rtmEnabled),
                          }));
                        }}
                        className={`rounded-xl border p-4 text-left transition ${
                          seasonCode === s.code
                            ? 'border-amber-400 bg-amber-400/10'
                            : 'border-slate-800 bg-[#070B16] hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-white">{s.name}</span>
                          <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            {s.rosterPreset?.length ? `${s.rosterPreset.length} Retained` : 'Open Pool'}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                          {s.isOfficialRuleNote}
                        </p>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {activeSeason?.rulesMetadata?.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#070B16] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-300">
                    Regulation Verification Ledger
                  </span>
                  {activeSeason.officialSourceUrl && (
                    <a
                      href={activeSeason.officialSourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-amber-300 underline hover:text-amber-200"
                    >
                      Official IPL Source
                    </a>
                  )}
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {activeSeason.rulesMetadata.slice(0, 4).map((rm) => (
                    <div key={rm.ruleName} className="rounded-lg border border-slate-800/80 bg-[#0B1224] px-3 py-2 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{rm.ruleName}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                            rm.verificationStatus === 'VERIFIED'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {rm.verificationStatus}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-400">{rm.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 3: Select AI Difficulty */}
        {step === 3 && (
          <div className="space-y-5">
            <h2 className="font-display text-xl font-bold text-white">3. Select AI Rival Difficulty</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                {
                  id: 'EASY',
                  title: 'Easy',
                  desc: 'Conservative rival ceilings and simpler valuation without scarcity pressure.',
                },
                {
                  id: 'MEDIUM',
                  title: 'Medium',
                  desc: 'Balanced squad-aware AI bidding, purse pacing, and competitive marquee wars.',
                },
                {
                  id: 'HARD',
                  title: 'Hard',
                  desc: 'Aggressive scarcity pricing, tight reserve discipline, and dynamic star ceilings.',
                },
              ].map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setDifficulty(tier.id)}
                  className={`rounded-2xl border p-5 text-left transition ${
                    difficulty === tier.id
                      ? 'border-purple-500 bg-purple-600/15 ring-2 ring-purple-500/30'
                      : 'border-slate-800 bg-[#070B16] hover:border-slate-600'
                  }`}
                >
                  <p className="font-display text-lg font-bold text-white">{tier.title}</p>
                  <p className="mt-2 text-xs text-slate-300">{tier.desc}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 4: Configure Rules */}
        {step === 4 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-blue-400" />
              <h2 className="font-display text-xl font-bold text-white">4. Configure Simulation Rules</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-300">Starting Purse (₹ Crore)</span>
                <input
                  type="number"
                  min={20}
                  max={300}
                  value={rules.startingPurseCr}
                  onChange={(e) => setRules({ ...rules, startingPurseCr: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-700 bg-[#070B16] px-3 py-2.5 text-sm text-white"
                />
              </label>
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-300">Min Squad Size</span>
                <input
                  type="number"
                  min={11}
                  max={25}
                  value={rules.minSquadSize}
                  onChange={(e) => setRules({ ...rules, minSquadSize: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-700 bg-[#070B16] px-3 py-2.5 text-sm text-white"
                />
              </label>
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-300">Max Squad Size</span>
                <input
                  type="number"
                  min={15}
                  max={30}
                  value={rules.maxSquadSize}
                  onChange={(e) => setRules({ ...rules, maxSquadSize: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-700 bg-[#070B16] px-3 py-2.5 text-sm text-white"
                />
              </label>
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-300">Max Overseas in Squad</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={rules.maxOverseas}
                  onChange={(e) => setRules({ ...rules, maxOverseas: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-700 bg-[#070B16] px-3 py-2.5 text-sm text-white"
                />
              </label>
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-300">Max Overseas in Playing XI</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={rules.maxPlayingXIOverseas}
                  onChange={(e) => setRules({ ...rules, maxPlayingXIOverseas: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-700 bg-[#070B16] px-3 py-2.5 text-sm text-white"
                />
              </label>
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-300">Lot Countdown (Seconds)</span>
                <input
                  type="number"
                  min={8}
                  max={60}
                  value={rules.lotDurationSeconds}
                  onChange={(e) => setRules({ ...rules, lotDurationSeconds: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-700 bg-[#070B16] px-3 py-2.5 text-sm text-white"
                />
              </label>
            </div>

            {format === 'MEGA' && (
              <label className="inline-flex items-center gap-2.5 text-sm text-slate-200">
                <input
                  type="checkbox"
                  checked={rules.rtmEnabled}
                  onChange={(e) => setRules({ ...rules, rtmEnabled: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-600"
                />
                Enable Right-to-Match (RTM) cards for Mega Auction
              </label>
            )}
          </div>
        )}

        {/* Step 5: Review */}
        {step === 5 && (
          <div className="space-y-5">
            <h2 className="font-display text-xl font-bold text-white">5. Review Configuration</h2>
            <div className="grid gap-3 rounded-2xl border border-slate-800 bg-[#070B16] p-5 text-sm sm:grid-cols-2">
              <div className="flex justify-between sm:block">
                <span className="text-slate-400">Franchise</span>
                <p className="font-bold text-white">{chosenFranchise?.name || franchiseCode}</p>
              </div>
              <div className="flex justify-between sm:block">
                <span className="text-slate-400">Format &amp; Difficulty</span>
                <p className="font-bold text-blue-300">
                  {format} · {difficulty}
                </p>
              </div>
              <div className="flex justify-between sm:block">
                <span className="text-slate-400">Starting Purse</span>
                <p className="font-bold text-amber-300 tabular-nums">
                  {formatINR(Math.round(rules.startingPurseCr * CRORE))}
                </p>
              </div>
              <div className="flex justify-between sm:block">
                <span className="text-slate-400">Squad &amp; Overseas Caps</span>
                <p className="font-bold text-white tabular-nums">
                  {rules.minSquadSize}–{rules.maxSquadSize} Players · Max {rules.maxOverseas} OS ({rules.maxPlayingXIOverseas}{' '}
                  in XI)
                </p>
              </div>
            </div>

            <PoolPreviewPanel seasonCode={seasonCode} />
          </div>
        )}

        {/* Step 6: Launch */}
        {step === 6 && (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
              <Sparkles className="h-7 w-7" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">6. Ready to Enter the Auction Room</h2>
            <p className="mx-auto max-w-lg text-sm text-slate-300">
              Launch immediately into live bidding, or open in Ready mode first to configure{' '}
              {format === 'MEGA' ? 'Mega Retentions' : 'Mini Squad Releases'} before the first gavel drops.
            </p>

            <div className="flex flex-col justify-center gap-3 pt-2 sm:flex-row">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleCreateAuction({ autoStart: true })}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-7 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                {submitting ? 'Creating Auction...' : 'Create & Start Auction'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleCreateAuction({ autoStart: false })}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#070B16] px-6 py-3.5 text-sm font-bold text-slate-200 hover:border-blue-400 disabled:opacity-50"
              >
                <Shield className="h-4 w-4 text-blue-400" />
                Open Pre-Start Setup ({format === 'MEGA' ? 'Retentions' : 'Releases'})
              </button>
            </div>
          </div>
        )}

        {validationError && (
          <p role="alert" className="mt-4 rounded-xl bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-300">
            {validationError}
          </p>
        )}

        {/* Navigation footer */}
        <div className="mt-8 flex items-center justify-between border-t border-slate-800 pt-5">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

          {step < 6 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-500"
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> Validated &amp; Ready
            </span>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
