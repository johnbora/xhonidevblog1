/**
 * Graphics quality for the 3D scenes, picked per machine.
 *
 * Old laptops with a built-in graphics chip draw the homepage at a few frames
 * a second when they get the full scene: two-times pixel density, smoothed
 * edges, iridescent clearcoat on every ring, a ray-marched sand body and a
 * five-level glow. Each tier keeps the same picture and trims what costs the
 * most per pixel.
 *
 * The first guess comes from the graphics chip's name and the machine's core
 * count. After that, the scene watches its own frame times and steps down if
 * frames run long; the result is kept so the next visit starts right.
 *
 * Override for testing: ?gfx=high|mid|low|min in the address, or
 * localStorage['xb-gfx'] = 'low'.
 */

export type GfxTier = 'high' | 'mid' | 'low' | 'min';

export interface GfxSettings {
  tier: GfxTier;
  /** Highest device pixel ratio to draw at. */
  dpr: number;
  /** Most pixels in one frame of the full-screen scene, in millions. */
  maxMegapixels: number;
  /** Hardware edge smoothing. Fixed when the canvas is made. */
  antialias: boolean;
  /** Clearcoat and iridescence on the glass and rings. Fixed at start. */
  richMaterials: boolean;
  /** Glow: buffer size against the canvas, and blur levels. 0 levels = off. */
  glowScale: number;
  glowLevels: number;
  /** Work out the glow every n frames and reuse it between (1 = every frame). */
  glowEvery: number;
  /** Most ray-march steps through the sand, and its shortest and longest step. */
  sandSteps: number;
  sandMinStep: number;
  sandMaxStep: number;
  /** Noise layers in the sand texture. */
  sandOctaves: number;
}

const TIERS: Record<GfxTier, Omit<GfxSettings, 'tier'>> = {
  high: {
    dpr: 2,
    maxMegapixels: 4.2,
    antialias: true,
    richMaterials: true,
    glowScale: 0.5,
    glowLevels: 5,
    glowEvery: 1,
    sandSteps: 220,
    sandMinStep: 0.0025,
    sandMaxStep: 0.04,
    sandOctaves: 4,
  },
  mid: {
    dpr: 1.5,
    maxMegapixels: 2.1,
    antialias: true,
    richMaterials: true,
    glowScale: 0.25,
    glowLevels: 4,
    glowEvery: 1,
    sandSteps: 120,
    sandMinStep: 0.004,
    sandMaxStep: 0.05,
    sandOctaves: 3,
  },
  low: {
    dpr: 1,
    maxMegapixels: 0.9,
    antialias: false,
    richMaterials: false,
    glowScale: 0.25,
    glowLevels: 3,
    glowEvery: 2,
    sandSteps: 64,
    sandMinStep: 0.006,
    sandMaxStep: 0.07,
    sandOctaves: 2,
  },
  // Only reached by measurement: fewer pixels, scaled up by the browser.
  // A slightly soft picture reads better than an uneven one.
  min: {
    dpr: 1,
    maxMegapixels: 0.55,
    antialias: false,
    richMaterials: false,
    glowScale: 0.25,
    glowLevels: 3,
    glowEvery: 3,
    sandSteps: 48,
    sandMinStep: 0.008,
    sandMaxStep: 0.08,
    sandOctaves: 1,
  },
};

/**
 * Filming the scene (capture mode): the high tier at whatever pixel density
 * the browser is set to, so a 2x or 4x window is drawn at full size and
 * scaled down afterwards. Finer sand steps; time is not an issue there.
 */
export function captureSettings(): GfxSettings {
  return { ...TIERS.high, tier: 'high', dpr: 8, maxMegapixels: 80, sandSteps: 320, sandMinStep: 0.0018 };
}

const ORDER: GfxTier[] = ['high', 'mid', 'low', 'min'];
const STORE_KEY = 'xb-gfx';

export function settingsFor(tier: GfxTier): GfxSettings {
  return { tier, ...TIERS[tier] };
}

export function lowerTier(tier: GfxTier): GfxTier | null {
  const i = ORDER.indexOf(tier);
  return i < ORDER.length - 1 ? ORDER[i + 1] : null;
}

function isTier(v: unknown): v is GfxTier {
  return v === 'high' || v === 'mid' || v === 'low' || v === 'min';
}

