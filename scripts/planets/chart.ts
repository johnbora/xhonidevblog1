/**
 * The sea chart laid over the ALTUS Mare planet: the coast of the Mediterranean
 * and the Black Sea, and the winds of a portolan chart, which run out from a
 * compass rose at each record. bake.ts draws these lines on the cube's faces.
 *
 * The coast (mediterranean.json, longitude and latitude) is Natural Earth's
 * 1:50m land, public domain, cut to these waters and thinned.
 */
import { readFileSync } from 'node:fs';
import { cross, unit } from '../../src/years/2026/planets/mesh.ts';
import { places, type Vec3 } from '../../src/years/2026/planets/turn.ts';
import { FIRST_PLACE, RECORDS } from '../../src/years/2026/planets/worlds.ts';

export interface Stroke {
  points: Vec3[];
  /** In planet radii. 0: the shape is filled. */
  width: number;
  /** How strong the line is, 0 to 1. */
  ink: number;
}

/** The middle of the chart: open water in the Ionian Sea, south of the Strait of Otranto, where the first rose stands. */
const MIDDLE = { lon: 18.6, lat: 36.1 };
/** How much larger the sea is drawn than its place on a globe. */
const LARGER = 2.3;
const RAD = Math.PI / 180;

const along = (from: Vec3, way: Vec3, far: number) => from.map((v, k) => v * Math.cos(far) + way[k]! * Math.sin(far)) as Vec3;
/** East and north at a place. */
function axes(at: Vec3): [Vec3, Vec3] {
  const east = unit(cross([0, 1, 0], at));
  return [east, cross(at, east)];
}
/** The way that leads off at an angle from north, toward the east. */
function heading(at: Vec3, angle: number): Vec3 {
  const [east, north] = axes(at);
  return east.map((e, k) => e * Math.sin(angle) + north[k]! * Math.cos(angle)) as Vec3;
}

/** A place on Earth, on the planet: true in distance and direction from the middle of the chart. */
export function onPlanet(lon: number, lat: number): Vec3 {
  const [a, b, turn] = [MIDDLE.lat * RAD, lat * RAD, (lon - MIDDLE.lon) * RAD];
  const far = Math.acos(Math.min(1, Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(turn)));
  const angle = Math.atan2(Math.sin(turn) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(turn));
  const middle = unit(FIRST_PLACE.mare);
  return along(middle, heading(middle, angle), far * LARGER);
}

/** Albania's own coast is drawn heavier. */
const albanian = ([lon, lat]: [number, number]) => lon > 19.2 && lon < 20.15 && lat > 39.6 && lat < 41.9;

function coast(): Stroke[] {
  const lines: [number, number][][] = JSON.parse(readFileSync(new URL('./mediterranean.json', import.meta.url), 'utf8'));
  return lines.flatMap((line) => {
    const all: Stroke[] = [{ points: line.map((p) => onPlanet(...p)), width: 0.0036, ink: 0.8 }];
    let run: Vec3[] = [];
    for (const p of [...line, [0, 0] as [number, number]]) {
      if (albanian(p)) run.push(onPlanet(...p));
      else {
        if (run.length > 1) all.push({ points: run, width: 0.0085, ink: 1 });
        run = [];
      }
    }
    return all;
  });
}

/** A rose of sixteen winds, with a line for each that runs a third of the way round the planet. */
function rose(at: Vec3): Stroke[] {
  const out: Stroke[] = [];
  const ring = (far: number, width: number) =>
    out.push({ points: Array.from({ length: 65 }, (_, i) => along(at, heading(at, (i / 64) * Math.PI * 2), far)), width, ink: 0.85 });
  ring(0.115, 0.004);
  ring(0.105, 0.0025);
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const main = i % 4 === 0;
    const half = i % 2 === 0;
    out.push({ points: Array.from({ length: 25 }, (_, k) => along(at, heading(at, angle), 0.115 + (k / 24) * 1.9)), width: main ? 0.0042 : 0.003, ink: main ? 0.5 : half ? 0.36 : 0.26 });
    // A point of the star, one side of it full and the other open.
    const tip = along(at, heading(at, angle), main ? 0.1 : half ? 0.078 : 0.05);
    const foot = (side: number) => along(at, heading(at, angle + side * (Math.PI / 16)), 0.026);
    out.push({ points: [at, foot(1), tip], width: 0, ink: 0.95 });
    out.push({ points: [at, foot(-1), tip, at], width: 0.002, ink: 0.7 });
  }
  return out;
}

/** All of the chart, the faintest first. */
export function chart(): Stroke[] {
  return [...places(RECORDS.mare, FIRST_PLACE.mare).flatMap(rose), ...coast()].sort((a, b) => a.ink - b.ink);
}
