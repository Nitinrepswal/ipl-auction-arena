import { browserAuctionEngine } from '../engine/browserAuctionEngine.js';
import {
  clearLocalDeviceAuctions,
  getOrCreateDeviceId,
  recordDeviceAuction,
} from '../utils/deviceStorage.js';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';
const IS_VITEST = import.meta.env.MODE === 'test';
const HAS_EXPLICIT_REMOTE_API = Boolean(import.meta.env.VITE_API_BASE_URL);
const FORCE_STATIC_ENGINE =
  !IS_VITEST &&
  (import.meta.env.VITE_STATIC_MODE === 'true' ||
    (!HAS_EXPLICIT_REMOTE_API &&
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('.github.io')));

let backendAvailablePromise = null;

async function shouldUseStaticEngine() {
  if (IS_VITEST) return false;
  if (FORCE_STATIC_ENGINE) return true;
  if (!backendAvailablePromise) {
    backendAvailablePromise = fetch(`${API_BASE}/health`)
      .then(async (res) => {
        if (!res.ok) return false;
        const json = await res.json().catch(() => null);
        return Boolean(json?.success);
      })
      .catch(() => false);
  }
  const backendUp = await backendAvailablePromise;
  return !backendUp;
}

async function request(path, options = {}) {
  const deviceId = getOrCreateDeviceId();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      'X-Device-Id': deviceId,
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.success) {
    const message = payload?.error?.message || `Request failed with status ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.code = payload?.error?.code || 'API_ERROR';
    throw error;
  }

  return payload;
}

export const api = {
  getHealth: async () => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.getHealth();
    return request('/health');
  },
  getFranchises: async () => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.getFranchises();
    return request('/franchises');
  },
  getFranchise: async (code) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.getFranchise(code);
    return request(`/franchises/${encodeURIComponent(code)}`);
  },
  getSeasons: async () => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.getSeasons();
    return request('/seasons');
  },
  getPlayers: async (params = {}) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.getPlayers(params);
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.set(key, String(value));
      }
    });
    const qs = searchParams.toString();
    return request(`/players${qs ? `?${qs}` : ''}`);
  },
  getPoolSummary: async (seasonCode = 'IPL_2027_OFFICIAL') => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.getPoolSummary(seasonCode);
    return request(`/players/pool-summary?season=${encodeURIComponent(seasonCode)}`);
  },
  createAuction: async (body) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.createAuction(body);
    const deviceId = getOrCreateDeviceId();
    const res = await request('/auctions', {
      method: 'POST',
      body: JSON.stringify({ ...body, deviceId }),
    });
    if (res?.data?.auction?._id) {
      recordDeviceAuction(res.data.auction._id);
    }
    return res;
  },
  getAuctions: async () => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.getAuctions();
    const deviceId = getOrCreateDeviceId();
    return request(`/auctions?deviceId=${encodeURIComponent(deviceId)}`);
  },
  clearDeviceHistory: async () => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.clearDeviceHistory();
    const deviceId = getOrCreateDeviceId();
    const res = await request(`/auctions/device?deviceId=${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
    });
    clearLocalDeviceAuctions();
    return res;
  },
  getAuction: async (id) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.getAuction(id);
    return request(`/auctions/${encodeURIComponent(id)}`);
  },
  configureRetentions: async (id, playerIds) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.configureRetentions(id, playerIds);
    return request(`/auctions/${encodeURIComponent(id)}/retentions`, {
      method: 'POST',
      body: JSON.stringify({ playerIds }),
    });
  },
  releaseMiniPlayers: async (id, playerIds) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.releaseMiniPlayers(id, playerIds);
    return request(`/auctions/${encodeURIComponent(id)}/releases`, {
      method: 'POST',
      body: JSON.stringify({ playerIds }),
    });
  },
  startAuction: async (id) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.startAuction(id);
    return request(`/auctions/${encodeURIComponent(id)}/start`, { method: 'POST' });
  },
  placeBid: async (id, amount) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.placeBid(id, amount);
    return request(`/auctions/${encodeURIComponent(id)}/bid`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    });
  },
  passLot: async (id) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.passLot(id);
    return request(`/auctions/${encodeURIComponent(id)}/pass`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  tickAuction: async (id) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.tickAuction(id);
    return request(`/auctions/${encodeURIComponent(id)}/tick`, {
      method: 'POST',
      body: JSON.stringify({ autoResolveOnAllPassed: false }),
    });
  },
  resolveLot: async (id) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.resolveLot(id);
    return request(`/auctions/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  resolveRtm: async (id, decision, raiseAmount = null) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.resolveRtm(id, decision, raiseAmount);
    return request(`/auctions/${encodeURIComponent(id)}/rtm`, {
      method: 'POST',
      body: JSON.stringify(raiseAmount !== null ? { decision, raiseAmount } : { decision }),
    });
  },
  nextPlayer: async (id) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.nextPlayer(id);
    return request(`/auctions/${encodeURIComponent(id)}/next`, { method: 'POST' });
  },
  startUnsoldRound: async (id, options = {}) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.startUnsoldRound(id, options);
    return request(`/auctions/${encodeURIComponent(id)}/unsold-round`, {
      method: 'POST',
      body: JSON.stringify(options),
    });
  },
  pauseAuction: async (id) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.pauseAuction(id);
    return request(`/auctions/${encodeURIComponent(id)}/pause`, { method: 'POST' });
  },
  resumeAuction: async (id) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.resumeAuction(id);
    return request(`/auctions/${encodeURIComponent(id)}/resume`, { method: 'POST' });
  },
  completeAuction: async (id) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.completeAuction(id);
    return request(`/auctions/${encodeURIComponent(id)}/complete`, { method: 'POST' });
  },
  getAuctionSquads: async (auctionId) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.getAuctionSquads(auctionId);
    return request(`/auctions/${encodeURIComponent(auctionId)}/squads`);
  },
  getAuctionSquad: async (auctionId, franchiseId) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.getAuctionSquad(auctionId, franchiseId);
    return request(`/auctions/${encodeURIComponent(auctionId)}/squads/${encodeURIComponent(franchiseId)}`);
  },
  updatePlayingXI: async (auctionId, franchiseId, playerIds) => {
    if (await shouldUseStaticEngine()) {
      return browserAuctionEngine.updatePlayingXI(auctionId, franchiseId, playerIds);
    }
    return request(
      `/auctions/${encodeURIComponent(auctionId)}/squads/${encodeURIComponent(franchiseId)}/playing-xi`,
      {
        method: 'PUT',
        body: JSON.stringify({ playerIds }),
      }
    );
  },
  getAuctionResults: async (auctionId) => {
    if (await shouldUseStaticEngine()) return browserAuctionEngine.getAuctionResults(auctionId);
    return request(`/auctions/${encodeURIComponent(auctionId)}/results`);
  },
};
