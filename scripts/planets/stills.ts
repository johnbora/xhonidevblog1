/**
 * Takes the planets' still pictures: <world>-orbit.webp, the planet from low
 * orbit, and <world>-card.jpg, the picture shown when its page is shared. Run
 * it with the dev server up (pnpm dev), after bake.ts or a change to ORBIT:
 *
 *   PLAYWRIGHT=/path/to/playwright-core/index.mjs node --experimental-strip-types scripts/planets/stills.ts http://localhost:4321
 */
import { writeFileSync } from 'node:fs';
import { COMPANY_WORLD } from '../../src/lib/planets/worlds.ts';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
const base = process.argv[2] ?? 'http://localhost:4321';
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
await page.goto(`${base}/privacy/`);
// The first call makes the dev server gather its modules, and it may reload the page.
await page.evaluate(() => import('/src/lib/planets/painter.ts' as string)).catch(() => {});
await page.waitForTimeout(1500);

const files: [string, string][] = await page.evaluate(async (worlds: string[]) => {
  const { Painter } = await import('/src/lib/planets/painter.ts' as string);
  const { cameraAt, facing, handMatrix } = await import('/src/lib/planets/turn.ts' as string);
  const { FIRST_PLACE } = await import('/src/lib/planets/worlds.ts' as string);
  const painter = new Painter(512, () => {});
  const out: [string, string][] = [];
  for (const world of worlds) {
    while (![painter.orbitReady(), painter.ready(world)].every(Boolean)) await new Promise((r) => setTimeout(r, 30));
    painter.paint(world);
    const front = facing(FIRST_PLACE[world]);
    // As globe.ts has it on arrival.
    const turn = handMatrix(front.yaw + 0.35, front.pitch * 0.5 - 0.25);
    const take = (w: number, h: number, camera: object, solid: boolean) => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [w, h];
      painter.orbit({ ctx: c.getContext('2d')!, world, turn, camera, drift: 0.4, grain: true });
      const to = document.createElement('canvas');
      [to.width, to.height] = [w, h];
      const ctx = to.getContext('2d')!;
      if (solid) {
        ctx.fillStyle = '#05060a';
        ctx.fillRect(0, 0, w, h);
      } else {
        // Without the stars, which the page's own picture has elsewhere.
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, (w / 2.4) * 1.03, 0, 7);
        ctx.clip();
      }
      ctx.drawImage(c, 0, 0);
      return to.toDataURL(solid ? 'image/jpeg' : 'image/webp', 0.8).split(',')[1]!;
    };
    out.push([`${world}-orbit.webp`, take(1000, 1000, cameraAt(1, 1 / 1.2, 0, 0), false)]);
    out.push([`${world}-card.jpg`, take(1200, 630, cameraAt(1, 1.3, -0.3, -0.62), true)]);
  }
  return out;
}, Object.values(COMPANY_WORLD));
await browser.close();
for (const [name, data] of files) {
  const bytes = Buffer.from(data, 'base64');
  writeFileSync(new URL(`../../public/planets/${name}`, import.meta.url), bytes);
  console.log(name, `${Math.round(bytes.length / 1024)} KB`);
}
