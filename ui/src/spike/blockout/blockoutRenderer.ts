// SPECTER-SPIKE-ONLY: T07 renderer adapter (FP-39). The only blockout file that touches WebGL; tests stub it through `createRenderer`.
import { OrthographicCamera, Raycaster, Vector2, WebGLRenderer } from 'three';
import { describeRenderer, disposeTree } from '../spikeRenderer.ts';
import { threeCameraParams } from './blockoutCamera.ts';
import type { CameraState, Viewport } from './blockoutCamera.ts';
import { buildBlockoutScene } from './blockoutScene.ts';
import { PICK_LAYER } from './actors/actor.ts';
import { createActorLayer } from './actors/actorLayer.ts';
import { createDepthProbe } from './actors/depthProbe.ts';
import { lightenGround } from './actors/lightGround.ts';
import type { ActorAnchor } from './actors/actorLayer.ts';
import { createArtStore } from './actors/artStore.ts';
import type { ArtSource, TextureMaker } from './actors/artStore.ts';
import type { ArenaSceneFrame } from '../../arena/frame/sceneFrame.ts';
import type { Assignment } from './nav/assignment.ts';
import { createNavigator } from './nav/navigator.ts';
import type { NavConfig } from './nav/navTypes.ts';
import { PILOT_NAV } from './nav/pilotNav.ts';
import { createTreeLayer } from './props/hauntedTree.ts';
import type { TreeAsset, TreeLayer } from './props/hauntedTree.ts';
import { PILOT_TREES } from './props/treeConfig.ts';
import type { TreePlacement } from './props/treeConfig.ts';
import { surfaceHeight } from './worldConfig.ts';

export type RendererLike = Pick<WebGLRenderer, 'setSize' | 'render' | 'dispose' | 'getContext' | 'capabilities'>;
export type FrameStats = { frames: number; avgFrameMs: number | null; maxFrameMs: number | null; avgRenderMs: number | null };
const NO_STATS: FrameStats = { frames: 0, avgFrameMs: null, maxFrameMs: null, avgRenderMs: null };
export type BlockoutInfo = { webgl2: boolean | null; renderer: string | null };

export type TreeStatus = { status: 'loading' } | { status: 'placed'; instances: number; bytes: number; sha256: string } | { status: 'failed'; reason: string };

const prefersReducedMotion = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export type BlockoutOptions = {
  canvas: HTMLCanvasElement;
  createRenderer?: (canvas: HTMLCanvasElement) => RendererLike;
  onInfo: (info: BlockoutInfo) => void;
  /** The navigation data the markers walk on. Defaults to the pilot slice. */
  nav?: NavConfig;
  /** Where the approved sprites come from (the scene-assets route). Without one every actor keeps its labelled placeholder. */
  loadArt?: ArtSource;
  makeTexture?: TextureMaker;
  /** Dev only (`?depthprobe=1`): an opaque pillar in front of the first Bot. */
  depthProbe?: boolean;
  /** Dev only (`?actorground=light`): a pale ground and background, to check sprite edges on both. */
  lightGround?: boolean;
  /** Told where each actor's anchors are, so a DOM overlay can follow them. Called when actors move, settle or change. */
  onActors?: (anchors: ActorAnchor[]) => void;
  /** Where the Haunted Tree model comes from. Without one no tree is drawn (the footprint blocker is navigation data and stays). */
  loadTree?: () => Promise<TreeAsset>;
  /** Where the trees stand. Defaults to the pilot slice's. */
  trees?: readonly TreePlacement[];
  onTree?: (status: TreeStatus) => void;
  /** True when the creak must rest at frame 0. Defaults to the `prefers-reduced-motion` media query. */
  reducedMotion?: () => boolean;
  now?: () => number;
  raf?: (callback: (time: number) => void) => number;
};

export type BlockoutHandle = {
  /** Draws the Arena's entities as markers. Null removes them. The frame is only read. */
  setFrame: (frame: ArenaSceneFrame | null) => void;
  /** The slot assignment behind the markers (for the route overlay), or undefined before the first frame. */
  assignment: () => Assignment | undefined;
  /** The Bot or task under a point of the canvas (CSS px from its top left), or null. Reads only the invisible pick proxies. */
  pick: (x: number, y: number) => string | null;
  update: (state: CameraState, viewport: Viewport) => void;
  /** Renders `frames` animation frames, each with a slightly moved camera so no frame is a repeat, and resolves with the timings. */
  measure: (frames: number) => Promise<FrameStats>;
  dispose: () => void;
};

export type StartResult = { handle: BlockoutHandle } | { failure: string };

const defaultRenderer = (canvas: HTMLCanvasElement): RendererLike => new WebGLRenderer({ canvas, antialias: true });

