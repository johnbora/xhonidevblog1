/**
 * What stands on a planet: shapes too tall to be painted on the ground. They
 * are drawn in low orbit only, in front of the same camera as the ground.
 */
import { places, type Vec3 } from './turn.ts';
import { FIRST_PLACE, RECORDS } from './worlds.ts';

export interface Standing {
  place: Vec3;
  /** In planet radii. */
  height: number;
  /** An obelisk: 1 is finished, less is how far the building has come. Elsewhere: the way it faces, in radians. */
  built: number;
}

const chance = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Silver Properties: an obelisk for every closed transaction, one to a square
 * of the plan. The tall ones mark the records. Some are still going up.
 */
export function obelisks(): Standing[] {
  const tall = places(RECORDS.capital, FIRST_PLACE.capital).map((place): Standing => ({ place, height: 0.3, built: 1 }));
  const field: Standing[] = [];
  for (let row = -6; row < 6; row++) {
    for (let col = 0; col < 36; col++) {
      const n = (row + 6) * 36 + col;
      if (chance(n) > 0.74) continue;
      const lat = ((row + 0.5) * Math.PI) / 18;
      // Squares narrow toward the poles; every other one stands empty there.
      if (Math.abs(row + 0.5) > 4 && col % 2) continue;
      const lon = ((col + 0.5) * Math.PI) / 18;
      const place: Vec3 = [Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)];
      if (tall.some(({ place: t }) => Math.hypot(t[0] - place[0], t[1] - place[1], t[2] - place[2]) < 0.2)) continue;
      field.push({ place, height: 0.075 + 0.075 * chance(n + 500) ** 2, built: chance(n + 900) < 0.2 ? 0.3 + 0.5 * chance(n + 1300) : 1 });
    }
  }
  return [...tall, ...field];
}

/** One obelisk: for each corner its place across (x, z), its level (0 foot, 1 shoulder, 2 tip) and its side's direction. */
export function obeliskMesh(): Float32Array {
  const out: number[] = [];
  for (let side = 0; side < 4; side++) {
    const [nx, nz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][side]!;
    const corner = (across: number, level: number) => out.push(nx! - nz! * across, nz! + nx! * across, level, nx!, nz!, across);
    for (const [a, l] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1], [-1, 1], [1, 1], [0, 2]] as const) corner(a, l);
  }
  return new Float32Array(out);
}

/** A shadow: a strip along the ground. For each corner, how far along (0 to 1) and which edge. */
export function shadowMesh(): Float32Array {
  const parts = 6;
  const out: number[] = [];
  for (let i = 0; i < parts; i++) {
    const [a, b] = [i / parts, (i + 1) / parts];
    out.push(a, -1, b, -1, b, 1, a, -1, b, 1, a, 1);
  }
  return new Float32Array(out);
}

/** What a piece is made of (THING in shaders.ts). */
const MADE_OF = { stone: 0, slate: 1, window: 2, horn: 3, pine: 4 };

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Gathers the corners of a shape one unit high: place, direction of the surface, what it is made of. */
class Shape {
  readonly out: number[] = [];

  /** A flat piece, seen from outside with its corners in a ring. */
  flat(made: number, ...ring: Vec3[]) {
    const n = unit(cross(minus(ring[1]!, ring[0]!), minus(ring[2]!, ring[0]!)));
    for (let i = 1; i < ring.length - 1; i++) for (const p of [ring[0]!, ring[i]!, ring[i + 1]!]) this.out.push(...p, ...n, made);
  }

  /** A round piece between two rings; a top radius of 0 makes a cone. */
  round(made: number, [x, z]: [number, number], y0: number, y1: number, r0: number, r1: number, sides = 10) {
    const at = (i: number, r: number, y: number): Vec3 => [x + r * Math.cos((i / sides) * 2 * Math.PI), y, z + r * Math.sin((i / sides) * 2 * Math.PI)];
    for (let i = 0; i < sides; i++) {
      if (r1 > 0) this.flat(made, at(i, r0, y0), at(i, r1, y1), at(i + 1, r1, y1), at(i + 1, r0, y0));
      else this.flat(made, at(i, r0, y0), [x, y1, z], at(i + 1, r0, y0));
    }
  }

