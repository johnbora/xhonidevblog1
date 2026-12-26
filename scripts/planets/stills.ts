/**
 * Takes the planets' still pictures: <world>.webp, as it stands in a folder at
 * rest; <world>-orbit.webp, the planet from low
 * orbit, and <world>-card.jpg, the picture shown when its page is shared. Run
 * it with the dev server up (pnpm dev), after bake.ts or a change to ORBIT:
 *
 *   PLAYWRIGHT=/path/to/playwright-core/index.mjs node --experimental-strip-types scripts/planets/stills.ts http://localhost:4321
 *
 * Names after the address take only those worlds.
 */
import { writeFileSync } from 'node:fs';
import { COMPANY_WORLD } from '../../src/years/2026/planets/worlds.ts';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
const base = process.argv[2] ?? 'http://localhost:4321';
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
await page.goto(`${base}/privacy/`);
// The first call makes the dev server gather its modules, and it may reload the page.
await page.evaluate(() => import('/src/years/2026/planets/painter.ts' as string)).catch(() => {});
await page.waitForTimeout(1500);

const files: [string, string][] = await page.evaluate(async (worlds: string[]) => {
  const { Painter } = await import('/src/years/2026/planets/painter.ts' as string);
  const { cameraAt, facing, handMatrix, turnMatrix } = await import('/src/years/2026/planets/turn.ts' as string);
  const { FIRST_PLACE } = await import('/src/years/2026/planets/worlds.ts' as string);
  const painter = new Painter(512, () => {});
  const out: [string, string][] = [];
  for (const world of worlds) {
    while (![painter.orbitReady(world, true), painter.ready(world)].every(Boolean)) await new Promise((r) => setTimeout(r, 30));
    painter.paint(world);
    const front = facing(FIRST_PLACE[world]);
    // As globe.ts has it on arrival.
    const turn = handMatrix(front.yaw + 0.35, front.pitch * 0.5 - 0.25);
    const take = (w: number, h: number, camera: object, solid: boolean) => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [w, h];
      painter.orbit({ ctx: c.getContext('2d')!, world, turn, camera, drift: 0.4, clock: 3, grain: true, finish: true, stars: solid });
      const to = document.createElement('canvas');
      [to.width, to.height] = [w, h];
      const ctx = to.getContext('2d')!;
      if (solid) {
        ctx.fillStyle = '#05060a';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(c, 0, 0);
      return to.toDataURL(solid ? 'image/jpeg' : 'image/webp', 0.8).split(',')[1]!;
    };
    // In a folder: the sizes at rest from folder-planets.ts and theme.css.
    const c = document.createElement('canvas');
    c.width = c.height = 446;
    painter.sheet([{ ctx: c.getContext('2d')!, size: 446, world, tint: null, turn: turnMatrix(world === 'ice' ? -0.1 : 0.4, 0.3), span: 1.4, pane: 0, lift: 0, clock: 3 }]);
    out.push([`${world}.webp`, c.toDataURL('image/webp', 0.8).split(',')[1]!]);
    out.push([`${world}-orbit.webp`, take(1000, 1000, cameraAt(1, 1 / 1.2, 0, 0), false)]);
    out.push([`${world}-card.jpg`, take(1200, 630, cameraAt(1, 1.3, -0.3, -0.62), true)]);
  }
  return out;
}, Object.values(COMPANY_WORLD).filter((w) => !process.argv[3] || process.argv.includes(w)));
await browser.close();
for (const [name, data] of files) {
  const bytes = Buffer.from(data, 'base64');
  writeFileSync(new URL(`../../public/planets/${name}`, import.meta.url), bytes);
  console.log(name, `${Math.round(bytes.length / 1024)} KB`);
}
