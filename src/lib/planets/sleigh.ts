/**
 * Santa's sleigh, on its round of the North Pole from the first Sunday of
 * Advent until the new year (seasons.ts). One mesh and one draw. Each piece of
 * the train knows how far ahead of the sleigh it runs, so the shader can bend
 * the whole train along its round. In each piece x is to the right, y up and z
 * ahead.
 */
import { Mesh } from './mesh.ts';
import type { Vec3 } from './turn.ts';

const RED: Vec3 = [0.62, 0.02, 0.025];
const FUR: Vec3 = [0.92, 0.9, 0.86];
const SKIN: Vec3 = [0.78, 0.45, 0.32];
const HARNESSED: Vec3 = [0.3, 0.16, 0.075];
const RUSSET: Vec3 = [0.17, 0.075, 0.035];
const PALE: Vec3 = [0.62, 0.48, 0.34];
const HORN: Vec3 = [0.72, 0.58, 0.38];
const GOLD: Vec3 = [0.85, 0.52, 0.1];
const SACK: Vec3 = [0.34, 0.2, 0.09];
const DARK: Vec3 = [0.05, 0.035, 0.03];
const NOSE: Vec3 = [1, 0.05, 0.03];

/** In harness, or a wild stag. */
export function reindeer(t: Mesh, lead: boolean, wild = false) {
  const HIDE = wild ? RUSSET : HARNESSED;
  t.ball(HIDE, [0, 1.02, 0], [0.24, 0.27, 0.62]);
  t.ball(PALE, [0, 1.06, -0.62], [0.09, 0.13, 0.09]);
  t.bar(PALE, [0, 1.1, 0.42], [0, 1.55, 0.74], 0.2, 0.12);
  t.ball(HIDE, [0, 1.64, 0.88], [0.12, 0.13, 0.25]);
  t.ball(lead ? NOSE : DARK, [0, 1.6, 1.12], lead ? [0.1, 0.1, 0.1] : [0.05, 0.05, 0.05], lead ? 1 : 0);
  if (!wild) t.bar(RED, [0, 0.98, 0.3], [0, 1.0, 0.38], 0.3);
  for (const m of [-1, 1]) {
    // Fore legs reach as hind legs push.
    t.bar(HIDE, [m * 0.13, 0.95, 0.42], [m * 0.13, 0.3, 0.62], 0.085, 0.045, 0.34);
    t.bar(HIDE, [m * 0.13, 0.95, -0.42], [m * 0.13, 0.3, -0.62], 0.1, 0.045, -0.34);
    t.bars(HORN, 0.03, [m * 0.07, 1.74, 0.8], [m * 0.28, 2.02, 0.62], [m * 0.36, 2.38, 0.66]);
    t.bar(HORN, [m * 0.2, 1.92, 0.69], [m * 0.24, 2.16, 0.9], 0.026);
    t.bar(HORN, [m * 0.32, 2.18, 0.64], [m * 0.46, 2.36, 0.5], 0.026);
  }
}

function sleigh(t: Mesh) {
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
  const t = new Mesh();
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
