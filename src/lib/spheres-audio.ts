/**
 * Chimes for the homepage orbits.
 *
 * Each strike is a small modal synthesis of a struck aluminium tube: a few
 * sine partials at the free-free bar ratios 1, 2.756, 5.423, 8.988 (Csound
 * modal frequency table), higher partials quieter and shorter. A generated
 * room impulse gives the tail. Nothing loads or plays until the visitor turns
 * sound on with a tap: browsers only start audio from a gesture.
 */

const PARTIALS: [ratio: number, gain: number, decay: number][] = [
  [1, 1, 3.6],
  [2.756, 0.42, 1.5],
  [5.423, 0.16, 0.7],
  [8.988, 0.06, 0.35],
];

type Ctx = AudioContext;
let ac: Ctx | null = null;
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
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    comp.connect(ac.destination);
    bus = ac.createGain();
    bus.gain.value = 0.5;
    bus.connect(comp);
    room = makeRoom(ac);
    const wet = ac.createGain();
    wet.gain.value = 0.34;
    room.connect(wet);
    wet.connect(comp);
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

/**
 * Strike one chime.
 * @param freq fundamental in Hz
 * @param vel 0..1
 * @param front false for a pass behind the glass: softer and darker
 * @param pan -1..1
 */
export function strike(freq: number, vel: number, front = true, pan = 0): void {
  if (!soundOn() || !ac || !bus || !room) return;
  const t = ac.currentTime + 0.005;
  const out = ac.createGain();
  out.gain.value = vel;
  let tail: AudioNode = out;
  if (!front) {
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    out.connect(lp);
    tail = lp;
  }
  if (ac.createStereoPanner) {
    const p = ac.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    tail.connect(p);
    tail = p;
  }
  tail.connect(bus);
  tail.connect(room);
  let end = 0;
  for (const [ratio, gain, decay] of PARTIALS) {
    const f = freq * ratio;
    if (f > 16000) continue;
    const d = decay * Math.min(1.4, Math.max(0.5, 440 / freq) ** 0.35);
    const o = ac.createOscillator();
    o.frequency.value = f;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.003);
    g.gain.setTargetAtTime(0, t + 0.003, d / 4);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + d * 1.6);
    end = Math.max(end, d * 1.6);
  }
}
