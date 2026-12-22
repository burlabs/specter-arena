import { AnimationClip, BoxGeometry, Group, Mesh, MeshStandardMaterial, NumberKeyframeTrack } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { startBlockout } from './blockoutRenderer.ts';
import type { BlockoutHandle, RendererLike, TreeStatus } from './blockoutRenderer.ts';
import { BACK, FIT_CAMERA, UP, worldToScreen } from './blockoutCamera.ts';
import type { ActorAnchor } from './actors/actorLayer.ts';
import { sampleFrame } from '../../../test-support/arena-frame.ts';

function stubRenderer() {
  const calls = { render: 0, sizes: [] as number[][], disposed: 0 };
  const renderer = {
    setSize: (...size: number[]) => calls.sizes.push(size),
    render: () => (calls.render += 1),
    dispose: () => (calls.disposed += 1),
    capabilities: { isWebGL2: true },
    getContext: () => ({ RENDERER: 1, getExtension: () => null, getParameter: () => 'STUB GPU' }),
  } as unknown as RendererLike;
  return { renderer, calls };
}

const VIEWPORT = { width: 800, height: 400 };

function start(extra: Partial<Parameters<typeof startBlockout>[0]> = {}) {
  const { renderer, calls } = stubRenderer();
  const onInfo = vi.fn();
  const result = startBlockout({ canvas: document.createElement('canvas'), createRenderer: () => renderer, onInfo, ...extra });
  if ('failure' in result) throw new Error(result.failure);
  return { handle: result.handle, calls, onInfo };
}

describe('startBlockout frame', () => {
  it('redraws when a frame arrives after the first camera update, and not before one', () => {
    const { handle, calls } = start();
    handle.setFrame(sampleFrame());
    expect(calls.render).toBe(0);
    handle.update(FIT_CAMERA, VIEWPORT);
    handle.setFrame(sampleFrame());
    handle.setFrame(null);
    expect(calls.render).toBe(3);
  });

  it('ignores a frame after dispose', () => {
    const { handle, calls } = start();
    handle.update(FIT_CAMERA, VIEWPORT);
    handle.dispose();
    handle.setFrame(sampleFrame());
    expect(calls.render).toBe(1);
  });
});

describe('startBlockout picking', () => {
  const picked = (x: number, y: number, extra: Partial<Parameters<typeof startBlockout>[0]> = {}) => {
    const { handle } = start(extra);
    handle.update(FIT_CAMERA, VIEWPORT);
    handle.setFrame(sampleFrame());
    return handle.pick(x, y);
  };

  it('picks the actor whose proxy is under the point and nothing over open ground', () => {
    const { handle, calls } = start();
    expect(handle.pick(400, 200)).toBeNull();
    handle.update(FIT_CAMERA, VIEWPORT);
    handle.setFrame(sampleFrame());
    expect(calls.render).toBeGreaterThan(0);
    const frame = sampleFrame();
    const ids = new Set([...frame.specters.map((specter) => specter.bindingId), ...frame.tasks.map((task) => task.taskId)]);
    const hits = new Set<string>();
    for (let y = 0; y < VIEWPORT.height; y += 4) for (let x = 0; x < VIEWPORT.width; x += 4) {
      const id = handle.pick(x, y);
      if (id !== null) hits.add(id);
    }
    expect(hits.size).toBeGreaterThan(0);
    for (const id of hits) expect(ids.has(id)).toBe(true);
    expect(handle.pick(1, 1)).toBeNull();
  });

  it('picks each actor at its own body, or the one nearer the camera where two overlap; two Bots on one hero stay two,', () => {
    let anchors: ActorAnchor[] = [];
    const { handle } = start({ onActors: (next) => (anchors = next) });
    handle.update({ ...FIT_CAMERA, zoom: 3 }, VIEWPORT);
    handle.setFrame(sampleFrame());
    const bots = anchors.filter((anchor) => anchor.kind === 'specter');
    expect(bots.map((bot) => bot.id).sort()).toEqual(['spike-test-a', 'spike-test-b']);
    for (const anchor of anchors) {
      const body = { x: anchor.ground.x + UP.x, y: anchor.ground.y + UP.y, z: anchor.ground.z + UP.z };
      const at = worldToScreen({ ...FIT_CAMERA, zoom: 3 }, VIEWPORT, body);
      expect(at.x).toBeGreaterThan(0);
      expect(at.x).toBeLessThan(VIEWPORT.width);
      const depth = (entry: ActorAnchor) => entry.ground.x * BACK.x + entry.ground.y * BACK.y + entry.ground.z * BACK.z;
      const hit = handle.pick(at.x, at.y)!;
      expect(hit === anchor.id || depth(anchors.find((entry) => entry.id === hit)!) > depth(anchor)).toBe(true);
    }
  });

  it('never picks scenery, markers or the dev pillar', () => {
    const { handle } = start({ depthProbe: true });
    handle.update(FIT_CAMERA, VIEWPORT);
    handle.setFrame(sampleFrame());
    for (let y = 0; y < VIEWPORT.height; y += 4) for (let x = 0; x < VIEWPORT.width; x += 4) {
      const id = handle.pick(x, y);
      expect(id === null || id.startsWith('spike-test') || id.startsWith('tsk_')).toBe(true);
    }
  });

  it('picks nothing before a first camera update and after dispose', () => {
    expect(picked(400, 200)).not.toBeUndefined();
    const { handle } = start();
    expect(handle.pick(1, 1)).toBeNull();
    handle.update(FIT_CAMERA, VIEWPORT);
    handle.dispose();
    expect(handle.pick(400, 200)).toBeNull();
  });
});

