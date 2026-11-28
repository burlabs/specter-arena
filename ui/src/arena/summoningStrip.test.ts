import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SUMMONING_BASE_URL, createSummoningStrip, useSummoningStrip } from './summoningStrip';
import type { SheetImage } from './ultimateAssets';

interface FakeImage extends SheetImage {
  settle: (outcome: 'ok' | 'fail') => void;
}

function harness() {
  const images: FakeImage[] = [];
  const strip = createSummoningStrip({
    baseUrl: '/apps/test/ui/summoning/',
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
  const finish = async (outcome: 'ok' | 'fail') => {
    await act(async () => {
      images.at(-1)?.settle(outcome);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
  };
  return { strip, images, finish };
}

describe('createSummoningStrip', () => {
  it('starts idle, requests the strip from the injected base and is ready once decoded', async () => {
    const { strip, images, finish } = harness();
    expect(strip.getState()).toEqual({ status: 'idle', url: null });
    strip.load();
    expect(images).toHaveLength(1);
    expect(images[0]?.src).toBe('/apps/test/ui/summoning/abyssal-summoning-strip.png');
    expect(strip.getState().status).toBe('loading');
    await finish('ok');
    expect(strip.getState()).toEqual({ status: 'ready', url: '/apps/test/ui/summoning/abyssal-summoning-strip.png' });
  });

  it('makes one request for many callers, while loading and after it is ready', async () => {
    const { strip, images, finish } = harness();
    for (let call = 0; call < 5; call += 1) strip.load();
    expect(images).toHaveLength(1);
    await finish('ok');
    for (let call = 0; call < 5; call += 1) strip.load();
    expect(images).toHaveLength(1);
  });

  it('reports a failure without throwing, does not remember it, and tries again on the next load', async () => {
    const { strip, images, finish } = harness();
    strip.load();
    await finish('fail');
    expect(strip.getState()).toEqual({ status: 'failed', url: null });
    strip.load();
    expect(images).toHaveLength(2);
    expect(strip.getState().status).toBe('loading');
    await finish('ok');
    expect(strip.getState().status).toBe('ready');
  });

  it('stays loading, without throwing, when the decode never settles, and one more load does not ask again', () => {
    const { strip, images } = harness();
    strip.load();
    strip.load();
    expect(strip.getState()).toEqual({ status: 'loading', url: null });
    expect(images).toHaveLength(1);
  });

  it('reports a failure when the decode throws at once, as well as when it rejects later', async () => {
    const images: { src: string; decode: () => Promise<void> }[] = [];
    const strip = createSummoningStrip({
      baseUrl: '/b/',
      makeImage: () => {
        const image = {
          src: '',
          decode: (): Promise<void> => {
            throw new Error('decode threw');
          },
        };
        images.push(image);
        return image;
      },
    });
    strip.load();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(strip.getState()).toEqual({ status: 'failed', url: null });
  });

  it('notifies subscribers on each change and not after they unsubscribe', async () => {
    const { strip, finish } = harness();
    let calls = 0;
    const unsubscribe = strip.subscribe(() => (calls += 1));
    strip.load();
    await finish('ok');
    expect(calls).toBe(2);
    unsubscribe();
    strip.load();
    expect(calls).toBe(2);
  });
});

describe('useSummoningStrip', () => {
  it('requests nothing while motion is off', () => {
    const before = vi.spyOn(globalThis, 'Image');
    renderHook(() => useSummoningStrip(false));
    expect(before).not.toHaveBeenCalled();
  });

  it('reads the shared strip and starts its request on mount, from a base beside ui/dist', () => {
    expect(SUMMONING_BASE_URL).toMatch(/\/summoning\/$/);
    const { result } = renderHook(() => useSummoningStrip());
    expect(['loading', 'failed', 'ready']).toContain(result.current.status);
  });
});
