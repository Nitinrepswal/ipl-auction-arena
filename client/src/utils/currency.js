export const LAKH = 100_000;
export const CRORE = 10_000_000;

export function formatINR(rupees) {
  if (typeof rupees !== 'number' || !Number.isFinite(rupees)) return '₹0';
  if (rupees >= CRORE) {
    const cr = rupees / CRORE;
    const formatted = Number.isInteger(cr) ? cr.toString() : cr.toFixed(2).replace(/\.?0+$/, '');
    return `₹${formatted} Cr`;
  }
  if (rupees >= LAKH) {
    const l = rupees / LAKH;
    const formatted = Number.isInteger(l) ? l.toString() : l.toFixed(2).replace(/\.?0+$/, '');
    return `₹${formatted} L`;
  }
  return `₹${rupees.toLocaleString('en-IN')}`;
}

export function formatRoleLabel(role) {
  const map = {
    BATTER: 'Batter',
    WICKETKEEPER: 'Wicketkeeper',
    ALL_ROUNDER: 'All-Rounder',
    FAST_BOWLER: 'Fast Bowler',
    SPIN_BOWLER: 'Spin Bowler',
  };
  return map[role] || role;
}

export function formatPersonalityLabel(personality) {
  return String(personality || '')
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
