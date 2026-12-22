/**
 * A company's planet from low orbit (PlanetView.astro), in the desktop's window
 * and on the planet's own page. On arrival the eye flies in from far off. After
 * that the planet is turned by hand, keeps turning a little when let go, and
 * carries one mark for each record. Choosing a record turns its mark to the
 * front and goes closer; choosing a mark lights its record.
 *
 * Where the planet stands in the picture is set in CSS: --orbit-r is its radius
 * with the picture from -1 to 1 in height, but no more than --orbit-w of the
 * picture's width; --orbit-x and --orbit-y are its
 * middle, each from -1 to 1 across the picture.
 */
import { FrameGovernor, markDocument, pixelRatioFor, settingsFor, startTier } from '@/lib/gfx-tier';
import { MOVEMENT_EVENT, movementOn } from '@/lib/movement';
import { Painter } from './painter';
import { cameraAt, facing, flight, FLIGHT, handMatrix, nearest, places, project, toView, type Camera, type Vec3 } from './turn';
import { FIRST_PLACE, type World } from './worlds';

/** Seconds for one turn when left alone, and for the cloud to drift once round. */
const TURN = 200;
const DRIFT = 700;
const SPRING = { stiffness: 60, damping: 14 };
const MAX_PITCH = 1.2;
const NEAR = { least: 0.45, most: 1.9, record: 1.25 };

export interface Globe {
  start(): void;
  stop(): void;
}

