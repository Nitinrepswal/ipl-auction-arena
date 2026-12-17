import { useState } from 'react';
import { assetUrl } from '../utils/assetUrl.js';

const COUNTRY_FLAGS = {
  India: '🇮🇳',
  Australia: '🇦🇺',
  England: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  'South Africa': '🇿🇦',
  'New Zealand': '🇳🇿',
  'West Indies': '🌴',
  Afghanistan: '🇦🇫',
  'Sri Lanka': '🇱🇰',
  Bangladesh: '🇧🇩',
  Zimbabwe: '🇿🇼',
  Ireland: '🇮🇪',
};

export function getCountryFlag(country) {
  return COUNTRY_FLAGS[country] || '';
}

export function getPlayerInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'IPL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatVerifiedStatsSummary(player) {
  const overallBat = player?.stats?.batting?.overall;
  const overallBowl = player?.stats?.bowling?.overall;
  const hasBat = overallBat && overallBat.matches !== null && overallBat.runs !== null;
  const hasBowl = overallBowl && overallBowl.matches !== null && (overallBowl.wickets ?? 0) > 0;

  if (!hasBat && !hasBowl) {
    return {
      available: false,
      label: 'Data unavailable',
      source: player?.stats?.source || 'Data unavailable',
      seasonContext: player?.stats?.seasonContext || 'Unavailable',
    };
  }

  const parts = [];
  if (hasBat) {
    parts.push(
      `Mat ${overallBat.matches} · Runs ${overallBat.runs} · Avg ${overallBat.average ?? '—'} · SR ${overallBat.strikeRate ?? '—'}`
    );
  }
  if (hasBowl) {
    parts.push(`Wkts ${overallBowl.wickets} · Econ ${overallBowl.economy ?? '—'} (${overallBowl.bestFigures ?? '—'})`);
  }

  return {
    available: true,
    label: parts.join(' | '),
    source: player?.stats?.source || 'Cricsheet IPL Dataset',
    seasonContext: player?.stats?.seasonContext || 'IPL Career',
  };
}

const SIZE_CLASSES = {
  xs: 'h-8 w-8 text-[10px]',
  sm: 'h-10 w-10 text-xs',
  md: 'h-14 w-14 text-sm',
  lg: 'h-24 w-24 text-xl',
  xl: 'h-36 w-36 text-3xl',
  '2xl': 'h-44 w-44 text-4xl sm:h-48 sm:w-48',
};

export function PlayerAvatar({ player, size = 'md', shape = 'circle', lazy = false, className = '' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const imageUrl = assetUrl(player?.imageUrl);
  const name = player?.name || 'IPL Player';
  const showImage = Boolean(imageUrl) && !imgFailed;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const shapeClass = shape === 'portrait' ? 'rounded-xl' : 'rounded-full';

  return (
    <div
      className={`relative shrink-0 overflow-hidden ${shapeClass} border border-white/25 bg-gradient-to-b from-blue-600/35 to-slate-950 flex items-center justify-center font-display font-extrabold text-slate-100 select-none ${sizeClass} ${className}`}
      title={
        showImage && player?.imageAttribution
          ? `${name} · Photo (${player.imageSource || 'Wikimedia Commons'}): ${player.imageAttribution}`
          : `${name} (No open-license portrait cached)`
      }
    >
      {showImage ? (
        <img
          src={imageUrl}
          alt={name}
          loading={lazy ? 'lazy' : 'eager'}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <span aria-label={`${name} avatar fallback`}>{getPlayerInitials(name)}</span>
      )}
    </div>
  );
}
