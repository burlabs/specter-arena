// SPECTER-SPIKE-ONLY: Three.js compatibility spike (FP-38). Built only by `vite build --mode spike`; never part of the release bundle.
import {
  AmbientLight,
  BoxGeometry,
  Color,
  ConeGeometry,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Raycaster,
  REVISION,
  Scene,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  WebGLRenderer,
} from 'three';
import type { Material, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DIRECT_GLB_URL, fetchModelBytes, MODEL_URL, probeStatus, STRIP_FRAMES, TEXTURE_URL } from './spikeAssets.ts';
import type { FetchFn } from './spikeAssets.ts';
import { MAX_VIOLATIONS } from './spikeReport.ts';
import type { ReportPatch, SpikeReport, SpikeStep } from './spikeReport.ts';
import { markersOfFrame } from './spikeScene.ts';
import type { ArenaSceneFrame } from '../arena/frame/sceneFrame.ts';
import type { SceneRendererCallbacks } from '../arena/frame/rendererContract.ts';

export const THREE_VERSION = REVISION;
export const FRAME_SAMPLE = 60;
const VIEW_HEIGHT = 7;
const SELECTED_COLOR = 0xffd166;
const IDLE_COLOR = 0x6c8cff;

export type SpikeOptions = {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  /** The frame the Arena published, or null while it has none. Later frames arrive through `setFrame`. */
  frame: ArenaSceneFrame | null;
  onSelect: SceneRendererCallbacks['onSelect'];
  patch: ReportPatch;
  reducedMotion: boolean;
  fetchFn?: FetchFn;
};

export type SpikeHandle = { select: (entityId: string | null) => void; setFrame: (frame: ArenaSceneFrame | null) => void; dispose: () => void };

const failed = (detail: string): SpikeStep => ({ state: 'failed', detail });
const ok = (detail: string): SpikeStep => ({ state: 'ok', detail });
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Disposes every geometry, material and texture under `root`, including textures held by materials. */
export function disposeTree(root: Object3D): void {
  root.traverse((node) => {
    const mesh = node as Mesh;
    mesh.geometry?.dispose();
    const materials: Material[] = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof Texture) value.dispose();
      material.dispose();
    }
  });
}

export function describeRenderer(renderer: WebGLRenderer): Pick<SpikeReport, 'webgl2' | 'renderer'> {
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const name = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  return { webgl2: renderer.capabilities.isWebGL2, renderer: String(name) };
}

async function probeCsp(fetchFn: FetchFn, patch: ReportPatch, isDisposed: () => boolean): Promise<void> {
  const record = (name: string, step: SpikeStep) => {
    if (!isDisposed()) patch((report) => ({ ...report, csp: [...report.csp, { ...step, detail: `${name}: ${step.detail}` }] }));
  };
  let blobUrl: string | null = null;
  try {
    blobUrl = URL.createObjectURL(new Blob(['x']));
    await fetchFn(blobUrl);
    record('fetch(blob:)', ok('allowed'));
  } catch (error) {
    record('fetch(blob:)', failed(`blocked (${messageOf(error)})`));
  } finally {
    if (blobUrl !== null) URL.revokeObjectURL(blobUrl);
  }
  try {
    await fetchFn('data:text/plain,x');
    record('fetch(data:)', ok('allowed'));
  } catch (error) {
    record('fetch(data:)', failed(`blocked (${messageOf(error)})`));
  }
  try {
    new Function('return 1')();
    record('new Function (eval)', ok('allowed'));
  } catch (error) {
    record('new Function (eval)', failed(`blocked (${messageOf(error)})`));
  }
}

/**
 * Starts the scene on `canvas`. Returns a handle whose `dispose` stops the loop and frees every resource; results of loads that
 * finish after `dispose` are ignored. Never throws: a failure to create the WebGL context is reported as a fallback.
 */
