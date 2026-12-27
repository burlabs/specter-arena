import { ABILITY_SLOTS } from '../specters/abilitySlots';
import type { AbilitySlotId } from '../specters/abilitySlots';
import type { XpReading } from './sceneModel';
import { ultimateTimingOf } from './ultimateTiming';

/**
 * `live` and `recap` read a real Bot. `recap` has no historical level, so it never borrows today's. `practice` is the unbound
 * Specters showcase: it shows what is implemented and never reads or changes a Bot's level.
 */
export type EligibilityMode = 'live' | 'recap' | 'practice';

/**
 * `available`: may play. `locked`: the level is known and too low. `unavailable`: the level is not known, or the mode has no
 * level to read. `not-implemented`: the level allows it but nothing exists to play yet.
 */
export type AbilityState = 'available' | 'locked' | 'unavailable' | 'not-implemented';

export interface AbilityStatus {
  id: AbilitySlotId;
  unlockLevel: number;
  state: AbilityState;
}

export interface EligibilityInput {
  bindingId: string;
  level: number;
  xpReading: XpReading;
  mode: EligibilityMode;
  /** The Bot's hero, when known. Only readiness reads it: a hero with no Ultimate sheets has no Ultimate to play. */
  heroId?: string | null;
  /** Which abilities have an animation to play. Defaults to `implementedFor(heroId)`. */
  implemented?: Readonly<Record<AbilitySlotId, boolean>>;
}

export interface AbilityResolution {
  bindingId: string;
  statuses: readonly AbilityStatus[];
}

/** Exalted has no animation until a later batch adds one. */
export const IMPLEMENTED_ABILITIES: Readonly<Record<AbilitySlotId, boolean>> = { attack: true, cast: true, ultimate: true, exalted: false };

/**
 * What can be played for one hero. Attack and Cast are global; the Ultimate exists only for a hero with a timing row (and so
 * sheets). No hero (an unbound showcase) keeps the global default. An id the app does not know has no Ultimate.
 */
export const implementedFor = (heroId: string | null | undefined): Readonly<Record<AbilitySlotId, boolean>> =>
  heroId === undefined || heroId === null ? IMPLEMENTED_ABILITIES : { ...IMPLEMENTED_ABILITIES, ultimate: ultimateTimingOf(heroId) !== null };

/** The Exalted presentation limits, proposed and tunable. Data only until an Exalted animation exists. */
export const EXALTED_COOLDOWN_MS = [35_000, 50_000] as const;
export const MAX_CONCURRENT_EXALTED = 1;

const statusOf = (slot: (typeof ABILITY_SLOTS)[number], input: EligibilityInput, implemented: Readonly<Record<AbilitySlotId, boolean>>): AbilityState => {
  if (slot.id === 'attack') return 'available';
  if (input.mode === 'practice') return implemented[slot.id] ? 'available' : 'not-implemented';
  if (input.mode === 'recap' || input.xpReading !== 'ready' || !Number.isInteger(input.level)) return 'unavailable';
  if (input.level < slot.unlockLevel) return 'locked';
  return implemented[slot.id] ? 'available' : 'not-implemented';
};

/**
 * The one place that decides which abilities a Bot may play. Keyed by `bindingId` and fed the level the app already read.
 * The hero matters only to whether an Ultimate exists to play; it never works a level out from XP. Pure: no clock, no I/O, nothing written.
 */
export function resolveAbilities(input: EligibilityInput): AbilityResolution {
  const implemented = input.implemented ?? implementedFor(input.heroId);
  return { bindingId: input.bindingId, statuses: ABILITY_SLOTS.map((slot) => ({ id: slot.id, unlockLevel: slot.unlockLevel, state: statusOf(slot, input, implemented) })) };
}

export const stateOf = (resolution: AbilityResolution, id: AbilitySlotId): AbilityState => resolution.statuses.find((status) => status.id === id)?.state ?? 'unavailable';

/** True when `id` may play now, apart from asset readiness. */
export const canPlay = (resolution: AbilityResolution, id: AbilitySlotId): boolean => stateOf(resolution, id) === 'available';

/**
 * The presentation rotation for what a Bot may play. A slot whose ability is `not-implemented` stays in the rotation so the
 * step order is stable; the planner skips it when it comes up.
 */
export function rotationOf(resolution: AbilityResolution): readonly AbilitySlotId[] {
  const reaches = (id: AbilitySlotId): boolean => {
    const state = stateOf(resolution, id);
    return state === 'available' || state === 'not-implemented';
  };
  if (reaches('exalted')) return ROTATION_L10;
  if (reaches('ultimate')) return ROTATION_L5;
  if (reaches('cast')) return ROTATION_L2;
  return ROTATION_L1;
}

export const ROTATION_L1: readonly AbilitySlotId[] = ['attack'];
export const ROTATION_L2: readonly AbilitySlotId[] = ['attack', 'attack', 'cast'];
export const ROTATION_L5: readonly AbilitySlotId[] = ['attack', 'attack', 'cast', 'attack', 'attack', 'ultimate'];
export const ROTATION_L10: readonly AbilitySlotId[] = ['attack', 'attack', 'cast', 'attack', 'ultimate', 'attack', 'cast', 'attack', 'exalted'];
