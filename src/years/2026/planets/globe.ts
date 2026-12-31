/**
 * A company's planet from low orbit (PlanetView.astro), in the desktop's window
 * and on the planet's own page. On arrival the eye flies in from far off. After
 * that the planet is turned by hand, keeps turning a little when let go, and
 * carries one mark for each record. Choosing a record turns its mark to the
 * front and goes closer; choosing a mark lights its record. A planet with a
 * core opens at its first record, and the eye goes down to the melt. At the same
 * place one lands by the fire (landing.ts), which has a picture of its own.
 *
 * Where the planet stands in the picture is set in CSS: --orbit-r is its radius
 * with the picture from -1 to 1 in height, but no more than --orbit-w of the
 * picture's width; --orbit-x and --orbit-y are its
 * middle, each from -1 to 1 across the picture.
 */
import { FrameGovernor, markDocument, pixelRatioFor, settingsFor, startTier } from '@/lib/gfx-tier';
import { MOVEMENT_EVENT, movementOn } from '@/lib/movement';
import { daylight, showsOn, today, type Show } from '../seasons';
import { createLanding } from './landing';
import { Painter } from './painter';
import { cameraAt, facing, flight, FLIGHT, handMatrix, nearest, places, project, toView, type Camera, type Vec3 } from './turn';
import { FIRST_PLACE, type World } from './worlds';

/** Seconds for one turn when left alone, and for the cloud to drift once round. */
const TURN = 200;
const DRIFT = 700;
const SPRING = { stiffness: 60, damping: 14 };
const MAX_PITCH = 1.2;
const NEAR = { least: 0.45, most: 1.9, record: 1.25 };
/** The same for the core, seen down its shaft. rest: how near the way down ends. */
const CORE = { least: 1.45, most: 3.2, rest: 2.1 };
/** How near the planet comes before the cloud closes and the landing takes over. */
const CLOUD = 2.7;
/** Seconds down to the core, and back up. */
const DOWN = 2.8;
const UP = 2;
/** How far the hand may turn the planet before the shaft would leave the view, in radians. */
const LEAN = 0.5;
/** How far one press of an arrow key turns the planet, in radians. */
const KEY_TURN = 0.2;
/**
 * For what goes round the planet, how the planet leans on arrival so that the
 * round is in view, and how far off it stands.
 */
const VIEWS: Partial<Record<Show, { pitch: number; near: number }>> = {
  santa: { pitch: -0.55, near: 0.78 },
  cleanup: { pitch: 0.1, near: 0.85 },
  fleet: { pitch: 0, near: 0.95 },
};
/** Seconds until night has fallen, on a holiday that is kept at night. */
const NIGHTFALL = 2.5;

