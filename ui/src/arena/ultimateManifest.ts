import type { UltimateHeroId } from './ultimateTiming';

/** The five phases of an Ultimate, in play order. */
export const ULTIMATE_PHASES = ['charge', 'launch', 'flight', 'impact', 'dissipate'] as const;
export type UltimatePhase = (typeof ULTIMATE_PHASES)[number];

/** Every sheet is a horizontal strip of frames this size. `ui/ultimates/manifest.json` records the same numbers and a test compares them. */
export const ULTIMATE_FRAME = { width: 512, height: 384 } as const;
export const ULTIMATE_PHASE_FRAMES: Readonly<Record<UltimatePhase, number>> = { charge: 8, launch: 6, flight: 12, impact: 10, dissipate: 8 };
/** The flight loops: 12 frames at 24 frames per second last 500 ms. */
export const ULTIMATE_FLIGHT_FPS = 24;
/** Where each phase is anchored inside its frame, as fractions of the frame width and height. */
export const ULTIMATE_ANCHOR: Readonly<Record<UltimatePhase, readonly [number, number]>> = {
  charge: [0.5, 0.5],
  launch: [0.79, 0.5],
  flight: [0.79, 0.5],
  impact: [0.5, 0.63],
  dissipate: [0.5, 0.63],
};

/** The Ultimates' names, from the kit manifest. */
export const ULTIMATE_NAMES: Readonly<Record<UltimateHeroId, string>> = {
  vell: 'Veil Lance',
  stitch: 'Rewire Bolt',
  reeve: 'Soul Crescent',
  rattle: 'Gravebone Bolt',
  ember: 'Cinder Comet',
  shard: 'Prism Spear',
  poly: 'Mind Pulse',
  tide: 'Undertow Orb',
  lume: 'Beacon Comet',
  moss: 'Spore Swarm',
  bur: 'Avalanche Shard',
};

export const ultimateNameOf = (heroId: string): string | null => (Object.hasOwn(ULTIMATE_NAMES, heroId) ? ULTIMATE_NAMES[heroId as UltimateHeroId] : null);

/** The URL of one sheet below `base`, which ends in a slash. */
export const ultimateSheetUrl = (base: string, heroId: string, phase: UltimatePhase): string => `${base}${heroId}-${phase}.webp`;
