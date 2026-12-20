/**
 * Chimes for the homepage orbits.
 *
 * Each strike is a small modal synthesis of a struck aluminium tube: a few
 * sine partials at the free-free bar ratios 1, 2.756, 5.423, 8.988 (Csound
 * modal frequency table), higher partials quieter and shorter. A generated
 * room impulse gives the tail. Nothing loads or plays until the visitor turns
 * sound on with a tap: browsers only start audio from a gesture.
 *
 * In capture mode (see capture.ts) each strike is also written down, and
 * renderStrikes plays a list of them into a sound file offline through the
 * same voices and room, so a filmed scene gets the very sound of the page.
 */

import { logStrike, type StrikeEvent } from './capture';

const PARTIALS: [ratio: number, gain: number, decay: number][] = [
  [1, 1, 3.6],
  [2.756, 0.42, 1.5],
  [5.423, 0.16, 0.7],
  [8.988, 0.06, 0.35],
];

type Ctx = BaseAudioContext;
let ac: AudioContext | null = null;
let bus: GainNode | null = null;
let room: ConvolverNode | null = null;
let enabled = false;
let silentEl: HTMLAudioElement | null = null;

function silentWavUrl(): string {
  // 0.1 s of silence, 8 kHz mono 8-bit.
  const n = 800;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  w(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  w(36, 'data');
  v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

function makeRoom(c: Ctx): ConvolverNode {
  const len = Math.floor(c.sampleRate * 2.4);
  const ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 90 ? i / 90 : 1);
    }
  }
  const conv = c.createConvolver();
  conv.buffer = ir;
  return conv;
}

/** Call from a click or tap handler. Returns whether sound is now on. */
export function toggleSound(): boolean {
  if (enabled) {
    enabled = false;
    if (ac) void ac.suspend();
    silentEl?.pause();
    return false;
  }
  try {
    // iPhone: ask for media playback so the silent switch does not mute the page.
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = 'playback';
  } catch {
    /* older browsers */
  }
  if (!silentEl) {
    // Older iOS: a playing <audio> element moves the page out of the ringer channel.
    silentEl = new Audio(silentWavUrl());
    silentEl.loop = true;
    silentEl.setAttribute('playsinline', '');
  }
  silentEl.play().catch(() => {});

  if (!ac) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return false;
    ac = new C();
    ({ bus, room } = makeGraph(ac));
  }
  // Unlock: one silent buffer inside the gesture.
  const s = ac.createBufferSource();
  s.buffer = ac.createBuffer(1, 1, 22050);
  s.connect(ac.destination);
  s.start(0);
  void ac.resume();
  enabled = true;
  return true;
}

export function soundOn(): boolean {
  return enabled && !!ac && ac.state === 'running';
}

/** Output chain: compressor, a dry bus and the room. */
function makeGraph(c: Ctx): { bus: GainNode; room: ConvolverNode } {
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  comp.connect(c.destination);
  const dry = c.createGain();
  dry.gain.value = 0.5;
  dry.connect(comp);
  const conv = makeRoom(c);
  const wet = c.createGain();
  wet.gain.value = 0.34;
  conv.connect(wet);
  wet.connect(comp);
  return { bus: dry, room: conv };
}

/** One struck tube at time t on context c. */
function voice(c: Ctx, dry: GainNode, wetIn: ConvolverNode, t: number, freq: number, vel: number, front: boolean, pan: number) {
  const out = c.createGain();
  out.gain.value = vel;
  let tail: AudioNode = out;
  if (!front) {
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    out.connect(lp);
    tail = lp;
  }
  if (c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    tail.connect(p);
    tail = p;
  }
  tail.connect(dry);
  tail.connect(wetIn);
  for (const [ratio, gain, decay] of PARTIALS) {
    const f = freq * ratio;
    if (f > 16000) continue;
    const d = decay * Math.min(1.4, Math.max(0.5, 440 / freq) ** 0.35);
    const o = c.createOscillator();
    o.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.003);
    g.gain.setTargetAtTime(0, t + 0.003, d / 4);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + d * 1.6);
  }
}

/**
 * Strike one chime.
 * @param freq fundamental in Hz
 * @param vel 0..1
 * @param front false for a pass behind the glass: softer and darker
 * @param pan -1..1
 */
export function strike(freq: number, vel: number, front = true, pan = 0): void {
  logStrike(freq, vel, front, pan);
  if (!soundOn() || !ac || !bus || !room) return;
  voice(ac, bus, room, ac.currentTime + 0.005, freq, vel, front, pan);
}

/** A strike placed on the film's timeline, in seconds. */
export type TimedStrike = Omit<StrikeEvent, 't'> & { at: number };

/**
 * Render strikes offline into stereo samples, interleaved L R, 16-bit.
 * The room's tail is kept: the result runs `seconds` long.
 */
export async function renderStrikes(strikes: TimedStrike[], seconds: number, sampleRate = 48000): Promise<Int16Array> {
  const c = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const g = makeGraph(c);
  for (const s of strikes) voice(c, g.bus, g.room, s.at + 0.005, s.freq, s.vel, s.front, s.pan);
  const buf = await c.startRendering();
  const l = buf.getChannelData(0);
  const r = buf.getChannelData(1);
  const out = new Int16Array(l.length * 2);
  for (let i = 0; i < l.length; i++) {
    out[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767;
    out[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767;
  }
  return out;
}
