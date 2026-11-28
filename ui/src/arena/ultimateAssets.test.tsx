import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MAX_HELD_HEROES, MAX_LOADING_HEROES, RETRY_AFTER_MS, TOUCH_GRACE_MS, ULTIMATE_BASE_URL, createUltimateAssets, touchUltimate, ultimateStatusOf, useUltimateAssets, warmUltimate } from './ultimateAssets';
import type { SheetImage } from './ultimateAssets';

interface FakeImage extends SheetImage {
  settle: (outcome: 'ok' | 'fail') => void;
}

function harness() {
  const images: FakeImage[] = [];
  let clock = 1_000_000;
  const assets = createUltimateAssets({
    baseUrl: '/ultimates/',
    now: () => clock,
    makeImage: () => {
      let resolve: () => void = () => {};
      let reject: (error: Error) => void = () => {};
      const pending = new Promise<void>((ok, fail) => {
        resolve = ok;
        reject = fail;
      });
      pending.catch(() => {});
      const image: FakeImage = { src: '', decode: () => pending, settle: (outcome) => (outcome === 'ok' ? resolve() : reject(new Error('decode failed'))) };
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

  it('holds at most four heroes and drops the least recently used one that is not playing', async () => {
    const { assets, requestedFor, finish, advance } = harness();
    expect(MAX_HELD_HEROES).toBe(4);
    for (const heroId of ['vell', 'stitch', 'reeve', 'rattle']) {
      assets.warm(heroId);
      await finish(heroId);
      advance(10);
    }
    assets.warm('vell');
    advance(10);
    assets.warm('ember');
    expect(assets.statusOf('stitch')).toBe('idle');
    expect(assets.statusOf('vell')).toBe('ready');
    expect(assets.statusOf('ember')).toBe('loading');
    expect(requestedFor('ember')).toHaveLength(5);
    await finish('ember');
    expect([...assets.getState().ready].sort()).toEqual(['ember', 'rattle', 'reeve', 'vell']);
  });

  it('drops its references to an evicted hero without touching their source, so the browser keeps its cached copy', async () => {
    const { assets, requestedFor, finish, advance } = harness();
    for (const heroId of ['vell', 'stitch', 'reeve', 'rattle']) {
      assets.warm(heroId);
      await finish(heroId);
      advance(10);
    }
    const stitch = requestedFor('stitch');
    assets.warm('vell');
    advance(10);
    assets.warm('ember');
    expect(assets.statusOf('stitch')).toBe('idle');
    expect(stitch.map((image) => image.src)).toEqual(['charge', 'launch', 'flight', 'impact', 'dissipate'].map((phase) => `/ultimates/stitch-${phase}.webp`));
  });

  it('never drops a hero that is playing, and waits when every held hero is playing', async () => {
    const { assets, requestedFor, finish, advance } = harness();
    for (const heroId of ['vell', 'stitch', 'reeve', 'rattle']) {
      assets.warm(heroId);
      await finish(heroId);
      advance(10);
    }
    for (const heroId of ['vell', 'stitch', 'reeve', 'rattle']) assets.touch(heroId);
    assets.warm('ember');
    expect(requestedFor('ember')).toHaveLength(0);
    expect(assets.statusOf('ember')).toBe('idle');
    advance(TOUCH_GRACE_MS + 1);
    assets.warm('ember');
    expect(requestedFor('ember')).toHaveLength(5);
    expect(assets.statusOf('vell')).toBe('idle');
  });

  it('protects only the touched hero from eviction', async () => {
    const { assets, finish, advance } = harness();
    for (const heroId of ['vell', 'stitch', 'reeve', 'rattle']) {
      assets.warm(heroId);
      await finish(heroId);
      advance(10);
    }
    assets.touch('vell');
    assets.touch('unknown');
    assets.warm('ember');
    expect(assets.statusOf('vell')).toBe('ready');
    expect(assets.statusOf('stitch')).toBe('idle');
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

describe('the shared loader', () => {
  it('serves the sheets from ui/ultimates beside the bundle and treats a missing decoder as a failure', async () => {
    expect(ULTIMATE_BASE_URL).toMatch(/\/ultimates\/$/);
    const { result } = renderHook(() => useUltimateAssets());
    const initial = result.current;
    expect(initial.ready.size).toBe(0);
    expect(ultimateStatusOf('vell')).toBe('idle');
    touchUltimate('vell');
    act(() => warmUltimate('vell'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(ultimateStatusOf('vell')).toBe('failed');
    expect(result.current.failed.has('vell')).toBe(true);
    expect(result.current).not.toBe(initial);
  });
});
