// SPECTER-SPIKE-ONLY: T07 renderer adapter (FP-39). The only blockout file that touches WebGL; tests stub it through `createRenderer`.
import { OrthographicCamera, WebGLRenderer } from 'three';
import { threeCameraParams } from './blockoutCamera.ts';
import type { CameraState, Viewport } from './blockoutCamera.ts';
import { buildBlockoutScene } from './blockoutScene.ts';
import { describeRenderer, disposeTree } from '../spikeRenderer.ts';

export type RendererLike = Pick<WebGLRenderer, 'setSize' | 'render' | 'dispose' | 'getContext' | 'capabilities'>;
export type FrameStats = { frames: number; avgRenderMs: number | null; maxRenderMs: number | null };
export type BlockoutInfo = { webgl2: boolean; renderer: string };

export type BlockoutOptions = {
  canvas: HTMLCanvasElement;
  createRenderer?: (canvas: HTMLCanvasElement) => RendererLike;
  onInfo: (info: BlockoutInfo) => void;
  now?: () => number;
};

export type BlockoutHandle = {
  update: (state: CameraState, viewport: Viewport) => void;
  /** Renders `frames` frames back to back with a slightly moved camera each time, so the GPU cannot reuse one; resolves with timings. */
  measure: (frames: number) => FrameStats;
  dispose: () => void;
};

export type StartResult = { handle: BlockoutHandle } | { failure: string };

const defaultRenderer = (canvas: HTMLCanvasElement): RendererLike => new WebGLRenderer({ canvas, antialias: true });

/** Never throws: a missing WebGL context comes back as `failure` and the page around the canvas stays as it was. */
export function startBlockout(options: BlockoutOptions): StartResult {
  const now = options.now ?? (() => performance.now());
  let renderer: RendererLike;
  try {
    renderer = (options.createRenderer ?? defaultRenderer)(options.canvas);
  } catch (error) {
    return { failure: `WebGL unavailable: ${error instanceof Error ? error.message : String(error)}` };
  }
  options.onInfo(describeRenderer(renderer as WebGLRenderer));

  const { scene } = buildBlockoutScene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 2);
  let current: { state: CameraState; viewport: Viewport } | null = null;
  let disposed = false;

  const apply = (state: CameraState, viewport: Viewport) => {
    const params = threeCameraParams(state, viewport);
    Object.assign(camera, { left: params.left, right: params.right, top: params.top, bottom: params.bottom, near: params.near, far: params.far });
    camera.position.set(params.position.x, params.position.y, params.position.z);
    camera.lookAt(params.target.x, params.target.y, params.target.z);
    camera.updateProjectionMatrix();
  };

  return {
    handle: {
      update: (state, viewport) => {
        if (disposed) return;
        const resized = current === null || current.viewport.width !== viewport.width || current.viewport.height !== viewport.height;
        current = { state, viewport };
        if (resized) renderer.setSize(viewport.width, viewport.height, false);
        apply(state, viewport);
        renderer.render(scene, camera);
      },
      measure: (frames) => {
        if (disposed || current === null) return { frames: 0, avgRenderMs: null, maxRenderMs: null };
        let total = 0;
        let max = 0;
        for (let frame = 0; frame < frames; frame += 1) {
          apply({ ...current.state, centerX: current.state.centerX + (frame % 2) * 1e-3 }, current.viewport);
          const started = now();
          renderer.render(scene, camera);
          const elapsed = now() - started;
          total += elapsed;
          max = Math.max(max, elapsed);
        }
        apply(current.state, current.viewport);
        return { frames, avgRenderMs: frames > 0 ? total / frames : null, maxRenderMs: frames > 0 ? max : null };
      },
      dispose: () => {
        if (disposed) return;
        disposed = true;
        disposeTree(scene);
        renderer.dispose();
      },
    },
  };
}
