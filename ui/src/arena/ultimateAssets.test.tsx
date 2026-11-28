import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_HELD_HEROES, MAX_LOADING_HEROES, RETRY_AFTER_MS, TOUCH_GRACE_MS, ULTIMATE_BASE_URL, createUltimateAssets, fetchSheet, touchUltimate, ultimateBitmapOf, ultimateStatusOf, useUltimateAssets, warmUltimate } from './ultimateAssets';
import type { SheetSource } from './ultimateAssets';

interface FakeImage extends SheetSource {
  src: string;
  disposed: boolean;
  settle: (outcome: 'ok' | 'fail') => void;
}

/** Every hero with an Ultimate, more than the loader holds at once. */
const NINE = ['vell', 'stitch', 'reeve', 'rattle', 'ember', 'shard', 'bur', 'lume', 'moss'];

function harness() {
  const images: FakeImage[] = [];
  let clock = 1_000_000;
  const assets = createUltimateAssets({
    baseUrl: '/ultimates/',
    now: () => clock,
    makeSheet: (url) => {
      let resolve: () => void = () => {};
      let reject: (error: Error) => void = () => {};
      const pending = new Promise<void>((ok, fail) => {
        resolve = ok;
        reject = fail;
      });
      pending.catch(() => {});
      const image: FakeImage = {
        src: url,
        loaded: pending,
        disposed: false,
        bitmap: async () => ({ width: 1, height: 1, close: () => {} }) as ImageBitmap,
        dispose: () => {
          image.disposed = true;
        },
        settle: (outcome) => (outcome === 'ok' ? resolve() : reject(new Error('decode failed'))),
      };
      images.push(image);
      return image;
    },
  });
  const requestedFor = (heroId: string) => images.filter((image) => image.src.includes(`/${heroId}-`));
  const finish = async (heroId: string, outcome: 'ok' | 'fail' = 'ok') => {
    await act(async () => {
      for (const image of requestedFor(heroId)) image.settle(outcome);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
  };
  return { assets, images, requestedFor, finish, advance: (ms: number) => (clock += ms) };
}

describe('createUltimateAssets', () => {
  it('requests the five sheets of a hero and marks it ready once all of them decode', async () => {
    const { assets, images, requestedFor, finish } = harness();
    expect(assets.statusOf('vell')).toBe('idle');
    assets.warm('vell');
    expect(assets.statusOf('vell')).toBe('loading');
    expect(images.map((image) => image.src)).toEqual(['charge', 'launch', 'flight', 'impact', 'dissipate'].map((phase) => `/ultimates/vell-${phase}.webp`));
    expect(assets.getState().ready.has('vell')).toBe(false);
    await finish('vell');
    expect(assets.statusOf('vell')).toBe('ready');
    expect([...assets.getState().ready]).toEqual(['vell']);
    expect(requestedFor('vell')).toHaveLength(5);
  });

  it('does nothing for a hero id with no Ultimate, and requests a ready or loading hero once', async () => {
    const { assets, images, finish } = harness();
    assets.warm('newcomer');
    expect(images).toHaveLength(0);
    assets.warm('vell');
    assets.warm('vell');
    await finish('vell');
    assets.warm('vell');
    expect(images).toHaveLength(5);
  });

  it('loads at most two heroes at once and starts a waiting one when a slot frees', async () => {
    const { assets, requestedFor, finish } = harness();
    for (const heroId of ['vell', 'stitch', 'reeve']) assets.warm(heroId);
    expect(MAX_LOADING_HEROES).toBe(2);
    expect(requestedFor('vell')).toHaveLength(5);
    expect(requestedFor('stitch')).toHaveLength(5);
    expect(requestedFor('reeve')).toHaveLength(0);
    expect(assets.statusOf('reeve')).toBe('idle');
    await finish('vell');
    expect(requestedFor('reeve')).toHaveLength(5);
    expect(assets.statusOf('reeve')).toBe('loading');
  });

  it('marks a hero failed when one sheet rejects, never throws, and does not retry before 60 s', async () => {
    const { assets, images, requestedFor, finish, advance } = harness();
    assets.warm('vell');
    requestedFor('vell')[2]?.settle('fail');
    await finish('vell');
    expect(assets.statusOf('vell')).toBe('failed');
    expect([...assets.getState().failed]).toEqual(['vell']);
    expect(assets.getState().ready.size).toBe(0);
    const before = images.length;
    advance(RETRY_AFTER_MS - 1);
    assets.warm('vell');
    expect(images).toHaveLength(before);
    expect(assets.statusOf('vell')).toBe('failed');
  });

  it('retries a failed hero once after 60 s and clears the failure when it then loads', async () => {
    const { assets, images, finish, advance } = harness();
    assets.warm('vell');
    await finish('vell', 'fail');
    advance(RETRY_AFTER_MS);
    assets.warm('vell');
    expect(images).toHaveLength(10);
    expect(assets.statusOf('vell')).toBe('loading');
    expect(assets.getState().failed.size).toBe(0);
    images.slice(5).forEach((image) => image.settle('ok'));
    await finish('vell');
    expect(assets.statusOf('vell')).toBe('ready');
  });

  const fill = async ({ assets, finish, advance }: ReturnType<typeof harness>) => {
    for (const heroId of NINE.slice(0, MAX_HELD_HEROES)) {
      assets.warm(heroId);
      await finish(heroId);
      advance(10);
    }
  };

  it('holds at most eight heroes and drops the least recently used one that is not playing', async () => {
    const harnessed = harness();
    const { assets, requestedFor, finish, advance } = harnessed;
    expect(MAX_HELD_HEROES).toBe(8);
    await fill(harnessed);
    assets.warm('vell');
    advance(10);
    assets.warm('moss');
    expect(assets.statusOf('stitch')).toBe('idle');
    expect(assets.statusOf('vell')).toBe('ready');
    expect(assets.statusOf('moss')).toBe('loading');
    expect(requestedFor('moss')).toHaveLength(5);
    await finish('moss');
    expect([...assets.getState().ready].sort()).toEqual(['bur', 'ember', 'lume', 'moss', 'rattle', 'reeve', 'shard', 'vell']);
  });

  it('lets go of every file of an evicted hero and of a hero whose load failed', async () => {
    const harnessed = harness();
    const { assets, requestedFor, finish, advance } = harnessed;
    await fill(harnessed);
    assets.warm('vell');
    advance(10);
    assets.warm('moss');
    expect(requestedFor('stitch').every((image) => image.disposed)).toBe(true);
    expect(requestedFor('vell').some((image) => image.disposed)).toBe(false);
    advance(TOUCH_GRACE_MS + 1);
    assets.warm('tide');
    requestedFor('tide')[3]?.settle('fail');
    await finish('tide');
    expect(assets.statusOf('tide')).toBe('failed');
    expect(requestedFor('tide').every((image) => image.disposed)).toBe(true);
  });

  it('never drops a hero that is playing, and waits when every held hero is playing', async () => {
    const harnessed = harness();
    const { assets, requestedFor, advance } = harnessed;
    await fill(harnessed);
    for (const heroId of NINE.slice(0, MAX_HELD_HEROES)) assets.touch(heroId);
    assets.warm('moss');
    expect(requestedFor('moss')).toHaveLength(0);
    expect(assets.statusOf('moss')).toBe('idle');
    advance(TOUCH_GRACE_MS + 1);
    assets.warm('moss');
    expect(requestedFor('moss')).toHaveLength(5);
    expect(assets.statusOf('vell')).toBe('idle');
  });

  it('protects only the touched hero from eviction', async () => {
    const harnessed = harness();
    const { assets } = harnessed;
    await fill(harnessed);
    assets.touch('vell');
    assets.touch('unknown');
    assets.warm('moss');
    expect(assets.statusOf('vell')).toBe('ready');
    expect(assets.statusOf('stitch')).toBe('idle');
  });

  it('decodes a sheet of a ready hero on request, and of no other hero', async () => {
    const { assets, finish } = harness();
    expect(assets.bitmapOf('vell', 'flight')).toBeNull();
    assets.warm('vell');
    expect(assets.bitmapOf('vell', 'flight')).toBeNull();
    await finish('vell');
    await expect(assets.bitmapOf('vell', 'flight')).resolves.toMatchObject({ width: 1 });
  });

  it('notifies once per status change and keeps the state object between changes', async () => {
    const { assets, finish } = harness();
    const listener = vi.fn();
    const unsubscribe = assets.subscribe(listener);
    const first = assets.getState();
    assets.warm('vell');
    expect(listener).not.toHaveBeenCalled();
    expect(assets.getState()).toBe(first);
    await finish('vell');
    expect(listener).toHaveBeenCalledTimes(1);
    const second = assets.getState();
    expect(second).not.toBe(first);
    assets.warm('vell');
    expect(assets.getState()).toBe(second);
    unsubscribe();
    assets.warm('stitch');
    await finish('stitch');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('fetchSheet', () => {
  const close = vi.fn();
  const decode = vi.fn(async () => ({ width: 6144, height: 384, close }) as unknown as ImageBitmap);
  const serve = (response: Partial<Response> | Error) => {
    vi.stubGlobal('createImageBitmap', decode);
    vi.stubGlobal('fetch', vi.fn(async () => (response instanceof Error ? Promise.reject(response) : response)));
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    close.mockClear();
    decode.mockClear();
  });

  it('fetches the file once, checks that it decodes and closes that check, then decodes a fresh copy on each request', async () => {
    const file = new Blob(['webp']);
    serve({ ok: true, blob: async () => file });
    const sheet = fetchSheet('/ultimates/vell-flight.webp');
    await sheet.loaded;
    expect(fetch).toHaveBeenCalledWith('/ultimates/vell-flight.webp', { signal: expect.any(AbortSignal) });
    expect(decode).toHaveBeenCalledWith(file);
    expect(close).toHaveBeenCalledTimes(1);
    await sheet.bitmap();
    await sheet.bitmap();
    expect(decode).toHaveBeenCalledTimes(3);
    expect(fetch).toHaveBeenCalledTimes(1);
    sheet.dispose();
    await expect(sheet.bitmap()).rejects.toThrow('sheet not loaded');
  });

  it('rejects for a missing file, a network error or a file that does not decode, and has nothing to decode then', async () => {
    serve({ ok: false, status: 404 });
    const missing = fetchSheet('/ultimates/vell-flight.webp');
    await expect(missing.loaded).rejects.toThrow('sheet 404');
    await expect(missing.bitmap()).rejects.toThrow('sheet not loaded');
    serve(new Error('offline'));
    await expect(fetchSheet('/ultimates/vell-flight.webp').loaded).rejects.toThrow('offline');
    serve({ ok: true, blob: async () => new Blob(['x']) });
    decode.mockRejectedValueOnce(new Error('bad image'));
    await expect(fetchSheet('/ultimates/vell-flight.webp').loaded).rejects.toThrow('bad image');
  });

  it('aborts a load in flight when it is disposed', async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal('createImageBitmap', decode);
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      return new Promise<Response>(() => {});
    }));
    const sheet = fetchSheet('/ultimates/vell-flight.webp');
    await Promise.resolve();
    sheet.dispose();
    expect(signal?.aborted).toBe(true);
  });
});

describe('the shared loader', () => {
  it('serves the sheets from ui/ultimates beside the bundle and treats a missing decoder as a failure', async () => {
    expect(ULTIMATE_BASE_URL).toMatch(/\/ultimates\/$/);
    const { result } = renderHook(() => useUltimateAssets());
    const initial = result.current;
    expect(initial.ready.size).toBe(0);
    expect(ultimateStatusOf('vell')).toBe('idle');
    touchUltimate('vell');
    expect(ultimateBitmapOf('vell', 'charge')).toBeNull();
    act(() => warmUltimate('vell'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(ultimateStatusOf('vell')).toBe('failed');
    expect(result.current.failed.has('vell')).toBe(true);
    expect(result.current).not.toBe(initial);
  });
});
