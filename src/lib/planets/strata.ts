/**
 * What the ice world is made of on the way down: a strip of colour from the
 * snow at one end to the melt at the other. Alpha is how much each layer glows
 * by itself. The core shader reads it by depth.
 */
type Layer = [depth: number, color: number, glow: number];

/** Depth 0 is the snow, 1 the wall beside the core. */
export const LAYERS: Layer[] = [
  [0, 0xf4fbff, 0],
  [0.05, 0xcfe4f4, 0],
  [0.12, 0x6f9cc4, 0],
  [0.17, 0x2c4a66, 0],
  [0.2, 0x4a4340, 0],
  [0.34, 0x2e2826, 0],
  [0.5, 0x1f1614, 0.02],
  [0.66, 0x2c100b, 0.1],
  [0.8, 0x6a1a0a, 0.3],
  [0.92, 0xa8300c, 0.42],
  [1, 0xe8741f, 0.6],
];

const seed = (n: number) => {
  const v = Math.sin(n * 91.7) * 43758.5453;
  return v - Math.floor(v);
};

/** RGBA, one row. Thin beds lighter and darker than their neighbours, as in a cut bank. */
export function strataPixels(width: number): Uint8Array {
  const out = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const depth = i / (width - 1);
    const n = Math.max(1, LAYERS.findIndex(([d]) => d >= depth));
    const [d0, c0, g0] = LAYERS[n - 1]!;
    const [d1, c1, g1] = LAYERS[n]!;
    const t = (depth - d0) / (d1 - d0);
    const bed = 0.82 + 0.36 * seed(Math.floor(depth * 44));
    [16, 8, 0].forEach((shift, k) => {
      const c = ((c0 >> shift) & 255) * (1 - t) + ((c1 >> shift) & 255) * t;
      out[i * 4 + k] = Math.min(255, Math.round(c * bed));
    });
    out[i * 4 + 3] = Math.round(255 * (g0 * (1 - t) + g1 * t));
  }
  return out;
}
