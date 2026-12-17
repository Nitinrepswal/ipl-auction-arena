const DEVICE_ID_STORAGE_KEY = 'ipl_arena_device_id_v1';
const DEVICE_AUCTIONS_STORAGE_KEY = 'ipl_arena_device_auctions_v1';

function generateDeviceId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `dev_${crypto.randomUUID()}`;
    }
  } catch {
    // Fallback below
  }
  return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Returns a persistent unique identifier scoped strictly to this browser/device.
 * No login or user account is required.
 */
export function getOrCreateDeviceId() {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim()) {
      return existing.trim();
    }
    const created = generateDeviceId();
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return generateDeviceId();
  }
}

export function getDeviceAuctionIds() {
  try {
    const raw = localStorage.getItem(DEVICE_AUCTIONS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function recordDeviceAuction(auctionId) {
  if (!auctionId) return;
  try {
    const idStr = String(auctionId);
    const current = getDeviceAuctionIds().filter((id) => id !== idStr);
    const updated = [idStr, ...current].slice(0, 50);
    localStorage.setItem(DEVICE_AUCTIONS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota / restricted storage errors
  }
}

export function clearLocalDeviceAuctions() {
  try {
    localStorage.removeItem(DEVICE_AUCTIONS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
