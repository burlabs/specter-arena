// SPECTER-SPIKE-ONLY: T09 art store (FP-44). One texture per scene-asset key, one state per key, no retry loop.
import { SRGBColorSpace, TextureLoader } from 'three';
import type { Texture } from 'three';

export type ArtSource = (key: string) => Promise<{ url: string; width: number; height: number }>;
export type ArtState = { status: 'loading' } | { status: 'ready'; texture: Texture } | { status: 'failed' };
export type TextureMaker = (url: string) => Promise<Texture>;

/** sRGB so the approved colours reach the screen unchanged, premultiplied so a transparent edge adds no dark or light fringe. */
export const makeTexture: TextureMaker = async (url) => {
  const texture = await new TextureLoader().loadAsync(url);
  texture.colorSpace = SRGBColorSpace;
  texture.premultiplyAlpha = true;
  texture.needsUpdate = true;
  return texture;
};

const LOADING: ArtState = { status: 'loading' };
const FAILED: ArtState = { status: 'failed' };

/**
 * A key is requested once. A failure is remembered as the key's state for the life of the store, so an actor falls back to its
 * placeholder once and never flickers between art and placeholder. `onChange` fires when a key settles.
 */
export function createArtStore(source: ArtSource | undefined, onChange: () => void, make: TextureMaker = makeTexture) {
  const states = new Map<string, ArtState>();
  let disposed = false;
  const settle = (key: string, state: ArtState) => {
    if (disposed) {
      if (state.status === 'ready') state.texture.dispose();
      return;
    }
    states.set(key, state);
    onChange();
  };
  return {
    state(key: string): ArtState {
      const known = states.get(key);
      if (known !== undefined) return known;
      if (source === undefined) return FAILED;
      states.set(key, LOADING);
      void source(key)
        .then((art) => make(art.url))
        .then(
          (texture) => settle(key, { status: 'ready', texture }),
          () => settle(key, FAILED),
        );
      return LOADING;
    },
    dispose() {
      disposed = true;
      for (const state of states.values()) if (state.status === 'ready') state.texture.dispose();
      states.clear();
    },
  };
}
