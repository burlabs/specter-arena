import { useSyncExternalStore } from 'react';
import { ULTIMATE_PHASES, ultimateSheetUrl } from './ultimateManifest';
import { ultimateTimingOf } from './ultimateTiming';

/** A hero's five sheets are held decoded, about 35 MB. This many heroes at most: two playing and two warmed ahead. */
export const MAX_HELD_HEROES = 4;
/** Sheets of at most this many heroes are requested at once; the host serves 8 files at a time and each hero is 5. */
export const MAX_LOADING_HEROES = 2;
/** A hero whose sheets failed is tried again once after this long. */
export const RETRY_AFTER_MS = 60_000;
/** A hero that was `touch`ed this recently is never evicted; the layer touches a hero on every render of its Ultimate. */
export const TOUCH_GRACE_MS = 5_000;

export type UltimateAssetStatus = 'idle' | 'loading' | 'ready' | 'failed';

/** The part of an `Image` the loader uses, so a test can stand in for it. */
export interface SheetImage {
  src: string;
  decode: () => Promise<void>;
}

export interface UltimateAssetState {
  /** Heroes whose five sheets are all decoded. */
  ready: ReadonlySet<string>;
  /** Heroes whose sheets failed and that are waiting for the retry time. */
  failed: ReadonlySet<string>;
}

export interface UltimateAssets {
  /** Starts loading a hero's five sheets, now or as soon as a loading slot is free. A ready, loading or recently failed hero is left alone. */
  warm: (heroId: string) => void;
  /** Marks a hero as playing, so it is not the one evicted. */
  touch: (heroId: string) => void;
  statusOf: (heroId: string) => UltimateAssetStatus;
  subscribe: (listener: () => void) => () => void;
  /** The same object until a status changes. */
  getState: () => UltimateAssetState;
}

interface Options {
  /** Ends in a slash. */
  baseUrl: string;
  makeImage: () => SheetImage;
  now: () => number;
}

interface Held {
  status: 'loading' | 'ready';
  images: SheetImage[];
  usedAtMs: number;
  touchedAtMs: number;
}

/**
 * Loads each hero's five sheets as `Image` objects, never with `fetch` and never into a blob URL, so the browser's own cache
 * and decoder do the work and dropping the references frees the memory. At most `MAX_HELD_HEROES` heroes are held; the least
 * recently used one that is not playing is dropped to make room. A failure is state, never an exception.
 */
export function createUltimateAssets({ baseUrl, makeImage, now }: Options): UltimateAssets {
  const held = new Map<string, Held>();
  const failedAt = new Map<string, number>();
  const queue: string[] = [];
  const listeners = new Set<() => void>();
  let state: UltimateAssetState = { ready: new Set(), failed: new Set() };

  const publish = () => {
    const ready = new Set([...held].filter(([, entry]) => entry.status === 'ready').map(([heroId]) => heroId));
    const failed = new Set(failedAt.keys());
    const same = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((id) => b.has(id));
    if (same(ready, state.ready) && same(failed, state.failed)) return;
    state = { ready, failed };
    for (const listener of [...listeners]) listener();
  };

  const loadingCount = () => [...held.values()].filter((entry) => entry.status === 'loading').length;

  const evictable = (): string | undefined => {
    const cutoff = now() - TOUCH_GRACE_MS;
    return [...held]
      .filter(([, entry]) => entry.status === 'ready' && entry.touchedAtMs < cutoff)
      .sort((a, b) => a[1].usedAtMs - b[1].usedAtMs)[0]?.[0];
  };

  const settle = (heroId: string, entry: Held, outcome: 'ready' | 'failed') => {
    if (held.get(heroId) !== entry) return;
    if (outcome === 'ready') {
      entry.status = 'ready';
    } else {
      held.delete(heroId);
      failedAt.set(heroId, now());
    }
    pump();
    publish();
  };

  const start = (heroId: string) => {
    const entry: Held = { status: 'loading', images: [], usedAtMs: now(), touchedAtMs: 0 };
    held.set(heroId, entry);
    const loads = ULTIMATE_PHASES.map((phase) => {
      const image = makeImage();
      entry.images.push(image);
      image.src = ultimateSheetUrl(baseUrl, heroId, phase);
      return Promise.resolve()
        .then(() => image.decode())
        .then(() => true)
        .catch(() => false);
    });
    void Promise.all(loads).then((results) => settle(heroId, entry, results.every(Boolean) ? 'ready' : 'failed'));
  };

  const pump = () => {
    while (queue.length > 0 && loadingCount() < MAX_LOADING_HEROES) {
      const heroId = queue[0] as string;
      if (held.size >= MAX_HELD_HEROES) {
        const victim = evictable();
        if (victim === undefined) return;
        held.delete(victim);
      }
      queue.shift();
      start(heroId);
    }
  };

  return {
    warm(heroId) {
      if (ultimateTimingOf(heroId) === null) return;
      const entry = held.get(heroId);
      if (entry !== undefined) {
        entry.usedAtMs = now();
        return;
      }
      const failed = failedAt.get(heroId);
      if (failed !== undefined) {
        if (now() - failed < RETRY_AFTER_MS) return;
        failedAt.delete(heroId);
      }
      if (!queue.includes(heroId)) queue.push(heroId);
      pump();
      publish();
    },
    touch(heroId) {
      const entry = held.get(heroId);
      if (entry === undefined) return;
      entry.usedAtMs = now();
      entry.touchedAtMs = now();
    },
    statusOf(heroId) {
      const entry = held.get(heroId);
      if (entry !== undefined) return entry.status;
      return failedAt.has(heroId) ? 'failed' : 'idle';
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getState: () => state,
  };
}

/**
 * Where the sheets are served from: `ui/ultimates/` beside `ui/dist/`. The relative path is built at run time so the bundler
 * leaves it alone instead of copying or inlining the sheets into `ui/dist`.
 */
export const ULTIMATE_BASE_URL = new URL(['..', 'ultimates', ''].join('/'), import.meta.url).href;

const defaultAssets = createUltimateAssets({ baseUrl: ULTIMATE_BASE_URL, makeImage: () => new Image(), now: () => Date.now() });

export const warmUltimate = (heroId: string): void => defaultAssets.warm(heroId);
export const touchUltimate = (heroId: string): void => defaultAssets.touch(heroId);
export const ultimateStatusOf = (heroId: string): UltimateAssetStatus => defaultAssets.statusOf(heroId);

/** The ready and failed hero sets of the shared loader. Their identity changes only when a status does. */
export function useUltimateAssets(): UltimateAssetState {
  return useSyncExternalStore(defaultAssets.subscribe, defaultAssets.getState, defaultAssets.getState);
}
