import { SRGBColorSpace, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createArtStore, makeTexture } from './artStore.ts';

const art = { url: 'blob:x', width: 512, height: 512 };
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createArtStore', () => {
  it('requests a key once, reports loading, then the texture', async () => {
    const source = vi.fn(async () => art);
    const texture = new Texture();
    const onChange = vi.fn();
    const store = createArtStore(source, onChange, async () => texture);
    expect(store.state('hero-reeve-sprite')).toEqual({ status: 'loading' });
    expect(store.state('hero-reeve-sprite')).toEqual({ status: 'loading' });
    await flush();
    expect(source).toHaveBeenCalledTimes(1);
    expect(store.state('hero-reeve-sprite')).toEqual({ status: 'ready', texture });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('remembers a failure as the key state and never asks again', async () => {
    const source = vi.fn(async () => {
      throw new Error('403');
    });
    const store = createArtStore(source, vi.fn());
    store.state('hero-vell-sprite');
    await flush();
    expect(store.state('hero-vell-sprite')).toEqual({ status: 'failed' });
    expect(store.state('hero-vell-sprite')).toEqual({ status: 'failed' });
    expect(source).toHaveBeenCalledTimes(1);
  });

  it('treats a texture that cannot be made as a failure', async () => {
    const store = createArtStore(async () => art, vi.fn(), async () => {
      throw new Error('decode');
    });
    store.state('k');
    await flush();
    expect(store.state('k').status).toBe('failed');
  });

  it('has nothing to show without a source', () => {
    expect(createArtStore(undefined, vi.fn()).state('k')).toEqual({ status: 'failed' });
  });

  it('disposes its textures and drops late arrivals after dispose', async () => {
    const early = new Texture();
    const late = new Texture();
    const disposeEarly = vi.spyOn(early, 'dispose');
    const disposeLate = vi.spyOn(late, 'dispose');
    const onChange = vi.fn();
    let release: (value: typeof art) => void = () => undefined;
    const store = createArtStore(
      (key) => (key === 'early' ? Promise.resolve(art) : new Promise((resolve) => (release = resolve))),
      onChange,
      async (url) => (url === 'blob:x' ? early : late),
    );
    store.state('early');
    await flush();
    store.state('late');
    store.dispose();
    expect(disposeEarly).toHaveBeenCalled();
    release({ ...art, url: 'blob:late' });
    await flush();
    expect(disposeLate).toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('makeTexture', () => {
  it('reads sRGB and premultiplies alpha', async () => {
    const { TextureLoader } = await import('three');
    const loaded = new Texture();
    const spy = vi.spyOn(TextureLoader.prototype, 'loadAsync').mockResolvedValue(loaded as never);
    const texture = await makeTexture('blob:y');
    expect(texture.colorSpace).toBe(SRGBColorSpace);
    expect(texture.premultiplyAlpha).toBe(true);
    spy.mockRestore();
  });
});
