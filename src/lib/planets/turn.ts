/** The arithmetic of a turning planet. No browser in here, so it can be tested. */

export type Vec3 = [number, number, number];

/** View to planet: turn about the axis, then lean the axis. */
export function turnMatrix(angle: number, tilt: number): Float32Array {
  const [ca, sa, ct, st] = [Math.cos(angle), Math.sin(angle), Math.cos(tilt), Math.sin(tilt)];
  // Columns of Ry(angle) * Rz(tilt).
  return new Float32Array([ca * ct, st, -sa * ct, -ca * st, ct, sa * st, sa, 0, ca]);
}

/** View to planet for a planet turned by hand: yaw about its axis, then pitch toward the eye. */
export function handMatrix(yaw: number, pitch: number): Float32Array {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  // Columns of Ry(yaw) * Rx(pitch).
  return new Float32Array([cy, 0, -sy, sy * sp, cp, cy * sp, sy * cp, -sp, cy * cp]);
}

/** Where a place on the planet stands in the view: x right, y up, z toward the eye. */
export function toView(m: Float32Array, p: Vec3): Vec3 {
  // The matrix is a rotation, so its transpose undoes it.
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2],
    m[3] * p[0] + m[4] * p[1] + m[5] * p[2],
    m[6] * p[0] + m[7] * p[1] + m[8] * p[2],
  ];
}

/** The yaw and pitch that bring a place to the middle of the view. */
export function facing(p: Vec3): { yaw: number; pitch: number } {
  return { yaw: Math.atan2(p[0], p[2]), pitch: -Math.asin(p[1]) };
}

/** The same angle, by the shorter way round from another. */
export function nearest(angle: number, from: number): number {
  const turn = Math.PI * 2;
  return angle + Math.round((from - angle) / turn) * turn;
}

/** Places for n records, spread round the planet in a zigzag about its middle. */
export function places(n: number, first: Vec3): Vec3[] {
  const start = Math.atan2(first[0], first[2]);
  return Array.from({ length: n }, (_, i): Vec3 => {
    if (i === 0) return first.map((v) => v / Math.hypot(...first)) as Vec3;
    const lon = start + (i / n) * Math.PI * 2;
    const lat = (i % 2 ? -0.42 : 0.4) + 0.12 * Math.sin(i * 2.3);
    return [Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)];
  });
}
