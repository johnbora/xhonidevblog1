/** Works out the landing away from the page, which goes on moving meanwhile. */
import { grainPixels } from './grain';
import { groundLight, groundMesh, refugeMesh } from './refuge';

export interface Refuge {
  land: { corners: Float32Array; order: Uint32Array };
  solid: Float32Array;
  grain: Uint8Array;
  light: Uint8Array;
}

/** Sides of the two square textures. */
export const GRAIN = 256;
export const lightSide = (fine: boolean) => (fine ? 256 : 128);

export const workOut = (fine: boolean): Refuge => ({
  land: groundMesh(fine),
  solid: refugeMesh(),
  grain: grainPixels(GRAIN),
  light: groundLight(lightSide(fine)),
});

// This file is also read by the page, for the types and sizes above; only the worker listens.
if (typeof document === 'undefined') {
  self.onmessage = ({ data }: MessageEvent<boolean>) => {
    const r = workOut(data);
    const all = [r.land.corners, r.land.order, r.solid, r.grain, r.light];
    (self as unknown as Worker).postMessage(r, all.map((a) => a.buffer as ArrayBuffer));
  };
}
