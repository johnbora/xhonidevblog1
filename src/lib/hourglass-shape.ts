/**
 * The outline of the homepage hourglass.
 *
 * Seen from the front the two walls cross at the waist and make an X. A
 * straight-sided X is a pair of cones; this one is drawn like the X of a
 * blackletter hand, where each stroke is an ogee: it leaves the crossing
 * upright, sweeps out along the diagonal, then turns up again at the
 * shoulder. Turned about the axis, that stroke is an hourglass with round
 * bulbs and a narrow waist.
 *
 * Units are scene units. The bottom half is the top half turned over.
 */
export const RIM_Y = 0.84;
export const RIM_R = 0.78;
export const WAIST_R = 0.058;

/** One stroke from the waist to the rim, as a cubic curve: [radius, height]. */
const STROKE: [r: number, y: number][] = [
  [WAIST_R, 0],
  [WAIST_R, 0.19],
  [0.86, 0.37],
  [RIM_R, RIM_Y],
];

function strokeAt(t: number): [number, number] {
  const s = 1 - t;
  const w = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
  let r = 0;
  let y = 0;
  for (let i = 0; i < 4; i++) {
    r += w[i] * STROKE[i][0];
    y += w[i] * STROKE[i][1];
  }
  return [r, y];
}

/** The whole wall from the bottom rim to the top rim, `n` steps to a half. */
export function wallOutline(n = 72): [r: number, y: number][] {
  const up = Array.from({ length: n + 1 }, (_, i) => strokeAt(i / n));
  const down = up
    .slice(1)
    .reverse()
    .map(([r, y]): [number, number] => [r, -y]);
  return [...down, ...up];
}
