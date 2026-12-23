// SPECTER-SPIKE-ONLY: 2.5D painted-map proof. The painting is the ground; upright cut-outs stand on it; sprites walk between them.
import { DoubleSide, Mesh, MeshBasicMaterial, NearestFilter, OrthographicCamera, PlaneGeometry, Scene, SRGBColorSpace, TextureLoader, WebGLRenderer, Color } from 'three';
import type { Texture } from 'three';
import manifest from './assets/manifest.json';
import { ARENA_INTRINSIC } from '../../src/arena/mapLayout.ts';

const EL = (manifest.elevationDeg * Math.PI) / 180;
const SIN = Math.sin(EL);
const COS = Math.cos(EL);
const W = manifest.width;
const H = manifest.height;
if (W !== ARENA_INTRINSIC.width || H !== ARENA_INTRINSIC.height) throw new Error('painting size differs from ARENA_INTRINSIC');

/** Image pixel (u, v) to the 3D ground: x = u, z = v / sin(elevation), so the camera's projection of the plane reproduces the image. */
export const groundOf = (u: number, v: number) => ({ x: u, z: v / SIN });
/** The 2D/blockout nav world (worldConfig.ts: x = (u/W - 0.5) * 100, z = (v/H - 0.5) * depth) maps to image pixels by this. */
export const navToPixel = (nx: number, nz: number) => ({ u: (nx / 100 + 0.5) * W, v: (nz / ((100 * H) / W) + 0.5) * H });

const loader = new TextureLoader();
const load = (url: string, filter?: boolean): Promise<Texture> =>
  new Promise((resolve, reject) =>
    loader.load(url, (t) => { t.colorSpace = SRGBColorSpace; t.anisotropy = 8; if (filter) { t.magFilter = NearestFilter; } resolve(t); }, undefined, reject));

const renderer = new WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.setClearColor(new Color(0x150a26));
document.body.appendChild(renderer.domElement);
const scene = new Scene();
const camera = new OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 6000);
const target = groundOf(W / 2, H / 2);
const DIST = 3000;
let orbit = 0;
const billboards: Mesh[] = [];

function placeCamera() {
  const a = (orbit * Math.PI) / 180;
  camera.position.set(target.x + Math.sin(a) * COS * DIST, SIN * DIST, target.z + Math.cos(a) * COS * DIST);
  camera.lookAt(target.x, 0, target.z);
  for (const b of billboards) b.rotation.y = a;
  camera.updateMatrixWorld();
}

const mat = (map: Texture, cut: boolean) =>
  new MeshBasicMaterial({ map, toneMapped: false, side: DoubleSide, transparent: false, alphaTest: cut ? 0.5 : 0, alphaToCoverage: cut });

/** A vertical card whose bottom edge stands at ground point (u, v); `pxH` image pixels tall on screen means pxH / cos(el) tall in the world. */
function card(map: Texture, u: number, v: number, pxW: number, pxH: number, billboard: boolean): Mesh {
  const g = groundOf(u, v);
  const geometry = new PlaneGeometry(pxW, pxH / COS);
  geometry.translate(0, pxH / COS / 2, 0);
  const mesh = new Mesh(geometry, mat(map, true));
  mesh.position.set(g.x, 0.02, g.z);
  if (billboard) billboards.push(mesh);
  return mesh;
}

const sprites = new Mesh();
scene.add(sprites);

async function init() {
  const ground = new Mesh(new PlaneGeometry(W, H / SIN), mat(await load('./assets/ground.webp'), false));
  ground.rotation.x = -Math.PI / 2;
  const c = groundOf(W / 2, H / 2);
  ground.position.set(c.x, 0, c.z);
  scene.add(ground);
  for (const o of manifest.cutouts) {
    const tex = await load(`./assets/cut-${o.id}.webp`);
    // The cut-out's own rows sit above the contact line; the card's centre x is the bbox centre, so u = x + w/2.
    const mesh = card(tex, o.x + o.w / 2, o.contactY, o.w, o.h, o.billboard);
    mesh.name = o.id;
    scene.add(mesh);
  }
  placeCamera();
  draw();
}

const SPRITE_URLS: Record<string, string> = {
  reeve: new URL('../../../backend/specter_arena/specters/scene/hero-reeve-sprite.png', import.meta.url).href,
  bur: new URL('../../../backend/specter_arena/specters/scene/hero-bur-sprite.png', import.meta.url).href,
  lume: new URL('../../../backend/specter_arena/specters/scene/hero-lume-sprite.png', import.meta.url).href,
};
const placed: Mesh[] = [];
async function addSprite(name: string, u: number, v: number, px = 80) {
  const m = card(await load(SPRITE_URLS[name]!), u, v, px, px, true);
  m.name = `sprite:${name}`;
  scene.add(m);
  placed.push(m);
}
function clearSprites() { for (const m of placed) { scene.remove(m); const i = billboards.indexOf(m); if (i >= 0) billboards.splice(i, 1); } placed.length = 0; }

function draw() { placeCamera(); renderer.render(scene, camera); }

declare global { interface Window { painted: unknown; paintedReady: boolean } }
window.painted = {
  setOrbit(deg: number) { orbit = deg; draw(); },
  async setSprites(list: { name: string; u: number; v: number; px?: number }[]) { clearSprites(); for (const s of list) await addSprite(s.name, s.u, s.v, s.px); draw(); },
  draw,
  stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures }),
  navToPixel,
};
void sprites;
init().then(() => { window.paintedReady = true; });
