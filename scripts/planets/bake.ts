/**
 * Makes the planets' map files: public/planets/<world>-<side>.webp, five blocks
 * from the top (colour, lean across, lean up, light, gloss), each holding the
 * six cube faces, three wide and two high, each in a margin of the ground past
 * its border, a 32nd of the face wide. UNPACK in src/years/2026/planets/shaders.ts
 * reads them. The cloud every world shares is colour alone, one block. Run it
 * after a change to surface.ts:
 *
 *   PLAYWRIGHT=/path/to/playwright-core/index.mjs node --experimental-strip-types scripts/planets/bake.ts
 *
 * Names after it make only those: ... bake.ts ice cloud
 * CHROME names the browser to use. Needs no graphics card.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { VERT } from '../../src/years/2026/planets/shaders.ts';
import { places } from '../../src/years/2026/planets/turn.ts';
import { FIRST_PLACE, RECORDS, WORLDS } from '../../src/years/2026/planets/worlds.ts';
import { chart, type Stroke } from './chart.ts';
import { bake, type Site } from './surface.ts';

// Not a dependency of the site: point PLAYWRIGHT at a copy elsewhere.
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');

/** Drawn large, then averaged down. Folders use 128, or 256 on a dense screen; the open planet 512. */
const DRAWN = 1088;
const SIDES = [128, 256, 512];
/** Second, finer maps for a large screen (Painter.finer), of the worlds that have them. */
const FINE: Record<string, number> = { ice: 1024, mare: 1024, cloud: 2048 };
const out = new URL('../../public/planets/', import.meta.url);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

/** A fire for each record of McLean's Hearth, and small warm springs in the snow between them. */
function oases(): Site[] {
  const fires = places(RECORDS.ice, FIRST_PLACE.ice).map((p, i): Site => [...p, i ? 0.22 : 0.27]);
  const springs = Array.from({ length: 34 }, (_, i): Site => {
    const y = 1 - (2 * i + 1) / 34;
    const turn = i * 2.39996 + 0.5 * Math.sin(i * 7.1);
    const r = Math.sqrt(1 - y * y);
    return [r * Math.sin(turn), y, r * Math.cos(turn), 0.05 + 0.045 * Math.abs(Math.sin(i * 4.7))];
  });
  const clear = (s: Site) => Math.abs(s[1]) < 0.8 && fires.every((f) => Math.hypot(f[0] - s[0], f[1] - s[1], f[2] - s[2]) > 0.42);
  return [...fires, ...springs.filter(clear)];
}

/** The great squares of the capital: one at each record of Silver Properties. */
const squares = () => places(RECORDS.capital, FIRST_PLACE.capital).map((p): Site => [...p, 0.3]);

/** A loch beside each tower house of the highlands. */
const lochs = () => places(RECORDS.highlands, FIRST_PLACE.highlands).map((p): Site => [...p, 0.2]);

