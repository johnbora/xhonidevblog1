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
| `xhonibora-loop-*.mp4` | same three sizes | 20.9 s seamless loop |

**Promo cut, 15 s.** The calm glass with the light running round the tubes,
the sun bursts, the light settles, a second burst, then a fade to black.

**Loop, 20.9 s.** One full turn of the light, with two bursts. The scene
repeats exactly after one turn, so the end meets the start; the first 0.6 s
also blends under the opening burst's flash, so no cut shows.

All files are H.264 High, yuv420p, BT.709, with the index at the front for
fast start. They have no sound: add music in the app you post from.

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
| `--ss 2` | 2 | supersampling: drawn at this many times the size, then scaled down. 3 or 4 for the cleanest edges |
| `--crf 16` | 16 | H.264 quality, lower is better and bigger |
| `--url http://localhost:4321` | | where the site runs |
| `--seed 7` | 7 | the random seed: change it for a different burst |
| `--stills 1,1.5,3` | | save PNG stills at these scene seconds instead of filming (the promo cut's bursts play) |
| `--until 5` | | stop the promo cut at this second, for a quick look |
| `--gpu hard\|soft` | auto | `soft` forces the software renderer; `auto` uses the graphics card on Windows and macOS |
| `--headed` | | show the browser window (try this if headless Chrome will not use the graphics card) |
| `--keep` | | keep the lossless master in `promo-out/work/` |

Time: on a machine without a graphics card one 1080 × 1920 frame at 2x takes
about 1.1 s, so the 15 s promo at 60 fps takes about 17 minutes per size. A
desktop graphics card is several times faster.

## Changing the cut

Cuts live in `scripts/promo/cuts.mjs`.

- `promo.length` is the film's length in seconds, `promo.bursts` the seconds
  at which the sun bursts (each burst runs 2.7 s), `promo.fadeOut` the fade to
  black at the end.
- `loop.length` is `TURN`, one full turn of the light (2π / 0.3 s). Keep it,
  or a whole number of turns, or the end will not meet the start.
  `loop.bursts` are seconds into the loop; keep one at 0 so the blend at the
  start sits under a flash.
- `FORMATS` holds the sizes.

If the scene's timing changes in `src/lib/hourglass-scene.ts` (the light's
speed, the sun's breathing, the burst's length), update `TURN` and the notes at
the top of `cuts.mjs`.

## How it works

1. **Capture mode in the page** (`/?capture=1`, `src/lib/capture.ts`). The
   scene draws at the highest quality at the full pixel density of the
   window, never steps down a quality tier, ignores saved visitor settings,
   and hides every control, link and bar. The film script can set the sun
   off, and each burst is noted with its scene time.
2. **Stepped clock** (`scripts/promo/clock.js`). Before the page runs, the
   script replaces `performance.now`, `Date.now` and `requestAnimationFrame`
   with a clock that moves only when the script steps it, and seeds
   `Math.random`. The scene code is unchanged: it simply sees time move one
   frame per step.
3. **Frames** (`scripts/promo/render.mjs`). For each film frame the clock
   moves on by one frame, in sixtieth-of-a-second steps; a burst is set off
   at its exact moment. Chrome takes a picture of the page at 2x; FFmpeg
   scales it down with Lanczos into a lossless master.
4. **Encode**. FFmpeg makes the MP4 from the master. The loop's first 0.6 s
   is blended with the 0.6 s after its end.

## Posting tips

- Reels and Stories cover the top and bottom of a 9:16 film with the app's
  buttons; the glass sits in the middle, so nothing important is lost.
- Instagram re-encodes everything; 60 fps uploads keep the light smoothest.
  Upload the file itself, not a re-saved copy from a phone app.
- The loop suits a profile header, a pinned post or a website background.
