/**
 * What is put up on a planet for a holiday and stays where it is. All of it is
 * one mesh, already in its place on the planet. A corner's last two numbers
 * (mesh.ts) say how it moves in the wind, or when it is drawn:
 *   ahead >= 0: its own beat; swing: how far the wind moves it, in planet radii.
 *   ahead < 0: a line that is drawn while the visitor watches; swing: when, 0 to 1.
 */
import { cross, Mesh, unit } from './mesh.ts';
import { highlands } from './standing.ts';
import { places, type Vec3 } from './turn.ts';
import { FIRST_PLACE, RECORDS } from './worlds.ts';

const chance = (n: number) => {
  const v = Math.sin(n * 91.7 + 3.1) * 24634.6345;
  return v - Math.floor(v);
};

/** A place beside another: so far to its east and its north, in planet radii. */
function beside(p: Vec3, east: number, north: number): Vec3 {
  const e = unit(cross([0, 1, 0], p));
  const n = cross(p, e);
  return unit([0, 1, 2].map((k) => p[k]! + e[k]! * east + n[k]! * north) as Vec3);
}

const RED: Vec3 = [0.5, 0.015, 0.03];
const WHITE: Vec3 = [0.85, 0.85, 0.83];
const NAVY: Vec3 = [0.02, 0.035, 0.16];
const POLE: Vec3 = [0.7, 0.7, 0.68];
/** The wind lifts the lower edge of a flag, so that it also shows from above. */
const out = (x: number, y: number): Vec3 => [x, y, (0.97 - y) * 0.9];

/** Fifty flags stand in a ring round the Washington Monument. Here, round every great obelisk. */
export function flagsMesh(): Float32Array {
  const t = new Mesh();
  for (const middle of places(RECORDS.capital, FIRST_PLACE.capital)) {
    for (let i = 0; i < 50; i++) {
      const a = (i / 50) * Math.PI * 2;
      const size = 0.066;
      t.at(beside(middle, 0.105 * Math.cos(a), 0.105 * Math.sin(a)), size, 0.35);
      t.ahead = 0;
      t.swing = 0;
      t.bar(POLE, [0, -0.05, 0], [0, 1, 0], 0.014, 0.01, 0, 0, 3);
      t.ahead = 1 + chance(i) * 2;
      // Thirteen stripes would be finer than the picture; seven read as stripes.
      for (let part = 0; part < 3; part++) {
        const [x0, x1] = [part * 0.21, (part + 1) * 0.21];
        t.swing = 0.0035 * part;
        for (let s = 0; s < 7; s++) {
          if (part === 0 && s < 4) continue;
          const y = 0.97 - s * 0.05;
          t.flat(s % 2 ? WHITE : RED, out(x0, y - 0.05), out(x1, y - 0.05), out(x1, y), out(x0, y));
        }
        if (part === 0) t.flat(NAVY, out(x0, 0.77), out(x1 + 0.05, 0.77), out(x1 + 0.05, 0.97), out(x0, 0.97));
      }
    }
  }
  return new Float32Array(t.out);
}

/** Cherry trees along the pools, as round the Tidal Basin, and in groves across the city. */
export function blossomMesh(): Float32Array {
  const t = new Mesh();
  const spots: Vec3[] = [];
  for (const middle of places(RECORDS.capital, FIRST_PLACE.capital)) {
    for (const x of [-0.036, 0.036]) for (let i = 0; i < 9; i++) spots.push(beside(middle, x, -0.105 - i * 0.027));
    for (let i = 0; i < 16; i++) spots.push(beside(middle, 0.1 * Math.cos(i * 0.3927 + 0.2), 0.1 * Math.sin(i * 0.3927 + 0.2)));
  }
  for (let g = 0; g < 26; g++) {
    const y = (1 - (2 * g + 1) / 26) * 0.8;
    const lon = g * 2.39996 + 0.6;
    const r = Math.sqrt(1 - y * y);
    const grove: Vec3 = [r * Math.sin(lon), y, r * Math.cos(lon)];
    for (let k = 0; k < 5; k++) spots.push(beside(grove, (chance(g * 9 + k) - 0.5) * 0.12, (chance(g * 9 + k + 400) - 0.5) * 0.12));
  }
  spots.forEach((p, i) => {
    t.at(p, 0.034 + 0.014 * chance(i + 80), chance(i) * 6.28);
    const pink: Vec3 = [0.86, 0.42 + 0.2 * chance(i + 31), 0.55 + 0.14 * chance(i + 31)];
    t.bar([0.09, 0.05, 0.045], [0, -0.05, 0], [0.04, 0.5, 0], 0.06, 0.04, 0, 0, 4);
    t.ball(pink, [0.08, 0.66, 0.02], [0.44, 0.3, 0.42], 0.1, 6, 4);
    t.ball(pink, [-0.16, 0.8, -0.1], [0.3, 0.22, 0.3], 0.1, 5, 3);
  });
  return new Float32Array(t.out);
}

/** The company's sett, as it lies on the planet's own hills (surface.ts): green and navy, gilt and oxblood lines. */
function thread(t: number): Vec3 {
  const x = Math.abs((((t % 1) + 1) % 1) - 0.5) * 2;
  if (x < 0.09) return [0.55, 0.42, 0.16];
  if (x > 0.93) return [0.62, 0.58, 0.48];
  if (Math.abs(x - 0.26) < 0.075) return [0.32, 0.03, 0.025];
  return x < 0.48 ? [0.03, 0.12, 0.05] : [0.015, 0.035, 0.12];
}

