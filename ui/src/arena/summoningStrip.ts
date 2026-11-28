import { useEffect, useSyncExternalStore } from 'react';
import { SUMMON } from './summoning';
import type { SheetImage } from './ultimateAssets';

export type SummoningStripStatus = 'idle' | 'loading' | 'ready' | 'failed';

export interface SummoningStripState {
  status: SummoningStripStatus;
  /** The strip's same-origin URL once it is decoded, else null. */
  url: string | null;
}

export interface SummoningStrip {
  /** Starts the one request, unless it is loading or ready. A failed strip is requested again. */
  load: () => void;
  subscribe: (listener: () => void) => () => void;
  /** The same object until the status changes. */
  getState: () => SummoningStripState;
}

interface Options {
  /** Ends in a slash. */
  baseUrl: string;
  makeImage: () => SheetImage;
}

/**
 * Loads the strip as an `Image`, never with `fetch`, so the browser's own cache and decoder do the work. One request serves every
 * caller. A failure is state, never an exception, and is not remembered: the next `load` tries again.
 */
export function createSummoningStrip({ baseUrl, makeImage }: Options): SummoningStrip {
  const listeners = new Set<() => void>();
  let state: SummoningStripState = { status: 'idle', url: null };
  let held: SheetImage | null = null;

  const publish = (next: SummoningStripState) => {
    state = next;
    for (const listener of [...listeners]) listener();
  };

  return {
    load() {
      if (state.status === 'loading' || state.status === 'ready') return;
      const url = `${baseUrl}${SUMMON.key}.png`;
      const image = makeImage();
      held = image;
      publish({ status: 'loading', url: null });
      image.src = url;
      void Promise.resolve()
        .then(() => image.decode())
        .then(
          () => {
            if (held === image) publish({ status: 'ready', url });
          },
          () => {
            if (held === image) publish({ status: 'failed', url: null });
          },
        );
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getState: () => state,
  };
}

/**
 * Where the strip is served from: `ui/summoning/` beside `ui/dist/`. The relative path is built at run time so the bundler leaves
 * it alone instead of copying or inlining the strip into `ui/dist`.
 */
export const SUMMONING_BASE_URL = new URL(['..', 'summoning', ''].join('/'), import.meta.url).href;

const defaultStrip = createSummoningStrip({ baseUrl: SUMMONING_BASE_URL, makeImage: () => new Image() });

/** The shared strip's state. While `enabled`, mounting starts the one request, so it doubles as the prefetch; with motion off nothing is requested. */
export function useSummoningStrip(enabled = true): SummoningStripState {
  useEffect(() => {
    if (enabled) defaultStrip.load();
  }, [enabled]);
  return useSyncExternalStore(defaultStrip.subscribe, defaultStrip.getState, defaultStrip.getState);
}
