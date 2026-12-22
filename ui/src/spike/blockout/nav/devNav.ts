// SPECTER-SPIKE-ONLY: T08 development variants of the pilot navigation data (FP-43), selected by a query flag in a spike build.
import type { ArenaSceneFrame } from '../../../arena/frame/sceneFrame.ts';
import { HERO_ANCHORS } from '../../../specters/heroes.ts';
import type { HeroId } from '../../../contracts/types.ts';
import { PILOT } from '../worldConfig.ts';
import type { NavConfig } from './navTypes.ts';
import { PILOT_NAV } from './pilotNav.ts';

/** Enough to close the lane across its whole width with the clearance radius added. */
const WALL_RADIUS = PILOT.laneWidth / 2 + 1.2;

/** The pilot with the lane walled off on the allied side of the bridge, so nothing on the foe side is reachable. Bumps the obstacle revision. */
export function walledNav(config: NavConfig = PILOT_NAV): NavConfig {
  const at = PILOT.lane[1]!;
  return {
    ...config,
    revision: { routes: config.revision.routes, obstacles: config.revision.obstacles + 1 },
    blockers: [...config.blockers, { id: 'dev-wall', kind: 'rock', shape: { kind: 'circle', x: at.x, z: at.z, r: WALL_RADIUS } }],
  };
}

const WALLED = walledNav();

/** `?navwall=1` selects the walled pilot; anything else is the pilot itself. */
export function navForSearch(search: string): NavConfig {
  return new URLSearchParams(search).get('navwall') === '1' ? WALLED : PILOT_NAV;
}

/**
 * `?navbots=N` keeps the first N Bots of the frame (by `bindingId`) and the tasks they are engaged in, for screenshots of a smaller field.
 * It filters what the panel draws; the Arena and the published frame are not touched.
 */
export function botLimitForSearch(search: string): number | null {
  const requested = Number.parseInt(new URLSearchParams(search).get('navbots') ?? '', 10);
  return Number.isInteger(requested) && requested >= 1 ? requested : null;
}

export function limitBots(frame: ArenaSceneFrame | null, limit: number | null): ArenaSceneFrame | null {
  if (frame === null || limit === null) return frame;
  const specters = frame.specters.slice(0, limit);
  const kept = new Set(specters.map((specter) => specter.bindingId));
  return { ...frame, specters, tasks: frame.tasks.filter((task) => task.engagedBy.some((id) => kept.has(id))) };
}

const HERO_IDS = Object.keys(HERO_ANCHORS) as HeroId[];

/** `?actorheroes=reeve,reeve` (or `all`, the eleven in roster order) dresses the panel's Bots in those heroes, in `bindingId` order, repeating the list. For screenshots only. */
export function heroOverrideForSearch(search: string): readonly HeroId[] | null {
  const requested = new URLSearchParams(search).get('actorheroes');
  if (requested === null) return null;
  if (requested === 'all') return HERO_IDS;
  const known = requested.split(',').filter((id): id is HeroId => (HERO_IDS as readonly string[]).includes(id));
  return known.length === 0 ? null : known;
}

/** The frame with its Bots' heroes replaced. The published frame is not touched; this copy only feeds the panel. */
export function withHeroes(frame: ArenaSceneFrame | null, heroes: readonly HeroId[] | null): ArenaSceneFrame | null {
  if (frame === null || heroes === null) return frame;
  return { ...frame, specters: frame.specters.map((specter, index) => ({ ...specter, heroId: heroes[index % heroes.length]! })) };
}

/** `?depthprobe=1` stands an opaque pillar in front of the first Bot, for the actor-behind-a-blocker screenshot. */
export const depthProbeForSearch = (search: string): boolean => new URLSearchParams(search).get('depthprobe') === '1';

/** `?actorground=light` paints a pale ground, for the sprite-edge screenshots. */
export const lightGroundForSearch = (search: string): boolean => new URLSearchParams(search).get('actorground') === 'light';

/** `?actorart=none` makes every art request fail, to show the missing-art placeholder. */
export const artFailureForSearch = (search: string): boolean => new URLSearchParams(search).get('actorart') === 'none';

/** `?tree=0` leaves the Haunted Tree model out of the panel (the footprint blocker stays), for the frame-time comparison. */
export const treeForSearch = (search: string): boolean => new URLSearchParams(search).get('tree') !== '0';
