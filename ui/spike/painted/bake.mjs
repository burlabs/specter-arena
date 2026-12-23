// SPECTER-SPIKE-ONLY: bakes the painted-map proof assets from arena-map.png (local, no network).
// usage: node ui/spike/painted/bake.mjs   (needs the repo's playwright + chromium)
import { chromium } from 'playwright';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
const src = fileURLToPath(new URL('../../../backend/specter_arena/specters/scene/arena-map.png', import.meta.url));
const spec = JSON.parse(fs.readFileSync(here + 'objects.json', 'utf8'));
const browser = await chromium.launch();
const page = await browser.newPage();
const result = await page.evaluate(async ({ png, spec }) => {
  const im = new Image(); im.src = png; await im.decode();
  const W = im.width, H = im.height;
  const base = document.createElement('canvas'); base.width = W; base.height = H;
  const bg = base.getContext('2d', { willReadFrequently: true }); bg.drawImage(im, 0, 0);
  const orig = bg.getImageData(0, 0, W, H);
  const ground = new ImageData(new Uint8ClampedArray(orig.data), W, H);
  const hole = new Uint8Array(W * H);
  const out = {}; const manifest = [];
  const enc = (c, q) => c.toDataURL('image/webp', q);
  for (const o of spec.objects) {
    const xs = o.poly.map((p) => p[0]), ys = o.poly.map((p) => p[1]);
    const x0 = Math.floor(Math.min(...xs)) - 3, x1 = Math.ceil(Math.max(...xs)) + 3, y0 = Math.floor(Math.min(...ys)) - 3, y1 = Math.ceil(Math.max(...ys));
    const w = x1 - x0, h = y1 - y0;
    const m = document.createElement('canvas'); m.width = w; m.height = h; const mg = m.getContext('2d', { willReadFrequently: true });
    // Card alpha = the polygon grown by 2px (stroke), so every pixel the polygon touches, antialiased edge included, is covered by the card.
    // The ground is inpainted only under the polygon itself; the 2px ring keeps the original ground, so the card and ground agree there.
    const trace = (g) => { g.beginPath(); o.poly.forEach(([x, y], i) => (i ? g.lineTo(x - x0, y - y0) : g.moveTo(x - x0, y - y0))); g.closePath(); };
    mg.fillStyle = '#fff'; mg.strokeStyle = '#fff'; mg.lineWidth = 4; mg.lineJoin = 'round'; trace(mg); mg.fill(); mg.stroke();
    const md = mg.getImageData(0, 0, w, h).data;
    const hc2 = document.createElement('canvas'); hc2.width = w; hc2.height = h; const hg2 = hc2.getContext('2d', { willReadFrequently: true });
    hg2.fillStyle = '#fff'; trace(hg2); hg2.fill(); const hd = hg2.getImageData(0, 0, w, h).data;
    const c = document.createElement('canvas'); c.width = w; c.height = h; const cg = c.getContext('2d');
    const img = cg.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const gx = x + x0, gy = y + y0, i = (y * w + x) * 4;
      if (gx < 0 || gy < 0 || gx >= W || gy >= H) continue;
      const gi = (gy * W + gx) * 4, a = md[i + 3];
      img.data[i] = orig.data[gi]; img.data[i + 1] = orig.data[gi + 1]; img.data[i + 2] = orig.data[gi + 2]; img.data[i + 3] = a;
      if (hd[i + 3] > 8) hole[gy * W + gx] = 1;
    }
    cg.putImageData(img, 0, 0);
    out[o.id] = enc(c, 0.95);
    manifest.push({ id: o.id, x: x0, y: y0, w, h, contactX: (x0 + x1) / 2, contactY: y1, billboard: o.billboard });
  }
  // inpaint: dilate hole 1px, then onion-peel fill from the surrounding painting, then light smoothing.
  let known = new Uint8Array(W * H);
  const dil = new Uint8Array(hole);
  for (let r = 0; r < 1; r++) { const cur = new Uint8Array(dil); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (!cur[y * W + x] && (cur[y * W + x - 1] || cur[y * W + x + 1] || cur[(y - 1) * W + x] || cur[(y + 1) * W + x])) dil[y * W + x] = 1; }
  for (let i = 0; i < W * H; i++) known[i] = dil[i] ? 0 : 1;
  const d = ground.data; let remaining = dil.reduce((a, b) => a + b, 0);
  while (remaining > 0) {
    const fills = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = y * W + x; if (known[p]) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (known[q]) { r += d[q * 4]; g += d[q * 4 + 1]; b += d[q * 4 + 2]; n++; } }
      if (n) fills.push([p, r / n, g / n, b / n]);
    }
    if (!fills.length) break;
    for (const [p, r, g, b] of fills) { d[p * 4] = r; d[p * 4 + 1] = g; d[p * 4 + 2] = b; known[p] = 1; remaining--; }
  }
  for (let pass = 0; pass < 6; pass++) {
    const copy = new Uint8ClampedArray(d);
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const p = y * W + x; if (!dil[p]) continue; for (let ch = 0; ch < 3; ch++) { let s = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) s += copy[((y + dy) * W + x + dx) * 4 + ch]; d[p * 4 + ch] = s / 25; } }
  }
  const gc = document.createElement('canvas'); gc.width = W; gc.height = H; gc.getContext('2d').putImageData(ground, 0, 0);
  out.ground = enc(gc, 0.95);
  const hc = document.createElement('canvas'); hc.width = W; hc.height = H; hc.getContext('2d').putImageData(ground, 0, 0);
  out.groundPng = hc.toDataURL('image/png');
  return { out, manifest, W, H };
}, { png: 'data:image/png;base64,' + fs.readFileSync(src).toString('base64'), spec });
fs.mkdirSync(here + 'assets', { recursive: true });
for (const [k, v] of Object.entries(result.out)) {
  const name = k === 'ground' ? 'ground.webp' : k === 'groundPng' ? 'ground-inpainted-lossless.png' : `cut-${k}.webp`;
  if (k === 'groundPng') continue; // lossless copy is only for diagnostics; not shipped
  fs.writeFileSync(here + 'assets/' + name, Buffer.from(v.split(',')[1], 'base64'));
}
fs.writeFileSync(here + 'assets/manifest.json', JSON.stringify({ width: result.W, height: result.H, elevationDeg: spec.camera.elevationDeg, cutouts: result.manifest }, null, 1));
await browser.close();
console.log('baked', result.manifest.length, 'cutouts');
