// SPECTER-SPIKE-ONLY: full painted-map capture and frame-time run. Local only; never part of the release build.
// usage: PAINTED_PORT=4261 node ui/spike/painted/capture-full.mjs <outDir> [perf|shots|all]
// Evidence and perf are taken in headless Google Chrome (ANGLE Metal, hardware GL) and in SwiftShader for comparison.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = process.argv[2];
const mode = process.argv[3] ?? 'all';
const port = Number(process.env.PAINTED_PORT ?? 4261);
fs.mkdirSync(out, { recursive: true });
const cfg = fileURLToPath(new URL('./vite.config.mjs', import.meta.url));
const root = fileURLToPath(new URL('../../..', import.meta.url));
const vite = spawn('npx', ['vite', '--config', cfg], { stdio: 'pipe', cwd: root, env: { ...process.env, PAINTED_PORT: String(port) } });
let ready = false;
vite.stdout.on('data', (d) => { if (String(d).includes(String(port))) ready = true; });
for (let i = 0; i < 150 && !ready; i++) await new Promise((r) => setTimeout(r, 200));
const stop = () => { try { process.kill(vite.pid); } catch { /* already gone */ } };
process.on('exit', stop);

const GL = {
  metal: { channel: 'chrome', args: ['--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'], label: 'ANGLE Metal (hardware GL)' },
  swiftshader: { channel: undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], label: 'SwiftShader (software GL)' },
};

