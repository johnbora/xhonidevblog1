/**
 * The place where one lands on the ice world: a stone hearth with a live fire,
 * in what is left of a house, on a snowfield between mountains. Everything here
 * is shape and light worked out once; ground.ts draws it.
 *
 * In metres, up is y. The fire burns at the middle and faces +z.
 */
import type { Vec3 } from './turn.ts';

/** What a corner is made of (SOLID in ground-shaders.ts). */
const MADE = { stone: 0, ember: 1, snow: 2, wood: 3, pine: 4 };

/** Floats for each corner: place, direction of the surface, colour, firelight that reaches it, material. */
export const CORNER = 11;
export const GROUND_REACH = 14;

type Color = [number, number, number];
type Box = [low: Vec3, high: Vec3];

const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return v - Math.floor(v);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The hearth's own body, and the flames' height, as the light sees them. */
const OPENING = { half: 0.68, foot: 0.14, head: 1.2, back: -0.24, front: 0.46 };
const FLAMES: Vec3[] = [[-0.3, 0.42, 0.14], [0.28, 0.4, 0.16], [0, 0.6, 0.12], [-0.12, 0.85, 0.12], [0.14, 0.95, 0.14]];

/** The walls that still stand: along x or along z, and how high at each end. */
const WALLS = [
  { along: 'x', from: -5.6, to: -1.35, at: -0.2, high: [1.1, 2.5], window: [-3.7, -2.8] },
  { along: 'x', from: 1.35, to: 5.4, at: -0.2, high: [2.2, 0.8], window: null },
  { along: 'z', from: -0.2, to: 2.7, at: -5.6, high: [1.3, 0.35], window: null },
  { along: 'z', from: -0.2, to: 1.9, at: 5.4, high: [0.9, 0.3], window: null },
] as const;

/** What stops the firelight. */
const BLOCKS: Box[] = [
  [[-1.35, 0, -0.5], [-OPENING.half, 2, OPENING.front]],
  [[OPENING.half, 0, -0.5], [1.35, 2, OPENING.front]],
  [[-1.35, 0, -0.5], [1.35, 6, OPENING.back]],
  [[-1.35, OPENING.head, -0.5], [1.35, 2, OPENING.front]],
  [[-5.8, 0, -0.42], [-1.35, 1.2, -0.02]],
  [[1.35, 0, -0.42], [5.6, 1, -0.02]],
];

function blocked(from: Vec3, to: Vec3, [low, high]: Box): boolean {
  let near = 0;
  let far = 1;
  for (let k = 0; k < 3; k++) {
    const d = to[k]! - from[k]! || 1e-9;
    const a = (low[k]! - from[k]!) / d;
    const b = (high[k]! - from[k]!) / d;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near < far;
}

/** The part of the flames that a place sees, 0 to 1. trunks: what stands about, as [x, z, radius, height]. */
export function firelight(at: Vec3, trunks: number[][] = []): number {
  let seen = 0;
  for (const flame of FLAMES) {
    if (BLOCKS.some((b) => blocked(at, flame, b))) continue;
    const [dx, dz] = [flame[0] - at[0], flame[2] - at[2]];
    const long = dx * dx + dz * dz;
    const shaded = trunks.some(([x, z, r, h]) => {
      const t = ((x! - at[0]) * dx + (z! - at[2]) * dz) / long;
      if (t < 0.02 || t > 0.98) return false;
      return Math.hypot(at[0] + dx * t - x!, at[2] + dz * t - z!) < r! && at[1] + (flame[1] - at[1]) * t < h!;
    });
    if (!shaded) seen++;
  }
  return seen / FLAMES.length;
}

/** The bare ground: level at the hearth, drifts beyond, mountains far off. */
export function groundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z - 1);
  const open = ease(4, 16, r);
  const drifts = 0.32 * Math.sin(x * 0.31 + 1.2 * Math.sin(z * 0.17)) + 0.24 * Math.sin(z * 0.43 + x * 0.12 + 2) + 0.05 * Math.sin(x * 1.3 + z * 0.9);
  const way = Math.atan2(x, -z);
  const ridge = (k: number, p: number) => 1 - Math.abs(Math.sin(way * k + p + 0.4 * Math.sin(r * 0.02 + way * 3)));
  const peaks = 0.55 * ridge(2.5, 0.6) + 0.27 * ridge(6, 2.1) + 0.13 * ridge(14, r * 0.03) + 0.06 * ridge(33, r * 0.07);
  // Lower in front, behind the visitor's back.
  const range = ease(48, 235, r) * (0.62 + 0.38 * Math.cos(way));
  return open * drifts + range * (20 + 105 * peaks ** 1.6);
}

