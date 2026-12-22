/**
 * Turns the planets in the glass folders (.gf-planet in FolderArt.astro) and
 * behind the glass sheets (GlassSheet.astro).
 *
 * One hidden WebGL canvas draws every planet in view into one sheet; each
 * folder then copies its own square. Worlds are painted once, one a frame, and
 * only when a folder that needs one comes into view. The frosted half behind
 * the pocket is part of the drawing, so the page carries no live blur here.
 *
 * Movement off, or reduced motion: each planet is drawn once and holds still.
 * A machine that cannot keep up first gets fewer, coarser frames; after that
 * only the folder under the pointer turns.
 */
import { FrameGovernor, settingsFor, startTier } from '@/lib/gfx-tier';
import { BAKE, DRAW, VERT } from './shaders';
import { LOOKS, WORLDS, type World } from './worlds';

/** Seconds for one turn at rest. */
const TURN = 30;
const SPRING = { stiffness: 170, damping: 22 };
/** Must match glass.css: planet radius, box and pocket, in folder widths. */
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

interface Baked {
  color: WebGLTexture;
  slope: WebGLTexture;
}

const toRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const linear = (c: number) => c ** 2.2;

function movementOn(): boolean {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    return (JSON.parse(localStorage.getItem('xb-scene-prefs') || '{}') as { movement?: boolean }).movement !== false;
  } catch {
    return true;
  }
}

function program(gl: WebGL2RenderingContext, frag: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join('\n');
    throw new Error(`Planet shader: ${gl.getProgramInfoLog(p)}\n${logs}`);
  }
  const at = (name: string) => gl.getUniformLocation(p, name);
  return { p, at };
}

/** View to planet: turn about the axis, then lean the axis. */
function turnMatrix(angle: number, tilt: number): Float32Array {
  const [ca, sa, ct, st] = [Math.cos(angle), Math.sin(angle), Math.cos(tilt), Math.sin(tilt)];
  // Columns of Ry(angle) * Rz(tilt).
  return new Float32Array([ca * ct, st, -sa * ct, -ca * st, ct, sa * st, sa, 0, ca]);
}

class Painter {
  readonly canvas = document.createElement('canvas');
  private gl: WebGL2RenderingContext;
  private bake: ReturnType<typeof program>;
  private draw: ReturnType<typeof program>;
  private worlds = new Map<World, Baked>();
  private face: number;
  lost = false;

  constructor(face: number) {
    const gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('No WebGL 2');
    this.gl = gl;
    this.face = face;
    this.bake = program(gl, BAKE);
    this.draw = program(gl, DRAW);
    gl.bindVertexArray(gl.createVertexArray());
    this.canvas.addEventListener('webglcontextlost', () => (this.lost = true));
  }

  has(world: World) {
    return this.worlds.has(world);
  }

