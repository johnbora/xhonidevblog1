/**
 * Turns the planets in the glass folders (.gf-planet in FolderArt.astro) and
 * behind the glass sheets (GlassSheet.astro).
 *
 * One hidden WebGL canvas draws every planet in view into one sheet; each
 * folder then copies its own square. A world's map is sent for when a folder
 * that needs it comes into view, and painted once, one a frame. Until then the
 * folder shows a still picture of its planet (theme.css). The frosted half behind
 * the pocket is part of the drawing, so the page carries no live blur here.
 *
 * Movement off, or reduced motion: each planet is drawn once and holds still.
 * A machine that cannot keep up first gets fewer, coarser frames; after that
 * only the folder under the pointer turns.
 */
import { FrameGovernor, lowerTier, markDocument, rememberTier, settingsFor, startTier } from '@/lib/gfx-tier';
import { MOVEMENT_EVENT, movementOn } from '@/lib/movement';
import { Painter, toRgb, type Shot } from './painter';
import { turnMatrix } from './turn';
import type { World } from './worlds';

/** Seconds for one turn at rest. */
const TURN = 30;
const SPRING = { stiffness: 170, damping: 22 };
/** Must match theme.css: planet radius, box and pocket, in folder widths. */
const RADIUS = 0.25;
const BOX = 0.7;
const CENTRE = 0.3;
const LIFT = 0.1;
const POCKET = { top: 0.3, height: 0.45, lean: 0.07 };

interface Folder {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  world: World;
  tint: [number, number, number] | null;
  angle: number;
  tilt: number;
  /** Seconds the planet has turned, for a world whose water runs. */
  clock: number;
  size: number;
  seen: boolean;
  /** Spring from 0 (rest) to 1 (open). */
  open: number;
  speed: number;
  target: number;
  /** The value the page last got as --open. */
  shown: number;
  drawn: boolean;
}