/** Rings about the fire, close together near it. For each corner its place and the direction of the surface. */
export function groundMesh(fine: boolean): { corners: Float32Array; order: Uint32Array } {
  const [rings, sides] = fine ? [150, 224] : [90, 128];
  const reach = 300;
  const corners: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const r = 6 * t + (reach - 6) * t ** 4.2;
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const [x, z] = [Math.sin(a) * r, 1 + Math.cos(a) * r];
      const e = 0.05 + r * 0.012;
      const n: Vec3 = [groundHeight(x - e, z) - groundHeight(x + e, z), 2 * e, groundHeight(x, z - e) - groundHeight(x, z + e)];
      const l = Math.hypot(...n);
      corners.push(x, groundHeight(x, z), z, n[0] / l, n[1] / l, n[2] / l);
    }
  }
  const order: number[] = [];
  for (let i = 0; i < rings; i++) {
    for (let k = 0; k < sides; k++) {
      const a = i * (sides + 1) + k;
      const b = a + sides + 1;
      order.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  return { corners: new Float32Array(corners), order: new Uint32Array(order) };
}

/** Gathers corners and the firelight on them. */
class Build {
  readonly out: number[] = [];

  /** Laid close against its neighbours: only its underside sees the fire. */
  close = false;

  corner(p: Vec3, n: Vec3, c: Color, made: number) {
    const lifted: Vec3 = [p[0] + n[0] * 0.03, p[1] + n[1] * 0.03, p[2] + n[2] * 0.03];
    this.out.push(...p, ...n, ...c, this.close && n[1] > -0.9 ? 0 : firelight(lifted), made);
  }

  flat(c: Color, made: number, ...ring: Vec3[]) {
    const [a, b, d] = [ring[0]!, ring[1]!, ring[2]!];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n: Vec3 = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const l = Math.hypot(...n) || 1;
    const unit: Vec3 = [n[0] / l, n[1] / l, n[2] / l];
    for (let i = 1; i < ring.length - 1; i++) for (const p of [a, ring[i]!, ring[i + 1]!]) this.corner(p, unit, c, made);
  }

  /** A block with its edges taken off. */
  block([x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3, c: Color, made = MADE.stone, bevel = 0.022) {
    const b = Math.min(bevel, (x1 - x0) / 3, (y1 - y0) / 3, (z1 - z0) / 3);
    const lo: Vec3 = [x0, y0, z0];
    const hi: Vec3 = [x1, y1, z1];
    /** A corner of the block, given for each axis 0 or 1, drawn in along every axis but one. */
    const at = (s: number[], face: number): Vec3 => [0, 1, 2].map((k) => (s[k] ? hi[k]! - (k === face ? 0 : b) : lo[k]! + (k === face ? 0 : b))) as Vec3;
    for (let k = 0; k < 3; k++) {
      const [u, v] = [(k + 1) % 3, (k + 2) % 3];
      for (const side of [0, 1]) {
        const s = (p: number, q: number) => {
          const w = [0, 0, 0];
          [w[k], w[u], w[v]] = [side, p, q];
          return w;
        };
        const ring = [s(0, 0), s(1, 0), s(1, 1), s(0, 1)].map((w) => at(w, k));
        this.flat(c, made, ...(side ? ring : ring.reverse()));
        // The edge between this side and the next axis.
        for (const p of [0, 1]) {
          const edge = [at(s(p, 0), k), at(s(p, 1), k), at(s(p, 1), u), at(s(p, 0), u)];
          this.flat(c, made, ...(side === p ? edge.reverse() : edge));
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      const s = [i & 1, (i >> 1) & 1, i >> 2];
      const tip = [at(s, 0), at(s, 1), at(s, 2)];
      this.flat(c, made, ...((s[0]! + s[1]! + s[2]!) % 2 ? tip : tip.reverse()));
    }
  }

  /** A round piece from a to b. */
  round(a: Vec3, b: Vec3, r0: number, r1: number, c: Color, end: Color, made: number, sides = 9) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d);
    const w = d.map((v) => v / l) as Vec3;
    const t: Vec3 = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (p: Vec3, q: Vec3): Vec3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const u0 = cross(w, t);
    const ul = Math.hypot(...u0);
    const u = u0.map((v) => v / ul) as Vec3;
    const v = cross(w, u);
    const out = (i: number): Vec3 => {
      const [s, k] = [Math.sin((i / sides) * Math.PI * 2), Math.cos((i / sides) * Math.PI * 2)];
      return [u[0] * k + v[0] * s, u[1] * k + v[1] * s, u[2] * k + v[2] * s];
    };
    const on = (p: Vec3, n: Vec3, r: number): Vec3 => [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r];
    for (let i = 0; i < sides; i++) {
      const [n, m] = [out(i), out(i + 1)];
      for (const [p, q, r] of [[a, n, r0], [a, m, r0], [b, m, r1], [a, n, r0], [b, m, r1], [b, n, r1]] as const) this.corner(on(p, q, r), q, c, made);
      for (const [p, r, way] of [[a, r0, -1], [b, r1, 1]] as const) {
        const face = w.map((k) => k * way) as Vec3;
        for (const q of [p, on(p, n, r), on(p, m, r)]) this.corner(q, face, end, made);
      }
    }
  }

  /** Snow that lies on something: a soft low mound. */
  mound([x0, y, z0]: Vec3, [x1, , z1]: Vec3, high: number, seed: number) {
    const [nx, nz] = [Math.max(3, Math.round((x1 - x0) / 0.12)), 5];
    const at = (i: number, k: number): Vec3 => {
      const [s, t] = [i / nx, k / nz];
      const body = Math.min(1, 5 * s, 5 * (1 - s)) ** 0.5 * (4 * t * (1 - t)) ** 0.42;
      const lump = 0.7 + 0.3 * Math.sin(s * (x1 - x0) * 7 + seed) + 0.12 * Math.sin(s * 31 + t * 5 + seed * 2);
      return [mix(x0, x1, s), y - 0.01 + high * body * lump, mix(z0, z1, t)];
    };
    const normal = (i: number, k: number): Vec3 => {
      const [l, r, f, b] = [at(Math.max(i - 1, 0), k), at(Math.min(i + 1, nx), k), at(i, Math.max(k - 1, 0)), at(i, Math.min(k + 1, nz))];
      const n: Vec3 = [-(r[1] - l[1]) / (r[0] - l[0]), 1, -(b[1] - f[1]) / (b[2] - f[2])];
      const len = Math.hypot(...n);
      return [n[0] / len, n[1] / len, n[2] / len];
    };
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]] as const) this.corner(at(i + a, k + b), normal(i + a, k + b), [0.86, 0.91, 0.97], MADE.snow);
  }

  /** Courses of stone. top: the height they fill, or how high a broken wall stands at each place along it. */
  courses(along: 'x' | 'z', from: number, to: number, [n0, n1]: [number, number], foot: number, top: number | ((at: number) => number), seed: number, hole?: (a: number, b: number, y: number) => boolean) {
    let y = foot;
    const whole = typeof top === 'number';
    const rows = whole ? Math.round((top - foot) / 0.21) : 40;
    for (let row = 0; row < rows; row++) {
      const sway = (i: number) => (i <= 0 || i >= rows ? 0 : 0.035 * (chance(seed + i * 3.1) - 0.5));
      const h = whole ? (top - foot) / rows + sway(row + 1) - sway(row) : 0.17 + 0.09 * chance(seed + row * 3.1);
      const reach = (at: number) => (whole ? 99 : top(at));
      let at = from;
      let laid = false;
      for (let i = 0; at < to - 0.01; i++) {
        const n = seed + row * 57 + i;
        let end = at + 0.26 + 0.34 * chance(n);
        if (to - end < 0.16) end = to;
        if (y + h * 0.6 < reach((at + end) / 2) && !hole?.(at, end, y + h / 2)) {
          laid = true;
          const [d0, d1] = [0.035 * chance(n + 0.3), 0.035 * chance(n + 0.6)];
          const shade = 0.55 + 0.75 * chance(n + 0.9);
          const warm = chance(n + 0.45);
          const c: Color = [mix(0.25, 0.3, warm) * shade, 0.27 * shade, mix(0.29, 0.23, warm) * shade];
          const g = 0.007;
          if (along === 'x') this.block([at + g, y + g, n0 + d0], [end - g, y + h - g, n1 - d1], c);
          else this.block([n0 + d0, y + g, at + g], [n1 - d1, y + h - g, end - g], c);
          // Mortar behind the joints.
          const [m0, m1] = [n0 + 0.055, n1 - 0.055];
          const [e0, e1] = [at === from ? at + 0.05 : at, end === to ? end - 0.05 : end];
          this.block(along === 'x' ? [e0, y, m0] : [m0, y, e0], along === 'x' ? [e1, y + h, m1] : [m1, y + h, e1], [0.1, 0.095, 0.095], MADE.stone, 0.002);
          // Snow where nothing stands on it.
          if (y + h * 1.6 >= reach((at + end) / 2)) this.mound(along === 'x' ? [at, y + h, n0] : [n0, y + h, at], along === 'x' ? [end, 0, n1] : [n1, 0, end], 0.11, n);
        }
        at = end;
      }
      if (!laid && y > foot + 0.5) break;
      y += h;
    }
  }
}

