# Promo video from the homepage scene

The homepage hourglass can be filmed frame by frame into MP4 files for
Instagram, Facebook, TikTok and YouTube. The film is not a screen recording:
each frame is drawn at its exact moment, however long it takes to draw, so
the result is smooth at any size and the same on every run.

## What you get

| File | Size | Use |
| --- | --- | --- |
| `xhonibora-promo-reels.mp4` | 1080 × 1920 | Reels, Stories, TikTok, Shorts |
| `xhonibora-promo-feed.mp4` | 1080 × 1350 | Instagram and Facebook feed (4:5) |
| `xhonibora-promo-wide.mp4` | 1920 × 1080 | YouTube, Facebook landscape, X, LinkedIn |
| `xhonibora-loop-*.mp4` | same three sizes | 13.4 s seamless loop |

**Promo cut, about 30 s.** The opening pour and the burst at full speed, the
planets born from it, the pour sped up sixteen times, then the end of the pour,
the glass turning over and the planets chiming at full speed. The film fades
out at the end.

**Loop, 13.4 s.** Two pulses mid-pour at full speed. It ends on the instant of a
burst and starts on the same instant; the first 0.6 s blends under the
burst's flash, and the chime tails wrap round to the start, so it repeats
with no visible or audible cut.

All files are H.264 High, yuv420p, BT.709, AAC 256 kb/s at 48 kHz levelled
to -16 LUFS, with the
index at the front for fast start.

## Rendering

1. Install once: Google Chrome and FFmpeg (`winget install Gyan.FFmpeg` on
   Windows), then `pnpm install`.
2. Start the site: `pnpm dev`, or `pnpm build && pnpm preview` for the
   production build. Leave it running and do not edit `src/` while a film
   renders: a hot reload would restart the page mid-film.
3. In a second terminal:

   ```
   pnpm promo:render
   ```

   That renders every cut in every size at 60 fps, drawn at 2x and scaled
   down. Files land in `promo-out/` (ignored by git).

Useful options:

| Option | Default | Meaning |
| --- | --- | --- |
| `--cut promo,loop` | all | which cuts |
| `--format reels,feed,wide` | all | which sizes |
| `--fps 60` | 60 | frame rate (30 is half the work) |
| `--ss 2` | 2 | supersampling: drawn at this many times the size, then scaled down. 3 or 4 for the cleanest sand grain |
| `--crf 16` | 16 | H.264 quality, lower is better and bigger |
| `--url http://localhost:4321` | | where the site runs |
| `--seed 7` | 7 | the random seed: change it for a different burst and nebula |
| `--stills 1,2.6,40` | | save PNG stills at these scene seconds instead of filming, for checking framing |
| `--until 5` | | stop the promo cut at this scene second, for a quick look |
| `--gpu hard\|soft` | auto | `soft` forces the software renderer; `auto` uses the graphics card on Windows and macOS |
| `--headed` | | show the browser window (try this if headless Chrome will not use the graphics card) |
| `--keep` | | keep the lossless master next to the WAV in `promo-out/work/` |

Time: on a machine without a graphics card one 1080 × 1920 frame at 2x takes
about 1.7 s, so a 30 s promo at 60 fps takes about 50 minutes per size. On a
desktop graphics card it is a few times faster. `--fps 30 --ss 1.5` takes
roughly a quarter of the time and is fine for a first look.

## Changing the cut

Cuts live in `scripts/promo/cuts.mjs`.

- `promo.speed` is a list of `[scene second, speed]` points; the speed eases
  between them. The scene timeline is written at the top of the file: the
  burst comes at 2.56 s, the first pour runs from 4.37 s to 125 s, and the
  glass turns over again at about 126 s.
- `promo.chimesUpTo`: chimes are kept only where the film runs at or below
  this speed; sped up they run together.
- `loop.burst` picks the burst the loop starts on, counted from the opening
  bang (the scene reports each burst, so the loop lands on it to the frame);
  `loop.length` should be a whole number of pulses (6.7 s each) so the end
  meets the next burst; `loop.fade` is the blend at the start, kept short so
  it stays under the burst's flash.
- `FORMATS` holds the sizes.

## How it works

1. **Capture mode in the page** (`/?capture=1`, `src/lib/capture.ts`). The
   scene draws at the highest quality at the full pixel density of the
   window, never steps down a quality tier, ignores saved visitor settings,
   plays the opening burst, hides every control, caption and bar, and writes
   down every chime with its scene time instead of needing a tap to play it.
2. **Stepped clock** (`scripts/promo/clock.js`). Before the page runs, the
   script replaces `performance.now`, `Date.now` and `requestAnimationFrame`
   with a clock that moves only when the script steps it, and seeds
   `Math.random`. The scene code is unchanged: it simply sees time move one
   frame per step.
3. **Frames** (`scripts/promo/render.mjs`). For each film frame the clock
   moves on by one frame. Where the film runs fast, the step is split into
   unseen sixtieth-of-a-second steps first, so the sand and the planets move
   exactly as they would live, and only the last step is drawn. Chrome takes
   a picture of the page at 2x; FFmpeg scales it down with Lanczos into a
   lossless master.
4. **Sound**. The noted chimes are placed on the film's timeline and rendered
   offline in the page through the same voices and the same room as the live
   site, into a 48 kHz stereo WAV.
5. **Encode**. FFmpeg joins master and WAV into the MP4. The loop's first
   0.6 s is blended with the 0.6 s after its end.

## Posting tips

- Reels and Stories crop the top and bottom of a 9:16 film under the
  interface; the scene sits in the middle, so nothing important is lost.
- Instagram re-encodes everything; 60 fps uploads keep the sand motion
  smoothest. Upload the file itself, not a re-saved copy from a phone app.
- The loop suits a profile header, a pinned post or a website background.