let painter: Painter | null = null;
let retries = 0;
/** All globes share the painter; whichever is open hears that it is gone. */
const lostCanvas = new EventTarget();

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function createGlobe(view: HTMLElement): Globe {
  const stage = view.querySelector<HTMLElement>('.pw-globe')!;
  const canvas = stage.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const still = stage.querySelector<HTMLElement>('.pw-still')!;
  const side = view.querySelector<HTMLElement>('.pw-side')!;
  const marks = [...stage.querySelectorAll<HTMLButtonElement>('[data-mark]')];
  const records = [...view.querySelectorAll<HTMLElement>('[data-record]')];
  const world = stage.dataset.world as World;
  const spots: Vec3[] = places(marks.length, FIRST_PLACE[world]);

  const gfx = settingsFor(startTier());
  markDocument(gfx.tier);
  const rich = gfx.tier === 'high' || gfx.tier === 'mid';
  const gap = gfx.tier === 'high' ? 0 : gfx.tier === 'min' ? 1000 / 20 : 1000 / 30;
  let share = 1;
  let refit = false;
  let governor = new FrameGovernor(gap + 14, 45);

  const front = facing(spots[0] ?? [0, 0, 1]);
  let yaw = front.yaw + 0.35;
  let pitch = front.pitch * 0.5 - 0.25;
  let spin = 0;
  let tip = 0;
  let drift = 0.4;
  let near = 1;
  let nearTo = 1;
  /** 0 far off, 1 arrived. */
  let flown = 0;
  let place = { r: 1, x: 0, y: 0 };
  let size = { w: 0, h: 0, edge: 0 };
  let cam: Camera = cameraAt(1, 1, 0, 0);
  let aim: { yaw: number; pitch: number } | null = null;
  let chosen = -1;
  let held = false;
  let over = false;
  let running = false;
  let raf = 0;
  let last = 0;

  /** The still picture is under way before the first frame. Its clock is the flight's clock, so the two never part. */
  const arrived = () => {
    // Not its fade: that has a clock of its own, and the browser lists it first.
    const run = still.getAnimations().find((a) => a instanceof CSSAnimation);
    return run ? clamp(Number(run.currentTime) / 1000 / FLIGHT, 0, 1) : 1;
  };

  const wake = () => {
    if (running && !raf && !document.hidden) raf = requestAnimationFrame(frame);
  };

  function fit() {
    const [w, h] = [stage.clientWidth, stage.clientHeight];
    if (!w || !h) return;
    const css = getComputedStyle(stage);
    const read = (name: string) => parseFloat(css.getPropertyValue(name));
    place = { r: Math.min(read('--orbit-r'), (read('--orbit-w') * 2 * w) / h), x: (read('--orbit-x') * w) / h, y: read('--orbit-y') };
    // Beside the planet, the records cover the right of the picture.
    const beside = side.offsetTop < h / 2;
    size = { w, h, edge: beside ? side.offsetLeft : w };
    const ratio = pixelRatioFor(gfx, w, h) * share;
    const [cw, ch] = [Math.round(w * ratio), Math.round(h * ratio)];
    if (cw !== canvas.width || ch !== canvas.height) {
      canvas.width = cw;
      canvas.height = ch;
    }
  }

  function step(dt: number, moving: boolean) {
    if (!moving) {
      for (const run of still.getAnimations()) run.finish();
      flown = 1;
      near = nearTo;
    } else {
      flown = arrived();
      near += (nearTo - near) * (1 - Math.exp(-dt * 4));
      if (Math.abs(nearTo - near) < 0.001) near = nearTo;
      drift += ((Math.PI * 2) / DRIFT) * dt;
    }
    if (held) return;
    if (aim) {
      if (!moving) {
        ({ yaw, pitch } = aim);
        spin = tip = 0;
        aim = null;
        return;
      }
      for (let k = 0; k < 2; k++) {
        spin += (SPRING.stiffness * (aim.yaw - yaw) - SPRING.damping * spin) * (dt / 2);
        tip += (SPRING.stiffness * (aim.pitch - pitch) - SPRING.damping * tip) * (dt / 2);
        yaw += spin * (dt / 2);
        pitch += tip * (dt / 2);
      }
      if (Math.abs(aim.yaw - yaw) + Math.abs(aim.pitch - pitch) < 0.002 && Math.abs(spin) + Math.abs(tip) < 0.01) {
        aim = null;
        spin = tip = 0;
      }
      return;
    }
    // Let go: the turn dies away into the slow turn, or into rest once a record is chosen.
    const idle = moving && chosen < 0 && !over ? -(Math.PI * 2) / TURN : 0;
    const keep = moving ? Math.exp(-dt * 2.2) : 0;
    spin = idle + (spin - idle) * keep;
    tip *= keep;
    yaw += spin * dt;
    pitch = clamp(pitch + tip * dt, -MAX_PITCH, MAX_PITCH);
  }

  function look(): Camera {
    const way = flight(flown);
    return cameraAt(near * way.near, place.r, place.x * way.there, place.y * way.there);
  }

  function placeMarks(m: Float32Array) {
    const half = size.h / 2;
    marks.forEach((mark, i) => {
      const at = project(cam, toView(m, spots[i]!));
      const x = size.w / 2 + at.x * half;
      const y = half - at.y * half;
      const inside = Math.min(x - 12, size.edge - 12 - x, y - 12, size.h - 12 - y) / 24;
      const seen = clamp(Math.min(at.over / 0.16, inside, (flown - 0.8) / 0.2), 0, 1);
      mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      mark.style.opacity = seen.toFixed(2);
      mark.style.visibility = seen > 0 ? 'visible' : 'hidden';
      // Words turn back where they would run off the picture or under the records.
      mark.classList.toggle('is-left', x > size.edge * 0.62);
    });
  }

  function frame(now: number) {
    raf = 0;
    if (!running) return;
    if (painter?.lost) {
      painter = null;
      stage.classList.remove('is-live');
      if (retries++ < 3) setTimeout(wake, 1000 * retries);
      return;
    }
    const since = now - last;
    if (gap && since < gap - 4) return wake();
    last = now;
    try {
      painter ??= new Painter(gfx.tier === 'min' ? 256 : 512, () => lostCanvas.dispatchEvent(new Event('lost')));
      const clear = painter.orbitReady(world);
      if (!painter.has(world)) {
        painter.keepOnly(world);
        if (painter.ready(world)) painter.paint(world);
      }
      if (!clear || !painter.has(world)) return painter.broken.has(world) ? undefined : wake();
      const moving = movementOn();
      if (refit) fit();
      refit = false;
      step(Math.min(since / 1000, 0.06), moving);
      cam = look();
      const turn = handMatrix(yaw, pitch);
      const started = performance.now();
      painter.orbit({ ctx, world, turn, camera: cam, drift, grain: rich });
      placeMarks(turn);
      stage.classList.add('is-live');
      if (governor.push(now, since, performance.now() - started) && share > 0.6) {
        share *= 0.75;
        governor = new FrameGovernor(gap + 14, 45);
        // A new size empties the canvas, so it waits for the next frame, which fills it again.
        refit = true;
      }
      const atRest = !moving && !held && !aim && near === nearTo;
      if (!atRest) wake();
    } catch (e) {
      // The still picture in PlanetView.astro stays, and the records still read.
      console.warn(e);
    }
  }

  function goTo(n: number) {
    nearTo = clamp(n, NEAR.least, NEAR.most);
    wake();
  }

  function choose(i: number, from: 'mark' | 'record') {
    chosen = i;
    marks.forEach((m, k) => m.classList.toggle('is-on', k === i));
    records.forEach((r, k) => r.classList.toggle('is-on', k === i));
    const to = facing(spots[i]!);
    // Above the planet's middle, where the picture has it in view.
    aim = { yaw: nearest(to.yaw, yaw), pitch: clamp(to.pitch + 0.2, -MAX_PITCH, MAX_PITCH) };
    if (nearTo < NEAR.record) nearTo = NEAR.record;
    if (from === 'mark') records[i]?.scrollIntoView({ block: 'nearest', behavior: movementOn() ? 'smooth' : 'auto' });
    wake();
  }

  marks.forEach((m, i) => m.addEventListener('click', () => choose(i, 'mark')));
  records.forEach((r, i) => {
    r.addEventListener('click', () => choose(i, 'record'));
    r.addEventListener('focusin', () => choose(i, 'record'));
    r.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && choose(i, 'record'));
  });

  // Turning by hand
  let px = 0;
  let py = 0;
  let pt = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    held = true;
    aim = null;
    spin = tip = 0;
    [px, py, pt] = [e.clientX, e.clientY, e.timeStamp];
    canvas.setPointerCapture(e.pointerId);
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!held) return;
    // One radian under the pointer, in pixels.
    const r = ((cam.focal / (cam.eye - 1)) * size.h) / 2;
    const dt = Math.max((e.timeStamp - pt) / 1000, 0.004);
    const dx = -(e.clientX - px) / r;
    const dy = -(e.clientY - py) / r;
    yaw += dx;
    pitch = clamp(pitch + dy, -MAX_PITCH, MAX_PITCH);
    spin += (clamp(dx / dt, -6, 6) - spin) * 0.4;
    tip += (clamp(dy / dt, -6, 6) - tip) * 0.4;
    [px, py, pt] = [e.clientX, e.clientY, e.timeStamp];
    wake();
  });
  const letGo = (e: PointerEvent) => {
    if (!held) return;
    held = false;
    if (e.timeStamp - pt > 90) spin = tip = 0;
    chosen = -1;
    for (const el of [...marks, ...records]) el.classList.remove('is-on');
    wake();
  };
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);
  // The planet waits while the pointer is on a mark.
  for (const m of marks) {
    m.addEventListener('pointerenter', (e) => (over = e.pointerType === 'mouse'));
    m.addEventListener('pointerleave', () => (over = false));
  }

  // Closer and farther
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (getComputedStyle(canvas).touchAction !== 'none') return;
      e.preventDefault();
      goTo(nearTo * Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * 0.0016));
    },
    { passive: false },
  );
  for (const b of view.querySelectorAll<HTMLButtonElement>('[data-near]')) b.addEventListener('click', () => goTo(nearTo * Number(b.dataset.near)));

  new ResizeObserver(() => {
    refit = true;
    wake();
  }).observe(stage);
  document.addEventListener('visibilitychange', wake);
  window.addEventListener(MOVEMENT_EVENT, wake);
  lostCanvas.addEventListener('lost', wake);

  return {
    start() {
      if (running) return;
      running = true;
      flown = 0;
      last = performance.now();
      fit();
      wake();
    },
    stop() {
      running = false;
    },
  };
}
