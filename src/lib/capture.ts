/**
 * Capture mode for the homepage scene: `/?capture=1`.
 *
 * Used by scripts/promo/render.mjs to film the hourglass as a promo video.
 * The script installs a stepped clock before the page loads (see
 * scripts/promo/clock.js): performance.now and requestAnimationFrame then run
 * on frame numbers, not on the wall clock, so every frame of the film is
 * drawn at its exact moment however long it takes to draw.
 *
 * In capture mode the scene:
 * - draws at the capture tier (high quality, at the browser's full pixel
 *   density, which the script sets to 2x or more for supersampling);
 * - never steps down a tier, whatever the frame times;
 * - ignores saved visitor settings and plays the opening burst;
 * - hides every control and caption, so only the scene is in the picture;
 * - writes down each chime it would strike, with its time, so the script
 *   can render the sound on the same timeline, and each burst, so a loop
 *   can start on one;
 * - skips drawing while the script runs extra time steps in a fast stretch.
 */

export interface StrikeEvent {
  /** Scene time in ms (the stepped clock). */
  t: number;
  freq: number;
  vel: number;
  front: boolean;
  pan: number;
}

interface CaptureHost {
  /** True while the script steps time without wanting a picture. */
  skipDraw: boolean;
  strikes: StrikeEvent[];
  /** Scene time in ms of each burst of the bead, the opening bang first. */
  bursts: number[];
}

function readFlag(): boolean {
  try {
    return new URLSearchParams(location.search).get('capture') === '1';
  } catch {
    return false;
  }
}

export const capturing: boolean = typeof window !== 'undefined' && readFlag();

function host(): CaptureHost | null {
  if (!capturing) return null;
  const w = window as unknown as { __xbCapture?: Partial<CaptureHost> };
  // The script normally makes this before the page runs; make it here when
  // the page is opened by hand, so the mode still works in a normal tab.
  if (!w.__xbCapture) w.__xbCapture = {};
  const h = w.__xbCapture;
  h.skipDraw ??= false;
  h.strikes ??= [];
  h.bursts ??= [];
  return h as CaptureHost;
}

/** Note a chime at the current scene time. */
export function logStrike(freq: number, vel: number, front: boolean, pan: number): void {
  const h = host();
  if (h) h.strikes.push({ t: performance.now(), freq, vel, front, pan });
}

/** Note a burst of the bead at the current scene time. */
export function logBurst(): void {
  const h = host();
  if (h) h.bursts.push(performance.now());
}

/** Whether this frame should be drawn. */
export function shouldDraw(): boolean {
  const h = host();
  return !h || !h.skipDraw;
}

/** Mark the page so the capture stylesheet hides the controls. */
export function markCapture(): void {
  if (!capturing) return;
  host();
  document.documentElement.classList.add('xb-capture');
}
