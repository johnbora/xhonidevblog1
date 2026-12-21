#!/usr/bin/env node
// Film the homepage scene as promo video.
//
//   pnpm dev                       (or: pnpm build && pnpm preview)
//   pnpm promo:render              (every cut, every format)
//   pnpm promo:render --cut promo --format reels --fps 60 --ss 2
//
// How it works. A headless Chrome opens /?capture=1 with a stepped clock
// (clock.js): time in the page moves only when this script says so. For each
// frame of the film the script moves the clock on by exactly one frame, sets
// the sun off where the cut says, takes a picture of the page at 2x or more,
// and hands it to FFmpeg, which scales it down with Lanczos for clean glass
// edges and glow. FFmpeg then encodes H.264 MP4 files. The films have no
// sound: add music in the app you post from.
//
// Needs Google Chrome and FFmpeg on the PATH (Windows: winget install
// Gyan.FFmpeg). See docs/promo-video.md.

import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { CUTS, FORMATS } from './cuts.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

// ---- Options ----
const argv = process.argv.slice(2);
function opt(name, fallback) {
  const i = argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}
const O = {
  url: opt('url', 'http://localhost:4321'),
  cut: opt('cut', 'all'),
  format: opt('format', 'all'),
  fps: Number(opt('fps', 60)),
  ss: Number(opt('ss', 2)),
  seed: Number(opt('seed', 7)),
  out: path.resolve(opt('out', 'promo-out')),
  gpu: opt('gpu', 'auto'),
  headed: opt('headed', false) === true,
  crf: Number(opt('crf', 16)),
  // Film only up to this scene second (quick looks at the start of a cut).
  until: Number(opt('until', Infinity)),
  // Save stills at these scene seconds instead of filming, e.g. --stills 1,1.5,3
  // (the promo cut's bursts play, so a still can catch one)
  stills: opt('stills', ''),
  keep: opt('keep', false) === true,
};
const cutNames = O.cut === 'all' ? Object.keys(CUTS) : String(O.cut).split(',');
const formatNames = O.format === 'all' ? Object.keys(FORMATS) : String(O.format).split(',');
for (const c of cutNames) if (!CUTS[c]) throw new Error(`Unknown cut ${c}. Cuts: ${Object.keys(CUTS).join(', ')}`);
for (const f of formatNames) if (!FORMATS[f]) throw new Error(`Unknown format ${f}. Formats: ${Object.keys(FORMATS).join(', ')}`);

const SIM_STEP_MS = 1000 / 60;

// ---- Timeline ----
/** Scene time (ms) of each film frame, and the scene times (ms) of the bursts. */
function plan(cut, fps) {
  const start = cut.kind === 'loop' ? cut.start : 0;
  const filmed = cut.kind === 'loop' ? cut.length + cut.fade : Math.min(cut.length, O.until);
  const n = Math.round(filmed * fps);
  const frames = [];
  for (let i = 0; i < n; i++) frames.push((start + i / fps) * 1000);
  let bursts = cut.bursts.map((b) => (start + b) * 1000);
  // The loop's blend runs over the start of the next turn: its burst too.
  if (cut.kind === 'loop') bursts = [...bursts, ...cut.bursts.map((b) => (start + cut.length + b) * 1000)];
  return { frames, bursts: bursts.filter((b) => b <= frames[frames.length - 1]).sort((a, b) => a - b) };
}

// ---- Tools ----
function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'], ...opts });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

function chromeArgs() {
  const soft = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const hard = ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'];
  const gpu = O.gpu === 'auto' ? (process.platform === 'linux' && !process.env.DISPLAY ? 'soft' : 'hard') : O.gpu;
  return [...(gpu === 'soft' || gpu === 'swiftshader' ? soft : hard), '--hide-scrollbars', '--mute-audio'];
}

// ---- Filming ----
async function openScene(browser, fmt) {
  const context = await browser.newContext({
    viewport: { width: fmt.w, height: fmt.h },
    deviceScaleFactor: O.ss,
    reducedMotion: 'no-preference',
    colorScheme: 'dark',
  });
  const clock = await readFile(path.join(here, 'clock.js'), 'utf8');
  await context.addInitScript({ content: `(${clock.trim().replace(/;$/, '')})(${O.seed});` });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error('[page]', e.message));
  const u = new URL('/', O.url);
  u.searchParams.set('capture', '1');
  await page.goto(u.href, { waitUntil: 'load', timeout: 120000 });
  // The scene builds every shader, then marks itself live; time is still at 0.
  await page.waitForSelector('#xb-splash-stage.is-live', { timeout: 300000 });
  await page.waitForFunction(() => typeof window.__xbCapture?.burst === 'function');
  await page.evaluate(() => document.fonts?.ready);
  // Let the page's own fade-ins (real-time CSS) finish before the first frame.
  await page.waitForTimeout(1500);
  const cdp = await context.newCDPSession(page);
  return { context, page, cdp };
}

async function snap(cdp) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, fromSurface: true });
  return Buffer.from(data, 'base64');
}

