/**
 * Santa's sleigh, on its round of the North Pole from the first Sunday of
 * Advent until the new year (seasons.ts). One mesh and one draw. Each piece of
 * the train knows how far ahead of the sleigh it runs, so the shader can bend
 * the whole train along its round.
 */
import type { Vec3 } from './turn.ts';

/** How far north the round lies, in radians, how high, and the size of one unit of the mesh, both in planet radii. */
export const ROUND = { north: 1.16, high: 0.085, unit: 0.042 };
/** Seconds for one round. */
export const LAP = 48;
/** Floats a corner carries: place, direction of the surface, colour, own light, how far ahead, how far a hoof swings. */
export const CORNER = 12;

const RED: Vec3 = [0.62, 0.02, 0.025];
const FUR: Vec3 = [0.92, 0.9, 0.86];
const SKIN: Vec3 = [0.78, 0.45, 0.32];
const HIDE: Vec3 = [0.3, 0.16, 0.075];
const PALE: Vec3 = [0.62, 0.48, 0.34];
const HORN: Vec3 = [0.72, 0.58, 0.38];
const GOLD: Vec3 = [0.85, 0.52, 0.1];
const SACK: Vec3 = [0.34, 0.2, 0.09];
const DARK: Vec3 = [0.05, 0.035, 0.03];
const NOSE: Vec3 = [1, 0.05, 0.03];

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** In each piece x is to the right, y up and z ahead. */
class Train {
  readonly out: number[] = [];
  ahead = 0;
  side = 0;

  private corner(p: Vec3, n: Vec3, color: Vec3, glow: number, swing: number) {
    this.out.push(p[0] + this.side, p[1], p[2], ...n, ...color, glow, this.ahead, swing);
  }

  flat(color: Vec3, ...ring: Vec3[]) {
    const n = unit(cross(minus(ring[1]!, ring[0]!), minus(ring[2]!, ring[0]!)));
    for (let i = 1; i < ring.length - 1; i++) for (const p of [ring[0]!, ring[i]!, ring[i + 1]!]) this.corner(p, n, color, 0, 0);
  }

  ball(color: Vec3, mid: Vec3, r: Vec3, glow = 0, round = 10, high = 6) {
    const at = (i: number, k: number): Vec3 => {
      const [a, b] = [(i / round) * Math.PI * 2, (k / high) * Math.PI];
      return [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)];
    };
    for (let i = 0; i < round; i++)
      for (let k = 0; k < high; k++)
        for (const n of [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k), at(i + 1, k + 1), at(i, k + 1)])
          this.corner([mid[0] + n[0] * r[0], mid[1] + n[1] * r[1], mid[2] + n[2] * r[2]], unit([n[0] / r[0], n[1] / r[1], n[2] / r[2]]), color, glow, 0);
  }

  /** A round bar. swing: how far its far end moves with the gallop. */
  bar(color: Vec3, from: Vec3, to: Vec3, r0: number, r1 = r0, swing = 0) {
    const along = unit(minus(to, from));
    const a = unit(cross(along, Math.abs(along[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]));
    const b = cross(along, a);
    const n = (i: number): Vec3 => {
      const [c, s] = [Math.cos((i / 6) * Math.PI * 2), Math.sin((i / 6) * Math.PI * 2)];
      return [a[0] * c + b[0] * s, a[1] * c + b[1] * s, a[2] * c + b[2] * s];
    };
    const put = (i: number, end: 0 | 1) => {
      const [p, r, d] = [end ? to : from, end ? r1 : r0, n(i)];
      this.corner([p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r], d, color, 0, end * swing);
    };
    for (let i = 0; i < 6; i++) for (const [k, end] of [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]] as const) put(k, end);
  }

  bars(color: Vec3, r: number, ...line: Vec3[]) {
    line.slice(1).forEach((p, i) => this.bar(color, line[i]!, p, r));
  }
}

function reindeer(t: Train, lead: boolean) {
  t.ball(HIDE, [0, 1.02, 0], [0.24, 0.27, 0.62]);
  t.ball(PALE, [0, 1.06, -0.62], [0.09, 0.13, 0.09]);
  t.bar(PALE, [0, 1.1, 0.42], [0, 1.55, 0.74], 0.2, 0.12);
  t.ball(HIDE, [0, 1.64, 0.88], [0.12, 0.13, 0.25]);
  t.ball(lead ? NOSE : DARK, [0, 1.6, 1.12], lead ? [0.1, 0.1, 0.1] : [0.05, 0.05, 0.05], lead ? 1 : 0);
  t.bar(RED, [0, 0.98, 0.3], [0, 1.0, 0.38], 0.3);
  for (const m of [-1, 1]) {
    // Fore legs reach as hind legs push.
    t.bar(HIDE, [m * 0.13, 0.95, 0.42], [m * 0.13, 0.3, 0.62], 0.085, 0.045, 0.34);
    t.bar(HIDE, [m * 0.13, 0.95, -0.42], [m * 0.13, 0.3, -0.62], 0.1, 0.045, -0.34);
    t.bars(HORN, 0.03, [m * 0.07, 1.74, 0.8], [m * 0.28, 2.02, 0.62], [m * 0.36, 2.38, 0.66]);
    t.bar(HORN, [m * 0.2, 1.92, 0.69], [m * 0.24, 2.16, 0.9], 0.026);
    t.bar(HORN, [m * 0.32, 2.18, 0.64], [m * 0.46, 2.36, 0.5], 0.026);
  }
}