describe('startBlockout dev flags', () => {
  it('paints a pale ground when asked and keeps drawing', () => {
    const { handle, calls } = start({ lightGround: true });
    handle.update(FIT_CAMERA, VIEWPORT);
    expect(calls.render).toBe(1);
  });
});

describe('startBlockout walking', () => {
  it('keeps one animation loop while actors walk or idle, and stops once motion is off', () => {
    let time = 0;
    const queue: ((time: number) => void)[] = [];
    const { handle, calls } = start({ now: () => time, raf: (callback) => queue.push(callback) });
    handle.update(FIT_CAMERA, VIEWPORT);
    const frame = sampleFrame();
    handle.setFrame({ ...frame, animate: false });
    expect(queue).toHaveLength(0);
    const joined = { ...frame, animate: true, specters: [...frame.specters, { ...frame.specters[0]!, bindingId: 'spike-test-c' }] };
    handle.setFrame(joined);
    handle.setFrame(joined);
    expect(queue).toHaveLength(1);
    const before = calls.render;
    time = 200;
    queue.shift()!(time);
    expect(calls.render).toBe(before + 1);
    expect(queue).toHaveLength(1);
    time = 120_000;
    queue.shift()!(time);
    expect(queue).toHaveLength(1);
    expect(handle.assignment()!.seats.has('spike-test-c')).toBe(true);
    handle.setFrame({ ...joined, animate: false });
    queue.shift()!(time);
    expect(queue).toHaveLength(0);
  });

  it('tells the overlay where the actors are after each draw', () => {
    const onActors = vi.fn();
    const { handle } = start({ onActors });
    handle.update(FIT_CAMERA, VIEWPORT);
    handle.setFrame(sampleFrame());
    const anchors = onActors.mock.calls.at(-1)![0] as { id: string }[];
    const frame = sampleFrame();
    expect(anchors.map((anchor) => anchor.id).sort()).toEqual([...frame.specters.map((specter) => specter.bindingId), ...frame.tasks.map((task) => task.taskId)].sort());
  });

  it('stops walking when disposed', () => {
    const queue: ((time: number) => void)[] = [];
    const { handle, calls } = start({ raf: (callback) => queue.push(callback) });
    handle.update(FIT_CAMERA, VIEWPORT);
    const frame = sampleFrame();
    handle.setFrame({ ...frame, animate: true });
    handle.setFrame({ ...frame, animate: true, specters: [...frame.specters, { ...frame.specters[0]!, bindingId: 'spike-test-c' }] });
    handle.dispose();
    const renders = calls.render;
    queue.shift()!(0);
    expect(calls.render).toBe(renders);
    expect(queue).toHaveLength(0);
  });
});

