/**
 * Integer INR currency helpers.
 * All monetary values are stored and calculated strictly in integer Rupees.
 */

export const RUPEE = 1;
export const THOUSAND = 1_000;
export const LAKH = 100_000;
export const CRORE = 10_000_000;

export const DEFAULT_MEGA_PURSE = 120 * CRORE; // ₹120 Crore

export function assertIntegerRupees(value, fieldName = 'amount') {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(`${fieldName} must be a non-negative integer in INR rupees`);
  }
  return value;
}

export function croresToRupees(crores) {
  return Math.round(crores * CRORE);
}

export function lakhsToRupees(lakhs) {
  return Math.round(lakhs * LAKH);
}

export function formatINR(rupees) {
  if (!Number.isFinite(rupees)) return '₹0';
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