/** Where pines stand: [x, z, height]. */
export function pines(): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i < 400 && out.length < 74; i++) {
    const way = (chance(i) - 0.5) * Math.PI * 1.75;
    const r = 11 + 62 * chance(i + 700) ** 1.5;
    const [x, z] = [Math.sin(way) * r, -Math.cos(way) * r];
    // A clear view up the valley behind the chimney.
    if (Math.abs(way) < 0.2 && r < 45) continue;
    if (out.some(([a, b]) => Math.hypot(a - x, b - z) < 2.4)) continue;
    out.push([x, z, 5 + 7 * chance(i + 1400)]);
  }
  return out;
}

/** Boughs in tiers, each a skirt of long and short branches; snow lies toward their ends. */
function pine(b: Build, [x, z, h]: [number, number, number], seed: number) {
  const y = groundHeight(x, z) - 0.2;
  const tiers = 13;
  const sides = 18;
  b.round([x, y, z], [x, y + h * 0.3, z], 0.16, 0.1, [0.12, 0.09, 0.07], [0.1, 0.08, 0.06], MADE.wood, 5);
  for (let t = 0; t < tiers; t++) {
    const s = t / tiers;
    const low = y + h * (0.12 + 0.83 * s);
    const high = low + h * 0.17 * (1 - 0.4 * s);
    const r = h * 0.19 * (1 - s) ** 0.9 + 0.1;
    const turn = chance(seed + t * 5) * 6;
    const ring = Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2 + turn;
      const n = seed * 9 + t * 31 + (i % sides);
      const q = r * (i % 2 ? 0.5 + 0.12 * chance(n) : 0.85 + 0.4 * chance(n));
      const snow = i % 2 ? 0.04 : 0.25 + 0.7 * chance(n + 0.4);
      const out: Vec3 = [Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8];
      const p: Vec3 = [x + Math.cos(a) * q, low - 0.24 * q + (i % 2 ? 0.1 * r : 0), z + Math.sin(a) * q];
      return { p, out, c: [mix(0.02, 0.7, snow), mix(0.045, 0.76, snow), mix(0.042, 0.84, snow)] as Color };
    });
    const dark: Color = [0.016, 0.034, 0.032];
    for (let i = 0; i < sides; i++) {
      const [p, q] = [ring[i]!, ring[(i + 1) % sides]!];
      b.corner(q.p, q.out, q.c, MADE.pine);
      b.corner(p.p, p.out, p.c, MADE.pine);
      b.corner([x, high, z], [(p.out[0] + q.out[0]) / 2, 0.6, (p.out[2] + q.out[2]) / 2], dark, MADE.pine);
    }
  }
}

