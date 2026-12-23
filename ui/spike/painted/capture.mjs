// SPECTER-SPIKE-ONLY: renders the proof page at the game camera and writes raw shots. usage: node ui/spike/painted/capture.mjs <outDir>
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const cfg = fileURLToPath(new URL('./vite.config.mjs', import.meta.url));
const vite = spawn('npx', ['vite', '--config', cfg], { stdio: 'pipe', cwd: fileURLToPath(new URL('../../..', import.meta.url)) });
fs.writeFileSync(out + '/.vite.pid', String(vite.pid));
let ready = false; vite.stdout.on('data', (d) => { if (String(d).includes('4199')) ready = true; });
for (let i = 0; i < 100 && !ready; i++) await new Promise((r) => setTimeout(r, 200));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1672, height: 941 }, deviceScaleFactor: 1 });
const errors = []; page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('http://127.0.0.1:4199/');
await page.waitForFunction('window.paintedReady === true', null, { timeout: 60000 });
const shot = async (name) => { await page.evaluate('window.painted.draw()'); await page.locator('canvas').screenshot({ path: `${out}/${name}.png` }); };
await shot('ground-only-headon');
const chars = [
  { hero: 'reeve', u: 818, v: 494 },   // on the path above the pine: stands behind it
  { hero: 'bur', u: 214, v: 668 },     // on the plaza in front of the gate base
  { hero: 'lume', u: 448, v: 806 },    // behind the lime pine
];
await page.evaluate((c) => window.painted.stage(c), chars);
await shot('chars-headon');
await page.evaluate('window.painted.setOrbit(15)');
await shot('chars-orbit15');
await page.evaluate('window.painted.setOrbit(-15)');
await shot('chars-orbit-15');
await page.evaluate('window.painted.setOrbit(0)'); await page.evaluate(() => window.painted.stage([]));
await page.evaluate('window.painted.setOrbit(15)');
await shot('orbit15-nochars');
await page.evaluate('window.painted.setOrbit(0)');
// frame time: 120 draws
const ms = await page.evaluate(() => { const t = performance.now(); for (let i = 0; i < 120; i++) window.painted.draw(); const gl = document.querySelector('canvas').getContext('webgl2'); gl.finish(); return (performance.now() - t) / 120; });
const stats = await page.evaluate('window.painted.stats()');
fs.writeFileSync(out + '/perf.json', JSON.stringify({ avgDrawMs: ms, note: 'headless Chromium on SwiftShader (software GL), CPU-bound: an upper bound, not a GPU figure', stats, errors }, null, 1));
await browser.close();
try { process.kill(vite.pid); } catch { /* vite already exited */ }
console.log(JSON.stringify({ ms, stats, errors }));
