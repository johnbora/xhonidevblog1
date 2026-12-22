/**
 * The large planet in a company's window (PlanetView.astro). It is turned by
 * hand, keeps turning a little when let go, and carries one mark for each
 * record. Choosing a record turns its mark to the front; choosing a mark
 * lights its record.
 *
 * One planet runs at a time. It is painted with the same shaders as the
 * folders, on a larger map.
 */
import { FrameGovernor, settingsFor, startTier } from '@/lib/gfx-tier';
import { MOVEMENT_EVENT, movementOn } from '@/lib/movement';
import { Painter } from './painter';
import { facing, handMatrix, nearest, places, toView, type Vec3 } from './turn';
import { FIRST_PLACE, type World } from './worlds';

/** Half the picture in planet radii. Must match .pw-globe in PlanetView.astro. */
const SPAN = 1.16;
/** Seconds for one turn when left alone. */
const TURN = 90;
const SPRING = { stiffness: 60, damping: 14 };
const MAX_PITCH = 1.2;
/** A mark is shown while it stands this far toward the eye. */
const EDGE = 0.2;

export interface Globe {
  start(): void;
  stop(): void;
}

let painter: Painter | null = null;
let retries = 0;
/** All globes share the painter; whichever is open hears that it is gone. */
const lostCanvas = new EventTarget();

export function createGlobe(view: HTMLElement): Globe {
  const stage = view.querySelector<HTMLElement>('.pw-globe')!;
  const canvas = stage.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const marks = [...stage.querySelectorAll<HTMLButtonElement>('[data-mark]')];
  const records = [...view.querySelectorAll<HTMLElement>('[data-record]')];
  const world = stage.dataset.world as World;
  const spots: Vec3[] = places(marks.length, FIRST_PLACE[world]);

  const gfx = settingsFor(startTier());
  const gap = gfx.tier === 'high' ? 0 : gfx.tier === 'min' ? 1000 / 20 : 1000 / 30;
  let dpr = gfx.dpr;
  let governor = new FrameGovernor(gap + 14, 45);

  const front = facing(spots[0] ?? [0, 0, 1]);
  let yaw = front.yaw + 0.5;
  let pitch = front.pitch * 0.5 - 0.1;
  let spin = 0;
  let tip = 0;
  let aim: { yaw: number; pitch: number } | null = null;
  let chosen = -1;
  let held = false;
  let over = false;
  let running = false;
  let raf = 0;
  let last = 0;

  const wake = () => {
    if (running && !raf && !document.hidden) raf = requestAnimationFrame(frame);
  };

  function fit() {
    const side = Math.round(stage.clientWidth * Math.min(devicePixelRatio || 1, dpr));
    if (side && side !== canvas.width) canvas.width = canvas.height = side;
  }

  function step(dt: number, moving: boolean) {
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
    pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch + tip * dt));
  }

  function placeMarks(m: Float32Array) {
    const half = stage.clientWidth / 2;
    marks.forEach((mark, i) => {
      const [x, y, z] = toView(m, spots[i]!);
      const seen = Math.min(Math.max((z - EDGE) / 0.25, 0), 1);
      mark.style.transform = `translate(${(half * (1 + x / SPAN)).toFixed(1)}px, ${(half * (1 - y / SPAN)).toFixed(1)}px)`;
      mark.style.opacity = seen.toFixed(2);
      mark.style.visibility = seen > 0 ? 'visible' : 'hidden';
      // Words run toward the middle, so they stay on the planet.
      mark.classList.toggle('is-left', x > 0.25);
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
      if (!painter.has(world)) {
        painter.keepOnly(world);
        if (painter.ready(world)) painter.paint(world);
        return painter.broken.has(world) ? undefined : wake();
      }
      const moving = movementOn();
      step(Math.min(since / 1000, 0.06), moving);
      const turn = handMatrix(yaw, pitch);
      const started = performance.now();
      painter.sheet([{ ctx, size: canvas.width, world, tint: null, turn, span: SPAN, pane: -9, lift: 0 }]);
      placeMarks(turn);
      stage.classList.add('is-live');
      if (governor.push(now, since, performance.now() - started) && dpr > 0.75) {
        dpr = dpr > 1 ? 1 : 0.75;
        governor = new FrameGovernor(gap + 14, 45);
        fit();
      }
      const still = !held && !aim && Math.abs(spin) + Math.abs(tip) < 0.002 && (!moving || chosen >= 0 || over);
      if (!still) wake();
    } catch (e) {
      // The still picture in PlanetView.astro stays, and the records still read.
      console.warn(e);
    }
  }

  function choose(i: number, from: 'mark' | 'record') {
    chosen = i;
    marks.forEach((m, k) => m.classList.toggle('is-on', k === i));
    records.forEach((r, k) => r.classList.toggle('is-on', k === i));
    const to = facing(spots[i]!);
    aim = { yaw: nearest(to.yaw, yaw), pitch: to.pitch * 0.8 };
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
    const r = stage.clientWidth / 2 / SPAN;
    const dt = Math.max((e.timeStamp - pt) / 1000, 0.004);
    const dx = -(e.clientX - px) / r;
    const dy = -(e.clientY - py) / r;
    yaw += dx;
    pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch + dy));
    spin += (Math.max(-6, Math.min(6, dx / dt)) - spin) * 0.4;
    tip += (Math.max(-6, Math.min(6, dy / dt)) - tip) * 0.4;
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
  stage.addEventListener('pointerenter', (e) => {
    over = e.pointerType === 'mouse';
  });
  stage.addEventListener('pointerleave', () => {
    over = false;
    wake();
  });

  new ResizeObserver(() => {
    fit();
    wake();
  }).observe(stage);
  document.addEventListener('visibilitychange', wake);
  window.addEventListener(MOVEMENT_EVENT, wake);
  lostCanvas.addEventListener('lost', wake);

  return {
    start() {
      running = true;
      last = performance.now();
      fit();
      wake();
    },
    stop() {
      running = false;
    },
  };
}
