/** What goes round a planet on its holidays: Santa's sleigh, a herd of stags, the clean-up barges, a fleet of galleys. */
import { Mesh } from './mesh.ts';
import { reindeer, sleighMesh } from './sleigh.ts';
import type { Vec3 } from './turn.ts';

export interface Train {
  mesh(): Float32Array;
  /** How far north the round lies, in radians, how high, and the size of one unit of the mesh, both in planet radii. */
  north: number;
  high: number;
  unit: number;
  /** The round's own lean and turn against the planet's axis, in radians. */
  lean: [number, number];
  /** Where it sets out, from the place that faces the visitor on arrival, in radians. */
  from: number;
  /** Seconds for one round. */
  lap: number;
  /** Radians of the gallop for each radian of the round, and how far the train rises and falls. */
  gait: number;
  bob: number;
  /** How many trains share the round, evenly spread. */
  many: number;
}

/** Marks a piece that stays where it is on the round until the train has passed: Mesh.ahead is then its place, in radians. */
const STAYS = 10;

const ROUND_SEA = { north: -0.12, unit: 0.03 };
const ROUND_MOOR = { north: 0.6, unit: 0.035 };
const HERDS = 6;

/** Groups of stags all the way round, so that one is always in sight. */
function herdMesh(): Float32Array {
  const t = new Mesh();
  const apart = ((Math.PI * 2) / HERDS) * (Math.cos(ROUND_MOOR.north) / ROUND_MOOR.unit);
  for (let group = 0; group < HERDS; group++) {
    for (const [ahead, side] of [[2.6, 0], [0.4, -1.3], [-0.3, 1.4], [-2.8, 0.2]] as const) {
      Object.assign(t, { ahead: group * apart + ahead + (group % 2), side: side * (group % 2 ? -1 : 1) });
      reindeer(t, false, true);
    }
  }
  return new Float32Array(t.out);
}

const TEAL: Vec3 = [0.1, 0.42, 0.36];
const CREAM: Vec3 = [0.86, 0.82, 0.72];
const TYRE: Vec3 = [0.03, 0.03, 0.035];
const CLOTH: Vec3 = [0.5, 0.12, 0.09];
const BAG: Vec3 = [0.04, 0.05, 0.06];
const RUST: Vec3 = [0.4, 0.15, 0.05];
const BLUE: Vec3 = [0.05, 0.2, 0.45];
const GLASS: Vec3 = [0.6, 0.66, 0.68];

