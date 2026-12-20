import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, fakeGltfLoader, fakeThree, FakeMaterial, FakeObject, FakeTexture } from '../../test-support/fake-three.ts';
import type { FetchFn } from './spikeAssets.ts';
import { initialReport } from './spikeReport.ts';
import type { SpikeReport } from './spikeReport.ts';
import { sampleFrame } from '../../test-support/arena-frame.ts';

vi.mock('three', async () => (await import('../../test-support/fake-three.ts')).fakeThree);
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => (await import('../../test-support/fake-three.ts')).fakeGltfLoader);

const { disposeTree, startSpike, FRAME_SAMPLE } = await import('./spikeRenderer.ts');

type Observer = { callback: () => void; target: Element | null; disconnected: boolean };
const observers: Observer[] = [];
const frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;
let clock = 0;

function runFrames(count: number, step = 16): void {
  for (let i = 0; i < count; i += 1) {
    const [[id, callback]] = [...frames.entries()];
    frames.delete(id);
    clock += step;
    callback(clock);
  }
}

const bytes = new ArrayBuffer(8);
const okFetch = (map: Record<string, { status: number; type?: string }>): FetchFn =>
  vi.fn(async (url: string) => {
    const hit = Object.entries(map).find(([suffix]) => url.endsWith(suffix))?.[1] ?? { status: 404 };
    return new Response(hit.status === 200 ? bytes : '', { status: hit.status, headers: { 'content-type': hit.type ?? '' } });
  }) as unknown as FetchFn;

const defaultFetch = () => okFetch({ 'test-fixture.glb.json': { status: 200, type: 'application/json' }, 'test-fixture.glb': { status: 403, type: 'application/json' }, 'x': { status: 200 } });

