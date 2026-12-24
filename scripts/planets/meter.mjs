// Times an open planet in a real Chrome window: frame gaps, picture size and map loading, per part of the planet.
// node meter.mjs <chrome> <url> <label> <x,y> [extra chrome flags...]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [chrome, url, label, pos, ...flags] = process.argv.slice(2);
const dir = mkdtempSync(join(tmpdir(), 'planet-meter-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = spawn(chrome, [`--user-data-dir=${dir}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', `--window-position=${pos}`, '--start-maximized', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...flags, 'about:blank'], { stdio: 'ignore' });
const out = { label };
try {
  const f = join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(f); i++) await sleep(200);
  await sleep(500);
  const port = readFileSync(f, 'utf8').split('\n')[0];
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result; return r.exceptionDetails ? 'ERR ' + r.exceptionDetails.exception?.description : r.result.value; };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{
    const M=window.__m={f:[],size:[],err:[]};let drew=false,last=0;
    const P=WebGL2RenderingContext.prototype;for(const k of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){const o=P[k];P[k]=function(...a){drew=true;return o.apply(this,a)}}
    addEventListener('error',e=>M.err.push(e.message));const w=console.warn;console.warn=(...a)=>{M.err.push(a.join(' ').slice(0,200));w(...a)};
    const t=(n)=>{if(drew){if(last)M.f.push([n,n-last]);last=n;drew=false}const c=document.querySelector('.pw-globe canvas');if(c){const s=c.width+'x'+c.height,l=M.size.at(-1);if(!l||l[1]!==s)M.size.push([Math.round(n),s])}
      if(!M.live&&document.querySelector('.pw-globe.is-live'))M.live=Math.round(n);requestAnimationFrame(t)};requestAnimationFrame(t)})()` });
  await send('Page.navigate', { url }); await send('Page.bringToFront');
  for (let i = 0; i < 100 && !(await ev('!!window.__m?.live')); i++) await sleep(200);
  const phase = async (name, act) => {
    const t0 = await ev('performance.now()'); await act();
    out[name] = await ev(`(()=>{const g=__m.f.filter(x=>x[0]>${t0}+20).map(x=>x[1]).sort((a,b)=>a-b);if(!g.length)return 'no frames drawn';const q=p=>+g[Math.min(g.length-1,Math.floor(g.length*p))].toFixed(1),s=g.reduce((a,b)=>a+b,0);const c=document.querySelector('.pw-globe canvas');return {frames:g.length,fps:+(1000*g.length/s).toFixed(1),median:q(.5),p95:q(.95),p99:q(.99),worst:q(1),over50ms:g.filter(x=>x>50).length,canvas:c.width+'x'+c.height}})()`);
  };
  const mouse = (type, x, y, more = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseWheel' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more });
  const [w, h] = await ev('[innerWidth,innerHeight]');
  const click = (way) => ev(`document.querySelector('[data-way=${way}]')?.click()`);
  await phase('loading maps, first 8 s', () => sleep(8000));
  await phase('left alone 10 s', () => sleep(10000));
  await phase('dragging', async () => { await mouse('mousePressed', w * .3, h * .5); for (let i = 0; i < 240; i++) { await mouse('mouseMoved', w * (.3 + .15 * Math.sin(i / 20)), h * (.5 + .1 * Math.sin(i / 33))); await sleep(16); } await mouse('mouseReleased', w * .3, h * .5); });
  await phase('zoom in', async () => { for (let i = 0; i < 4; i++) { await ev(`document.querySelector('[data-near="1.3"]').click()`); await sleep(900); } });
  await phase('zoom out', async () => { for (let i = 0; i < 4; i++) { await ev(`document.querySelector('[data-near="0.77"]').click()`); await sleep(900); } });
  await phase('core', async () => { await click('core'); await sleep(8000); });
  await phase('surface', async () => { await click('ground'); await sleep(7000); });
  await phase('fireside', async () => { await click('fire'); await sleep(8000); });
  await phase('surface again', async () => { await click('ground'); await sleep(7000); });
  Object.assign(out, await ev(`(()=>{const g=document.createElement('canvas').getContext('webgl2'),x=g?.getExtension('WEBGL_debug_renderer_info');const c=document.querySelector('.pw-globe canvas');return {card:x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):'?',maxTexture:g?.getParameter(g.MAX_TEXTURE_SIZE),screen:screen.width+'x'+screen.height,dpr:devicePixelRatio,window:innerWidth+'x'+innerHeight,needed:Math.round(c.clientWidth*devicePixelRatio)+'x'+Math.round(c.clientHeight*devicePixelRatio),reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,tierKept:localStorage.getItem('xb-gfx'),live:__m.live,sizes:__m.size,errors:__m.err,maps:performance.getEntriesByType('resource').filter(r=>/planets\\/.*webp/.test(r.name)).map(r=>r.name.split('/').pop()+' '+Math.round(r.startTime)+'-'+Math.round(r.responseEnd)+' ms')}})()`));
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
  writeFileSync(`shot-${label}.jpg`, Buffer.from(shot.result.data, 'base64'));
  await send('Browser.close');
} catch (e) { out.failed = String(e.stack); c.kill(); }
await sleep(1500); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch {}
console.log(JSON.stringify(out, null, 1));
process.exit(0);
