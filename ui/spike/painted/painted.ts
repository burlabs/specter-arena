// SPECTER-SPIKE-ONLY: full painted-map Arena (FP-45). The painting is the ground; cut-out curtains stand on it; a far backdrop sits under
// it; the existing hybrid actors (sprites) walk between them. Fixed game camera, orbit clamped to +-10 degrees.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, Group, LinearFilter, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry,
  RedFormat, RepeatWrapping, Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, WebGLRenderer,
} from 'three';
import type { Texture } from 'three';
import { backdropShift, fogNoise, motionTime, wantsReducedMotion } from '../../src/spike/painted/backdrop.ts';
import { asPainted } from '../../src/spike/painted/actorBridge.ts';
import { placeActor } from '../../src/spike/painted/actorAdapter.ts';
import { buildCurtainGeometry, unpackQuads } from '../../src/spike/painted/curtain.ts';
import { COS_EL, ELEVATION_DEG, MAP_H, MAP_W, SIN_EL, clampOrbit, groundOf, navToPixel, pixelToNav } from '../../src/spike/painted/geometry.ts';
import { buildNavConfig, isFootprint, unpackBits } from '../../src/spike/painted/paintedNav.ts';
import type { NavData } from '../../src/spike/painted/paintedNav.ts';
import { createNavigator } from '../../src/spike/blockout/nav/navigator.ts';
import { createActorLayer } from '../../src/spike/blockout/actors/actorLayer.ts';
import { createArtStore } from '../../src/spike/blockout/actors/artStore.ts';
import { createActor } from '../../src/spike/blockout/actors/actor.ts';
import type { Actor } from '../../src/spike/blockout/actors/actor.ts';
import { specterSpec } from '../../src/spike/blockout/actors/actorSpec.ts';
import { heroSpriteKey } from '../../src/specters/heroes.ts';
import { botIds, frameOf, taskSpecs } from '../../src/spike/blockout/nav/navTestKit.ts';
import { withHeroes } from '../../src/spike/blockout/nav/devNav.ts';
import { sampleFrame } from '../../test-support/arena-frame.ts';
import type { HeroId } from '../../src/contracts/types.ts';

