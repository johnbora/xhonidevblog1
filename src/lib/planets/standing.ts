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
  /** 1 is finished; less is how far the building has come. */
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
export const MESH_SIZE = 6;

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
