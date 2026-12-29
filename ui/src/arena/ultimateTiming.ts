import { HERO_IDS } from '../contracts/types';
import type { HeroId } from '../contracts/types';

/** Every hero except Vi, whose Ultimate sheets are separate, unscheduled work (FP-64-F1). Adding Vi here without a timing row, names row and sheets is a compile error. */
export type UltimateHeroId = Exclude<HeroId, 'vi'>;
export const ULTIMATE_HERO_IDS: readonly UltimateHeroId[] = HERO_IDS.filter((id): id is UltimateHeroId => id !== 'vi');

/** How long each of the five phases of one Ultimate lasts, in milliseconds. Presentation only: it never reaches the backend. */
export interface UltimatePhases {
  charge: number;
  launch: number;
  flight: number;
  impact: number;
  dissipate: number;
}

export interface UltimateTiming extends UltimatePhases {
  /** The CSS timing function of the flight. */
  easing: string;
}

/** One row per hero. Totals run 1.2 to 2.1 s and every impact lands before 1.3 s; every launch is at least 120 ms so its 6 frames are at least 20 ms each. */
export const ULTIMATE_TIMING: Readonly<Record<UltimateHeroId, UltimateTiming>> = {
  vell: { charge: 300, launch: 150, flight: 500, impact: 350, dissipate: 300, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
  stitch: { charge: 220, launch: 120, flight: 320, impact: 330, dissipate: 280, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
  reeve: { charge: 420, launch: 180, flight: 560, impact: 350, dissipate: 320, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' },
  rattle: { charge: 300, launch: 150, flight: 480, impact: 380, dissipate: 320, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' },
  ember: { charge: 300, launch: 140, flight: 520, impact: 420, dissipate: 340, easing: 'cubic-bezier(0.55, 0, 0.9, 0.45)' },
  shard: { charge: 300, launch: 140, flight: 440, impact: 380, dissipate: 340, easing: 'cubic-bezier(0.3, 0, 0.4, 1)' },
  poly: { charge: 480, launch: 140, flight: 480, impact: 360, dissipate: 300, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
  tide: { charge: 360, launch: 180, flight: 600, impact: 360, dissipate: 360, easing: 'cubic-bezier(0.45, 0.05, 0.55, 0.95)' },
  lume: { charge: 340, launch: 160, flight: 520, impact: 380, dissipate: 340, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
  moss: { charge: 360, launch: 160, flight: 560, impact: 480, dissipate: 420, easing: 'cubic-bezier(0.3, 0, 0.5, 1)' },
  bur: { charge: 440, launch: 200, flight: 620, impact: 420, dissipate: 360, easing: 'cubic-bezier(0.6, 0, 0.4, 1)' },
};

/** A hero id a newer backend adds has no row, so it never plays an Ultimate. */
export const ultimateTimingOf = (heroId: string): UltimateTiming | null => (Object.hasOwn(ULTIMATE_TIMING, heroId) ? ULTIMATE_TIMING[heroId as UltimateHeroId] : null);

/** From the start of the exchange to the moment the projectile lands. */
export const ultimateImpactMs = (timing: UltimatePhases): number => timing.charge + timing.launch + timing.flight;

/** From the start of the exchange to the end of the last phase. */
export const ultimateTotalMs = (timing: UltimatePhases): number => ultimateImpactMs(timing) + timing.impact + timing.dissipate;

/** The hero returns to idle this long after it releases the projectile. */
export const ULTIMATE_GESTURE_TAIL_MS = 160;

/** The sheet frame is drawn this many times as wide as the hero sprite (132 px for a 44 px sprite). */
export const ULTIMATE_FRAME_SCALE = 3;
