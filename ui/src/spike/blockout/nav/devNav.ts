// SPECTER-SPIKE-ONLY: T08 development variants of the pilot navigation data (FP-43), selected by a query flag in a spike build.
import type { ArenaSceneFrame } from '../../../arena/frame/sceneFrame.ts';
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