/** Advance the scene to time t (ms), drawing only the last step. */
async function advanceTo(page, t, draw = true) {
  await page.evaluate(
    ({ t, step, draw }) => {
      const c = window.__xbCapture;
      const left = t - c.now();
      if (left <= 1e-6) {
        c.skipDraw = !draw;
        c.step(0);
        c.skipDraw = false;
        return;
      }
      const n = Math.max(1, Math.ceil(left / step - 1e-6));
      const each = left / n;
      c.skipDraw = true;
      for (let i = 0; i < n - 1; i++) c.step(each);
      c.skipDraw = !draw;
      c.step(t - c.now());
      c.skipDraw = false;
    },
    { t, step: SIM_STEP_MS, draw },
  );
}

async function film(browser, cutName, fmtName) {
  const cut = CUTS[cutName];
  const fmt = FORMATS[fmtName];
  const tag = `${cutName}-${fmtName}`;
  const dir = path.join(O.out, 'work');
  await mkdir(dir, { recursive: true });
  const master = path.join(dir, `${tag}.master.mkv`);
  const { frames, bursts } = plan(cut, O.fps);
  console.log(`\n${tag}: ${frames.length} frames at ${O.fps} fps, ${fmt.w}x${fmt.h} drawn at ${O.ss}x, ${bursts.length} bursts`);
  const { context, page, cdp } = await openScene(browser, fmt);

  // Pictures go straight into FFmpeg: scaled down, kept lossless for now.
  const ff = spawn(
    'ffmpeg',
    [
      '-y', '-loglevel', 'error',
      '-f', 'image2pipe', '-framerate', String(O.fps), '-c:v', 'png', '-i', '-',
      '-vf', `scale=${fmt.w}:${fmt.h}:flags=lanczos`,
      '-c:v', 'libx264rgb', '-qp', '0', '-preset', 'ultrafast',
      master,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const ffDone = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));

  const started = Date.now();
  let next = 0;
  for (let i = 0; i < frames.length; i++) {
    // Set the sun off at its exact moment, then go on to the frame.
    while (next < bursts.length && bursts[next] <= frames[i]) {
      await advanceTo(page, bursts[next], false);
      await page.evaluate(() => window.__xbCapture.burst());
      next++;
    }
    await advanceTo(page, frames[i]);
    const png = await snap(cdp);
    if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 30 === 0 || i === frames.length - 1) {
      const per = (Date.now() - started) / (i + 1);
      const left = ((frames.length - i - 1) * per) / 1000;
      process.stdout.write(`\r  frame ${i + 1}/${frames.length}  ${(per / 1000).toFixed(2)} s/frame  ~${Math.ceil(left / 60)} min left   `);
    }
  }
  ff.stdin.end();
  await ffDone;
  process.stdout.write('\n');
  await context.close();

  // Final encode.
  const mp4 = path.join(O.out, `xhonibora-${tag}.mp4`);
  const enc = [
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', String(O.crf),
    '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-movflags', '+faststart', '-an',
  ];
  if (cut.kind === 'loop') {
    const L = cut.length;
    const F = cut.fade;
    // Head: the first F seconds fade in over the F seconds after the end.
    const graph = [
      `[0:v]split=3[a][b][c]`,
      `[a]trim=0:${F},setpts=PTS-STARTPTS[head]`,
      `[b]trim=${L}:${L + F},setpts=PTS-STARTPTS[over]`,
      `[c]trim=${F}:${L},setpts=PTS-STARTPTS[rest]`,
      `[over][head]blend=all_expr='A*(1-min(T/${F},1))+B*min(T/${F},1)'[mix]`,
      `[mix][rest]concat=n=2:v=1:a=0,format=yuv420p[v]`,
    ].join(';');
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', master, '-filter_complex', graph, '-map', '[v]', '-t', String(L), ...enc, mp4]);
  } else {
    const len = frames.length / O.fps;
    const fade = cut.fadeOut ?? 0;
    const vf = fade > 0 ? ['-vf', `fade=t=out:st=${Math.max(0, len - fade)}:d=${fade}`] : [];
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', master, ...vf, ...enc, mp4]);
  }
  console.log(`  wrote ${path.relative(process.cwd(), mp4)}`);
  if (!O.keep) await rm(master, { force: true });
}

async function stills(browser, fmtName, secs) {
  const fmt = FORMATS[fmtName];
  const { context, page, cdp } = await openScene(browser, fmt);
  await mkdir(O.out, { recursive: true });
  // The promo cut's bursts, so a still can catch one.
  const bursts = CUTS.promo.bursts.map((b) => b * 1000);
  let next = 0;
  for (const s of secs) {
    while (next < bursts.length && bursts[next] <= s * 1000) {
      await advanceTo(page, bursts[next], false);
      await page.evaluate(() => window.__xbCapture.burst());
      next++;
    }
    await advanceTo(page, s * 1000);
    const file = path.join(O.out, `still-${fmtName}-${String(s).replace('.', '_')}s.png`);
    await writeFile(file, await snap(cdp));
    console.log(`  ${path.relative(process.cwd(), file)}`);
  }
  await context.close();
}

// ---- Main ----
const browser = await chromium.launch({ channel: 'chrome', headless: !O.headed, args: chromeArgs() });
try {
  if (O.stills) {
    const secs = String(O.stills).split(',').map(Number).sort((a, b) => a - b);
    for (const f of formatNames) await stills(browser, f, secs);
  } else {
    for (const c of cutNames) for (const f of formatNames) await film(browser, c, f);
  }
} finally {
  await browser.close();
}