  box(made: number, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3) {
    this.flat(made, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    this.flat(made, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    this.flat(made, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    this.flat(made, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    this.flat(made, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
  }

  /** A bent horn that thins toward its tip. */
  horn(path: Vec3[], thick: number, thin: number) {
    const sides = 5;
    const rings = path.map((p, i) => {
      const along = unit(minus(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(i - 1, 0)]!));
      const a = unit(cross(along, [0.13, 0.2, 1]));
      const b = cross(along, a);
      const r = thick + ((thin - thick) * i) / (path.length - 1);
      return Array.from({ length: sides }, (_, k): Vec3 => {
        const [c, s] = [Math.cos((k / sides) * 2 * Math.PI) * r, Math.sin((k / sides) * 2 * Math.PI) * r];
        return [p[0] + a[0] * c + b[0] * s, p[1] + a[1] * c + b[1] * s, p[2] + a[2] * c + b[2] * s];
      });
    });
    for (let i = 0; i < rings.length - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const q = (k + 1) % sides;
        this.flat(MADE_OF.horn, rings[i]![k]!, rings[i]![q]!, rings[i + 1]![q]!, rings[i + 1]![k]!);
      }
    }
  }
}

/** A Scots baronial tower house: a tall block with stepped gables, corner turrets under cones, and a round stair tower. */
export function towerHouse(): Float32Array {
  const s = new Shape();
  const { stone, slate, window: lit } = MADE_OF;
  s.box(stone, [-0.2, -0.06, -0.14], [0.2, 0.56, 0.14]);
  s.box(stone, [-0.22, 0.5, -0.16], [0.22, 0.56, 0.16]);
  // The roof, and gables that climb past it in steps.
  s.flat(slate, [-0.19, 0.56, 0.13], [0.19, 0.56, 0.13], [0.19, 0.76, 0], [-0.19, 0.76, 0]);
  s.flat(slate, [0.19, 0.56, -0.13], [-0.19, 0.56, -0.13], [-0.19, 0.76, 0], [0.19, 0.76, 0]);
  for (const x of [-0.2, 0.17]) for (let i = 0; i < 5; i++) s.box(stone, [x, 0.56 + i * 0.045, -0.14 + i * 0.027], [x + 0.03, 0.605 + i * 0.045, 0.14 - i * 0.027]);
  s.box(stone, [-0.2, 0.74, -0.03], [-0.14, 0.88, 0.03]);
  // Turrets hung on the corners.
  for (const [x, z] of [[-0.2, 0.14], [0.2, 0.14], [0.2, -0.14]] as [number, number][]) {
    s.round(stone, [x, z], 0.34, 0.42, 0.02, 0.055, 8);
    s.round(stone, [x, z], 0.42, 0.64, 0.055, 0.055, 8);
    s.round(slate, [x, z], 0.64, 0.82, 0.068, 0, 8);
  }
  s.round(stone, [-0.22, -0.15], -0.06, 0.8, 0.09, 0.085, 10);
  s.round(slate, [-0.22, -0.15], 0.8, 1, 0.105, 0, 10);
  // A lower wing.
  s.box(stone, [0.18, -0.06, -0.12], [0.44, 0.27, 0.1]);
  s.flat(slate, [0.18, 0.27, 0.1], [0.44, 0.27, 0.1], [0.44, 0.4, -0.01], [0.18, 0.4, -0.01]);
  s.flat(slate, [0.44, 0.27, -0.12], [0.18, 0.27, -0.12], [0.18, 0.4, -0.01], [0.44, 0.4, -0.01]);
  s.flat(stone, [0.44, 0.27, 0.1], [0.44, 0.27, -0.12], [0.44, 0.4, -0.01]);
  for (const y of [0.12, 0.26, 0.4]) {
    for (const x of [-0.1, 0, 0.1]) {
      s.flat(lit, [x - 0.016, y, 0.143], [x + 0.016, y, 0.143], [x + 0.016, y + 0.06, 0.143], [x - 0.016, y + 0.06, 0.143]);
      s.flat(lit, [x + 0.016, y, -0.143], [x - 0.016, y, -0.143], [x - 0.016, y + 0.06, -0.143], [x + 0.016, y + 0.06, -0.143]);
    }
  }
  for (const x of [0.27, 0.36]) s.flat(lit, [x - 0.014, 0.12, 0.103], [x + 0.014, 0.12, 0.103], [x + 0.014, 0.18, 0.103], [x - 0.014, 0.18, 0.103]);
  return new Float32Array(s.out);
}

/** A stag's antlers on a cairn: a royal, twelve points. */
export function antlers(): Float32Array {
  const s = new Shape();
  s.round(MADE_OF.stone, [0, 0], -0.05, 0.05, 0.16, 0.07, 7);
  for (const m of [-1, 1]) {
    const p = (x: number, y: number, z: number): Vec3 => [m * x, y, z];
    s.horn([p(0.03, 0.02, 0), p(0.12, 0.2, -0.05), p(0.25, 0.42, -0.08), p(0.31, 0.62, -0.05), p(0.28, 0.8, 0)], 0.032, 0.02);
    s.horn([p(0.05, 0.08, -0.01), p(0.1, 0.13, 0.12), p(0.11, 0.24, 0.21)], 0.022, 0.004);
    s.horn([p(0.12, 0.2, -0.05), p(0.2, 0.26, 0.08), p(0.22, 0.37, 0.16)], 0.02, 0.004);
    s.horn([p(0.26, 0.45, -0.08), p(0.37, 0.52, 0.03), p(0.41, 0.64, 0.09)], 0.02, 0.004);
    s.horn([p(0.28, 0.79, 0), p(0.36, 0.88, 0.03), p(0.4, 0.98, 0.04)], 0.02, 0.004);
    s.horn([p(0.28, 0.79, 0), p(0.26, 0.9, -0.03), p(0.27, 1, -0.05)], 0.018, 0.004);
    s.horn([p(0.28, 0.79, 0), p(0.2, 0.87, 0.04), p(0.16, 0.95, 0.06)], 0.018, 0.004);
  }
  return new Float32Array(s.out);
}

export function pine(): Float32Array {
  const s = new Shape();
  s.round(MADE_OF.pine, [0, 0], 0.05, 0.62, 0.24, 0, 6);
  s.round(MADE_OF.pine, [0, 0], 0.4, 1, 0.16, 0, 5);
  return new Float32Array(s.out);
}

/** Antlerthorne: a tower house at each record and lesser ones about, antlers on the open moor, pines in woods. */
export function highlands(): { houses: Standing[]; antlers: Standing[]; pines: Standing[] } {
  const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const spread = (n: number, seed: number): Vec3[] =>
    Array.from({ length: n }, (_, i): Vec3 => {
      const y = (1 - (2 * i + 1) / n) * 0.92;
      const lon = i * 2.39996 + seed + chance(i + seed) * 0.5;
      const r = Math.sqrt(1 - y * y);
      return [r * Math.sin(lon), y, r * Math.cos(lon)];
    });
  const great = places(RECORDS.highlands, FIRST_PLACE.highlands).map((place): Standing => ({ place, height: 0.2, built: 0.4 }));
  const small = spread(15, 3).filter((p) => great.every((g) => apart(g.place, p) > 0.4));
  const houses = [...great, ...small.map((place, i): Standing => ({ place, height: 0.075 + 0.03 * chance(i), built: chance(i + 40) * 6.28 }))];
  const horns = spread(52, 11)
    .filter((p) => houses.every((h) => apart(h.place, p) > 0.2))
    .map((place, i): Standing => ({ place, height: 0.085 + 0.075 * chance(i + 70), built: chance(i + 90) * 6.28 }));
  const pines: Standing[] = [];
  spread(64, 23).forEach((c, i) => {
    const wood = 8 + Math.floor(chance(i + 200) * 10);
    for (let k = 0; k < wood; k++) {
      const n = i * 40 + k;
      const place = unit([c[0] + (chance(n + 3000) - 0.5) * 0.2, c[1] + (chance(n + 5000) - 0.5) * 0.2, c[2] + (chance(n + 7000) - 0.5) * 0.2]);
      if ([...houses, ...horns].some((h) => apart(h.place, place) < h.height * 0.55)) continue;
      pines.push({ place, height: 0.022 + 0.018 * chance(n + 9000), built: 0 });
    }
  });
  return { houses, antlers: horns, pines };
}
