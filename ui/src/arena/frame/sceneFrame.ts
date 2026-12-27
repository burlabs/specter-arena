import type { HeroId, TaskSizeClassV1, TaskStateV1 } from '../../contracts/types';
import { resolveAbilities } from '../abilityEligibility';
import type { AbilityResolution, EligibilityMode } from '../abilityEligibility';
import type { ExchangeSnapshot } from '../exchangePlanner';
import { ARENA_INTRINSIC } from '../mapLayout';
import type { PresentationCue } from '../PresentationCueLayer';
import type { Placement, Point } from '../sceneLayout';
import type { SceneModel, SceneSpecter, XpReading } from '../sceneModel';
import { selectionId } from '../selection';
import type { ArenaSelection } from '../selection';
import type { SummonSlot } from '../summoning';

/** The frame's source mode is the eligibility mode, so a frame's abilities and its clock can never disagree about which mode it is. */
export type FrameMode = EligibilityMode;
export type SpecterMotion = 'idle' | 'attack' | 'cast' | 'ultimate' | 'flinch';
export type TaskMotion = 'idle' | 'hit' | 'counter' | 'celebrating';

export interface FrameSpecter {
  bindingId: string;
  heroId: HeroId | null;
  displayName: string;
  condition: SceneSpecter['condition'];
  engagedTaskIds: readonly string[];
  /** The level the app already read. Meaningful only when `levelReading` is `ready`. */
  level: number;
  levelReading: XpReading;
  abilities: AbilityResolution;
  /** Map-normalised point (0 to 1), or null for a Bot with no drawn Specter yet. */
  placement: Point | null;
  summon: Pick<SummonSlot, 'startMs' | 'endMs'> | null;
  motion: SpecterMotion;
}

export interface FrameTask {
  taskId: string;
  title: string;
  size: 'minion' | 'encounter';
  state: TaskStateV1;
  sizeClass: TaskSizeClassV1;
  defeated: boolean;
  engagedBy: readonly string[];
  placement: Point | null;
  motion: TaskMotion;
}

export interface FrameCue {
  id: string;
  taskId: string;
  bindingId: string | null;
  durationMs: number;
}

/**
 * One read-only description of what the Arena shows at one instant. A presentation adapter over `SceneModel`, not a store:
 * every field is copied or derived from an existing source, and nothing in it can be written back.
 */
export interface ArenaSceneFrame {
  /** The presentation generation this frame belongs to. A renderer callback made under an older generation is dropped. */
  generation: number;
  mode: FrameMode;
  /** The recorded or polled time of the data. Never an animation time. */
  sourceAsOfMs: number;
  /** The mode's animation clock, in milliseconds. Never a recorded time. */
  clockMs: number;
  map: { width: number; height: number };
  /** Sorted by `bindingId`. One entry per Bot, so two Bots wearing one hero stay two entities. */
  specters: readonly FrameSpecter[];
  /** Sorted by `taskId`. */
  tasks: readonly FrameTask[];
  selection: ArenaSelection | null;
  /** The planner's own snapshot, passed through untouched: the planner stays the authority for decorative combat. */
  exchanges: ExchangeSnapshot;
  cues: readonly FrameCue[];
  animate: boolean;
}

export interface FrameInputs {
  mode: FrameMode;
  generation: number;
  model: SceneModel;
  placement: Placement;
  selection: ArenaSelection | null;
  exchanges: ExchangeSnapshot;
  cues: readonly PresentationCue[];
  /** Absent when no entrance is playing. */
  summons?: ReadonlyMap<string, SummonSlot> | null;
  clockMs: number;
  animate: boolean;
}

const specterMotion = (exchanges: ExchangeSnapshot, bindingId: string): SpecterMotion =>
  exchanges.heroes.get(bindingId)?.kind ?? (exchanges.flinches.has(bindingId) ? 'flinch' : 'idle');

export function buildSceneFrame(input: FrameInputs): ArenaSceneFrame {
  const { model, placement, exchanges, cues } = input;
  const celebrating = new Set(cues.map((cue) => cue.workId));
  const slot = (id: string) => {
    const summon = input.summons?.get(id);
    return summon === undefined ? null : { startMs: summon.startMs, endMs: summon.endMs };
  };
  return {
    generation: input.generation,
    mode: input.mode,
    sourceAsOfMs: model.asOfMs,
    clockMs: input.clockMs,
    map: { width: ARENA_INTRINSIC.width, height: ARENA_INTRINSIC.height },
    specters: model.specters.map((specter) => ({
      bindingId: specter.bindingId,
      heroId: specter.heroId,
      displayName: specter.displayName,
      condition: specter.condition,
      engagedTaskIds: specter.engagedWorkIds,
      level: specter.level,
      levelReading: specter.xpReading,
      abilities: resolveAbilities({ bindingId: specter.bindingId, level: specter.level, xpReading: specter.xpReading, mode: input.mode, heroId: specter.heroId }),
      placement: placement.specters.get(specter.bindingId) ?? null,
      summon: slot(specter.bindingId),
      motion: specterMotion(exchanges, specter.bindingId),
    })),
    tasks: model.enemies.map((enemy) => ({
      taskId: enemy.workId,
      title: enemy.title,
      size: enemy.size,
      state: enemy.state,
      sizeClass: enemy.sizeClass,
      defeated: enemy.defeated,
      engagedBy: enemy.engagedBy,
      placement: placement.enemies.get(enemy.workId) ?? null,
      motion: celebrating.has(enemy.workId) ? 'celebrating' : exchanges.enemies.has(enemy.workId) ? 'hit' : exchanges.counters.has(enemy.workId) ? 'counter' : 'idle',
    })),
    selection: input.selection,
    exchanges,
    cues: cues.map((cue) => ({ id: cue.id, taskId: cue.workId, bindingId: cue.bindingId, durationMs: cue.durationMs })),
    animate: input.animate,
  };
}

/** The selection a renderer's `onSelect(id)` means: a Bot when `id` is one of the frame's `bindingId`s, a task when it is a task id. */
export function selectionOfEntity(frame: ArenaSceneFrame, id: string | null): ArenaSelection | null {
  if (id === null) return null;
  if (frame.specters.some((specter) => specter.bindingId === id)) return { kind: 'specter', bindingId: id };
  return frame.tasks.some((task) => task.taskId === id) ? { kind: 'work', workId: id } : null;
}

/** The id a renderer highlights for a selection. */
export const entityOfSelection = (selection: ArenaSelection | null): string | null => (selection === null ? null : selectionId(selection));