async function open(kind, query = '', viewport = { width: 1672, height: 941 }) {
  const g = GL[kind];
  const browser = await chromium.launch({ channel: g.channel, args: g.args });
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/${query}`);
  await page.waitForFunction('window.paintedReady === true', null, { timeout: 90000 });
  const renderer = await page.evaluate(() => { const gl = window.painted.gl(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); });
  return { browser, page, renderer, errors };
}

const HEROES = ['reeve', 'bur', 'lume', 'vell', 'stitch', 'rattle', 'ember', 'shard', 'poly', 'tide'];

async function perf(kind) {
  const results = {};
  for (const dpr of [1, 2]) {
    const { browser, page, renderer, errors } = await open(kind, `?dpr=${dpr}`);
    const res = { label: GL[kind].label, renderer, viewport: '1672x941 CSS px', pixelRatio: dpr, canvasPx: `${1672 * dpr}x${941 * dpr}`, errors };
    const timeFrames = (n) => page.evaluate(async (n) => {
      const gl = window.painted.gl();
      const samples = []; const px = new Uint8Array(4); // readPixels forces the GPU to finish the frame (gl.finish alone returns early in Chrome)
      for (let i = 0; i < n; i++) { const t = performance.now(); window.painted.advance(i * 16.7); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); samples.push(performance.now() - t); }
      samples.sort((a, b) => a - b);
      const avg = samples.reduce((a, b) => a + b, 0) / n;
      return { frames: n, avgMs: avg, medianMs: samples[Math.floor(n / 2)], p95Ms: samples[Math.floor(n * 0.95)], maxMs: samples[n - 1] };
    }, n);
    const rafFps = () => page.evaluate(() => new Promise((resolve) => {
      let n = 0; const t0 = performance.now();
      const tick = () => { window.painted.advance(performance.now()); n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else resolve({ frames: n, fps: (n * 1000) / (performance.now() - t0) }); };
      requestAnimationFrame(tick);
    }));
    await timeFrames(20); // warm up
    res.noActors = await timeFrames(300);
    res.noActorsRaf = await rafFps();
    res.stats = await page.evaluate('window.painted.stats()');
    await page.evaluate(([h]) => window.painted.startWalk(h, 10), [HEROES]);
    await timeFrames(20);
    res.tenActors = await timeFrames(300);
    res.tenActorsRaf = await rafFps();
    res.statsWithActors = await page.evaluate('window.painted.stats()');
    results[`dpr${dpr}`] = res;
    await browser.close();
  }
  return results;
}

async function shots(kind) {
  const raw = `${out}/raw`;
  fs.mkdirSync(raw, { recursive: true });
  const { browser, page, renderer, errors } = await open(kind);
  const shot = async (name) => { await page.evaluate('window.painted.draw()'); await page.locator('canvas').screenshot({ path: `${raw}/${name}.png` }); };
  await page.evaluate('window.painted.stage([])');
  await shot('full-headon-ground');
  // first frame of a hero whose art has not loaded yet (stage without waiting): must not show a black stand-in
  await page.evaluate(() => window.painted.stage([{ hero: 'vell', u: 430, v: 205 }, { hero: 'reeve', u: 830, v: 430 }], false));
  await shot('firstframe-vell');
  await page.evaluate('window.painted.stage([])');
  // orbit: clamp check and shots
  const clamp = await page.evaluate(() => [window.painted.setOrbit(25), window.painted.setOrbit(-25), window.painted.setOrbit(10), window.painted.setOrbit(-10), window.painted.setOrbit(0)]);
  await page.evaluate('window.painted.setOrbit(10)'); await shot('orbit-plus10-ground');
  await page.evaluate('window.painted.setOrbit(-10)'); await shot('orbit-minus10-ground');
  await page.evaluate('window.painted.setOrbit(25)'); await shot('orbit-requested25-clamped');
  await page.evaluate('window.painted.setOrbit(0)');
  // scripted walk behind trees and arches: each walker follows a polyline; frames at fixed steps
  const spec = JSON.parse(fs.readFileSync(new URL('./walk.json', import.meta.url), 'utf8'));
  await page.evaluate((w) => window.painted.stage(w.walkers.map((x) => ({ hero: x.hero, u: x.path[0][0], v: x.path[0][1] }))), spec);
  const frames = spec.frames;
  for (let f = 0; f <= frames; f++) {
    const k = f / frames;
    await page.evaluate(([w, k]) => w.walkers.forEach((x, i) => {
      const lens = []; let total = 0;
      for (let j = 1; j < x.path.length; j++) { const l = Math.hypot(x.path[j][0] - x.path[j - 1][0], x.path[j][1] - x.path[j - 1][1]); lens.push(l); total += l; }
      let d = k * total; let j = 0; while (j < lens.length - 1 && d > lens[j]) { d -= lens[j]; j++; }
      const a = x.path[j], b = x.path[j + 1]; const t = Math.min(1, d / lens[j]);
      window.painted.moveStaged(i, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
    }), [spec, k]);
    await shot(`walk-${String(f).padStart(2, '0')}`);
  }
  await page.evaluate('window.painted.stage([])');
  // orbit with characters
  await page.evaluate((w) => window.painted.stage(w.walkers.map((x) => ({ hero: x.hero, u: x.path[Math.floor(x.path.length / 2)][0], v: x.path[Math.floor(x.path.length / 2)][1] }))), spec);
  await page.evaluate('window.painted.setOrbit(10)'); await shot('orbit-plus10-chars');
  await page.evaluate('window.painted.setOrbit(-10)'); await shot('orbit-minus10-chars');
  await page.evaluate('window.painted.setOrbit(0)'); await shot('full-headon-chars');
  fs.writeFileSync(`${out}/capture-${kind}.json`, JSON.stringify({ renderer, clamp, errors }, null, 1));
  await browser.close();
}

async function motion() {
  // reduced motion: the waterfall and fog layers must not change between two animation times
  const { browser, page } = await open('swiftshader', '?motion=off');
  const grab = async (ms) => { await page.evaluate((ms) => window.painted.advance(ms), ms); return page.locator('canvas').screenshot(); };
  const a = await grab(0); const b = await grab(9000);
  const reduced = { reducedMotionFlag: await page.evaluate('window.painted.reducedMotion'), framesIdentical: Buffer.compare(a, b) === 0 };
  await browser.close();
  const live = await open('swiftshader', '');
  const grab2 = async (ms) => { await live.page.evaluate((ms) => window.painted.advance(ms), ms); return live.page.locator('canvas').screenshot(); };
  const c = await grab2(0); const d = await grab2(9000);
  const result = { reduced, animated: { reducedMotionFlag: await live.page.evaluate('window.painted.reducedMotion'), framesIdentical: Buffer.compare(c, d) === 0 } };
  await live.browser.close();
  return result;
}

try {
  if (mode === 'perf' || mode === 'all') {
    const r = { metal: await perf('metal'), swiftshader: await perf('swiftshader') };
    fs.writeFileSync(`${out}/perf-full.json`, JSON.stringify(r, null, 1));
    console.log(JSON.stringify(r, null, 1));
  }
  if (mode === 'shots' || mode === 'all') {
    await shots('metal');
    fs.writeFileSync(`${out}/motion-check.json`, JSON.stringify(await motion(), null, 1));
  }
} finally { stop(); }