export function startSpike(options: SpikeOptions): SpikeHandle {
  const { canvas, container, onSelect, patch, reducedMotion } = options;
  const fetchFn: FetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
  let disposed = false;
  const isDisposed = () => disposed;
  const update = (change: (previous: SpikeReport) => SpikeReport) => {
    if (!disposed) patch(change);
  };

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true });
  } catch (error) {
    update((report) => ({ ...report, fallback: `WebGL unavailable: ${messageOf(error)}` }));
    return { select: () => undefined, setFrame: () => undefined, dispose: () => undefined };
  }
  update((report) => ({ ...report, ...describeRenderer(renderer) }));
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  scene.background = new Color(0x10131f);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  camera.position.set(6, 6, 6);
  camera.lookAt(0, 0, 0);

  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 8, 4);
  scene.add(sun, new AmbientLight(0xffffff, 0.6));

  const ground = new Mesh(new PlaneGeometry(10, 10), new MeshStandardMaterial({ color: 0x1d2236 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const markers = new Map<string, Mesh>();
  const syncMarkers = (frame: ArenaSceneFrame | null) => {
    const wanted = markersOfFrame(frame);
    const keep = new Set(wanted.map((marker) => marker.id));
    for (const [id, mesh] of markers) {
      if (keep.has(id)) continue;
      scene.remove(mesh);
      disposeTree(mesh);
      markers.delete(id);
    }
    for (const entity of wanted) {
      let marker = markers.get(entity.id);
      if (marker === undefined) {
        const size = entity.kind === 'specter' ? 0.8 : 0.4;
        marker = new Mesh(new BoxGeometry(size, size, size), new MeshStandardMaterial({ color: IDLE_COLOR }));
        marker.userData.entityId = entity.id;
        markers.set(entity.id, marker);
        scene.add(marker);
      }
      marker.position.set(entity.x, entity.kind === 'specter' ? 0.4 : 0.2, entity.z);
    }
  };
  syncMarkers(options.frame);
  const spinner = new Mesh(new ConeGeometry(0.4, 0.9, 6), new MeshStandardMaterial({ color: 0xe86a92 }));
  spinner.position.set(0, 0.45, 2.2);
  scene.add(spinner);

  let selected: string | null = null;
  const paint = () => {
    for (const [id, marker] of markers) (marker.material as MeshStandardMaterial).color.setHex(id === selected ? SELECTED_COLOR : IDLE_COLOR);
  };
  const select = (entityId: string | null) => {
    selected = entityId !== null && markers.has(entityId) ? entityId : null;
    paint();
    update((report) => ({ ...report, selected }));
    onSelect(selected);
    if (reducedMotion) renderOnce();
  };

  let renderMsTotal = 0;
  let renderCount = 0;
  let intervalTotal = 0;
  let intervalMax = 0;
  let intervalCount = 0;
  let lastFrameAt: number | null = null;
  let frame = 0;

  const publishFrameStats = () => {
    update((report) => ({
      ...report,
      frame: {
        frames: renderCount,
        avgFrameMs: intervalCount > 0 ? intervalTotal / intervalCount : null,
        maxFrameMs: intervalCount > 0 ? intervalMax : null,
        avgRenderMs: renderCount > 0 ? renderMsTotal / renderCount : null,
      },
    }));
  };

  const renderOnce = () => {
    const started = performance.now();
    renderer.render(scene, camera);
    renderMsTotal += performance.now() - started;
    renderCount += 1;
    if (reducedMotion) publishFrameStats();
  };

  const loop = (now: number) => {
    if (disposed) return;
    if (lastFrameAt !== null) {
      const interval = now - lastFrameAt;
      intervalTotal += interval;
      intervalMax = Math.max(intervalMax, interval);
      intervalCount += 1;
    }
    lastFrameAt = now;
    spinner.rotation.y += 0.03;
    renderOnce();
    if (renderCount % FRAME_SAMPLE === 0) publishFrameStats();
    frame = requestAnimationFrame(loop);
  };

  const resize = () => {
    const width = Math.max(1, Math.floor(container.clientWidth));
    const height = Math.max(1, Math.floor(container.clientHeight));
    const aspect = width / height;
    camera.left = (-VIEW_HEIGHT * aspect) / 2;
    camera.right = (VIEW_HEIGHT * aspect) / 2;
    camera.top = VIEW_HEIGHT / 2;
    camera.bottom = -VIEW_HEIGHT / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (reducedMotion) renderOnce();
  };

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const onPointerDown = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects([...markers.values()], false)[0];
    select((hit?.object.userData.entityId as string | undefined) ?? null);
  };
  canvas.addEventListener('pointerdown', onPointerDown);

  const onViolation = (event: SecurityPolicyViolationEvent) => {
    update((report) => ({
      ...report,
      violations: [...report.violations, `${event.violatedDirective} blocked ${event.blockedURI || 'inline'}`].slice(-MAX_VIOLATIONS),
    }));
  };
  document.addEventListener('securitypolicyviolation', onViolation);

  const abort = new AbortController();

  new TextureLoader().load(
    TEXTURE_URL,
    (texture) => {
      if (disposed) {
        texture.dispose();
        return;
      }
      texture.colorSpace = SRGBColorSpace;
      texture.repeat.set(1 / STRIP_FRAMES, 1);
      texture.offset.set(8 / STRIP_FRAMES, 0);
      const card = new Mesh(new PlaneGeometry(2.4, 2.4), new MeshStandardMaterial({ map: texture, transparent: true }));
      card.position.set(-3, 1.3, -2);
      card.rotation.y = Math.PI / 4;
      scene.add(card);
      update((report) => ({ ...report, texture: ok(`loaded ${texture.image?.width ?? '?'}x${texture.image?.height ?? '?'}, frame 8 of ${STRIP_FRAMES}`) }));
      if (reducedMotion) renderOnce();
    },
    undefined,
    () => update((report) => ({ ...report, texture: failed('texture failed to load') })),
  );

  void (async () => {
    const direct = await probeStatus(fetchFn, DIRECT_GLB_URL, abort.signal);
    update((report) => ({
      ...report,
      directGlb: { state: direct.status === 403 ? 'ok' : 'failed', detail: [`status ${direct.status ?? 'none'}`, direct.contentType, direct.error ? `(${direct.error})` : ''].filter(Boolean).join(' ') },
    }));
    const model = await fetchModelBytes(fetchFn, MODEL_URL, abort.signal);
    if (disposed) return;
    if (!model.ok) {
      update((report) => ({ ...report, model: failed(`fetch ${model.status ?? 'error'}: ${model.error}`) }));
      return;
    }
    new GLTFLoader().parse(
      model.bytes,
      '',
      (gltf) => {
        if (disposed) {
          disposeTree(gltf.scene);
          return;
        }
        gltf.scene.position.set(3, 0, -1);
        scene.add(gltf.scene);
        update((report) => ({ ...report, model: ok(`fetch ${model.status} ${model.contentType}, parsed ${gltf.scene.children.length} node(s), ${model.bytes.byteLength} bytes`) }));
        if (reducedMotion) renderOnce();
      },
      (error) => update((report) => ({ ...report, model: failed(`fetch ${model.status} ${model.contentType}, parse error: ${messageOf(error)}`) })),
    );
  })();
  void probeCsp(fetchFn, patch, isDisposed);

  if (reducedMotion) renderOnce();
  else frame = requestAnimationFrame(loop);

  return {
    select,
    setFrame: (frame) => {
      if (disposed) return;
      syncMarkers(frame);
      if (selected !== null && !markers.has(selected)) select(null);
      else paint();
      if (reducedMotion) renderOnce();
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      abort.abort();
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('securitypolicyviolation', onViolation);
      disposeTree(scene);
      renderer.dispose();
    },
  };
}
