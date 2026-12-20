#!/usr/bin/env node
// Film the homepage scene as promo video.
//
//   pnpm dev                       (or: pnpm build && pnpm preview)
//   pnpm promo:render              (every cut, every format)
//   pnpm promo:render --cut promo --format reels --fps 60 --ss 2
//
// How it works. A headless Chrome opens /?capture=1 with a stepped clock
// (clock.js): time in the page moves only when this script says so. For each
// frame of the film the script moves the clock on by exactly one frame (in
// several unseen steps when the film runs fast), takes a picture of the page
// at 2x or more, and hands it to FFmpeg, which scales it down with Lanczos
// for clean sand grain and glow edges. The scene notes each chime with its
// scene time; once the pictures are done the page renders those chimes
// offline through its own voices into a WAV on the film's timeline. FFmpeg
// then joins pictures and sound into H.264 MP4 files.
//
// Needs Google Chrome and FFmpeg on the PATH (Windows: winget install
// Gyan.FFmpeg). See docs/promo-video.md.

import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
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
  // Save stills at these scene seconds instead of filming, e.g. --stills 1,3,60
  stills: opt('stills', ''),
  keep: opt('keep', false) === true,
};
const cutNames = O.cut === 'all' ? Object.keys(CUTS) : String(O.cut).split(',');
const formatNames = O.format === 'all' ? Object.keys(FORMATS) : String(O.format).split(',');
for (const c of cutNames) if (!CUTS[c]) throw new Error(`Unknown cut ${c}. Cuts: ${Object.keys(CUTS).join(', ')}`);
for (const f of formatNames) if (!FORMATS[f]) throw new Error(`Unknown format ${f}. Formats: ${Object.keys(FORMATS).join(', ')}`);

const SIM_STEP_MS = 1000 / 60;
// Social apps play at about -14 LUFS; -16 leaves the chimes room to ring.
const LOUD = 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000';

// ---- Timeline ----
const smooth = (x) => x * x * (3 - 2 * x);
function speedAt(cut, sec) {
  const k = cut.speed;
  if (sec <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (sec < k[i][0]) {
      const [a, sa] = k[i - 1];
      const [b, sb] = k[i];
      return sa + (sb - sa) * smooth((sec - a) / (b - a));
    }
  }
  return k[k.length - 1][1];
}

/** Scene time (ms) at the end of each film frame, and that frame's speed. */
function planFrames(cut, fps, start = 0) {
  const frames = [];
  if (cut.kind === 'ramp') {
    const holdN = Math.round(cut.hold * fps);
    for (let i = 0; i < holdN; i++) frames.push({ t: 0, speed: 1 });
    let t = 0;
    const end = Math.min(cut.end, O.until) * 1000;
    while (t < end) {
      const sp = speedAt(cut, t / 1000);
      t += (sp * 1000) / fps;
      frames.push({ t, speed: sp });
    }
  } else {
    // Loop: film length + fade at speed 1 from the chosen burst.
    const n = Math.round((cut.length + cut.fade) * fps);
    const t0 = start;
    for (let i = 0; i < n; i++) frames.push({ t: t0 + (i * 1000) / fps, speed: 1 });
  }
  return frames;
}

/** Film time (s) of a scene time (ms), from the frame plan. */
function filmTime(frames, t, fps) {
  let lo = 0;
  let hi = frames.length - 1;
  if (t < frames[0].t || t > frames[hi].t) return null;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = frames[lo];
  const b = frames[hi];
  const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
  return { sec: (lo + f) / fps, speed: a.speed };
}

// ---- Tools ----
function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'], ...opts });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

