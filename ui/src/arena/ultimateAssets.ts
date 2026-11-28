import { useSyncExternalStore } from 'react';
import { ULTIMATE_PHASES, ultimateSheetUrl } from './ultimateManifest';
import type { UltimatePhase } from './ultimateManifest';
import { ultimateTimingOf } from './ultimateTiming';

/** A hero's five sheets are held as encoded files, about 1.1 MB, so this many heroes are held at once and a busy Arena does not fetch them again and again. */
export const MAX_HELD_HEROES = 8;
/** Sheets of at most this many heroes are requested at once; the host serves 8 files at a time and each hero is 5. */
export const MAX_LOADING_HEROES = 2;
/** A hero whose sheets failed is tried again once after this long. */
export const RETRY_AFTER_MS = 60_000;
/** A hero that was `touch`ed this recently is never evicted; the layer touches a hero on every render of its Ultimate. */
export const TOUCH_GRACE_MS = 5_000;

export type UltimateAssetStatus = 'idle' | 'loading' | 'ready' | 'failed';

/** The part of an `Image` an image loader uses, so a test can stand in for it. The summoning strip loads its one image this way. */
export interface SheetImage {
  src: string;
  decode: () => Promise<void>;
}

/** One sheet file the loader holds, so a test can stand in for it. */
export interface SheetSource {
  /** Resolves once the file is here and decodes; rejects when it is missing or cannot be decoded. */
  loaded: Promise<void>;
  /** A fresh decoded copy of the sheet. Whoever takes it closes it. */
  bitmap: () => Promise<ImageBitmap>;
  /** Stops a load in flight and lets go of the file. */
  dispose: () => void;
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
  /** Decodes one sheet of a ready hero for a playing Ultimate, or `null` when the hero is not ready. */
  bitmapOf: (heroId: string, phase: UltimatePhase) => Promise<ImageBitmap> | null;
  statusOf: (heroId: string) => UltimateAssetStatus;
  subscribe: (listener: () => void) => () => void;
  /** The same object until a status changes. */
  getState: () => UltimateAssetState;
}

interface Options {
  /** Ends in a slash. */
  baseUrl: string;
  makeSheet: (url: string) => SheetSource;
  now: () => number;
}

interface Held {
  status: 'loading' | 'ready';
  sheets: SheetSource[];
  usedAtMs: number;
  touchedAtMs: number;
}

/**
 * Holds each hero's five sheets as encoded files and decodes a sheet only for an Ultimate that plays it. Decoded pixels then
 * live exactly as long as the playing Ultimate, instead of in the browser's image cache, which keeps every decoded `Image`
 * and gives none of it back. At most `MAX_HELD_HEROES` heroes are held; the least recently used one that is not playing is
 * dropped to make room. A failure is state, never an exception.
 */
export function createUltimateAssets({ baseUrl, makeSheet, now }: Options): UltimateAssets {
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

  const drop = (heroId: string) => {
    for (const sheet of held.get(heroId)?.sheets ?? []) sheet.dispose();
    held.delete(heroId);
  };

  const settle = (heroId: string, entry: Held, outcome: 'ready' | 'failed') => {
    if (held.get(heroId) !== entry) return;
    if (outcome === 'ready') {
      entry.status = 'ready';
    } else {
      drop(heroId);
      failedAt.set(heroId, now());
    }
    pump();
    publish();
  };

  const start = (heroId: string) => {
    const entry: Held = { status: 'loading', sheets: [], usedAtMs: now(), touchedAtMs: 0 };
    held.set(heroId, entry);
    const loads = ULTIMATE_PHASES.map((phase) => {
      const sheet = makeSheet(ultimateSheetUrl(baseUrl, heroId, phase));
      entry.sheets.push(sheet);
      return sheet.loaded.then(
        () => true,
        () => false,
      );
    });
    void Promise.all(loads).then((results) => settle(heroId, entry, results.every(Boolean) ? 'ready' : 'failed'));
  };

  const pump = () => {
    while (queue.length > 0 && loadingCount() < MAX_LOADING_HEROES) {
      const heroId = queue[0] as string;
      if (held.size >= MAX_HELD_HEROES) {
        const victim = evictable();
        if (victim === undefined) return;
        drop(victim);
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
    bitmapOf(heroId, phase) {
      const entry = held.get(heroId);
      if (entry?.status !== 'ready') return null;
      entry.usedAtMs = now();
      return (entry.sheets[ULTIMATE_PHASES.indexOf(phase)] as SheetSource).bitmap();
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

/** Fetches a sheet file and checks once that it decodes. The check's pixels are closed at once; only the encoded file is kept. */
export function fetchSheet(url: string): SheetSource {
  const abort = new AbortController();
  let file: Blob | null = null;
  const loaded = Promise.resolve()
    .then(() => fetch(url, { signal: abort.signal }))
    .then((response) => {
      if (!response.ok) throw new Error(`sheet ${response.status}`);
      return response.blob();
    })
    .then(async (blob) => {
      (await createImageBitmap(blob)).close();
      file = blob;
    });
  return {
    loaded,
    bitmap: () => (file === null ? Promise.reject(new Error('sheet not loaded')) : createImageBitmap(file)),
    dispose: () => {
      abort.abort();
      file = null;
    },
  };
}

const defaultAssets = createUltimateAssets({ baseUrl: ULTIMATE_BASE_URL, makeSheet: fetchSheet, now: () => Date.now() });

export const warmUltimate = (heroId: string): void => defaultAssets.warm(heroId);
export const touchUltimate = (heroId: string): void => defaultAssets.touch(heroId);
export const ultimateBitmapOf = (heroId: string, phase: UltimatePhase): Promise<ImageBitmap> | null => defaultAssets.bitmapOf(heroId, phase);
export const ultimateStatusOf = (heroId: string): UltimateAssetStatus => defaultAssets.statusOf(heroId);

/** The ready and failed hero sets of the shared loader. Their identity changes only when a status does. */
export function useUltimateAssets(): UltimateAssetState {
  return useSyncExternalStore(defaultAssets.subscribe, defaultAssets.getState, defaultAssets.getState);
}