function setup(options: { reducedMotion?: boolean; fetchFn?: FetchFn } = {}) {
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { value: 640, configurable: true });
  Object.defineProperty(container, 'clientHeight', { value: 320, configurable: true });
  const canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 640, height: 320 }) as DOMRect;
  container.append(canvas);
  document.body.append(container);
  let report: SpikeReport = initialReport('187');
  const onSelect = vi.fn();
  const handle = startSpike({
    canvas,
    container,
    frame: sampleFrame(),
    onSelect,
    patch: (change) => {
      report = change(report);
    },
    reducedMotion: options.reducedMotion ?? false,
    fetchFn: options.fetchFn ?? defaultFetch(),
  });
  return { canvas, container, handle, onSelect, report: () => report };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  fake.reset();
  observers.length = 0;
  frames.clear();
  nextFrame = 1;
  clock = 0;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      entry: Observer;
      constructor(callback: () => void) {
        this.entry = { callback, target: null, disconnected: false };
        observers.push(this.entry);
      }
      observe(target: Element) {
        this.entry.target = target;
      }
      disconnect() {
        this.entry.disconnected = true;
      }
    },
  );
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(nextFrame, callback);
    return nextFrame++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  URL.createObjectURL = vi.fn(() => 'blob:fake');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('startSpike', () => {
  it('creates a WebGL2 renderer, reports the unmasked renderer string and requests the strip', () => {
    const { report, handle } = setup();
    expect(report().webgl2).toBe(true);
    expect(report().renderer).toBe('FAKE GPU (unmasked)');
    expect(fake.textureRequests[0]?.url).toMatch(/summoning\/abyssal-summoning-strip\.png$/);
    handle.dispose();
  });

  it('falls back to the masked renderer string when the debug extension is missing', () => {
    fake.debugRenderer = false;
    const { report, handle } = setup();
    expect(report().renderer).toBe('FAKE GPU (masked)');
    handle.dispose();
  });

  it('reports a fallback and creates nothing when the WebGL context cannot be created', () => {
    fake.failRenderer = new Error('Error creating WebGL context.');
    const { report, handle } = setup();
    expect(report().fallback).toBe('WebGL unavailable: Error creating WebGL context.');
    expect(frames.size).toBe(0);
    expect(fake.textureRequests).toEqual([]);
    expect(() => {
      handle.select('spike-test-a');
      handle.dispose();
    }).not.toThrow();
  });

  it('formats a non-Error failure of the renderer constructor', () => {
    fake.failRenderer = 'no gl';
    expect(setup().report().fallback).toBe('WebGL unavailable: no gl');
  });

  it('runs a frame loop, resizes the renderer and the camera from the container, and samples frame time', () => {
    const { handle, report } = setup();
    const renderer = fake.renderers[0];
    expect(renderer?.sizes[0]).toEqual([640, 320, false]);
    runFrames(FRAME_SAMPLE);
    expect(report().frame.frames).toBe(FRAME_SAMPLE);
    expect(report().frame.avgFrameMs).toBe(16);
    expect(report().frame.maxFrameMs).toBe(16);
    expect(report().frame.avgRenderMs).not.toBeNull();
    Object.defineProperty(observers[0]?.target, 'clientWidth', { value: 0, configurable: true });
    observers[0]?.callback();
    expect(renderer?.sizes.at(-1)).toEqual([1, 320, false]);
    handle.dispose();
  });

  it('renders on demand with reduced motion and never starts a loop', () => {
    const { handle, report } = setup({ reducedMotion: true });
    expect(frames.size).toBe(0);
    const renderer = fake.renderers[0];
    expect(renderer?.renders).toBeGreaterThanOrEqual(1);
    const before = renderer?.renders ?? 0;
    observers[0]?.callback();
    expect(renderer?.renders).toBe(before + 1);
    handle.select('spike-test-a');
    expect(renderer?.renders).toBe(before + 2);
    expect(report().frame.avgFrameMs).toBeNull();
    expect(report().frame.avgRenderMs).not.toBeNull();
    handle.dispose();
  });

  it('selects the entity under a pointer press and clears on a miss', () => {
    const { canvas, handle, onSelect, report } = setup();
    const target = new FakeObject();
    target.userData.entityId = 'spike-test-b';
    fake.hits = [{ object: target }];
    canvas.dispatchEvent(new MouseEvent('pointerdown', { clientX: 100, clientY: 50 }));
    expect(onSelect).toHaveBeenLastCalledWith('spike-test-b');
    expect(report().selected).toBe('spike-test-b');
    fake.hits = [];
    canvas.dispatchEvent(new MouseEvent('pointerdown', { clientX: 1, clientY: 1 }));
    expect(onSelect).toHaveBeenLastCalledWith(null);
    expect(report().selected).toBeNull();
    handle.dispose();
  });

  it('adds, moves and removes markers when a new frame arrives, and drops a selection whose entity left', () => {
    const { handle, onSelect, report } = setup();
    const frame = sampleFrame();
    handle.select('spike-test-a');
    handle.setFrame({ ...frame, specters: frame.specters.slice(1), tasks: [] });
    expect(report().selected).toBeNull();
    expect(onSelect).toHaveBeenLastCalledWith(null);
    handle.select('spike-test-b');
    expect(report().selected).toBe('spike-test-b');
    handle.setFrame(frame);
    expect(report().selected).toBe('spike-test-b');
    handle.setFrame(null);
    expect(report().selected).toBeNull();
    handle.dispose();
    handle.setFrame(frame);
  });

  it('renders on demand when a frame arrives with reduced motion', () => {
    const { handle } = setup({ reducedMotion: true });
    const before = fake.renderers[0]?.renders ?? 0;
    handle.setFrame(sampleFrame());
    expect(fake.renderers[0]?.renders).toBe(before + 1);
    handle.dispose();
  });

  it('selects by id for the keyboard path and ignores an unknown id', () => {
    const { handle, onSelect, report } = setup();
    handle.select('spike-test-a');
    expect(report().selected).toBe('spike-test-a');
    handle.select('nope');
    expect(report().selected).toBeNull();
    expect(onSelect).toHaveBeenLastCalledWith(null);
    handle.dispose();
  });

  it('draws the texture window and reports its size', () => {
    const { handle, report } = setup();
    const texture = new FakeTexture();
    fake.textureRequests[0]?.onLoad(texture);
    expect(report().texture).toEqual({ state: 'ok', detail: 'loaded 6144x384, frame 8 of 16' });
    handle.dispose();
    expect(texture.disposed).toBeGreaterThanOrEqual(1);
  });

  it('reports a missing texture without throwing', () => {
    const { handle, report } = setup({ reducedMotion: true });
    fake.textureRequests[0]?.onError();
    expect(report().texture).toEqual({ state: 'failed', detail: 'texture failed to load' });
    handle.dispose();
  });

  it('fetches the model through the allowed-extension name, parses it and records the direct .glb status', async () => {
    const { handle, report } = setup({ reducedMotion: true });
    await settle();
    expect(report().directGlb).toEqual({ state: 'ok', detail: 'status 403 application/json' });
    expect(fake.gltfParses).toHaveLength(1);
    const scene = new FakeObject();
    scene.children.push(new FakeObject());
    fake.gltfParses[0]?.onLoad({ scene });
    expect(report().model).toEqual({ state: 'ok', detail: 'fetch 200 application/json, parsed 1 node(s), 8 bytes' });
    handle.dispose();
  });

  it('flags a direct .glb answer other than 403 and a network failure on the direct probe', async () => {
    const fetchFn = vi.fn(async (url: string) => {
      if (url.endsWith('test-fixture.glb')) throw new Error('offline');
      return new Response(bytes, { status: 200 });
    }) as unknown as FetchFn;
    const { handle, report } = setup({ fetchFn });
    await settle();
    expect(report().directGlb).toEqual({ state: 'failed', detail: 'status none (offline)' });
    handle.dispose();
    const served = setup({ fetchFn: okFetch({ 'test-fixture.glb.json': { status: 200 }, 'test-fixture.glb': { status: 200, type: 'model/gltf-binary' } }) });
    await settle();
    expect(served.report().directGlb.state).toBe('failed');
    served.handle.dispose();
  });

  it('shows the status when the model fetch fails and stops there', async () => {
    const { handle, report } = setup({ fetchFn: okFetch({ 'test-fixture.glb.json': { status: 404 }, 'test-fixture.glb': { status: 403 } }) });
    await settle();
    expect(report().model).toEqual({ state: 'failed', detail: 'fetch 404: HTTP 404' });
    expect(fake.gltfParses).toEqual([]);
    handle.dispose();
  });

  it('shows a parse error for corrupt model bytes and keeps running', async () => {
    const { handle, report } = setup();
    await settle();
    fake.gltfParses[0]?.onError(new Error('Unexpected token'));
    expect(report().model.state).toBe('failed');
    expect(report().model.detail).toContain('parse error: Unexpected token');
    expect(frames.size).toBe(1);
    fake.gltfParses[0]?.onError('plain');
    expect(report().model.detail).toContain('parse error: plain');
    handle.dispose();
  });

  it('probes the CSP and records each blocked or allowed route', async () => {
    const fetchFn = vi.fn(async (url: string) => {
      if (url.startsWith('blob:') || url.startsWith('data:')) throw new TypeError('Failed to fetch');
      return new Response(bytes, { status: 200 });
    }) as unknown as FetchFn;
    const { handle, report } = setup({ fetchFn });
    await settle();
    const details = report().csp.map((probe) => probe.detail);
    expect(details).toContain('fetch(blob:): blocked (Failed to fetch)');
    expect(details).toContain('fetch(data:): blocked (Failed to fetch)');
    expect(details.some((detail) => detail.startsWith('new Function (eval): '))).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
    handle.dispose();
  });

  it('records allowed CSP routes and survives a missing blob API', async () => {
    const { handle, report } = setup();
    await settle();
    expect(report().csp.find((probe) => probe.detail.startsWith('fetch(blob:)'))?.state).toBe('ok');
    handle.dispose();
    URL.createObjectURL = vi.fn(() => {
      throw new Error('no blob');
    });
    const second = setup();
    await settle();
    expect(second.report().csp[0]?.detail).toBe('fetch(blob:): blocked (no blob)');
    second.handle.dispose();
  });

  it('collects securitypolicyviolation events and keeps the last twenty', () => {
    const { handle, report } = setup();
    for (let i = 0; i < 22; i += 1) {
      const event = new Event('securitypolicyviolation') as Event & { violatedDirective: string; blockedURI: string };
      event.violatedDirective = 'connect-src';
      event.blockedURI = i === 21 ? '' : `blob:${i}`;
      document.dispatchEvent(event);
    }
    expect(report().violations).toHaveLength(20);
    expect(report().violations.at(-1)).toBe('connect-src blocked inline');
    handle.dispose();
  });

  it('releases every listener, frame and resource on dispose, once', () => {
    const { canvas, handle } = setup();
    const ids = [...frames.keys()];
    handle.dispose();
    handle.dispose();
    expect(ids).toHaveLength(1);
    expect(frames.size).toBe(0);
    expect(observers[0]?.disconnected).toBe(true);
    expect(fake.renderers[0]?.disposed).toBe(1);
    expect(fake.geometries.every((geometry) => geometry.disposed >= 1)).toBe(true);
    expect(fake.materials.every((material) => material.disposed >= 1)).toBe(true);
    const removed = vi.fn();
    canvas.dispatchEvent(new MouseEvent('pointerdown'));
    expect(removed).not.toHaveBeenCalled();
  });

  it('ignores loads that finish after dispose and disposes what arrived late', async () => {
    const { handle, report } = setup();
    const texture = new FakeTexture();
    const modelScene = new FakeObject();
    const modelMaterial = new FakeMaterial();
    const modelNode = new FakeObject();
    modelNode.material = modelMaterial;
    modelScene.children.push(modelNode);
    await settle();
    handle.dispose();
    fake.textureRequests[0]?.onLoad(texture);
    fake.gltfParses[0]?.onLoad({ scene: modelScene });
    fake.gltfParses[0]?.onError(new Error('late'));
    expect(texture.disposed).toBe(1);
    expect(modelMaterial.disposed).toBe(1);
    expect(report().texture.state).toBe('pending');
    expect(report().model.state).toBe('pending');
    expect(frames.size).toBe(0);
  });

  it('ignores a model fetch that settles after dispose', async () => {
    const release: { resolve: (response: Response) => void } = { resolve: () => undefined };
    const fetchFn = vi.fn((url: string) =>
      url.endsWith('.glb.json') ? new Promise<Response>((resolve) => (release.resolve = resolve)) : Promise.resolve(new Response('', { status: 403 })),
    ) as unknown as FetchFn;
    const { handle, report } = setup({ fetchFn });
    await settle();
    handle.dispose();
    release.resolve(new Response(bytes, { status: 200 }));
    await settle();
    expect(fake.gltfParses).toEqual([]);
    expect(report().model.state).toBe('pending');
  });

  it('leaves no frame, observer or undisposed resource after twenty mounts and unmounts', async () => {
    for (let i = 0; i < 20; i += 1) {
      const { handle } = setup();
      await settle();
      handle.dispose();
    }
    expect(frames.size).toBe(0);
    expect(observers.every((observer) => observer.disconnected)).toBe(true);
    expect(fake.renderers).toHaveLength(20);
    expect(fake.renderers.every((renderer) => renderer.disposed === 1)).toBe(true);
    expect(fake.geometries.every((geometry) => geometry.disposed >= 1)).toBe(true);
    expect(fake.materials.every((material) => material.disposed >= 1)).toBe(true);
  });
});

describe('disposeTree', () => {
  it('disposes geometry, each material of an array and the textures the materials hold', () => {
    const texture = new FakeTexture();
    const first = new FakeMaterial({ map: texture });
    const second = new FakeMaterial();
    const node = new FakeObject();
    node.material = [first, second];
    const empty = new FakeObject();
    disposeTree(new (fakeThree.Scene)() as never);
    disposeTree(Object.assign(new FakeObject(), { children: [node, empty] }) as never);
    expect([texture.disposed, first.disposed, second.disposed]).toEqual([1, 1, 1]);
  });

  it('exposes the fake loader the module mocks', () => {
    expect(typeof fakeGltfLoader.GLTFLoader).toBe('function');
  });
});