const search = new URLSearchParams(location.search);
const reducedMotion = wantsReducedMotion(location.search, typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
const dpr = Number(search.get('dpr') ?? 1);
const base = './assets/';
const json = async <T>(name: string): Promise<T> => (await fetch(base + name)).json() as Promise<T>;
const loader = new TextureLoader();
const load = (url: string, wrap = false): Promise<Texture> =>
  new Promise((resolve, reject) =>
    loader.load(url, (t) => {
      t.colorSpace = SRGBColorSpace;
      t.minFilter = LinearFilter;
      t.generateMipmaps = false;
      if (wrap) t.wrapS = t.wrapT = RepeatWrapping;
      resolve(t);
    }, undefined, reject));

const renderer = new WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(dpr);
renderer.setSize(MAP_W, MAP_H);
renderer.setClearColor(new Color(0x150a26));
document.body.appendChild(renderer.domElement);
const scene = new Scene();
const camera = new OrthographicCamera(-MAP_W / 2, MAP_W / 2, MAP_H / 2, -MAP_H / 2, 1, 6000);
const target = groundOf(MAP_W / 2, MAP_H / 2);
const DIST = 3000;
let orbit = 0;
let clock = 0;

function placeCamera() {
  const a = (orbit * Math.PI) / 180;
  camera.position.set(target.x + Math.sin(a) * COS_EL * DIST, SIN_EL * DIST, target.z + Math.cos(a) * COS_EL * DIST);
  camera.lookAt(target.x, 0, target.z);
  camera.updateMatrixWorld();
}

const flat = (map: Texture, alphaTest: number) => new MeshBasicMaterial({ map, toneMapped: false, side: DoubleSide, alphaTest });
const horizontal = (width: number, depthPx: number, material: MeshBasicMaterial | ShaderMaterial, cx: number, cz: number, y: number): Mesh => {
  const m = new Mesh(new PlaneGeometry(width, depthPx / SIN_EL), material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(cx, y, cz);
  return m;
};

const FOG_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const FOG_FRAG = `uniform sampler2D noise; uniform sampler2D mask; uniform float t; uniform vec3 tint; varying vec2 vUv;
void main(){ float n = texture2D(noise, vUv * vec2(3.0, 1.6) + vec2(t * 0.006, t * 0.002)).r; float n2 = texture2D(noise, vUv * vec2(5.0, 2.6) - vec2(t * 0.004, 0.0)).r;
 float m = texture2D(mask, vUv).r; gl_FragColor = vec4(tint, clamp((n * 0.6 + n2 * 0.4 - 0.32) * 1.6, 0.0, 1.0) * m * 0.42); }`;
const FALL_FRAG = `uniform sampler2D falls; uniform sampler2D noise; uniform float t; varying vec2 vUv;
void main(){ vec4 f = texture2D(falls, vUv); float s = texture2D(noise, vec2(vUv.x * 40.0, vUv.y * 6.0 - t * 0.55)).r; float streak = smoothstep(0.55, 0.95, s);
 gl_FragColor = vec4(vec3(0.55, 0.9, 1.0) * streak, f.a * streak * 0.5); }`;

const noiseTexture = (size: number, seed: number): DataTexture => {
  const t = new DataTexture(fogNoise(size, seed), size, size, RedFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
};

/** Image-pixel boxes [x0, y0, x1, y1] kept clear of fog: the moon and castles top left, the ruin top right. */
const FOG_FREE: [number, number, number, number][] = [[0, 0, 520, 250], [1480, 10, 1672, 200]];

type Curtains = { quads: number[][]; step: number; groups: { id: string; kind: string; cards: number; quads: number }[] };
type Layers = { margin: number; backdropDrop: number; island: [number, number][] };

const uniforms: { t: { value: number } }[] = [];
const world = new Group();
scene.add(world);
let layer: ReturnType<typeof createActorLayer> | null = null;
let navigator: ReturnType<typeof createNavigator> | null = null;
let navData: NavData | null = null;
let footBits: Uint8Array | null = null;
const staged: { actor: Actor; u: number; v: number }[] = [];
const heroUrls = import.meta.glob('../../../backend/specter_arena/specters/scene/*-sprite.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const urlOf = (key: string): string | undefined => Object.entries(heroUrls).find(([path]) => path.endsWith(`/${key}.png`))?.[1];
const art = createArtStore(async (key) => {
  const url = urlOf(key);
  if (url === undefined) throw new Error(`no art ${key}`);
  return { url, width: 512, height: 512 };
}, () => draw());

async function init() {
  const [ground, cut, falls, backdrop, curtains, nav, layers] = await Promise.all([
    load(base + 'ground.webp'), load(base + 'cutouts.webp'), load(base + 'falls.webp'), load(base + 'backdrop.webp'),
    json<Curtains>('curtains.json'), json<NavData>('nav.json'), json<Layers>('layers.json'),
  ]);
  const c = groundOf(MAP_W / 2, MAP_H / 2);
  // far layer: the extended painting under the island, shifted back so it lines up head-on and slides a little when orbiting
  const M = layers.margin;
  const shift = backdropShift(layers.backdropDrop);
  scene.add(horizontal(MAP_W + 2 * M, MAP_H + 2 * M, flat(backdrop, 0), c.x, c.z + shift.z, shift.y));
  scene.add(horizontal(MAP_W, MAP_H, flat(ground, 0.5), c.x, c.z, 0));

  // cut-out curtains: one mesh, one draw call
  const { position, uv, index } = buildCurtainGeometry(unpackQuads(curtains.quads), curtains.step);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(new BufferAttribute(index, 1));
  const cutMat = flat(cut, 0.5);
  cutMat.alphaToCoverage = true;
  const curtain = new Mesh(geometry, cutMat);
  curtain.frustumCulled = false;
  curtain.name = 'curtains';
  scene.add(curtain);

  // subtle animation: waterfalls on the cliffs and fog drifting in the margin. Both are frozen at t = 0 under reduced motion.
  const noise = noiseTexture(128, 3);
  const fallU = { falls: { value: falls }, noise: { value: noise }, t: { value: 0 } };
  const fallMat = new ShaderMaterial({ uniforms: fallU, vertexShader: FOG_VERT, fragmentShader: FALL_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const fallMesh = horizontal(MAP_W, MAP_H, fallMat, c.x, c.z, 0.4);
  fallMesh.name = 'waterfalls';
  scene.add(fallMesh);
  uniforms.push(fallU);
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = 512;
  maskCanvas.height = 288;
  const g = maskCanvas.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 512, 288);
  g.filter = 'blur(10px)';
  g.fillStyle = '#000';
  g.beginPath();
  layers.island.forEach(([x, y], i) => (i ? g.lineTo((x / MAP_W) * 512, (y / MAP_H) * 288) : g.moveTo((x / MAP_W) * 512, (y / MAP_H) * 288)));
  g.fill();
  // no fog over the moon and the castles: they are painted far layers and the fog only dims them against the painting
  for (const [x0, y0, x1, y1] of FOG_FREE) g.fillRect((x0 / MAP_W) * 512, (y0 / MAP_H) * 288, ((x1 - x0) / MAP_W) * 512, ((y1 - y0) / MAP_H) * 288);
  const fogU = { noise: { value: noiseTexture(128, 9) }, mask: { value: new TextureLoader().load(maskCanvas.toDataURL()) }, t: { value: 0 }, tint: { value: new Color(0x6f56b8) } };
  const fogMat = new ShaderMaterial({ uniforms: fogU, vertexShader: FOG_VERT, fragmentShader: FOG_FRAG, transparent: true, depthWrite: false });
  const fog = horizontal(MAP_W, MAP_H, fogMat, c.x, c.z, 3);
  fog.name = 'fog';
  scene.add(fog);
  uniforms.push(fogU);

  // nav and actors: the existing navigator and actor layer, on a NavConfig built from the baked footprints
  navData = nav;
  footBits = unpackBits(nav.foot.bits, nav.foot.cols * nav.foot.rows);
  const config = buildNavConfig(nav);
  navigator = createNavigator(config);
  layer = createActorLayer(world, navigator, art, config.clickShapes);
  placeCamera();
  draw();
}

function seatLayer(nowMs: number) {
  if (layer === null || navigator === null) return;
  layer.tick(nowMs);
  const poses = navigator.poses(nowMs);
  for (const [id, actor] of layer.actors) {
    const pose = poses.get(id);
    if (pose !== undefined) placeActor(asPainted(actor), pose, orbit, pose.layer === 'deck');
  }
}

function draw() {
  placeCamera();
  const t = motionTime(clock, reducedMotion);
  for (const u of uniforms) u.t.value = t;
  seatLayer(clock);
  for (const s of staged) placeActor(asPainted(s.actor), { ...pixelToNav(s.u, s.v), y: 0 }, orbit, false);
  // hold an actor back until its art has loaded: the stand-in is unlit in this scene and would draw as a black blob on the first frames
  for (const a of [...(layer?.actors.values() ?? []), ...staged.map((x) => x.actor)]) a.root.visible = !a.placeholder();
  renderer.render(scene, camera);
}

const HERO_IDS: HeroId[] = ['reeve', 'bur', 'lume', 'vell', 'stitch', 'rattle', 'ember', 'shard', 'poly', 'tide', 'moss'];

declare global { interface Window { painted: unknown; paintedReady: boolean } }
window.painted = {
  setOrbit(deg: number) { orbit = clampOrbit(deg); draw(); return orbit; },
  setTime(ms: number) { clock = ms; draw(); },
  draw,
  /** Seats actors at image pixels through the actor system (createActor), for the occlusion and orbit shots. */
  async stage(list: { hero: string; u: number; v: number }[], wait = true) {
    for (const s of staged) { world.remove(s.actor.root); s.actor.dispose(); }
    staged.length = 0;
    for (const [i, s] of list.entries()) {
      const frame = withHeroes(frameOf(botIds(1), []), [s.hero as HeroId])!;
      const actor = createActor(specterSpec({ ...frame.specters[0]!, bindingId: `stage-${i}` }), 0.9);
      world.add(actor.root);
      staged.push({ actor, u: s.u, v: s.v });
      if (!wait) continue;
      const state = art.state(heroSpriteKey(s.hero));
      for (let n = 0; n < 100 && state.status === 'loading'; n++) { await new Promise((r) => setTimeout(r, 30)); if (art.state(heroSpriteKey(s.hero)).status !== 'loading') break; }
      const ready = art.state(heroSpriteKey(s.hero));
      if (ready.status === 'ready') actor.setArt(ready.texture);
    }
    draw();
  },
  /** Moves a staged actor to image pixel (u, v); the scripted walk calls this once per frame. */
  moveStaged(i: number, u: number, v: number) { const s = staged[i]; if (s !== undefined) { s.u = u; s.v = v; } draw(); },
  /** Starts the real navigator with a frame of Bots and tasks; `advance(ms)` then walks them. */
  async startWalk(heroes: string[], taskCount: number) {
    const frame = withHeroes(frameOf(botIds(heroes.length), taskSpecs(taskCount)), heroes as HeroId[])!;
    clock = 0;
    layer!.sync({ ...frame, animate: true }, 0);
    for (let n = 0; n < 80; n++) { layer!.tick(0); await new Promise((r) => setTimeout(r, 40)); if ([...layer!.actors.values()].every((a) => !a.placeholder())) break; }
    draw();
  },
  /** A later frame with more Bots and tasks: the newcomers walk in from the entries along the lanes. */
  async addWalkers(heroes: string[], taskCount: number) {
    const frame = withHeroes(frameOf(botIds(heroes.length + 1), taskSpecs(taskCount)), ['reeve', ...heroes] as HeroId[])!;
    layer!.sync({ ...frame, animate: true }, 0);
    for (let n = 0; n < 80; n++) { layer!.tick(0); await new Promise((r) => setTimeout(r, 40)); if ([...layer!.actors.values()].every((a) => !a.placeholder())) break; }
    draw();
  },
  advance(ms: number) { clock = ms; draw(); },
  poses: () => (navigator === null ? [] : [...navigator.poses(clock)].map(([id, p]) => ({ id, ...navToPixel(p.x, p.z), layer: p.layer }))),
  blocked: (u: number, v: number) => (navData === null || footBits === null ? null : isFootprint(navData.foot, footBits, u, v)),
  navData: () => navData,
  stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures }),
  gl: () => renderer.getContext(),
  reducedMotion,
  elevationDeg: ELEVATION_DEG,
};
void Vector2;
init().then(() => { window.paintedReady = true; });