/** A tartan from every tower house, as families carry theirs in at a kirkin' o' the tartan. */
export function tartansMesh(): Float32Array {
  const t = new Mesh();
  highlands().houses.forEach(({ place, height, built }, h) => {
    t.at(place, height, built);
    const cloth = (n: [number, number], setts: number, at: (u: number, v: number) => Vec3, wind: (u: number) => number) => {
      for (let i = 0; i < n[0]; i++) {
        for (let k = 0; k < n[1]; k++) {
          const [a, b] = [thread(((i + 0.5) / n[0]) * setts), thread((((k + 0.5) / n[1]) * setts * n[1]) / n[0])];
          // A twill: each thread shows on half the cloth.
          const mix = a.map((v, c) => (v + b[c]!) * 0.75) as Vec3;
          t.swing = wind((i + 0.5) / n[0]) * height;
          t.flat(mix, at(i / n[0], k / n[1]), at((i + 1) / n[0], k / n[1]), at((i + 1) / n[0], (k + 1) / n[1]), at(i / n[0], (k + 1) / n[1]));
        }
      }
    };
    t.ahead = 0;
    t.swing = 0;
    t.bar([0.3, 0.2, 0.1], [-0.05, 0.7, 0], [-0.05, 2.1, 0], 0.02, 0.012, 0, 0, 4);
    t.ahead = 1 + chance(h) * 2;
    const great = height > 0.15;
    const wide = great ? 1 : 1.5;
    cloth(great ? [22, 16] : [15, 11], great ? 2 : 1, (u, v) => [-0.05 + u * wide, 2.05 - (1 - v) * wide * 0.72, (1 - v) * wide * 0.5], (u) => 0.08 * u);
    // And one down each long wall.
    for (const z of [0.165, -0.165]) cloth(great ? [10, 14] : [6, 8], 1.5, (u, v) => [-0.13 + u * 0.26, 0.1 + v * 0.42, z], () => 0);
  });
  return new Float32Array(t.out);
}

/** Houses in line, as an architect draws them, on the crossings of the planet's drawing grid. */
export function housesMesh(): Float32Array {
  const t = new Mesh();
  const step = Math.PI / 12;
  let n = 0;
  for (let row = -4; row <= 5; row++) {
    for (let col = 0; col < 24; col++) {
      n++;
      if (chance(n) > 0.42) continue;
      const [lat, lon] = [row * step, col * step];
      t.at([Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)], 0.06 + 0.055 * chance(n + 300), 0);
      t.ahead = -1 - chance(n + 700);
      const tall = 0.45 + 0.75 * Math.floor(chance(n + 500) * 3) * 0.5;
      const [w, d, ridge] = [0.42, 0.3, tall + 0.34];
      const lines: [Vec3, Vec3][] = [];
      const ring = (y: number) => [[-w, y, -d], [w, y, -d], [w, y, d], [-w, y, d]] as Vec3[];
      for (const y of [0, tall]) ring(y).forEach((p, i, all) => lines.push([p, all[(i + 1) % 4]!]));
      ring(0).forEach((p, i) => lines.push([p, ring(tall)[i]!]));
      for (const z of [-d, d]) for (const x of [-w, w]) lines.push([[x, tall, z], [0, ridge, z]]);
      lines.push([[0, ridge, -d], [0, ridge, d]]);
      // The door, and a line for each floor.
      lines.push([[-0.09, 0, d], [-0.09, 0.26, d]], [[-0.09, 0.26, d], [0.09, 0.26, d]], [[0.09, 0.26, d], [0.09, 0, d]]);
      for (let y = 0.45; y < tall - 0.1; y += 0.38) lines.push([[-w, y, d], [w, y, d]]);
      lines.forEach(([a, b], i) => {
        t.swing = i / lines.length;
        t.bar([1, 0.86, 0.72], a, b, 0.013, 0.013, 0, 0.55, 3);
      });
    }
  }
  return new Float32Array(t.out);
}

/** Where the bonfires burn: rings about each of the McLean's fires, or a chain along the Highland hills. */
export function firePlaces(world: 'ice' | 'highlands'): Vec3[] {
  const out: Vec3[] = [];
  if (world === 'ice') {
    for (const middle of places(RECORDS.ice, FIRST_PLACE.ice)) for (let i = 0; i < 12; i++) out.push(beside(middle, 0.38 * Math.cos(i * 0.5236 + 0.3), 0.38 * Math.sin(i * 0.5236 + 0.3)));
    for (let i = 0; i < 12; i++) out.push([Math.sin(i * 0.5236) * 0.42, 0.9075, Math.cos(i * 0.5236) * 0.42]);
    return out;
  }
  const { houses } = highlands();
  for (let i = 0; i < 46; i++) {
    const y = (1 - (2 * i + 1) / 46) * 0.9;
    const r = Math.sqrt(1 - y * y);
    const p: Vec3 = [r * Math.sin(i * 2.39996 + 1), y, r * Math.cos(i * 2.39996 + 1)];
    if (houses.every((h) => Math.hypot(h.place[0] - p[0], h.place[1] - p[1], h.place[2] - p[2]) > h.height * 0.8)) out.push(p);
  }
  return out;
}

export const FLAME = 0.075;

/** The stacked wood under each fire. */
export function woodMesh(world: 'ice' | 'highlands'): Float32Array {
  const t = new Mesh();
  for (const p of firePlaces(world)) {
    t.at(p, FLAME);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.8976;
      t.bar([0.09, 0.045, 0.025], [0.3 * Math.cos(a), -0.03, 0.3 * Math.sin(a)], [-0.05 * Math.cos(a), 0.42, -0.05 * Math.sin(a)], 0.045, 0.03, 0, 0, 4);
    }
  }
  return new Float32Array(t.out);
}