describe('startBlockout', () => {
  it('reports the renderer, sizes it once per container size and renders on every update', () => {
    const { handle, calls, onInfo } = start();
    expect(onInfo).toHaveBeenCalledWith({ webgl2: true, renderer: 'STUB GPU' });
    handle.update(FIT_CAMERA, VIEWPORT);
    handle.update({ ...FIT_CAMERA, zoom: 2 }, VIEWPORT);
    expect(calls.sizes).toEqual([[800, 400, false]]);
    handle.update(FIT_CAMERA, { width: 400, height: 400 });
    expect(calls.sizes).toHaveLength(2);
    expect(calls.render).toBe(3);
  });

  it('returns a failure instead of throwing when the renderer cannot be created', () => {
    const result = startBlockout({
      canvas: document.createElement('canvas'),
      createRenderer: () => {
        throw new Error('no context');
      },
      onInfo: vi.fn(),
    });
    expect(result).toEqual({ failure: 'WebGL unavailable: no context' });
    expect(startBlockout({ canvas: document.createElement('canvas'), createRenderer: () => { throw 'plain'; }, onInfo: vi.fn() })).toEqual({ failure: 'WebGL unavailable: plain' });
  });

  it('disposes once, then ignores updates and measurements', async () => {
    const { handle, calls } = start();
    handle.update(FIT_CAMERA, VIEWPORT);
    handle.dispose();
    handle.dispose();
    handle.update(FIT_CAMERA, VIEWPORT);
    expect(calls.disposed).toBe(1);
    expect(calls.render).toBe(1);
    expect(await handle.measure(5)).toMatchObject({ frames: 0, avgFrameMs: null });
  });

  describe('measure', () => {
    const clock = () => {
      let time = 0;
      return { now: () => (time += 1), raf: (callback: (t: number) => void) => (queueMicrotask(() => callback((time += 16))), 1) };
    };

    it('renders the requested number of frames and reports intervals and render time', async () => {
      const { now, raf } = clock();
      const { handle, calls } = start({ now, raf });
      handle.update(FIT_CAMERA, VIEWPORT);
      const before = calls.render;
      const stats = await handle.measure(10);
      expect(stats.frames).toBe(10);
      expect(stats.avgRenderMs).toBe(1);
      expect(stats.avgFrameMs).toBeGreaterThan(0);
      expect(stats.maxFrameMs).toBeGreaterThanOrEqual(stats.avgFrameMs!);
      expect(calls.render - before).toBe(11);
    });

    it('has no interval for a single frame and nothing to measure before the first update or for zero frames', async () => {
      const { now, raf } = clock();
      const { handle } = start({ now, raf });
      expect(await handle.measure(3)).toMatchObject({ frames: 0 });
      handle.update(FIT_CAMERA, VIEWPORT);
      expect(await handle.measure(0)).toMatchObject({ frames: 0 });
      expect(await handle.measure(1)).toMatchObject({ frames: 1, avgFrameMs: null, maxFrameMs: null });
    });

    it('resolves empty if disposed mid-measure', async () => {
      let pending: ((time: number) => void) | null = null;
      const { handle } = start({ raf: (callback) => ((pending = callback), 1) });
      handle.update(FIT_CAMERA, VIEWPORT);
      const promise = handle.measure(5);
      handle.dispose();
      pending!(16);
      expect(await promise).toMatchObject({ frames: 0 });
    });

    it('uses the platform clock and animation frames by default', async () => {
      vi.stubGlobal('requestAnimationFrame', (callback: (t: number) => void) => (queueMicrotask(() => callback(performance.now())), 1));
      const { handle } = start({});
      handle.update(FIT_CAMERA, VIEWPORT);
      expect((await handle.measure(3)).frames).toBe(3);
      vi.unstubAllGlobals();
    });
  });

  it('exposes a handle type', () => {
    const handle: BlockoutHandle | null = null;
    expect(handle).toBeNull();
  });
});

