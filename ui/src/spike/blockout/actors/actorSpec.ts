// SPECTER-SPIKE-ONLY: T09 actor description (FP-44). Pure: which approved sprite an entity wears, how big it is and where it stands.
import type { ArenaSceneFrame, FrameSpecter, FrameTask } from '../../../arena/frame/sceneFrame.ts';
import { MINION_DURATIONS_MS } from '../../../arena/AnimatedMinion.tsx';
import type { MinionType } from '../../../arena/AnimatedMinion.tsx';
import { HERO_SIZE_PX, MINION_BASE_PX, MINION_SCALE } from '../../../arena/minionSize.ts';
import { anchorOf, heroSpriteKey, idleMsOf } from '../../../specters/heroes.ts';
import type { ActorKind } from '../nav/assignment.ts';

/** The patchbrute is drawn at this fixed size in the 2D Arena (`.sa-token--encounter .sa-minion`). */
const BRUTE_SIZE_PX = 34;
/** The minion's `transform-origin` in `arena.css` is the only anchor the 2D Arena gives it. */
const MINION_ANCHORS: Readonly<Record<MinionType, readonly [number, number]>> = { patchling: [0.53, 0.9], patchbrute: [0.56, 0.9] };

/**
 * Edge of a hero's square sprite plane, calibrated (FP-44) to the 2D Arena at fit on a 1440 px wide window: the hero image is 40.5 px
 * on a 1316 px map. The CSS hero size is a fixed pixel size, so the ratio moves with the window (2.87 at 1920 px, 4.18 at 1024 px);
 * the native 44 px on the 1672 px map would be 2.63. The figure fills about 0.81 of the square, so a hero stands about 2.5 units tall.
 */
export const HERO_PLANE_UNITS = 3.08;

/** World units for a length that the 2D Arena draws in CSS pixels, keeping the hero-to-minion size ratio of the 2D scene. */
export const pxToWorld = (px: number): number => (px / HERO_SIZE_PX) * HERO_PLANE_UNITS;

export const minionKey = (minion: MinionType): string => `minion-${minion}-sprite`;
export const minionOf = (task: Pick<FrameTask, 'size'>): MinionType => (task.size === 'encounter' ? 'patchbrute' : 'patchling');

export type ActorSpec = {
  id: string;
  kind: ActorKind;
  /** The scene-assets key, or null when the entity has nothing to wear (a Bot with no hero). */
  artKey: string | null;
  /** Bot name for a Bot. Tasks carry no label in the canvas: their titles live in the List and the inspector. */
  label: string | null;
  /** Edge of the square plane in world units. */
  size: number;
  /** Where the sprite stands, as a fraction of its width and height from the top left. Applied once, as the plane's pivot. */
  anchor: readonly [number, number];
  idleMs: number;
  minion: MinionType | null;
};

export function specterSpec(specter: FrameSpecter): ActorSpec {
  const hero = specter.heroId;
  return {
    id: specter.bindingId,
    kind: 'specter',
    artKey: hero === null ? null : heroSpriteKey(hero),
    label: specter.displayName,
    size: HERO_PLANE_UNITS,
    anchor: hero === null ? anchorOf('') : anchorOf(hero),
    idleMs: hero === null ? idleMsOf('') : idleMsOf(hero),
    minion: null,
  };
}

export function taskSpec(task: FrameTask): ActorSpec {
  const minion = minionOf(task);
  const px = minion === 'patchbrute' ? BRUTE_SIZE_PX : MINION_BASE_PX * MINION_SCALE[task.sizeClass];
  return { id: task.taskId, kind: 'task', artKey: minionKey(minion), label: null, size: pxToWorld(px), anchor: MINION_ANCHORS[minion], idleMs: MINION_DURATIONS_MS[minion].idle, minion };
}

/** The spec of one frame entity, or undefined when the frame does not carry it. */
export function specOf(frame: ArenaSceneFrame, id: string): ActorSpec | undefined {
  const specter = frame.specters.find((entry) => entry.bindingId === id);
  if (specter !== undefined) return specterSpec(specter);
  const task = frame.tasks.find((entry) => entry.taskId === id);
  return task === undefined ? undefined : taskSpec(task);
}

/** Plane-local offset that puts the anchor at the origin: the one place the anchor is applied. */
export const pivotOffset = (anchor: readonly [number, number], size: number): { x: number; y: number } => ({ x: (0.5 - anchor[0]) * size, y: (anchor[1] - 0.5) * size });
