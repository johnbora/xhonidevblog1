/**
 * Kinetic Interaction Engine:
 * 1. Zero-asset Web Audio API mechanical acoustics (opt-in via [SFX: ON])
 *    - floppy cartridge mount latch, slider detent tick, switchgear breaker snap, key click
 * 2. Stateful Workbench Memory (URL params + sessionStorage)
 * 3. Telemetry status line dispatch
 */

const SFX_KEY = 'xb-sfx';
const STATE_KEY = 'xb-wb-state-v3';

let audioCtx: AudioContext | null = null;

function ctx(): AudioContext | null {
  if (!isSfxEnabled()) return null;
  if (!audioCtx && typeof window !== 'undefined') {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSfxEnabled(): boolean {
  try {
    return localStorage.getItem(SFX_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSfxEnabled(on: boolean): void {
  try {
    localStorage.setItem(SFX_KEY, on ? '1' : '0');
  } catch {}
  if (on) playLatch();
  window.dispatchEvent(new CustomEvent('xb-sfx-change', { detail: { on } }));
}

function noiseBurst(c: AudioContext, at: number, dur: number, freq: number, gain: number, q = 2.5) {
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
  }
  const src = c.createBufferSource();
  src.buffer = buf;

  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, at);
  filter.Q.setValueAtTime(q, at);

  const g = c.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);

  src.connect(filter);
  filter.connect(g);
  g.connect(c.destination);
  src.start(at);
  src.stop(at + dur);
}

function toneThump(c: AudioContext, at: number, f0: number, f1: number, dur: number, gain: number) {
  const osc = c.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(f0, at);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);

  const g = c.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);

  osc.connect(g);
  g.connect(c.destination);
  osc.start(at);
  osc.stop(at + dur);
}

/** Mechanical floppy-drive / cartridge insertion latch */
export function playLatch(): void {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  toneThump(c, now, 135, 58, 0.048, 0.14);
  noiseBurst(c, now + 0.004, 0.018, 1800, 0.09, 3.0);
  toneThump(c, now + 0.045, 220, 92, 0.036, 0.11);
  noiseBurst(c, now + 0.046, 0.014, 3100, 0.11, 4.0);
}

/** Fine micrometer slider detent tick */
export function playDetent(): void {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  noiseBurst(c, now, 0.01, 3400, 0.06, 5.0);
}

/** Heavy switchgear breaker throw */
export function playBreaker(closed: boolean): void {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  if (closed) {
    toneThump(c, now, 195, 74, 0.055, 0.16);
    noiseBurst(c, now + 0.006, 0.022, 2200, 0.13, 3.2);
  } else {
    toneThump(c, now, 115, 48, 0.065, 0.15);
    noiseBurst(c, now + 0.004, 0.02, 1150, 0.09, 2.2);
  }
}

/** Crisp terminal key / folder click */
export function playKey(): void {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  noiseBurst(c, now, 0.009, 2400, 0.065, 3.8);
}

export interface WorkbenchMemory {
  spec?: string;
  openDirs?: string[];
  visitedUrls?: string[];
  cad?: {
    w: number;
    d: number;
    h: number;
    oc: number;
    att: 'ledger' | 'free';
    stairs: boolean;
    mode: 's1' | 'plat';
    setbackRear: number;
    setbackSide: number;
  };
  viewport3d?: {
    asset: 'hourglass' | 'bora' | 'calibre';
    pass: 'pbr' | 'wire' | 'normal' | 'clay';
  };
  quote?: {
    frac: number;
    stairs: number;
    miles: number;
    heavy: boolean;
  };
}

export function loadMemory(): WorkbenchMemory {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    return raw ? (JSON.parse(raw) as WorkbenchMemory) : {};
  } catch {
    return {};
  }
}

export function saveMemory(patch: Partial<WorkbenchMemory>): WorkbenchMemory {
  const merged = { ...loadMemory(), ...patch };
  try {
    sessionStorage.setItem(STATE_KEY, JSON.stringify(merged));
  } catch {}
  return merged;
}

export function setTelemetryStatus(msg: string): void {
  window.dispatchEvent(new CustomEvent('xb-status', { detail: { msg } }));
}