export function startFolderPlanets(scope: ParentNode = document) {
  const canvases = [...scope.querySelectorAll<HTMLCanvasElement>('canvas.gf-planet')];
  if (canvases.length === 0) return;

  let gfx = settingsFor(startTier());
  markDocument(gfx.tier);
  let gap = gfx.tier === 'high' ? 0 : gfx.tier === 'min' ? 1000 / 20 : 1000 / 30;
  let dpr = gfx.dpr;
  let onlyPointed = false;
  const noHover = matchMedia('(hover: none)').matches;
  const rest = noHover ? 0.35 : 0;
  let painter: Painter | null = null;
  let retries = 0;
  let raf = 0;
  let last = 0;
  let moving = movementOn();
  let governor = new FrameGovernor(gap + 14, 45);

  function easeOff() {
    const next = lowerTier(gfx.tier);
    if (next) {
      gfx = settingsFor(next);
      markDocument(next);
      rememberTier(next);
    }
    if (dpr > 1 || gap < 50) {
      dpr = 1;
      gap = 50;
      for (const f of folders) fit(f, f.canvas.clientWidth);
    } else {
      onlyPointed = true;
    }
    governor = new FrameGovernor(gap + 14, 45);
  }

  const folders = canvases.map((canvas, i): Folder => {
    const root = canvas.closest<HTMLElement>('.gf, .gs')!;
    const world = canvas.dataset.world as World;
    // A company's folders show the same world from different sides.
    const angle = (i * 2.4) % (Math.PI * 2);
    return {
      root,
      canvas,
      ctx: canvas.getContext('2d')!,
      world,
      tint: world === 'bands' ? toRgb(canvas.dataset.tint!) : null,
      angle: world === 'ice' ? -0.1 : angle,
      tilt: 0.3 + 0.16 * Math.sin(i * 1.7),
      clock: 0,
      size: 0,
      seen: false,
      open: rest,
      speed: 0,
      target: rest,
      shown: 0,
      drawn: false,
    };
  });
  const byCanvas = new Map(folders.map((f) => [f.canvas, f]));

  function wake() {
    if (!raf && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function step(f: Folder, dt: number) {
    if (!moving) {
      f.open = f.target;
      f.speed = 0;
    } else {
      // Two half steps keep the spring steady at a low frame rate.
      for (let k = 0; k < 2; k++) {
        f.speed += (SPRING.stiffness * (f.target - f.open) - SPRING.damping * f.speed) * (dt / 2);
        f.open += f.speed * (dt / 2);
      }
      if (Math.abs(f.target - f.open) < 0.001 && Math.abs(f.speed) < 0.01) {
        f.open = f.target;
        f.speed = 0;
      }
      const lift = Math.max(f.open - rest, 0);
      f.clock += dt * (onlyPointed ? lift : 1);
      f.angle += ((Math.PI * 2) / TURN) * dt * (onlyPointed ? lift : 1) * (1 + 1.6 * lift);
    }
    if (f.open !== f.shown) f.root.style.setProperty('--open', (f.shown = f.open).toFixed(4));
  }

  function shot(f: Folder): Shot {
    const pane = POCKET.top + POCKET.height * POCKET.lean * f.open;
    return {
      ctx: f.ctx,
      size: f.size,
      world: f.world,
      tint: f.tint,
      turn: turnMatrix(f.angle, f.tilt),
      span: BOX / 2 / RADIUS,
      pane: (CENTRE - LIFT * f.open - pane) / RADIUS,
      lift: f.open,
      clock: f.clock,
    };
  }

  function frame(now: number) {
    raf = 0;
    // Folders under an open window rest (Desktop.astro makes them inert).
    const inView = folders.filter((f) => f.seen && f.size > 0 && !f.root.closest('[inert]') && !painter?.broken.has(f.world));
    if (inView.length === 0) return;
    if (painter?.lost) {
      // The driver dropped the canvas, and maybe the last pictures with it.
      for (const f of folders) {
        f.drawn = false;
        f.root.classList.remove('is-turning');
      }
      painter = null;
      if (retries++ < 3) setTimeout(wake, 1000 * retries);
      return;
    }
    if (gap && now - last < gap - 4) return wake();
    const since = now - last;
    const dt = Math.min(since / 1000, 0.06);
    last = now;
    try {
      painter ??= new Painter(Math.min(devicePixelRatio || 1, dpr) > 1.25 ? 256 : 128, wake);
      // Ask for every world at once, paint one a frame, show each when it is done.
      const missing = inView.filter((f) => !painter!.has(f.world)).filter((f) => painter!.ready(f.world))[0];
      if (missing) painter.paint(missing.world);
      for (const f of inView) step(f, dt);
      const ready = inView.filter((f) => painter!.has(f.world));
      const started = performance.now();
      painter.sheet(ready.map(shot));
      if (painter.lost) return wake();
      for (const f of ready) {
        if (f.drawn) continue;
        f.drawn = true;
        f.root.classList.add('is-turning');
      }
      const all = ready.length === inView.length;
      if (all && moving && !onlyPointed && governor.push(now, since, performance.now() - started)) easeOff();
      if (!all || (moving && (!onlyPointed || ready.some((f) => f.open !== f.target || f.open !== rest)))) wake();
    } catch (e) {
      // The still picture in theme.css stays in place of the planet.
      console.warn(e);
    }
  }

  const aim = (f: Folder, open: boolean) => {
    f.target = open ? 1 : rest;
    wake();
  };
  for (const f of folders) {
    f.root.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && aim(f, true));
    f.root.addEventListener('pointerleave', () => aim(f, f.root.matches(':has(.gf-name > a:focus-visible)')));
    f.root.addEventListener('focusin', () => aim(f, f.root.matches(':has(.gf-name > a:focus-visible)')));
    f.root.addEventListener('focusout', () => aim(f, f.root.matches(':hover') && !noHover));
  }

  function fit(f: Folder, width: number) {
    const size = Math.round(width * Math.min(devicePixelRatio || 1, dpr));
    if (size !== f.size) f.size = f.canvas.width = f.canvas.height = size;
  }
  const sizes = new ResizeObserver((entries) => {
    for (const e of entries) fit(byCanvas.get(e.target as HTMLCanvasElement)!, e.contentRect.width);
    wake();
  });
  const view = new IntersectionObserver((entries) => {
    for (const e of entries) byCanvas.get(e.target as HTMLCanvasElement)!.seen = e.isIntersecting;
    moving = movementOn();
    wake();
  });
  for (const f of folders) {
    sizes.observe(f.canvas);
    view.observe(f.canvas);
  }
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('xb-desk', wake);
  window.addEventListener(MOVEMENT_EVENT, () => {
    moving = movementOn();
    wake();
  });
}
