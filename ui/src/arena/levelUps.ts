import type { SceneModel, XpReading } from './sceneModel';

/** The shared empty result: no Specter has a level-up accent. */
export const NO_LEVEL_UPS: ReadonlyMap<string, number> = new Map();

export interface LevelSnapshot {
  level: number;
  reading: XpReading;
}

export interface LevelUpContext {
  /** The tab stayed visible from the previous scene to this one. */
  visibleSincePrev: boolean;
  /** Time between the two scenes, measured on the browser clock. */
  gapMs: number;
  pollMs: number;
}

export const levelSnapshotsOf = (scene: SceneModel): ReadonlyMap<string, LevelSnapshot> =>
  new Map(scene.specters.map((specter) => [specter.bindingId, { level: specter.level, reading: specter.xpReading }]));

/**
 * The bindings whose level the user watched go up: both readings are `ready` and the new level is a higher integer.
 * A level read for the first time, after a hidden tab or a long gap, or from a placeholder (`loading`, `failed`) is never one.
 */
export function nextLevelUps(prev: ReadonlyMap<string, LevelSnapshot> | null, next: ReadonlyMap<string, LevelSnapshot>, ctx: LevelUpContext): string[] {
  if (prev === null || !ctx.visibleSincePrev || ctx.gapMs > 2 * ctx.pollMs) return [];
  return [...next]
    .filter(([bindingId, now]) => {
      const was = prev.get(bindingId);
      return was !== undefined && was.reading === 'ready' && now.reading === 'ready' && Number.isInteger(was.level) && Number.isInteger(now.level) && now.level > was.level;
    })
    .map(([bindingId]) => bindingId)
    .sort();
}