/** Never throws: a missing WebGL context comes back as `failure` and the page around the canvas stays as it was. */
export function startBlockout(options: BlockoutOptions): StartResult {
  const now = options.now ?? (() => performance.now());
  const raf = options.raf ?? ((callback) => requestAnimationFrame(callback));
  let renderer: RendererLike;
  try {
    renderer = (options.createRenderer ?? defaultRenderer)(options.canvas);
  } catch (error) {
    return { failure: `WebGL unavailable: ${error instanceof Error ? error.message : String(error)}` };
  }
  options.onInfo(describeRenderer(renderer as WebGLRenderer));

  const { scene, world } = buildBlockoutScene();
  if (options.lightGround === true) lightenGround(scene, world);
  const probe = options.depthProbe === true ? createDepthProbe(world) : null;
  const raycaster = new Raycaster();
  raycaster.layers.set(PICK_LAYER);
  const announce = () => {
    const anchors = entities.anchors();
    probe?.follow(anchors);
    options.onActors?.(anchors);
  };
  const redraw = () => {
    if (disposed) return;
    const moving = entities.tick(now());
    if (current !== null) renderer.render(scene, camera);
    announce();
    if (moving) scheduleWalk();
  };
  /** The creak runs unless the user asked for reduced motion or the Arena's frame says not to animate (hidden tab, pause). */
  const animateTrees = () => !(options.reducedMotion ?? prefersReducedMotion)() && latest?.animate !== false;
  const stepTrees = (): boolean => treeLayer?.tick(now(), animateTrees()) ?? false;
  const entities = createActorLayer(world, createNavigator(options.nav ?? PILOT_NAV), createArtStore(options.loadArt, redraw, options.makeTexture), (options.nav ?? PILOT_NAV).clickShapes);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 2);
  let current: { state: CameraState; viewport: Viewport } | null = null;
  let disposed = false;
  let walking = false;
  let treeLayer: TreeLayer | null = null;
  let latest: ArenaSceneFrame | null = null;

  const walk = () => {
    walking = false;
    if (disposed) return;
    const moving = entities.tick(now());
    const creaking = stepTrees();
    if (current !== null) renderer.render(scene, camera);
    announce();
    if (moving || entities.animating() || creaking) scheduleWalk();
  };
  const scheduleWalk = () => {
    if (walking || disposed) return;
    walking = true;
    raf(walk);
  };

  const apply = (state: CameraState, viewport: Viewport) => {
    const params = threeCameraParams(state, viewport);
    Object.assign(camera, { left: params.left, right: params.right, top: params.top, bottom: params.bottom, near: params.near, far: params.far });
    camera.position.set(params.position.x, params.position.y, params.position.z);
    camera.lookAt(params.target.x, params.target.y, params.target.z);
    camera.updateProjectionMatrix();
  };

  if (options.loadTree !== undefined) {
    options.onTree?.({ status: 'loading' });
    const placements = options.trees ?? PILOT_TREES;
    options.loadTree().then(
      (asset) => {
        if (disposed) return;
        treeLayer = createTreeLayer(world, asset, placements, surfaceHeight);
        options.onTree?.({ status: 'placed', instances: treeLayer.instances.length, bytes: asset.bytes, sha256: asset.sha256 });
        if (stepTrees()) scheduleWalk();
        if (current !== null) renderer.render(scene, camera);
      },
      (error: unknown) => {
        if (!disposed) options.onTree?.({ status: 'failed', reason: error instanceof Error ? error.message : String(error) });
      },
    );
  }

  return {
    handle: {
      setFrame: (frame) => {
        if (disposed) return;
        latest = frame;
        const moving = entities.sync(frame, now());
        if (current !== null) renderer.render(scene, camera);
        announce();
        if (moving || entities.animating() || stepTrees()) scheduleWalk();
      },
      assignment: () => entities.navigator.assignment(),
      pick: (x, y) => {
        if (disposed || current === null) return null;
        const { width, height } = current.viewport;
        scene.updateMatrixWorld(true);
        camera.updateMatrixWorld(true);
        raycaster.setFromCamera(new Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
        const hit = raycaster.intersectObjects(entities.group.children, true)[0];
        const id: unknown = hit?.object.userData.entityId;
        return typeof id === 'string' ? id : null;
      },
      update: (state, viewport) => {
        if (disposed) return;
        const resized = current === null || current.viewport.width !== viewport.width || current.viewport.height !== viewport.height;
        current = { state, viewport };
        if (resized) renderer.setSize(viewport.width, viewport.height, false);
        apply(state, viewport);
        renderer.render(scene, camera);
      },
      measure: (frames) =>
        new Promise<FrameStats>((resolve) => {
          const start = current;
          if (disposed || start === null || frames < 1) return resolve(NO_STATS);
          let renderTotal = 0;
          let intervalTotal = 0;
          let intervalMax = 0;
          let intervals = 0;
          let last: number | null = null;
          let frame = 0;
          const step = (time: number) => {
            if (disposed) return resolve(NO_STATS);
            if (last !== null) {
              intervalTotal += time - last;
              intervalMax = Math.max(intervalMax, time - last);
              intervals += 1;
            }
            last = time;
            apply({ ...start.state, centerX: start.state.centerX + (frame % 2) * 1e-3 }, start.viewport);
            const started = now();
            renderer.render(scene, camera);
            renderTotal += now() - started;
            frame += 1;
            if (frame < frames) {
              raf(step);
              return;
            }
            apply(start.state, start.viewport);
            renderer.render(scene, camera);
            resolve({ frames, avgFrameMs: intervals > 0 ? intervalTotal / intervals : null, maxFrameMs: intervals > 0 ? intervalMax : null, avgRenderMs: renderTotal / frames });
          };
          raf(step);
        }),
      dispose: () => {
        if (disposed) return;
        disposed = true;
        treeLayer?.dispose();
        treeLayer = null;
        entities.dispose();
        disposeTree(scene);
        renderer.dispose();
      },
    },
  };
}
