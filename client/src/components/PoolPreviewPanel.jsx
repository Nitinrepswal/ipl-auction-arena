import { Layers, ShieldCheck, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { formatINR, formatRoleLabel } from '../utils/currency.js';

export function PoolPreviewPanel({ seasonCode = 'IPL_2027_OFFICIAL', onSelectSet = null, activeSet = '' }) {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getPoolSummary(seasonCode)
      .then((res) => {
        if (active) setSummary(res.data || null);
      })
      .catch(() => {
        if (active) setSummary(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [seasonCode]);

  if (loading) {
    return (
      <div className="border border-white/10 bg-[#070D1D] p-4 text-xs text-slate-400">
        Loading auction pool preview...
      </div>
    );
  }

  if (!summary) return null;

  return (
    <div className="space-y-4 border border-amber-400/30 bg-[#060C1B]/95 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-400">
            Official Pool Preview · {summary.seasonCode}
          </p>
          <h3 className="font-display text-xl font-extrabold uppercase text-white">{summary.seasonName}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 font-display font-bold text-emerald-300 tabular-nums">
            <Users className="mr-1 inline h-3.5 w-3.5" />
            {summary.totalEligible} Auction Eligible
          </span>
          {summary.retainedExcludedCount > 0 && (
            <span className="border border-blue-400/40 bg-blue-500/15 px-3 py-1 font-display font-bold text-blue-200 tabular-nums">
              <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
              {summary.retainedExcludedCount} Retained Excluded
            </span>
          )}
        </div>
      </div>

      {/* Role + Nationality + Classification Breakdown */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="border border-white/10 bg-black/45 p-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">By Playing Role</p>
          <div className="mt-2 space-y-1 text-xs tabular-nums">
            {Object.entries(summary.byRole || {}).map(([roleKey, count]) => (
              <div key={roleKey} className="flex justify-between text-slate-200">
                <span>{formatRoleLabel(roleKey)}</span>
                <strong className="text-white">{count}</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="border border-white/10 bg-black/45 p-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Origin &amp; Cap Tier</p>
          <div className="mt-2 space-y-1 text-xs tabular-nums">
            <div className="flex justify-between text-slate-200">
              <span>Indian Players</span>
              <strong className="text-emerald-300">{summary.byNationality?.indian ?? 0}</strong>
            </div>
            <div className="flex justify-between text-slate-200">
              <span>Overseas Players</span>
              <strong className="text-purple-300">{summary.byNationality?.overseas ?? 0}</strong>
            </div>
            <div className="mt-2 border-t border-white/10 pt-2 flex justify-between text-slate-200">
              <span>Capped / Uncapped / Assoc</span>
              <strong className="text-amber-300">
                {summary.byClassification?.capped ?? 0} / {summary.byClassification?.uncapped ?? 0} /{' '}
                {summary.byClassification?.associate ?? 0}
              </strong>
            </div>
          </div>
        </div>

        <div className="border border-white/10 bg-black/45 p-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Reserve Base Prices</p>
          <div className="mt-2 flex flex-wrap gap-1.5 tabular-nums">
            {(summary.byBasePrice || []).map((tier) => (
              <span
                key={tier.lakhs}
                className="border border-white/10 bg-[#0B142C] px-2 py-1 text-[11px] text-slate-200"
              >
                <strong className="text-amber-300">{formatINR(tier.amountINR)}</strong>: {tier.count}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Ordered Auction Sets */}
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
          <Layers className="h-3.5 w-3.5 text-amber-400" />
          Official Auction Set Order ({summary.sets?.length || 0} Sets)
        </p>
        <div className="flex flex-wrap gap-1.5">
          {(summary.sets || []).map((s) => (
            <button
              key={s.setCode}
              type="button"
              disabled={!onSelectSet}
              onClick={() => onSelectSet && onSelectSet(activeSet === s.setCode ? '' : s.setCode)}
              className={`border px-2 py-1 text-[10px] font-bold uppercase tabular-nums transition ${
                activeSet === s.setCode
                  ? 'border-amber-400 bg-amber-400 text-slate-950'
                  : 'border-white/10 bg-black/50 text-slate-300 hover:border-amber-400/50 disabled:cursor-default'
              }`}
            >
              {s.setCode} ({s.count})
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
