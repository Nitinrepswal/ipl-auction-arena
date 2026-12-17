/**
 * Lightweight Web Audio API sound effects & hall ambience for auction events.
 * Zero external paid/copyrighted audio; starts only after user interaction.
 */

const MUTE_KEY = 'ipl_arena_muted_v1';
const VOLUME_KEY = 'ipl_arena_volume_v1';
const AMBIENCE_KEY = 'ipl_arena_ambience_v1';

let audioCtx = null;
let ambienceNodes = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function getMutedPreference() {
  try {
    return localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setMutedPreference(muted) {
  try {
    localStorage.setItem(MUTE_KEY, String(Boolean(muted)));
  } catch {
    // Ignore storage errors
  }
}

export function getVolumePreference() {
  try {
    const raw = Number(localStorage.getItem(VOLUME_KEY));
    return Number.isFinite(raw) && raw >= 0 && raw <= 1 ? raw : 0.6;
  } catch {
    return 0.6;
  }
}

export function setVolumePreference(volume) {
  try {
    const clamped = Math.min(1, Math.max(0, Number(volume) || 0));
    localStorage.setItem(VOLUME_KEY, String(clamped));
  } catch {
    // Ignore storage errors
  }
}

export function getAmbiencePreference() {
  try {
    return localStorage.getItem(AMBIENCE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAmbiencePreference(enabled) {
  try {
    localStorage.setItem(AMBIENCE_KEY, String(Boolean(enabled)));
  } catch {
    // Ignore storage errors
  }
}

export function startHallAmbience(volume = 0.6) {
  try {
    const ctx = getAudioContext();
    if (!ctx || ambienceNodes) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 1.4;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0.002, Math.min(0.035, volume * 0.035));

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
    ambienceNodes = { noise, gain };
  } catch {
    // Ignore environments without Web Audio support
  }
}

export function updateHallAmbienceVolume(volume, muted) {
  try {
    if (ambienceNodes?.gain && audioCtx) {
      ambienceNodes.gain.gain.setValueAtTime(
        muted ? 0 : Math.max(0.002, Math.min(0.035, volume * 0.035)),
        audioCtx.currentTime
      );
    }
  } catch {
    // Ignore
  }
}

export function stopHallAmbience() {
  try {
    if (ambienceNodes) {
      ambienceNodes.noise.stop();
      ambienceNodes.noise.disconnect();
      ambienceNodes = null;
    }
  } catch {
    ambienceNodes = null;
  }
}

function playTone({ freq, duration = 0.08, type = 'triangle', gainPeak = 0.08, delay = 0, volume = 0.6 }) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const scaledGain = Math.max(0.0005, gainPeak * Math.min(1, Math.max(0.05, volume)));
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(scaledGain, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Ignore audio errors
  }
}

export function playLotIntroSound(muted, volume = 0.6) {
  if (muted) return;
  playTone({ freq: 440, duration: 0.09, type: 'sine', gainPeak: 0.06, volume });
  playTone({ freq: 659.25, duration: 0.14, type: 'sine', gainPeak: 0.07, delay: 0.08, volume });
}

export function playBidSound(muted, volume = 0.6) {
  if (muted) return;
  playTone({ freq: 520, duration: 0.07, type: 'triangle', gainPeak: 0.06, volume });
  playTone({ freq: 780, duration: 0.09, type: 'triangle', gainPeak: 0.06, delay: 0.04, volume });
}

export function playCountdownTickSound(muted, volume = 0.6) {
  if (muted) return;
  playTone({ freq: 880, duration: 0.04, type: 'sine', gainPeak: 0.035, volume });
}

export function playSoldSound(muted, volume = 0.6) {
  if (muted) return;
  playTone({ freq: 140, duration: 0.09, type: 'sine', gainPeak: 0.14, volume });
  playTone({ freq: 523.25, duration: 0.14, type: 'triangle', gainPeak: 0.07, delay: 0.08, volume });
  playTone({ freq: 659.25, duration: 0.16, type: 'triangle', gainPeak: 0.07, delay: 0.16, volume });
  playTone({ freq: 783.99, duration: 0.24, type: 'triangle', gainPeak: 0.08, delay: 0.24, volume });
}

export function playUnsoldSound(muted, volume = 0.6) {
  if (muted) return;
  playTone({ freq: 260, duration: 0.12, type: 'sine', gainPeak: 0.07, volume });
  playTone({ freq: 196, duration: 0.18, type: 'sine', gainPeak: 0.07, delay: 0.1, volume });
}