  paint(world: World) {
    const { gl, face } = this;
    const levels = Math.log2(face) + 1;
    const cube = () => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, gl.RGBA8, face, face);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      return t;
    };
    const baked: Baked = { color: cube(), slope: cube() };
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, face, face);
    gl.useProgram(this.bake.p);
    gl.uniform1i(this.bake.at('uWorld'), WORLDS.indexOf(world));
    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, baked.color, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, baked.slope, 0);
      gl.uniform1i(this.bake.at('uFace'), f);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(target);
    for (const t of [baked.color, baked.slope]) {
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    }
    this.worlds.set(world, baked);
  }

  /** Draw all folders into one sheet and hand each its square. */
  sheet(list: Folder[]) {
    const { gl, canvas, draw } = this;
    const cell = Math.max(...list.map((f) => f.size));
    const cols = Math.ceil(Math.sqrt(list.length));
    const rows = Math.ceil(list.length / cols);
    if (canvas.width < cols * cell || canvas.height < rows * cell) {
      canvas.width = Math.max(canvas.width, cols * cell);
      canvas.height = Math.max(canvas.height, rows * cell);
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(draw.p);
    gl.uniform1i(draw.at('uColorMap'), 0);
    gl.uniform1i(draw.at('uSlopeMap'), 1);
    gl.uniform1f(draw.at('uSpan'), BOX / 2 / RADIUS);
    gl.uniform1f(draw.at('uFrost'), Math.log2(this.face) - 3.2);
    list.forEach((f, i) => {
      const x = (i % cols) * cell;
      const y = Math.floor(i / cols) * cell;
      const { color, slope } = this.worlds.get(f.world)!;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, slope);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, color);
      gl.viewport(x, canvas.height - y - f.size, f.size, f.size);
      gl.uniformMatrix3fv(draw.at('uTurn'), false, turnMatrix(f.angle, f.tilt));
      gl.uniform1f(draw.at('uPx'), BOX / RADIUS / f.size);
      const centre = CENTRE - LIFT * f.open;
      const pane = POCKET.top + POCKET.height * POCKET.lean * f.open;
      gl.uniform1f(draw.at('uPane'), (centre - pane) / RADIUS);
      gl.uniform1f(draw.at('uLift'), f.open);
      const look = LOOKS[f.world];
      gl.uniform3fv(draw.at('uAir'), f.tint ?? toRgb(look.air));
      gl.uniform3fv(draw.at('uLight'), toRgb(look.light));
      const [r, g, b] = f.tint ?? [0, 0, 0];
      gl.uniform4f(draw.at('uTint'), linear(r), linear(g), linear(b), f.tint ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    list.forEach((f, i) => {
      f.ctx.clearRect(0, 0, f.size, f.size);
      f.ctx.drawImage(canvas, (i % cols) * cell, Math.floor(i / cols) * cell, f.size, f.size, 0, 0, f.size, f.size);
      if (!f.drawn) {
        f.drawn = true;
        f.root.classList.add('is-turning');
      }
    });
  }
}

export function startFolderPlanets(scope: ParentNode = document) {
  const canvases = [...scope.querySelectorAll<HTMLCanvasElement>('canvas.gf-planet')];
  if (canvases.length === 0) return;

  const gfx = settingsFor(startTier());
  let gap = gfx.tier === 'high' ? 0 : gfx.tier === 'min' ? 1000 / 20 : 1000 / 30;
  let dpr = gfx.dpr;
  let onlyPointed = false;
  const noHover = matchMedia('(hover: none)').matches;
  const rest = noHover ? 0.35 : 0;
  let painter: Painter | null = null;
  let raf = 0;
  let last = 0;
  let moving = movementOn();
  let governor = new FrameGovernor(gap + 14, 45);

  function easeOff() {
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
      f.angle += ((Math.PI * 2) / TURN) * dt * (onlyPointed ? lift : 1) * (1 + 1.6 * lift);
    }
    if (f.open !== f.shown) f.root.style.setProperty('--open', (f.shown = f.open).toFixed(4));
  }

  function frame(now: number) {
    raf = 0;
    const inView = folders.filter((f) => f.seen && f.size > 0);
    if (inView.length === 0 || painter?.lost) return;
    if (gap && now - last < gap - 4) return wake();
    const since = now - last;
    const dt = Math.min(since / 1000, 0.06);
    last = now;
    try {
      painter ??= new Painter(gfx.tier === 'high' || gfx.tier === 'mid' ? 256 : 128);
      const missing = inView.find((f) => !painter!.has(f.world));
      if (missing) painter.paint(missing.world);
      for (const f of inView) step(f, dt);
      const ready = inView.filter((f) => painter!.has(f.world));
      const started = performance.now();
      painter.sheet(ready);
      const all = ready.length === inView.length;
      if (all && moving && !onlyPointed && governor.push(now, since, performance.now() - started)) easeOff();
      if (!all || (moving && (!onlyPointed || ready.some((f) => f.open !== f.target || f.open !== rest)))) wake();
    } catch (e) {
      // The plain ball in glass.css stays in place of the planet.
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
}