type Way = 'ground' | 'fire' | 'core';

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
  const ground = stage.querySelector<HTMLCanvasElement>('.pw-ground');
  const ctx = canvas.getContext('2d')!;
  const still = stage.querySelector<HTMLElement>('.pw-still')!;
  const side = view.querySelector<HTMLElement>('.pw-side')!;
  const marks = [...stage.querySelectorAll<HTMLButtonElement>('[data-mark]')];
  const records = [...view.querySelectorAll<HTMLElement>('[data-record]')];
  const world = stage.dataset.world as World;
  const ways = [...stage.querySelectorAll<HTMLButtonElement>('[data-way]')];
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
  /** Down at the core, or on the way there. deep: 0 on the ground, 1 at the core. */
  let down = false;
  let deep = 0;
  let heat = 1;
  /** What the planet shows today (seasons.ts), and its clock in seconds. */
  let shows: Show[] = [];
  let clock = 0;
  /** How near the planet rests with nothing chosen. */
  let rest = 1;
  let fine = false;
  let where: Way = 'ground';
  /** By the fire, or on the way there, the landing's picture covers the planet; once it does, the planet rests. */
  let landed = false;
  let covered = 0;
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
    if (running && !raf && !document.hidden && !(landed && performance.now() > covered)) raf = requestAnimationFrame(frame);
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
    // The core has hard edges of rock against light. A strong card draws it finer than the screen.
    // A strong card also fills a 4K screen, point for point; the governor below takes some back where that is too much.
    const ratio = pixelRatioFor(gfx.tier === 'high' ? { ...gfx, maxMegapixels: 8.4 } : gfx, w, h, fine ? 2 : 1) * share;
    const [cw, ch] = [Math.round(w * ratio), Math.round(h * ratio)];
    if (cw !== canvas.width || ch !== canvas.height) {
      canvas.width = cw;
      canvas.height = ch;
    }
  }

  /** Slow to leave, slow to arrive. */
  const depth = () => deep * deep * (3 - 2 * deep);

  function step(dt: number, moving: boolean) {
    // The way down starts once the flight has ended.
    if (flown === 1 || !moving) deep = clamp(deep + (moving ? dt / (down ? DOWN : -UP) : down ? 1 : -1), 0, 1);
    if (!moving) {
      for (const run of still.getAnimations()) run.finish();
      flown = 1;
      near = nearTo;
    } else {
      flown = arrived();
      near += (nearTo - near) * (1 - Math.exp(-dt * (deep > 0 && deep < 1 ? 1.8 : where === 'fire' ? 2.2 : 4)));
      if (Math.abs(nearTo - near) < 0.001) near = nearTo;
      drift += ((Math.PI * 2) / DRIFT) * dt;
      if (deep > 0) heat += dt * 0.035;
      clock += dt;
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
    // At the core it leans a little from side to side, so that the steps of the shaft pass each other.
    const idle = !moving || chosen >= 0 || over ? 0 : down ? (coreYaw() + 0.16 * Math.sin(heat * 6) - yaw) * 0.6 : -(Math.PI * 2) / TURN;
    const keep = moving ? Math.exp(-dt * 2.2) : 0;
    spin = idle + (spin - idle) * keep;
    tip *= keep;
    yaw += spin * dt;
    pitch = clamp(pitch + tip * dt, -MAX_PITCH, MAX_PITCH);
    if (down) lean();
  }

  /** The turn that looks down the shaft, a little from the side. */
  const shaft = facing(spots[0] ?? [0, 0, 1]);
  const coreYaw = () => nearest(shaft.yaw + 0.14, yaw);
  const lean = () => {
    yaw = clamp(yaw, coreYaw() - LEAN, coreYaw() + LEAN);
    pitch = clamp(pitch, shaft.pitch + 0.1 - LEAN, shaft.pitch + 0.1 + LEAN);
  };

  function look(): Camera {
    const way = flight(flown);
    // Going down, the shaft comes to the middle of the open part of the picture.
    const d = Math.max(depth(), where === 'fire' ? clamp((near - 1) / 1.2, 0, 1) : 0);
    const x = place.x + (((size.edge - size.w) / size.h) - place.x) * d;
    return cameraAt(near * way.near, place.r, x * way.there, place.y * (1 - d) * way.there);
  }

  function placeMarks(m: Float32Array) {
    const half = size.h / 2;
    marks.forEach((mark, i) => {
      const at = project(cam, toView(m, spots[i]!));
      const x = size.w / 2 + at.x * half;
      const y = half - at.y * half;
      const inside = Math.min(x - 12, size.edge - 12 - x, y - 12, size.h - 12 - y) / 24;
      const seen = clamp(Math.min(at.over / 0.16, inside, (flown - 0.8) / 0.2, 1 - deep * 5, where === 'fire' ? 1.6 - near : 1), 0, 1);
      mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      mark.style.opacity = seen.toFixed(2);
      mark.style.visibility = seen > 0 ? 'visible' : 'hidden';
      // Words turn back where they would run off the picture or under the records.
      mark.classList.toggle('is-left', x > size.edge * 0.62);
    });
  }

  /** A holiday that cannot be drawn is left out; the planet goes on. */
  function festiveReady(by: Painter) {
    try {
      return by.showsReady(world, shows);
    } catch (e) {
      console.warn(e);
      shows = [];
      return false;
    }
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
      const clear = painter.orbitReady(world, rich);
      if (!painter.has(world)) {
        painter.keepOnly(world);
        if (painter.ready(world)) painter.paint(world);
      }
      const moving = movementOn();
      if (!clear || !painter.has(world)) return painter.broken.has(world) ? undefined : wake();
      // The way down is made ready behind the flying still picture, which nothing here can hold up.
      const core = ways.length > 0 && painter.coreReady();
      if (ways.length && !core && (deep > 0 || (moving && arrived() < 1 && !stage.classList.contains('is-live')))) return wake();
      if (refit) fit();
      refit = false;
      step(Math.min(since / 1000, 0.06), moving);
      cam = look();
      const turn = handMatrix(yaw, pitch);
      if (core) painter.warmCore({ ctx, world, turn, camera: cam, drift, grain: rich, finish: rich, core: { axis: spots[0]!, open: 0.5, heat } });
      const festive = shows.length > 0 && festiveReady(painter);
      const started = performance.now();
      painter.orbit({ ctx, world, turn, camera: cam, drift, grain: rich, finish: rich, core: deep > 0 ? { axis: spots[0]!, open: depth(), heat } : undefined, shows: festive ? shows : [], clock, day: festive ? 1 - (1 - daylight(shows)) * clamp(clock / NIGHTFALL, 0, 1) : 1 });
      placeMarks(turn);
      stage.classList.add('is-live');
      if (gfx.tier === 'high' && flown === 1 && place.r * canvas.height > 500) painter.sharpen(world).then((done) => done && wake(), (e) => (console.warn(e), wake()));
      if (where === 'fire' && !landed && flown === 1 && deep === 0 && (near > CLOUD - 0.35 || !moving)) land();
      if (governor.push(now, since, performance.now() - started) && share > 0.6) {
        share *= 0.75;
        governor = new FrameGovernor(gap + 14, 45);
        // A new size empties the canvas, so it waits for the next frame, which fills it again.
        refit = true;
      }
      const atRest = !moving && !held && !aim && near === nearTo && deep === (down ? 1 : 0) && (where !== 'fire' || landed);
      if (!atRest || (shows.length > 0 && !festive)) wake();
    } catch (e) {
      // The still picture in PlanetView.astro stays, and the records still read.
      console.warn(e);
    }
  }

  function goTo(n: number) {
    if (where === 'fire') return landing?.nearer(n / nearTo);
    const range = down ? CORE : NEAR;
    nearTo = clamp(n, range.least, range.most);
    wake();
  }

  const landing = ground
    ? createLanding(ground, gfx, () => size.edge || stage.clientWidth, () => {
        // No second try: the way there is taken off, and the planet goes on.
        ways.find((w) => w.dataset.way === 'fire')!.hidden = true;
        go('ground');
      })
    : null;

  /** The planet has come close: the landing begins inside the cloud. */
  function land() {
    try {
      if (!landing!.ready()) return;
    } catch (e) {
      console.warn(e);
      return go('ground');
    }
    landed = true;
    covered = performance.now() + 900;
    landing!.start();
    stage.classList.add('is-landed');
  }

  /** To the fire, down to the core, or back up to the view of the ground. */
  function go(to: Way) {
    if (to === where) return;
    if (landed) {
      landed = false;
      stage.classList.remove('is-landed');
      // It goes on under the fade.
      setTimeout(() => landed || landing!.stop(), 700);
      last = performance.now();
    }
    where = to;
    down = to === 'core';
    for (const w of ways) w.setAttribute('aria-pressed', String(w.dataset.way === to));
    stage.classList.toggle('is-core', down);
    if (to === 'ground') {
      aim = null;
      nearTo = rest;
    } else {
      chosen = -1;
      for (const el of [...marks, ...records]) el.classList.remove('is-on');
      aim = down ? { yaw: coreYaw(), pitch: shaft.pitch + 0.1 } : { yaw: nearest(shaft.yaw, yaw), pitch: shaft.pitch };
      nearTo = down ? CORE.rest : CLOUD;
      if (down && gfx.tier === 'high' && !fine) fine = refit = true;
    }
    wake();
  }
  for (const w of ways) {
    w.addEventListener('click', () => go(w.dataset.way as Way));
    // The place is built as soon as a hand comes near, not in the middle of the way down.
    if (w.dataset.way === 'fire') {
      const build = () => {
        try {
          // Asked again until its programs are built.
          if (landing && !landing.ready() && running) requestAnimationFrame(build);
        } catch (e) {
          console.warn(e);
          w.hidden = true;
        }
      };
      for (const type of ['pointerenter', 'focus']) w.addEventListener(type, build, { once: true });
    }
  }
  stage.querySelector('[data-log]')?.addEventListener('click', () => landing?.log());

  function choose(i: number, from: 'mark' | 'record') {
    go('ground');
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
    // At the core or by the fire, only a click on a record leads back up to it.
    r.addEventListener('focusin', () => where !== 'ground' || choose(i, 'record'));
    r.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && where === 'ground' && choose(i, 'record'));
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
    if (down) lean();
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

  // Turning by keys, with the planet itself in focus. A held key turns it steadily.
  const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  stage.addEventListener('keydown', (e) => {
    if (e.target !== stage || e.metaKey || e.ctrlKey || e.altKey) return;
    const by = e.key === '+' || e.key === '=' ? 1.3 : e.key === '-' ? 0.77 : 0;
    const turn = KEYS[e.key];
    if (!by && !turn) return;
    e.preventDefault();
    if (by) return goTo(nearTo * by);
    if (where === 'fire') return landing?.turn(turn![0] * KEY_TURN);
    chosen = -1;
    for (const el of [...marks, ...records]) el.classList.remove('is-on');
    const from = aim ?? { yaw, pitch };
    aim = { yaw: from.yaw + turn![0] * KEY_TURN, pitch: clamp(from.pitch + turn![1] * KEY_TURN, -MAX_PITCH, MAX_PITCH) };
    if (down) {
      aim.yaw = clamp(aim.yaw, coreYaw() - LEAN, coreYaw() + LEAN);
      aim.pitch = clamp(aim.pitch, shaft.pitch + 0.1 - LEAN, shaft.pitch + 0.1 + LEAN);
    }
    wake();
  });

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
      go('ground');
      deep = 0;
      shows = showsOn(world, today());
      // With movement off, the clock stands where every show has something to see.
      clock = movementOn() ? 0 : 30;
      const view = shows.map((s) => VIEWS[s]).find(Boolean);
      rest = view?.near ?? 1;
      near = 1;
      nearTo = rest;
      if (view) aim = { yaw, pitch: view.pitch };
      last = performance.now();
      fit();
      wake();
    },
    stop() {
      running = false;
      go('ground');
      landing?.stop();
    },
  };
}
