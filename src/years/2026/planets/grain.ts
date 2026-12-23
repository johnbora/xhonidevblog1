/**
 * Fine ground for a planet seen close up: a square of rough height that repeats
 * without a seam. Red and green hold the slope, blue the height.
 */
export function grainPixels(side: number): Uint8Array {
  const height = new Float32Array(side * side);
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let total = 0;
  for (let cells = 8, amount = 1; cells <= side / 2; cells *= 2, amount *= 0.55) {
    const at = Float32Array.from({ length: cells * cells }, next);
    const step = cells / side;
    total += amount;
    for (let y = 0; y < side; y++) {
      const j = Math.floor(y * step);
      const v = smooth(y * step - j);
      for (let x = 0; x < side; x++) {
        const i = Math.floor(x * step);
        const u = smooth(x * step - i);
        const [i1, j1] = [(i + 1) % cells, (j + 1) % cells];
        const top = at[j * cells + i]! * (1 - u) + at[j * cells + i1]! * u;
        const low = at[j1 * cells + i]! * (1 - u) + at[j1 * cells + i1]! * u;
        height[y * side + x]! += amount * (top * (1 - v) + low * v);
      }
    }
  }
  const out = new Uint8Array(side * side * 4);
  const h = (x: number, y: number) => height[((y + side) % side) * side + ((x + side) % side)]! / total;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = (y * side + x) * 4;
      out[i] = byte(127.5 + 900 * (h(x - 1, y) - h(x + 1, y)));
      out[i + 1] = byte(127.5 + 900 * (h(x, y - 1) - h(x, y + 1)));
      out[i + 2] = 255 * h(x, y);
      out[i + 3] = 255;
    }
  }
  return out;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const byte = (v: number) => Math.max(0, Math.min(255, v));