function sleigh(t: Train) {
  // The body: two curved sides, a floor, a high back and a rolled front.
  const line: [number, number][] = [[-1.15, 1.75], [-1.2, 1.1], [-0.95, 0.55], [0.75, 0.5], [1.15, 0.8], [1.3, 1.3]];
  const top: [number, number][] = [[-1.15, 1.75], [-0.85, 1.3], [-0.3, 1.05], [0.5, 1.0], [1.05, 1.1], [1.3, 1.3]];
  for (const m of [-0.55, 0.55]) {
    for (let i = 0; i < line.length - 1; i++) t.flat(RED, [m, line[i]![1], line[i]![0]], [m, line[i + 1]![1], line[i + 1]![0]], [m, top[i + 1]![1], top[i + 1]![0]], [m, top[i]![1], top[i]![0]]);
    t.bars(GOLD, 0.045, ...top.map(([z, y]): Vec3 => [m, y, z]));
    // The runner and its posts.
    t.bars(GOLD, 0.05, [m, 0.12, -1.35], [m, 0.1, 1.2], [m, 0.24, 1.6], [m, 0.6, 1.78], [m, 0.82, 1.6]);
    for (const z of [-0.75, 0.6]) t.bar(GOLD, [m, 0.1, z], [m, 0.55, z], 0.04);
  }
  for (let i = 0; i < line.length - 1; i++) t.flat(RED, [-0.55, line[i]![1], line[i]![0]], [0.55, line[i]![1], line[i]![0]], [0.55, line[i + 1]![1], line[i + 1]![0]], [-0.55, line[i + 1]![1], line[i + 1]![0]]);

  // The sack, behind the seat.
  t.ball(SACK, [0, 1.55, -0.72], [0.52, 0.62, 0.46]);
  t.ball(SACK, [0.12, 2.12, -0.75], [0.16, 0.2, 0.15]);

  // Santa.
  t.ball(RED, [0, 1.35, 0.12], [0.42, 0.52, 0.38]);
  t.ball(FUR, [0, 1.02, 0.14], [0.44, 0.1, 0.42]);
  t.ball(SKIN, [0, 1.98, 0.16], [0.21, 0.23, 0.21]);
  t.ball(FUR, [0, 1.83, 0.28], [0.23, 0.27, 0.17]);
  t.ball(FUR, [0, 2.1, 0.14], [0.25, 0.075, 0.25]);
  t.bar(RED, [0, 2.1, 0.12], [0, 2.44, -0.04], 0.22, 0.08);
  t.bar(RED, [0, 2.44, -0.04], [0, 2.4, -0.3], 0.08, 0.04);
  t.ball(FUR, [0, 2.36, -0.36], [0.085, 0.085, 0.085]);
  for (const m of [-1, 1]) {
    t.bar(RED, [m * 0.34, 1.62, 0.14], [m * 0.3, 1.38, 0.66], 0.14, 0.1);
    t.ball(FUR, [m * 0.3, 1.38, 0.68], [0.12, 0.12, 0.08]);
    t.ball(DARK, [m * 0.29, 1.38, 0.79], [0.09, 0.09, 0.09]);
  }
}

/** Four pairs and one in the lead. */
const PAIRS = [3.5, 5.6, 7.7, 9.8];
const LEAD = 11.9;

export function sleighMesh(): Float32Array {
  const t = new Train();
  sleigh(t);
  for (const ahead of [...PAIRS, LEAD]) {
    for (const side of ahead === LEAD ? [0] : [-0.5, 0.5]) {
      Object.assign(t, { ahead, side });
      reindeer(t, ahead === LEAD);
    }
  }
  // The reins, from hand to harness, in short lengths that follow the bend.
  t.side = 0;
  const stops: [number, number][] = [[0.8, 1.38], ...PAIRS.map((a): [number, number] => [a + 0.34, 1.26]), [LEAD + 0.34, 1.26]];
  for (const m of [-0.12, 0.12]) {
    stops.slice(1).forEach(([to, y1], i) => {
      const [from, y0] = stops[i]!;
      t.ahead = (from + to) / 2;
      t.bar(DARK, [m, y0, from - t.ahead], [m, y1, to - t.ahead], 0.022);
    });
  }
  return new Float32Array(t.out);
}