describe('startBlockout Haunted Tree', () => {
  const makeAsset = () => {
    const scene = new Group();
    scene.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()));
    const mesh = scene.children[0]!;
    mesh.name = 'foliage_1';
    return { scene, clip: new AnimationClip('ambient-creak', 5, [new NumberKeyframeTrack('foliage_1.position[y]', [0, 5], [0, 1])]), bytes: 7, sha256: 'abc' };
  };
  const trees = [{ id: 'tree', x: 3, z: 4, yaw: 0, scale: 6 }];
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('reports loading, places the clones in the world, and runs the loop while the creak plays', async () => {
    const asset = makeAsset();
    const statuses: TreeStatus[] = [];
    const frames: Array<(time: number) => void> = [];
    const { handle } = start({ loadTree: async () => asset, trees, onTree: (status) => statuses.push(status), reducedMotion: () => false, raf: (callback) => frames.push(callback), now: () => 1000 });
    expect(statuses).toEqual([{ status: 'loading' }]);
    await flush();
    expect(statuses[1]).toEqual({ status: 'placed', instances: 1, bytes: 7, sha256: 'abc' });
    expect(frames).toHaveLength(1);
    frames.shift()!(0);
    expect(frames).toHaveLength(1);
    handle.dispose();
  });

  it('rests at frame 0 and schedules no loop under reduced motion, or when the frame says not to animate', async () => {
    const frames: Array<(time: number) => void> = [];
    const { handle } = start({ loadTree: async () => makeAsset(), trees, reducedMotion: () => true, raf: (callback) => frames.push(callback) });
    await flush();
    expect(frames).toHaveLength(0);
    handle.dispose();
    const second = start({ loadTree: async () => makeAsset(), trees, reducedMotion: () => false, raf: (callback) => frames.push(callback) });
    second.handle.setFrame({ ...sampleFrame(), animate: false });
    await flush();
    expect(frames.filter(Boolean).length).toBe(0);
    second.handle.dispose();
  });

  it('follows the prefers-reduced-motion media query by default', async () => {
    const matchMedia = vi.fn(() => ({ matches: true }));
    vi.stubGlobal('matchMedia', matchMedia);
    const frames: Array<(time: number) => void> = [];
    const { handle } = start({ loadTree: async () => makeAsset(), trees, raf: (callback) => frames.push(callback) });
    await flush();
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    expect(frames).toHaveLength(0);
    handle.dispose();
    vi.unstubAllGlobals();
  });

  it('draws the placed tree when the camera is already set, and removes it on dispose', async () => {
    const { handle, calls } = start({ loadTree: async () => makeAsset(), trees, reducedMotion: () => true });
    handle.update(FIT_CAMERA, VIEWPORT);
    const before = calls.render;
    await flush();
    expect(calls.render).toBe(before + 1);
    handle.dispose();
  });

  it('reports a failed load by its reason, and ignores a result that arrives after dispose', async () => {
    const statuses: TreeStatus[] = [];
    start({ loadTree: async () => Promise.reject(new Error('HTTP 403')), onTree: (status) => statuses.push(status) });
    start({ loadTree: async () => Promise.reject('plain'), onTree: (status) => statuses.push(status) });
    await flush();
    expect(statuses.filter((status) => status.status === 'failed')).toEqual([{ status: 'failed', reason: 'HTTP 403' }, { status: 'failed', reason: 'plain' }]);
    const late: TreeStatus[] = [];
    const first = start({ loadTree: async () => makeAsset(), onTree: (status) => late.push(status) });
    first.handle.dispose();
    await flush();
    const failing = start({ loadTree: async () => Promise.reject(new Error('late')), onTree: (status) => late.push(status) });
    failing.handle.dispose();
    await flush();
    expect(late.map((status) => status.status)).toEqual(['loading', 'loading']);
  });

  it('draws no tree and reports nothing without a loader', async () => {
    const onTree = vi.fn();
    start({ onTree });
    await flush();
    expect(onTree).not.toHaveBeenCalled();
  });
});