function box(t: Mesh, color: Vec3, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3) {
  t.flat(color, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  t.flat(color, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
  t.flat(color, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
  t.flat(color, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  t.flat(color, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
}

/** The things people throw away. n picks one. */
function junk(t: Mesh, n: number, [x, y, z]: Vec3) {
  if (n % 6 === 0) t.bar(TYRE, [x - 0.12, y + 0.2, z], [x + 0.12, y + 0.26, z], 0.36, 0.36, 0, 0, 10);
  else if (n % 6 === 1) t.ball(BAG, [x, y + 0.2, z], [0.34, 0.32, 0.3], 0, 7, 5);
  else if (n % 6 === 2) {
    box(t, CLOTH, [x - 0.55, y, z - 0.25], [x + 0.55, y + 0.28, z + 0.25]);
    box(t, CLOTH, [x - 0.55, y, z - 0.35], [x + 0.55, y + 0.62, z - 0.2]);
  } else if (n % 6 === 3) t.bar(RUST, [x, y + 0.2, z - 0.4], [x + 0.1, y + 0.3, z + 0.4], 0.24, 0.24, 0, 0, 9);
  else if (n % 6 === 4) box(t, GLASS, [x - 0.28, y - 0.05, z - 0.26], [x + 0.28, y + 0.72, z + 0.26]);
  else t.bar(BLUE, [x - 0.3, y + 0.12, z], [x + 0.3, y + 0.16, z + 0.1], 0.13, 0.09);
}

/** Two barges on opposite sides of the planet, and the junk they pick up between them. */
function bargeMesh(): Float32Array {
  const t = new Mesh();
  for (const side of [0, 1]) {
    t.ahead = side * Math.PI * (Math.cos(ROUND_SEA.north) / ROUND_SEA.unit);
    box(t, TEAL, [-0.95, -0.1, -2.2], [0.95, 0.42, 1.7]);
    // The bow slopes up, with a ramp that lifts the junk aboard.
    t.flat(TEAL, [-0.95, 0.42, 1.7], [0.95, 0.42, 1.7], [0.95, 0.05, 2.5], [-0.95, 0.05, 2.5]);
    t.flat(RUST, [-0.5, 0.95, 1.1], [0.5, 0.95, 1.1], [0.5, -0.02, 2.9], [-0.5, -0.02, 2.9]);
    for (const m of [-0.95, 0.95]) t.bar(CREAM, [m, 0.44, -2.2], [m, 0.44, 1.7], 0.05);
    box(t, CREAM, [-0.55, 0.42, -2], [0.55, 1.5, -1.15]);
    box(t, BAG, [-0.57, 1.02, -1.75], [0.57, 1.32, -1.13]);
    box(t, TEAL, [-0.65, 1.5, -2.1], [0.65, 1.6, -1.05]);
    t.bar(RUST, [0.35, 1.6, -1.8], [0.35, 2.1, -1.85], 0.12);
    for (let n = 0; n < 16; n++) junk(t, n * 5 + 1, [((n * 0.618) % 1) * 1.2 - 0.6, 0.42 + 0.34 * Math.floor(n / 7), ((n * 0.381) % 1) * 1.6 - 0.8]);
    // The wake.
    for (const m of [-1, 1]) t.sheet([0.42, 0.74, 0.7], 0, [m * 0.95, 0.03, 1.9], [m * 1.25, 0.03, 0.6], [m * 1.75, 0.03, -3.6]);
  }
  t.swing = STAYS;
  for (let n = 0; n < 84; n++) {
    t.ahead = ((n + 0.6 * ((n * 0.618) % 1)) / 84) * Math.PI * 2;
    junk(t, n * 7 + 3, [Math.sin(n * 2.4) * 0.5, -0.1, 0]);
  }
  return new Float32Array(t.out);
}

const PLANK: Vec3 = [0.3, 0.15, 0.07];
const DECK: Vec3 = [0.52, 0.36, 0.2];
const OAR: Vec3 = [0.74, 0.6, 0.4];
const BRONZE: Vec3 = [0.62, 0.4, 0.13];
const RED: Vec3 = [0.62, 0.03, 0.04];
const FOAM: Vec3 = [0.42, 0.58, 0.72];
const ROUND_FLEET = { north: 0.12, unit: 0.026 };
const SQUADRONS = 3;

/** The lembus of the Illyrian coast: a low, fast galley with one bank of oars and no sail. */
function lembus(t: Mesh, ahead: number, side: number) {
  t.side = side;
  t.ahead = ahead;
  /** Half its width, and the height of its side, from stern (-1) to bow (1). */
  const wide = (z: number) => 0.52 * (1 - Math.abs(z) ** 3.2);
  const high = (z: number) => 0.34 + 0.5 * Math.max(-z - 0.45, 0) + 0.3 * Math.max(z - 0.55, 0);
  const N = 14;
  for (let i = 0; i < N; i++) {
    const [a, b] = [(i / N) * 2 - 1, ((i + 1) / N) * 2 - 1];
    for (const m of [-1, 1]) {
      t.flat(PLANK, [m * wide(a), high(a), a * 3], [m * wide(b), high(b), b * 3], [m * wide(b) * 0.5, -0.12, b * 2.8], [m * wide(a) * 0.5, -0.12, a * 2.8]);
    }
    t.flat(DECK, [-wide(a), high(a) - 0.1, a * 3], [wide(a), high(a) - 0.1, a * 3], [wide(b), high(b) - 0.1, b * 3], [-wide(b), high(b) - 0.1, b * 3]);
  }
  // The ram at the waterline, and the stern that curls up and inward.
  t.bar(BRONZE, [0, 0.06, 2.8], [0, 0.04, 3.7], 0.12, 0.03);
  t.bars(PLANK, 0.07, [0, 0.6, -2.9], [0, 1.15, -3.25], [0, 1.5, -3.05], [0, 1.5, -2.75]);
  // A red streamer at the stern.
  t.bar(PLANK, [0, 0.5, -2.4], [0, 2.1, -2.5], 0.035);
  t.sheet(RED, 0.12, [0, 2.1, -2.5], [0, 1.62, -2.5], [0.12, 1.75, -3.5], [0.12, 1.95, -3.5]);
  for (let i = 0; i < 12; i++) {
    const z = -1.75 + i * 0.33;
    for (const m of [-1, 1]) t.bar(OAR, [m * (wide(z / 3) - 0.02), 0.36, z], [m * 1.75, 0.02, z - 0.1], 0.026, 0.05, 0.3, 0, 4);
  }
  for (const m of [-1, 1]) t.sheet(FOAM, 0, [m * 0.45, 0.03, 0.6], [m * 1.3, 0.03, -5], [m * 0.4, 0.03, 0]);
}

/** Squadrons of five in a wedge, all the way round, so that one is always in sight or near it. */
function fleetMesh(): Float32Array {
  const t = new Mesh();
  const apart = ((Math.PI * 2) / SQUADRONS) * (Math.cos(ROUND_FLEET.north) / ROUND_FLEET.unit);
  for (let n = 0; n < SQUADRONS; n++) {
    for (const [ahead, side] of [[6, 0], [1, -4.6], [0, 4.4], [-5, -9], [-6, 8.8]] as const) lembus(t, n * apart + ahead, side);
  }
  return new Float32Array(t.out);
}

export const TRAINS: Record<'santa' | 'stags' | 'cleanup' | 'fleet', Train> = {
  santa: { mesh: sleighMesh, north: 1.16, high: 0.085, unit: 0.042, lean: [0, 0], from: -0.75, lap: 48, gait: 60, bob: 0.006, many: 1 },
  stags: { mesh: herdMesh, ...ROUND_MOOR, high: 0, lean: [0, 0], from: -0.1, lap: 200, gait: 250, bob: 0, many: HERDS },
  // The round that crosses the least land.
  cleanup: { mesh: bargeMesh, ...ROUND_SEA, high: 0, lean: [0.3, 4.5], from: -0.35, lap: 110, gait: 40, bob: 0.0008, many: 2 },
  fleet: { mesh: fleetMesh, ...ROUND_FLEET, high: 0.001, lean: [0.35, 0.6], from: -0.35, lap: 75, gait: 75, bob: 0.0014, many: SQUADRONS },
};
