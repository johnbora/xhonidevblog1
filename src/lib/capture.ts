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
 * - draws at the capture quality (the high tier at the browser's full pixel
 *   density, which the script sets to 2x or more for supersampling);
 * - never steps down a tier, whatever the frame times;
 * - ignores saved visitor settings;
 * - hides every control, link and bar, so only the scene is in the picture;
 * - lets the script set the sun off (`__xbCapture.burst()`), and notes the
 *   scene time of each burst;
 * - skips drawing while the script runs time steps it does not film.
 */

interface CaptureHost {
  /** True while the script steps time without wanting a picture. */
  skipDraw: boolean;
  /** Scene time in ms of each burst of the sun. */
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
  h.bursts ??= [];
  return h as CaptureHost;
}

/** Note a burst of the sun at the current scene time. */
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