/** The graphics chip's name, from a throwaway context. Empty if hidden. */
function gpuName(): string {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return 'none';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

/** First guess from the hardware, before any frame is drawn. */
export function guessTier(gpu: string = gpuName()): GfxTier {
  const g = gpu.toLowerCase();
  if (g === 'none') return 'low';
  // Software drawing: no graphics chip at all.
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/.test(g)) return 'min';
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;

  let tier: GfxTier = 'high';
  // Older built-in Intel chips (HD 4000 to UHD 630, Iris Plus) and old phone chips.
  if (/intel.*(hd graphics|uhd graphics|iris\(tm\) graphics|iris pro|iris plus|gma)|mali-[t4]|adreno \(tm\) [2-5]\d\d|powervr|videocore/.test(g)) {
    tier = 'low';
  } else if (/intel.*iris.*xe|intel.*arc|radeon.*(vega|graphics)|mali-g|adreno/.test(g)) {
    // Newer built-in chips and phones: good, but not for the full scene.
    tier = 'mid';
  }
  if (cores <= 2 || memory <= 2) tier = 'low';
  else if ((cores <= 4 || memory <= 4) && tier === 'high') tier = 'mid';
  return tier;
}

/** The tier to start with: an override, a past measurement, or a guess. */
export function startTier(): GfxTier {
  try {
    const q = new URLSearchParams(location.search).get('gfx');
    if (isTier(q)) return q;
    // Kept as "tier|time". A busy moment should not hold a machine down for
    // good, so a kept tier is measured again after two weeks.
    const [kept, at] = (localStorage.getItem(STORE_KEY) || '').split('|');
    if (isTier(kept) && Date.now() - Number(at) < 14 * 864e5) return kept;
  } catch {
    /* storage off */
  }
  return guessTier();
}

/** Keep a measured tier for the next visit (never kept from an override). */
export function rememberTier(tier: GfxTier) {
  try {
    if (new URLSearchParams(location.search).get('gfx')) return;
    localStorage.setItem(STORE_KEY, `${tier}|${Date.now()}`);
  } catch {
    /* storage off */
  }
}

/** Mark the page so the CSS can drop costly effects on low. */
export function markDocument(tier: GfxTier) {
  document.documentElement.dataset.gfx = tier;
}

/** Pixel ratio for a canvas of w by h CSS pixels under these settings. */
export function pixelRatioFor(s: GfxSettings, w: number, h: number): number {
  const dpr = Math.min(window.devicePixelRatio || 1, s.dpr);
  const cap = Math.sqrt((s.maxMegapixels * 1e6) / Math.max(1, w * h));
  return Math.max(0.5, Math.min(dpr, cap));
}

/**
 * Watches frame times and says when to step down. Frames are only judged
 * while the tab is visible and the scene is running; a frame longer than a
 * quarter second (a tab switch, a hitch while loading) is not counted.
 *
 * Two things count as too slow:
 * - uneven frames: a median over the budget with a wide spread between fast
 *   and slow frames. That is the jitter a visitor sees. An even 30 frames a
 *   second (a 30 Hz screen, or a browser saving battery) is left alone.
 * - heavy frames: the scene's own work on the main thread over half a
 *   60 Hz frame, whatever the screen does.
 */
export class FrameGovernor {
  private frames: number[] = [];
  private work: number[] = [];
  private settledAt = 0;
  private since = -1;

  private budgetMs: number;
  private window: number;

  constructor(budgetMs = 25, window = 90) {
    this.budgetMs = budgetMs;
    this.window = window;
  }

  /** Restart counting, after a change, so the new setting is judged on its own. */
  reset(now: number) {
    this.frames.length = 0;
    this.work.length = 0;
    this.settledAt = now + 600;
    this.since = -1;
  }

  /** frameMs: time since the last frame. workMs: time this frame's own code took. */
  push(now: number, frameMs: number, workMs: number): boolean {
    if (now < this.settledAt || frameMs > 250) return false;
    if (this.since < 0) this.since = now;
    this.frames.push(frameMs);
    this.work.push(workMs);
    // A full window, or two seconds of a very slow scene: no one should
    // wait through ninety slow frames before it improves.
    const enough = this.frames.length >= this.window || (now - this.since > 2000 && this.frames.length >= 12);
    if (!enough) return false;
    this.since = -1;
    const f = [...this.frames].sort((a, b) => a - b);
    const w = [...this.work].sort((a, b) => a - b);
    const n = f.length;
    const median = f[n >> 1];
    const spread = f[Math.floor(n * 0.9)] - f[Math.floor(n * 0.1)];
    const heavy = w[n >> 1] > 8;
    this.frames.length = 0;
    this.work.length = 0;
    return heavy || median > 45 || (median > this.budgetMs && spread > 6);
  }
}