/** Everything that stands: the hearth, the walls, wood, pines. */
export function refugeMesh(): Float32Array {
  const b = new Build();
  const { half, foot, head, back, front } = OPENING;
  // The slab it stands on, and the firebox.
  b.block([-1.5, -0.12, -0.5], [1.5, foot, 1.05], [0.26, 0.25, 0.25], MADE.stone, 0.03);
  const soot: Color = [0.07, 0.062, 0.06];
  for (let row = 0; row < 7; row++) {
    const y = foot + row * 0.155;
    for (let i = -1; i < 6; i++) {
      const x = -half + i * 0.27 + (row % 2) * 0.13;
      const [a, c] = [Math.max(-half, x), Math.min(half, x + 0.262)];
      const k = 0.75 + 0.6 * chance(row * 9 + i);
      if (c - a > 0.04) b.block([a, y, back - 0.1], [c, y + 0.148, back + 0.012 * chance(row * 5 + i)], [soot[0] * k * 1.2, soot[1] * k, soot[2] * k * 0.85], MADE.stone, 0.01);
    }
  }
  // Jambs, with a wide head stone over the opening, the shelf and the chimney.
  b.courses('x', -1.35, -half, [-0.5, front], foot, 1.66, 11);
  b.courses('x', half, 1.35, [-0.5, front], foot, 1.66, 23);
  b.close = true;
  const arch = 7;
  for (let i = 0; i < arch; i++) {
    const [x0, x1] = [mix(-half - 0.02, half + 0.02, i / arch), mix(-half - 0.02, half + 0.02, (i + 1) / arch)];
    const k = 0.85 + 0.35 * chance(i + 60);
    const drop = i === (arch - 1) / 2 ? 0.05 : 0;
    b.block([x0 + 0.001, head - drop, -0.3], [x1 - 0.001, 1.66, front + 0.02 + drop], [0.33 * k, 0.31 * k, 0.3 * k], MADE.stone, 0.006);
  }
  b.block([-half, head + 0.02, -0.28], [half, 1.65, front - 0.04], [0.06, 0.055, 0.055]);
  b.close = false;
  b.block([-1.56, 1.66, -0.5], [1.56, 1.84, 0.66], [0.2, 0.125, 0.075], MADE.wood, 0.03);
  b.mound([-1.56, 1.84, 0.3], [-0.55, 0, 0.66], 0.07, 4);
  b.mound([0.4, 1.84, 0.34], [1.56, 0, 0.66], 0.08, 9);
  // On the shelf: a lantern's place, two jars, a clock that stopped.
  b.round([-0.32, 1.84, 0.46], [-0.32, 2.02, 0.46], 0.06, 0.045, [0.22, 0.13, 0.09], [0.1, 0.07, 0.05], MADE.stone, 10);
  b.round([-0.13, 1.84, 0.44], [-0.13, 1.97, 0.44], 0.05, 0.05, [0.13, 0.17, 0.2], [0.08, 0.1, 0.12], MADE.stone, 10);
  for (const [y, w, d, seed] of [[1.84, 0.98, 0.3, 31], [2.9, 0.78, 0.26, 47]] as const) {
    const to = y + (seed === 31 ? 1.1 : 2.3);
    // Four sides of one course each, the front and back over the corners.
    b.courses('x', -w, w, [d - 0.22, d], y, to, seed);
    b.courses('x', -w, w, [-0.5, -0.28], y, to, seed + 3);
    b.courses('z', -0.28, d - 0.22, [-w, -w + 0.22], y, to, seed + 5);
    b.courses('z', -0.28, d - 0.22, [w - 0.22, w], y, to, seed + 7);
  }
  for (const [x0, x1, z0, z1] of [[-0.88, 0.88, 0, 0.36], [-0.88, 0.88, -0.6, -0.34], [-0.88, -0.6, -0.34, 0], [0.6, 0.88, -0.34, 0]] as const) b.block([x0, 5.16, z0], [x1, 5.32, z1], [0.3, 0.29, 0.29], MADE.stone, 0.03);
  b.mound([-0.88, 5.32, 0], [0.88, 0, 0.36], 0.13, 2);
  WALLS.forEach((w, k) => {
    const top = (at: number) => {
      const t = (at - w.from) / (w.to - w.from);
      return mix(w.high[0], w.high[1], t) + 0.42 * (chance(Math.floor(at * 2.6) + k * 31) - 0.5);
    };
    const hole = w.window ? (a: number, c: number, y: number) => y > 0.95 && (a + c) / 2 > w.window[0] && (a + c) / 2 < w.window[1] : undefined;
    b.courses(w.along, w.from, w.to, [w.at - 0.21, w.at + 0.21], -0.1, top, 100 + k * 400, hole);
  });

  // The fire's own wood, and the bed of coals.
  const bark: Color = [0.16, 0.1, 0.06];
  const cut: Color = [0.5, 0.33, 0.18];
  b.block([-0.55, foot, -0.18], [0.55, foot + 0.07, 0.3], [1, 0.3, 0.05], MADE.ember, 0.03);
  b.round([-0.5, 0.29, 0.02], [0.48, 0.27, 0.1], 0.075, 0.065, [0.09, 0.05, 0.03], [0.4, 0.13, 0.03], MADE.ember, 10);
  b.round([-0.4, 0.28, 0.24], [0.52, 0.3, 0.2], 0.07, 0.06, [0.09, 0.05, 0.03], [0.4, 0.13, 0.03], MADE.ember, 10);
  b.round([-0.36, 0.4, 0.2], [0.34, 0.43, 0.02], 0.062, 0.07, [0.09, 0.05, 0.03], [0.4, 0.13, 0.03], MADE.ember, 10);
  // Split wood stacked by the hearth, and a log to sit on.
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 7 - row; i++) {
      const [x, y] = [1.85 + i * 0.2 + row * 0.1, 0.11 + row * 0.172];
      const n = row * 9 + i;
      const r = 0.088 + 0.012 * chance(n);
      const k = 0.75 + 0.5 * chance(n + 80);
      b.round([x, y, 0.08 + 0.05 * chance(n + 5)], [x, y, 0.72 + 0.12 * chance(n + 9)], r, r, [bark[0] * k, bark[1] * k, bark[2] * k], [cut[0] * k, cut[1] * k, cut[2] * k], MADE.wood, 9);
    }
  }
  b.round([-3.1, 0.2, 2.75], [-1.75, 0.2, 3.35], 0.21, 0.19, bark, cut, MADE.wood, 14);
  // Stones that fell from the walls.
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1;
    const [x, z] = [side * (2.4 + 3.6 * chance(i + 300)), 0.4 + 3.6 * chance(i + 340) ** 1.6];
    if (side < 0 && x > -3.6 && z > 2) continue;
    const s = 0.09 + 0.15 * chance(i + 380);
    const k = 0.7 + 0.5 * chance(i + 420);
    const y = groundHeight(x, z) - 0.05;
    if (x > 1.7 && x < 3.4 && z < 1.1) continue;
    b.block([x - s, y, z - s * 0.8], [x + s, y + s * 1.2, z + s * 0.8], [0.3 * k, 0.29 * k, 0.29 * k], MADE.stone, 0.045);
  }
  pines().forEach((p, i) => pine(b, p, i));
  return new Float32Array(b.out);
}

/** The firelight on the ground about the hearth: one byte for each place, GROUND_REACH metres to each side of (0, 1). */
export function groundLight(side: number): Uint8Array {
  const things = [[-2.75, 2.9, 0.2, 0.4], [-2.42, 3.05, 0.2, 0.4], [-2.1, 3.2, 0.2, 0.4], [2, 0.4, 0.2, 0.9], [2.5, 0.4, 0.25, 0.8], [3, 0.4, 0.2, 0.5]];
  const out = new Uint8Array(side * side);
  for (let k = 0; k < side; k++) {
    for (let i = 0; i < side; i++) {
      const x = ((i + 0.5) / side) * 2 * GROUND_REACH - GROUND_REACH;
      const z = 1 + ((k + 0.5) / side) * 2 * GROUND_REACH - GROUND_REACH;
      out[k * side + i] = 255 * firelight([x, 0.02, z], things);
    }
  }
  return out;
}
