/**
 * Points of light and colour for the holidays: fireworks, petals, flames,
 * signals. Eight numbers a point; what they mean depends on the kind
 * (SPARK_VERT in shaders.ts). The shader does all the moving.
 */
import { firePlaces, FLAME } from './dressing.ts';
import { cross, unit } from './mesh.ts';
import { places, type Vec3 } from './turn.ts';
import { FIRST_PLACE } from './worlds.ts';

export const SPARK = 8;
export const KIND = { fireworks: 0, petals: 1, flames: 2, signals: 3 };

const chance = (n: number) => {
  const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
};
/** Points spread evenly over a ball. */
const even = (i: number, n: number, turn = 0): Vec3 => {
  const y = 1 - (2 * i + 1) / n;
  const r = Math.sqrt(1 - y * y);
  return [r * Math.sin(i * 2.39996 + turn), y, r * Math.cos(i * 2.39996 + turn)];
};

/** Place, when in the round it goes up; direction, colour. */
export function fireworks(): Float32Array {
  const out: number[] = [];
  const [shells, stars, trail] = [48, 64, 4];
  for (let s = 0; s < shells; s++) {
    const site = even(s, shells, 0.4);
    for (let i = 0; i < stars; i++) {
      const d = even(i, stars, s);
      // The colour before the point, how far a spark trails behind it.
      for (let k = 0; k < trail; k++) out.push(...site, chance(s), ...d, (s % 4) + k / 10);
    }
  }
  return new Float32Array(out);
}

/** Place, a number of its own; colour, height over the ground. */
export function petals(colors: Vec3[], count: number, high: number): Float32Array {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(...even(i, count), chance(i), ...colors[i % colors.length]!, 0.012 + high * chance(i + 5000) ** 1.6);
  return new Float32Array(out);
}

/** Place, height; nothing, a number of its own. */
export function flames(world: 'ice' | 'highlands'): Float32Array {
  return new Float32Array(firePlaces(world).flatMap((p, i) => [...p, FLAME * (0.85 + 0.4 * chance(i)), 0, 0, 0, chance(i + 60)]));
}

/** From, place on the way; to, a number of its own. From 10 up: a ring that widens, with a direction instead of an end. */
export function signals(): Float32Array {
  const out: number[] = [];
  const posts = [...places(5, FIRST_PLACE.trench), ...Array.from({ length: 11 }, (_, i) => even(i, 11, 1.3))];
  let way = 0;
  posts.forEach((a, i) => {
    const near = posts
      .map((b, k) => ({ b, k, far: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) }))
      .filter(({ k, far }) => k !== i && far > 0.3)
      .sort((p, q) => p.far - q.far)
      .slice(0, 3);
    for (const { b, k } of near) {
      if (k < i && near.length > 2) continue;
      way++;
      for (let n = 0; n <= 170; n++) out.push(...a, n / 170, ...b, chance(way));
    }
    const east = unit(cross([0, 1, 0], a));
    const north = cross(a, east);
    for (let ring = 0; ring < 3; ring++) {
      for (let n = 0; n < 90; n++) {
        const [c, s] = [Math.cos((n / 90) * Math.PI * 2), Math.sin((n / 90) * Math.PI * 2)];
        out.push(...a, ring / 3 + chance(i) / 3, ...([0, 1, 2].map((v) => east[v]! * c + north[v]! * s) as Vec3), 10);
      }
    }
  });
  return new Float32Array(out);
}
