import { useState } from 'react';
import { resolveFranchiseAsset } from '../config/franchiseRegistry.js';

const LOGO_HEIGHT_MAP = {
  xs: 'h-6',
  sm: 'h-7',
  md: 'h-9',
  lg: 'h-12',
  xl: 'h-16',
};

const TEXT_SIZE_MAP = {
  xs: 'px-2 py-0.5 text-[11px]',
  sm: 'px-2.5 py-1 text-xs',
  md: 'px-3 py-1 text-sm',
  lg: 'px-3.5 py-1.5 text-base',
  xl: 'px-4 py-2 text-xl',
};

/**
 * Renders an official franchise logo <img> cleanly when a logoUrl is present in
 * FRANCHISE_ASSET_REGISTRY or the database record, falling back silently to null
 * if omitted or blocked on load.
 */
export function FranchiseLogo({ franchise, code, className = 'h-7 w-auto' }) {
  const [imgError, setImgError] = useState(false);
  const asset = resolveFranchiseAsset(franchise, code);
  if (!asset.logoUrl || imgError) return null;

  return (
    <img
      src={asset.logoUrl}
      alt={`${asset.officialName} official logo`}
      onError={() => setImgError(true)}
      className={`object-contain shrink-0 ${className}`}
    />
  );
}

/**
 * Broadcast-grade Franchise Identity component backed by FRANCHISE_ASSET_REGISTRY.
 * - When a logo URL exists and loads, renders the clean transparent <img>.
 * - When proprietary logos are omitted or unavailable, renders an authentic
 *   horizontal jersey-stripe broadcast nameplate.
 */
export function FranchiseBadge({
  franchise,
  code,
  size = 'md',
  showFullName = false,
  className = '',
}) {
  const [imgError, setImgError] = useState(false);
  const asset = resolveFranchiseAsset(franchise, code);
  const hasLogo = Boolean(asset.logoUrl) && !imgError;

  if (hasLogo) {
    const heightClass = LOGO_HEIGHT_MAP[size] || LOGO_HEIGHT_MAP.md;
    return (
      <span className={`inline-flex shrink-0 items-center gap-2 ${className}`} title={asset.officialName}>
        <img
          src={asset.logoUrl}
          alt={`${asset.officialName} official logo`}
          onError={() => setImgError(true)}
          className={`w-auto object-contain shrink-0 ${heightClass}`}
        />
        <span className="font-display text-xs font-extrabold uppercase tracking-wider text-white">
          {asset.code}
        </span>
        {showFullName && (
          <span className="border-l border-white/15 pl-2 font-display font-bold uppercase tracking-wide text-slate-100">
            {asset.officialName}
          </span>
        )}
      </span>
    );
  }

  const textSizing = TEXT_SIZE_MAP[size] || TEXT_SIZE_MAP.md;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-2 border border-white/15 bg-[#0A1124]/95 font-display font-extrabold uppercase tracking-wider text-white select-none ${textSizing} ${className}`}
      style={{
        borderLeftWidth: '4px',
        borderLeftColor: asset.primaryColor,
        boxShadow: `inset 2px 0 12px -6px ${asset.primaryColor}`,
      }}
      title={asset.officialName}
    >
      <span style={{ color: asset.displayColor }}>{asset.code}</span>
      {showFullName && (
        <span className="border-l border-white/15 pl-2 font-bold tracking-wide text-slate-100">
          {asset.officialName}
        </span>
      )}
    </span>
  );
}