async function world(name: string, n: number, blocks: number, fine: boolean) {
  const page = await browser.newPage();
  const files: [number, string][] = await page.evaluate(
    async ({ vert, frag, drawn, sides, blocks, strokes }: { vert: string; frag: string; drawn: number; sides: number[]; blocks: number; strokes: Stroke[] }) => {
      const gl = document.createElement('canvas').getContext('webgl2')!;
      const p = gl.createProgram()!;
      for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
      gl.useProgram(p);
      const flat = () => {
        const t = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(drawn)) + 1, gl.RGBA8, drawn, drawn);
        return t;
      };
      const maps = [flat(), flat()];
      const target = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);

      /** The lines of a chart on one face, seen from the planet's middle: there a great circle is a straight line. */
      const paper = new OffscreenCanvas(drawn, drawn);
      const pen = paper.getContext('2d')!;
      const lines = gl.createTexture();
      const lay = (face: number) => {
        const flat = ([x, y, z]: readonly number[]) =>
          [[-z!, -y!, x!], [z!, -y!, -x!], [x!, z!, y!], [x!, -z!, -y!], [x!, -y!, z!], [-x!, -y!, -z!]][face]!;
        const half = drawn / 2 / 1.0625;
        pen.fillStyle = '#000';
        pen.fillRect(0, 0, drawn, drawn);
        pen.lineJoin = pen.lineCap = 'round';
        for (const { points, width, ink } of strokes) {
          const on = points.map(flat);
          const grey = Math.round(ink * 255);
          pen.fillStyle = pen.strokeStyle = `rgb(${grey} ${grey} ${grey})`;
          pen.lineWidth = width * half;
          pen.beginPath();
          let down = false;
          for (const [a, b, c] of on) {
            // Behind the face, or so far to its side that it cannot reach it.
            if (c! < 0.2) down = false;
            else {
              pen[down ? 'lineTo' : 'moveTo'](drawn / 2 + (a! / c!) * half, drawn / 2 + (b! / c!) * half);
              down = true;
            }
          }
          if (width) pen.stroke();
          else if (on.every((q) => q[2]! >= 0.2)) pen.fill();
        }
        gl.bindTexture(gl.TEXTURE_2D, lines);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, paper);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      };

      const sheets = sides.map((name) => {
        const side = name + name / 16; // with its margins
        return { name, side, image: new ImageData(side * 3, side * 2 * blocks) };
      });
      for (let face = 0; face < 6; face++) {
        maps.forEach((m, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, m, 0));
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        gl.viewport(0, 0, drawn, drawn);
        gl.uniform1i(gl.getUniformLocation(p, 'uFace'), face);
        if (strokes.length) lay(face);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0);
        for (const m of maps) {
          gl.bindTexture(gl.TEXTURE_2D, m);
          gl.generateMipmap(gl.TEXTURE_2D);
        }
        const cube = (x: number, y: number) =>
          [[1, -y, -x], [-1, -y, x], [x, 1, y], [x, -1, -y], [x, -y, 1], [-x, -y, -1]][face]!;
        const unit = (v: number[]) => {
          const l = Math.hypot(...v);
          return v.map((c) => c / l);
        };
        const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
        for (const { side, image } of sheets) {
          const [color, slope] = maps.map((m) => {
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, m, Math.log2(drawn / side));
            const px = new Uint8Array(side * side * 4);
            gl.readPixels(0, 0, side, side, gl.RGBA, gl.UNSIGNED_BYTE, px);
            return px;
          }) as [Uint8Array, Uint8Array];
          const put = (block: number, x: number, y: number, r: number, g = r, b = r) => {
            const at = ((Math.floor(face / 3) + block * 2) * side + y) * side * 3 + (face % 3) * side + x;
            image.data.set([r, g, b, 255], at * 4);
          };
          for (let y = 0; y < side; y++) {
            for (let x = 0; x < side; x++) {
              const i = (y * side + x) * 4;
              const [px, py] = [(((x + 0.5) / side) * 2 - 1) * 1.0625, (((y + 0.5) / side) * 2 - 1) * 1.0625];
              const d = unit(cube(px, py));
              const step = cube(px + 1, py).map((c, k) => c - cube(px, py)[k]!);
              const along = dot(step, d);
              const a = unit(step.map((c, k) => c - d[k]! * along));
              const b = [d[1]! * a[2]! - d[2]! * a[1]!, d[2]! * a[0]! - d[0]! * a[2]!, d[0]! * a[1]! - d[1]! * a[0]!];
              const s = unit([slope[i]! / 127.5 - 1, slope[i + 1]! / 127.5 - 1, slope[i + 2]! / 127.5 - 1]);
              put(0, x, y, color[i]!, color[i + 1]!, color[i + 2]!);
              if (blocks === 1) continue;
              put(1, x, y, (dot(s, a) + 1) * 127.5);
              put(2, x, y, (dot(s, b) + 1) * 127.5);
              put(3, x, y, color[i + 3]!);
              put(4, x, y, slope[i + 3]!);
            }
          }
        }
      }
      return Promise.all(
        sheets.map(async ({ name, image }): Promise<[number, string]> => {
          const c = new OffscreenCanvas(image.width, image.height);
          c.getContext('2d')!.putImageData(image, 0, 0);
          const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.66 })).arrayBuffer());
          let text = '';
          for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
          return [name, btoa(text)];
        }),
      );
    },
    {
      vert: VERT,
      frag: bake(n, name === 'ice' ? oases() : name === 'capital' ? squares() : name === 'highlands' ? lochs() : [], fine),
      drawn: fine ? DRAWN * 2 : DRAWN,
      sides: fine ? [FINE[name]!] : name === 'bands' ? SIDES.slice(0, 2) : blocks === 1 ? [512] : SIDES,
      blocks,
      strokes: name === 'mare' ? chart() : [],
    },
  );
  await page.close();
  for (const [side, data] of files) {
    const bytes = Buffer.from(data, 'base64');
    writeFileSync(new URL(`${name}-${side}.webp`, out), bytes);
    console.log(`${name}-${side}.webp`, `${Math.round(bytes.length / 1024)} KB`);
  }
}

const all = [...WORLDS.map((w, i) => [w, i, 5] as const), ['cloud', WORLDS.length, 1] as const];
const asked = process.argv.slice(2);
await Promise.all(all.filter(([w]) => !asked.length || asked.includes(w)).map(([w, i, blocks]) => world(w, i, blocks, false)));
// One at a time: they are large. Alone: ... bake.ts ice-fine cloud-fine
for (const [w, i, blocks] of all) if (FINE[w] && (!asked.length || asked.includes(`${w}-fine`))) await world(w, i, blocks, true);
await browser.close();
