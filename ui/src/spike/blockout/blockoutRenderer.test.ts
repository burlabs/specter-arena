import { describe, expect, it, vi } from 'vitest';
import { startBlockout } from './blockoutRenderer.ts';
import type { BlockoutHandle, RendererLike } from './blockoutRenderer.ts';
import { FIT_CAMERA } from './blockoutCamera.ts';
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