function wav(samples, rate) {
  const data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

function chromeArgs() {
  const soft = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const hard = ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'];
  const gpu = O.gpu === 'auto' ? (process.platform === 'linux' && !process.env.DISPLAY ? 'soft' : 'hard') : O.gpu;
  return [...(gpu === 'soft' || gpu === 'swiftshader' ? soft : hard), '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required'];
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
async function advanceTo(page, t) {
  await page.evaluate(
    ({ t, step }) => {
      const c = window.__xbCapture;
      const left = t - c.now();
      if (left <= 1e-6) {
        c.skipDraw = false;
        c.step(0);
        return;
      }
      const n = Math.max(1, Math.ceil(left / step - 1e-6));
      const each = left / n;
      c.skipDraw = true;
      for (let i = 0; i < n - 1; i++) c.step(each);
      c.skipDraw = false;
      c.step(t - c.now());
    },
    { t, step: SIM_STEP_MS },
  );
}

async function film(browser, cutName, fmtName) {
  const cut = CUTS[cutName];
  const fmt = FORMATS[fmtName];
  const tag = `${cutName}-${fmtName}`;
  const dir = path.join(O.out, 'work');
  await mkdir(dir, { recursive: true });
  const master = path.join(dir, `${tag}.master.mkv`);
  const { context, page, cdp } = await openScene(browser, fmt);
  let start = 0;
  if (cut.kind === 'loop') {
    // Run the scene unseen, a sixtieth of a second at a time, until the
    // chosen burst; the loop starts on that very frame.
    start = await page.evaluate(
      ({ k, step }) => {
        const c = window.__xbCapture;
        c.skipDraw = true;
        let guard = 0;
        while (c.bursts.length < k && guard++ < 60 * 600) c.step(step);
        c.skipDraw = false;
        if (c.bursts.length < k) throw new Error('burst never came');
        return c.bursts[k - 1];
      },
      { k: cut.burst, step: SIM_STEP_MS },
    );
    console.log(`\n${tag}: burst ${cut.burst} at ${(start / 1000).toFixed(3)} s`);
  }
  const frames = planFrames(cut, O.fps, start);
  console.log(`\n${tag}: ${frames.length} frames at ${O.fps} fps, ${fmt.w}x${fmt.h} drawn at ${O.ss}x`);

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
  for (let i = 0; i < frames.length; i++) {
    await advanceTo(page, frames[i].t);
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

  // Chimes on the film's timeline.
  const strikes = await page.evaluate(() => window.__xbCapture.strikes);
  const filmSec = frames.length / O.fps;
  let timed = [];
  for (const s of strikes) {
    const m = filmTime(frames, s.t, O.fps);
    if (!m) continue;
    if (cut.kind === 'ramp' && m.speed > cut.chimesUpTo) continue;
    timed.push({ at: m.sec, freq: s.freq, vel: s.vel, front: s.front, pan: s.pan });
  }
  let audioSec = filmSec + 4;
  if (cut.kind === 'loop') {
    // Only the strikes of one turn of the loop; their tails wrap round to
    // the start (below), so the sound loops as cleanly as the picture.
    timed = timed.filter((s) => s.at < cut.length);
    audioSec = cut.length + 4;
  }
  const rate = 48000;
  const pcm = await page.evaluate(
    async ({ timed, audioSec, rate }) => {
      const out = await window.__xbCapture.renderStrikes(timed, audioSec, rate);
      // Hand back as base64; a plain array of millions of numbers is slow.
      const bytes = new Uint8Array(out.buffer);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    },
    { timed, audioSec, rate },
  );
  let samples = new Int16Array(new Uint8Array(Buffer.from(pcm, 'base64')).buffer);
  if (cut.kind === 'loop') {
    const n = Math.round(cut.length * rate) * 2;
    const looped = new Int16Array(n);
    for (let i = 0; i < samples.length; i++) {
      const j = i % n;
      looped[j] = Math.max(-32768, Math.min(32767, looped[j] + samples[i]));
    }
    samples = looped;
  }
  const wavPath = path.join(dir, `${tag}.wav`);
  await writeFile(wavPath, wav(samples, rate));
  await writeFile(path.join(dir, `${tag}.chimes.json`), JSON.stringify(timed, null, 1));
  console.log(`  ${timed.length} chimes`);
  await context.close();

  // Final encode.
  const mp4 = path.join(O.out, `xhonibora-${tag}.mp4`);
  const enc = [
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', String(O.crf),
    '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-movflags', '+faststart',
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
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', master, '-i', wavPath, '-filter_complex', graph, '-map', '[v]', '-map', '1:a', '-af', LOUD, '-t', String(L), ...enc, mp4]);
  } else {
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', master, '-i', wavPath, '-map', '0:v', '-map', '1:a', '-t', String(filmSec + 1.5), '-af', `${LOUD},afade=t=out:st=${filmSec - 0.4}:d=1.9`, '-vf', `tpad=stop_mode=clone:stop_duration=1.5,fade=t=out:st=${filmSec}:d=1.5`, ...enc, mp4]);
  }
  console.log(`  wrote ${path.relative(process.cwd(), mp4)}`);
  if (!O.keep) await rm(master, { force: true });
}

async function stills(browser, fmtName, secs) {
  const fmt = FORMATS[fmtName];
  const { context, page, cdp } = await openScene(browser, fmt);
  await mkdir(O.out, { recursive: true });
  for (const s of secs) {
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
if (!O.keep && !O.stills && existsSync(path.join(O.out, 'work'))) {
  // Sound and chime lists stay for reference; masters are removed above.
}
