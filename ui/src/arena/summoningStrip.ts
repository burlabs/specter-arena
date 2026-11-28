import { useEffect, useSyncExternalStore } from 'react';
import { SUMMON } from './summoning';

export type SummoningStripStatus = 'idle' | 'loading' | 'ready' | 'failed';

export interface SummoningStripState {
  status: SummoningStripStatus;
  /** The strip's same-origin URL once it is decoded, else null. */
  url: string | null;
}

/** The part of an `Image` the loader uses, so a test can stand in for it. */
export interface StripImage {
  src: string;
  decode: () => Promise<void>;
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
  makeImage: () => StripImage;
}

/**
 * Loads the strip as an `Image`, never with `fetch`, so the browser's own cache and decoder do the work. One request serves every
 * caller. A failure is state, never an exception, and is not remembered: the next `load` tries again.
 */
export function createSummoningStrip({ baseUrl, makeImage }: Options): SummoningStrip {
  const listeners = new Set<() => void>();
  let state: SummoningStripState = { status: 'idle', url: null };
  let held: StripImage | null = null;

  const publish = (next: SummoningStripState) => {
    state = next;
    for (const listener of [...listeners]) listener();
  };

  return {
    load() {
      if (state.status === 'loading' || state.status === 'ready') return;
      const url = `${baseUrl}${SUMMON.file}`;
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

/** The shared strip's state. Calling this on a mount starts the one request, so it doubles as the prefetch. */
export function useSummoningStrip(): SummoningStripState {
  useEffect(() => {
    defaultStrip.load();
  }, []);
  return useSyncExternalStore(defaultStrip.subscribe, defaultStrip.getState, defaultStrip.getState);
}
