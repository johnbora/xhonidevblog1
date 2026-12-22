/**
 * The visit to the ground on McLean's Hearth: down through the cloud to the
 * fire, a look around by hand, a log on the fire, and away again. globe.ts says
 * when; ground.ts draws. It brings heat: the snow about the fire thaws, and
 * thaws farther with every log.
 */
import { FrameGovernor, pixelRatioFor, type GfxSettings } from '@/lib/gfx-tier';
import { MOVEMENT_EVENT, movementOn } from '@/lib/movement';
import { Ground } from './ground';

/** Seconds from the cloud to the ground. */
const FALL = 3.6;
const FAR = { least: 3.6, most: 12, rest: 8.2 };
const ROUND = 0.95;
/** Fires: at rest, and the most that logs make of it. Seconds until half of a log is burnt. */
const REST = 1;
const MOST = 1.9;
const BURN = 26;

export interface Landing {
  /** Build the place ahead of the visit. True once it can be shown. */
  ready(): boolean;
  start(): void;
  stop(): void;
  log(): void;
  nearer(by: number): void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** open: how much of the stage's width is not covered, from its left edge. onLost: the picture is gone; the planet takes over. */
export function createLanding(canvas: HTMLCanvasElement, gfx: GfxSettings, open: () => number, onLost: () => void): Landing {
  const rich = gfx.tier === 'high' || gfx.tier === 'mid';
  const gap = gfx.tier === 'high' ? 0 : gfx.tier === 'min' ? 1000 / 20 : 1000 / 30;
  let governor = new FrameGovernor(gap + 14, 45);
  let share = 1;
  let ground: Ground | null = null;
  let warm = false;
  let refit = true;
  let shift = 0;

  let running = false;
  let raf = 0;
  let last = 0;
  let time = 20;
  let fall = 0;
  let way = 0.2;
  let far = FAR.rest;
  let farTo = FAR.rest;
  let spin = 0;
  let held = false;
  let fuel = REST;
  let blaze = 0.55;
  let thaw = 0.9;

  const wake = () => {
    if (running && !raf && !document.hidden) raf = requestAnimationFrame(frame);
  };

  function fit() {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return false;
    shift = open() / w - 1;
    const ratio = pixelRatioFor(gfx, w, h) * share;
    const [cw, ch] = [Math.round(w * ratio), Math.round(h * ratio)];
    if (cw !== canvas.width || ch !== canvas.height) [canvas.width, canvas.height] = [cw, ch];
    return true;
  }

  const thawTo = () => 1.7 + 2.7 * fuel;

  function step(dt: number) {
    time += dt;
    fall = Math.min(1, fall + dt / FALL);
    fuel = REST + (fuel - REST) * 0.5 ** (dt / BURN);
    blaze += (fuel - blaze) * (1 - Math.exp(-dt * 1.6));
    // The thaw begins once the visitor stands by the fire; frost comes back slower than it goes.
    if (fall > 0.6) thaw += (thawTo() - thaw) * (1 - Math.exp(-dt * (thawTo() > thaw ? 0.55 : 0.12)));
    far += (farTo - far) * (1 - Math.exp(-dt * 4));
    if (held) return;
    spin *= Math.exp(-dt * 3);
    way += spin * dt;
    // Past the ends of its round, the look eases back.
    const end = clamp(way, -ROUND, ROUND);
    way += (end - way) * (1 - Math.exp(-dt * 6));
  }

  function frame(now: number) {
    raf = 0;
    if (!running) return;
    if (!ground || ground.lost) return onLost();
    const since = now - last;
    if (gap && since < gap - 4) return wake();
    last = now;
    if (refit && !fit()) return wake();
    refit = false;
    const moving = movementOn();
    if (moving) step(Math.min(since / 1000, 0.06));
    else {
      fall = 1;
      far = farTo;
      way = clamp(way, -ROUND, ROUND);
      blaze = fuel;
      thaw = thawTo();
    }
    const left = 1 - fall;
    const started = performance.now();
    ground.draw({ way: way + left * left * 0.5, far, drop: left * left * (3 - 2 * left), shift, time, blaze, thaw });
    if (governor.push(now, since, performance.now() - started) && share > 0.6) {
      share *= 0.75;
      governor = new FrameGovernor(gap + 14, 45);
      refit = true;
    }
    if (moving || refit) wake();
  }

  // Looking around by hand
  let px = 0;
  let pt = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    held = true;
    spin = 0;
    [px, pt] = [e.clientX, e.timeStamp];
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!held) return;
    const d = (-(e.clientX - px) / canvas.clientHeight) * 1.5;
    const past = Math.abs(way) > ROUND && d * way > 0;
    way += past ? d * 0.25 : d;
    spin += (clamp(d / Math.max((e.timeStamp - pt) / 1000, 0.004), -3, 3) - spin) * 0.4;
    [px, pt] = [e.clientX, e.timeStamp];
    wake();
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    canvas.addEventListener(type, (e) => {
      held = false;
      if (e.timeStamp - pt > 90) spin = 0;
      wake();
    });
  }

  const nearer = (by: number) => {
    farTo = clamp(farTo / by, FAR.least, FAR.most);
    wake();
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (getComputedStyle(canvas).touchAction !== 'none') return;
      e.preventDefault();
      nearer(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * 0.0016));
    },
    { passive: false },
  );
  new ResizeObserver(() => {
    refit = true;
    wake();
  }).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  window.addEventListener(MOVEMENT_EVENT, wake);

  return {
    ready() {
      if (ground?.lost) ground = null;
      if (!ground) {
        ground = new Ground(canvas, rich, gfx.antialias);
        warm = false;
      }
      if (warm || !ground.ready()) return warm;
      // Direct3D finishes a program only when it first draws, so it draws once on a few pixels, ahead of the visit.
      if (!running) {
        canvas.width = canvas.height = 8;
        ground.draw({ way: 0, far: FAR.rest, drop: 0, shift: 0, time, blaze: REST, thaw: 2 });
      }
      return (warm = true);
    },
    start() {
      if (running) return;
      running = true;
      refit = true;
      fall = 0;
      way = 0.2;
      far = farTo = FAR.rest;
      fuel = REST;
      blaze = 0.55;
      thaw = 0.9;
      spin = 0;
      last = performance.now();
      wake();
    },
    stop() {
      running = false;
    },
    log() {
      fuel = Math.min(MOST, fuel + 0.45);
      wake();
    },
    nearer,
  };
}
