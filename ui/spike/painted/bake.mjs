// SPECTER-SPIKE-ONLY: bakes the full painted-map assets from arena-map.png (local; no network, no paid tools).
// usage: node ui/spike/painted/bake.mjs   (needs the repo's vite and playwright + chromium)
import { chromium } from 'playwright';
import { createServer } from 'vite';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('../../..', import.meta.url));
const src = root + 'backend/specter_arena/specters/scene/arena-map.png';
const spec = JSON.parse(fs.readFileSync(here + 'objects.json', 'utf8'));
const t0 = Date.now();
const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`);

const vite = await createServer({ root, configFile: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = (p) => vite.ssrLoadModule('/ui/src/spike/painted/' + p);
const [R, S, C, I, N, G, L] = await Promise.all(['raster.ts', 'segment.ts', 'curtain.ts', 'inpaint.ts', 'paintedNav.ts', 'geometry.ts', '../../arena/mapLayout.ts'].map(load));
const { MAP_W: W, MAP_H: H } = G;

const browser = await chromium.launch();
const page = await browser.newPage();
const decoded = await page.evaluate(async (png) => {
  const im = new Image(); im.src = png; await im.decode();
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, im.width, im.height).data;
  let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000));
  return { w: im.width, h: im.height, b64: btoa(s) };
}, 'data:image/png;base64,' + fs.readFileSync(src).toString('base64'));
if (decoded.w !== W || decoded.h !== H) throw new Error('painting size differs from ARENA_INTRINSIC');
const rgba = new Uint8ClampedArray(Buffer.from(decoded.b64, 'base64'));
log('decoded');

// 1. masks
const path = S.pathMask(rgba, W, H);
const pathNear = R.dilate(path, W, H, 2);
const objMasks = spec.objects.map((o) => ({ ...o, mask: R.rasterPolygon(o.poly, W, H) }));
const objAll = new Uint8Array(W * H);
for (const o of objMasks) for (let i = 0; i < o.mask.length; i++) if (o.mask[i]) objAll[i] = 1;
const treeRaw = S.treeMask(rgba, W, H, path);
const tree = new Uint8Array(W * H);
for (let i = 0; i < tree.length; i++) tree[i] = treeRaw[i] && !objAll[i] && !pathNear[i] ? 1 : 0;
log(`masks: tree px ${tree.reduce((a, b) => a + b, 0)}, object px ${objAll.reduce((a, b) => a + b, 0)}`);

// 2. quads (curtains)
const STEP = 4;
const treeOpt = { step: STEP, gap: 8, minLen: 6, cardWidth: 200, reach: 6 };
const objOpt = { step: STEP, gap: 3, minLen: 3, cardWidth: 400, reach: 3 };
const quads = []; const groups = []; let nextCard = 0;
const add = (id, kind, mask, opt, footDepth) => {
  const r = C.quadsFromMask(mask, W, H, opt, nextCard);
  nextCard += r.cards;
  groups.push({ id, kind, cards: r.cards, quads: r.quads.length, footDepth });
  for (const q of r.quads) quads.push({ ...q, kind, footDepth });
};
add('pines', 'tree', tree, treeOpt, 10);
const footByKind = { rock: 18, arch: 18, gate: 22, ruin: 18, brazier: 12, lamp: 8, crystal: 22, bridge: 0 };
for (const o of objMasks) add(o.id, o.kind, o.mask, objOpt, footByKind[o.kind] ?? 14);
const treeCards = groups[0].cards;
log(`quads ${quads.length}, cards ${nextCard} (pine cards ${treeCards}, object cards ${nextCard - treeCards})`);

// 3. footprints (bitmap + blocker discs near walkable ground)
const CELL = 4, cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
const foot = new Uint8Array(cols * rows);
const rects = [];
for (const q of quads) {
  if (q.footDepth === 0) continue;
  const y0 = Math.max(q.y0, q.vc - q.footDepth);
  rects.push({ x0: q.x, x1: q.x + STEP, y0, y1: q.vc, kind: q.kind });
  for (let y = y0; y < q.vc; y += CELL) for (let x = q.x; x < q.x + STEP; x += CELL) foot[Math.floor(y / CELL) * cols + Math.floor(x / CELL)] = 1;
}

// 4. nav data
const L1 = L.ARENA_LAYOUT;
const toPx = (p) => [p.x * W, p.y * H];
const centerlines = L1.paths.map((p) => {
  const snapped = S.snapCenterline(p.points.map(toPx), path, W, H);
  // each lane runs from the allied plaza centre to the far plaza centre, so the walkable surfaces are one connected network
  return { id: p.id, points: [[272, 692], ...S.simplify(snapped, 2.5), [1405, 185]] };
});
const discs = (list, r, prefix) => list.map((c) => ({ id: `${prefix}-${c.id}`, u: Math.round(c.x * W), v: Math.round(c.y * H), r }));
const plazas = [{ id: 'plaza-ally', u: 272, v: 692, r: 82 }, { id: 'plaza-foe', u: 1405, v: 185, r: 64 }];
const clearings = discs(L1.clearings, 62, 'clearing');
const nearest = (u, v) => { let best = null, bd = Infinity; for (const line of centerlines) for (let i = 0; i < line.points.length - 1; i++) { const a = line.points[i], b = line.points[i + 1]; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; const d = Math.hypot(mx - u, my - v); if (d < bd) { bd = d; best = [b[0] - a[0], b[1] - a[1]]; } } return best; };
const decks = objMasks.filter((o) => o.kind === 'bridge').map((o) => {
  const xs = o.poly.map((p) => p[0]), ys = o.poly.map((p) => p[1]);
  const u = (Math.min(...xs) + Math.max(...xs)) / 2, v = (Math.min(...ys) + Math.max(...ys)) / 2;
  const [tu, tv] = nearest(u, v);
  return { id: o.id, u: Math.round(u), v: Math.round(v), tu, tv, length: 120, halfWidth: 38 };
});
const near = (u, v) => centerlines.some((l) => l.points.some((p) => Math.hypot(p[0] - u, p[1] - v) < 110)) || [...plazas, ...clearings].some((d) => Math.hypot(d.u - u, d.v - v) < d.r + 60);
const blockers = [];
for (const r of rects) { const u = (r.x0 + r.x1) / 2; if (Math.floor(r.x0 / STEP) % 3 !== 0) continue; const v = (r.y0 + r.y1) / 2; if (near(u, v)) blockers.push({ id: `b${blockers.length}`, u: Math.round(u), v: Math.round(v), r: 8 }); }
for (const [id, u, v] of [['altar-w', 580, 418], ['altar-e', 1170, 452]]) blockers.push({ id, u, v, r: 26 });
const navData = {
  centerlines, plazas, clearings, decks, blockers,
  entries: { ally: [272, 692], foe: [1405, 185], grove: [Math.round(L1.clearings[2].x * W), Math.round(L1.clearings[2].y * H)] },
  foot: { cell: CELL, cols, rows, bits: N.packBits(foot) },
};
log(`nav: ${blockers.length} blockers, ${decks.length} decks`);

// 5. ground = painting with the cut-out areas inpainted; cut-outs = painting where masked
const hole = new Uint8Array(W * H);
for (let i = 0; i < hole.length; i++) hole[i] = tree[i] || objAll[i] ? 1 : 0;
const card = R.dilate(hole, W, H, 1);
const holeBig = R.dilate(hole, W, H, 3);
const ground = new Uint8ClampedArray(rgba);
// pass 1: under pines, copy dark forest floor (never the bright lawn); pass 2: under rocks and architecture, any nearby ground
const dark = new Uint8Array(W * H);
for (let i = 0; i < dark.length; i++) { const r = rgba[i * 4], g = rgba[i * 4 + 1]; dark[i] = !holeBig[i] && !pathNear[i] && g < 85 && r < g * 0.62 ? 1 : 0; }
const treeHole = new Uint8Array(W * H);
for (let i = 0; i < treeHole.length; i++) treeHole[i] = tree[i] ? 1 : 0;
let filled = I.inpaint(ground, W, H, treeHole, dark);
const objHole = new Uint8Array(W * H);
for (let i = 0; i < objHole.length; i++) objHole[i] = objAll[i] && !tree[i] ? 1 : 0;
const holeAll = R.dilate(hole, W, H, 3);
const source = new Uint8Array(W * H);
for (let i = 0; i < source.length; i++) source[i] = !holeAll[i] && !pathNear[i] ? 1 : 0;
filled += I.inpaint(ground, W, H, objHole, source);
log(`inpainted ${filled} px`);
const island = R.rasterPolygon(spec.island, W, H);
const islandFeather = R.dilate(island, W, H, 0);
const groundRgba = new Uint8ClampedArray(ground);
for (let i = 0; i < island.length; i++) groundRgba[i * 4 + 3] = islandFeather[i] ? 255 : 0;
const cut = new Uint8ClampedArray(rgba.length);
for (let i = 0; i < card.length; i++) if (card[i]) { cut[i * 4] = rgba[i * 4]; cut[i * 4 + 1] = rgba[i * 4 + 1]; cut[i * 4 + 2] = rgba[i * 4 + 2]; cut[i * 4 + 3] = 255; }
const fallsRgba = new Uint8ClampedArray(rgba.length);
const fallBoxes = spec.waterfalls;
for (const box of fallBoxes) { const m = S.waterfallMask(rgba, W, H, box); for (let i = 0; i < m.length; i++) if (m[i]) { fallsRgba.set(rgba.subarray(i * 4, i * 4 + 3), i * 4); fallsRgba[i * 4 + 3] = 255; } }
log('layers built');

// 6. encode
const enc = async (data, q, name, extra) => {
  const b64 = Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('base64');
  const url = await page.evaluate(async ({ b64, w, h, q, extra }) => {
    const bin = atob(b64); const u8 = new Uint8ClampedArray(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(u8, w, h), 0, 0);
    if (!extra) return c.toDataURL('image/webp', q);
    // backdrop: the painting stretched, blurred and darkened for the margin, the painting itself in the middle
    const M = 260; const o = document.createElement('canvas'); o.width = w + 2 * M; o.height = h + 2 * M; const g = o.getContext('2d');
    g.filter = 'blur(70px)'; g.drawImage(c, -M * 0.5, -M * 0.5, o.width + M, o.height + M); g.filter = 'none';
    g.fillStyle = 'rgba(21,10,38,0.6)'; g.fillRect(0, 0, o.width, o.height);
    g.drawImage(c, M, M);
    return o.toDataURL('image/webp', q);
  }, { b64, w: W, h: H, q, extra: !!extra });
  const buf = Buffer.from(url.split(',')[1], 'base64');
  fs.writeFileSync(here + 'assets/' + name, buf);
  return buf.length;
};
fs.mkdirSync(here + 'assets', { recursive: true });
const sizes = {
  'ground.webp': await enc(groundRgba, 0.95, 'ground.webp'),
  'cutouts.webp': await enc(cut, 0.95, 'cutouts.webp'),
  'falls.webp': await enc(fallsRgba, 0.9, 'falls.webp'),
  'backdrop.webp': await enc(rgba, 0.9, 'backdrop.webp', true),
};
fs.writeFileSync(here + 'assets/curtains.json', JSON.stringify({ width: W, height: H, step: STEP, elevationDeg: G.ELEVATION_DEG, groups, quads: C.packQuads(quads), kinds: quads.map((q) => q.kind) }));
fs.writeFileSync(here + 'assets/nav.json', JSON.stringify(navData));
fs.writeFileSync(here + 'assets/layers.json', JSON.stringify({ margin: 260, backdropDrop: 120, falls: fallBoxes, island: spec.island }));
sizes['curtains.json'] = fs.statSync(here + 'assets/curtains.json').size;
sizes['nav.json'] = fs.statSync(here + 'assets/nav.json').size;
const report = { sizes, quads: quads.length, cards: nextCard, pineCards: treeCards, groups: groups.map((g) => [g.id, g.cards, g.quads]), blockers: blockers.length, inpaintedPx: filled, seconds: (Date.now() - t0) / 1000 };
fs.writeFileSync(here + 'assets/bake-report.json', JSON.stringify(report, null, 1));
// diagnostic masks for review (never shipped; scratch dir via env)
if (process.env.PAINTED_DEBUG) {
  const dbg = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < W * H; i++) { const t = tree[i], o = objAll[i], p = path[i]; dbg[i * 4] = o ? 255 : p ? 255 : 0; dbg[i * 4 + 1] = t ? 255 : 0; dbg[i * 4 + 2] = o ? 80 : p ? 200 : 0; dbg[i * 4 + 3] = 255; if (!t && !o && !p) { dbg[i * 4] = rgba[i * 4] >> 2; dbg[i * 4 + 1] = rgba[i * 4 + 1] >> 2; dbg[i * 4 + 2] = rgba[i * 4 + 2] >> 2; } }
  const b64 = Buffer.from(dbg.buffer).toString('base64');
  const url = await page.evaluate(async ({ b64, w, h }) => { const bin = atob(b64); const u8 = new Uint8ClampedArray(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(u8, w, h), 0, 0); return c.toDataURL('image/png'); }, { b64, w: W, h: H });
  fs.writeFileSync(process.env.PAINTED_DEBUG + '/masks.png', Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
await vite.close();
console.log(JSON.stringify(report));
