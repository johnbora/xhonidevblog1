/** Builds the shapes that the planets show on their holidays. No browser in here, so it can be tested. */
import type { Vec3 } from './turn.ts';

/** Floats a corner carries: place, direction of the surface, colour, own light, and two for the shader (Mesh.ahead, Mesh.swing). */
export const CORNER = 12;

export const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Puts together a shape from flat pieces, balls and bars. */
export class Mesh {
  readonly out: number[] = [];
  /** The last two numbers of a corner. What they say depends on the shader that draws it. */
  ahead = 0;
  swing = 0;
  side = 0;
  /** Where the shape stands on the planet: x east, y up and z north before it is spun. Left out, the shape stays as it is. */
  private stand: { place: Vec3; axes: [Vec3, Vec3, Vec3]; size: number } | null = null;

  /** Everything made from now on stands at this place. spin: as in THING_VERT (shaders.ts). */
  at(place: Vec3, size: number, spin = 0) {
    const east = unit(cross([0, 1, 0], place));
    const north = cross(place, east);
    const [c, s] = [Math.cos(spin), Math.sin(spin)];
    const mix = (a: number, b: number): Vec3 => [east[0] * a + north[0] * b, east[1] * a + north[1] * b, east[2] * a + north[2] * b];
    this.stand = { place, axes: [mix(c, s), place, mix(-s, c)], size };
  }

  private corner(p: Vec3, n: Vec3, color: Vec3, glow: number, swing: number) {
    let [at, out]: [Vec3, Vec3] = [[p[0] + this.side, p[1], p[2]], n];
    if (this.stand) {
      const { place, axes, size } = this.stand;
      const turn = (v: Vec3): Vec3 => [0, 1, 2].map((k) => axes[0][k]! * v[0] + axes[1][k]! * v[1] + axes[2][k]! * v[2]) as Vec3;
      out = turn(n);
      at = turn(at).map((v, k) => place[k]! + v * size) as Vec3;
    }
    this.out.push(...at, ...out, ...color, glow, this.ahead, swing + this.swing);
  }

  flat(color: Vec3, ...ring: Vec3[]) {
    this.sheet(color, 0, ...ring);
  }

  sheet(color: Vec3, glow: number, ...ring: Vec3[]) {
    const n = unit(cross(minus(ring[1]!, ring[0]!), minus(ring[2]!, ring[0]!)));
    for (let i = 1; i < ring.length - 1; i++) for (const p of [ring[0]!, ring[i]!, ring[i + 1]!]) this.corner(p, n, color, glow, 0);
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
  bar(color: Vec3, from: Vec3, to: Vec3, r0: number, r1 = r0, swing = 0, glow = 0, round = 6) {
    const along = unit(minus(to, from));
    const a = unit(cross(along, Math.abs(along[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]));
    const b = cross(along, a);
    const n = (i: number): Vec3 => {
      const [c, s] = [Math.cos((i / round) * Math.PI * 2), Math.sin((i / round) * Math.PI * 2)];
      return [a[0] * c + b[0] * s, a[1] * c + b[1] * s, a[2] * c + b[2] * s];
    };
    const put = (i: number, end: 0 | 1) => {
      const [p, r, d] = [end ? to : from, end ? r1 : r0, n(i)];
      this.corner([p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r], d, color, glow, end * swing);
    };
    for (let i = 0; i < round; i++) for (const [k, end] of [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]] as const) put(k, end);
  }

  bars(color: Vec3, r: number, ...line: Vec3[]) {
    line.slice(1).forEach((p, i) => this.bar(color, line[i]!, p, r));
  }
}
