import { useHostNavigate } from '../host';
import { ARENA_LAYOUT } from '../arena/mapLayout';
import { StatusEmblem } from '../arena/StatusEmblem';
import { STATUS_NAME, PATROLS, lineOf, nameOf } from './copy';
import type { RatedPatrol } from './order';

/**
 * The patrols on the map: at most MAX_MARKS buttons on fixed spots beside the lanes (FP-67-AC12). Each opens the schedule (AC13).
 * Rendered inside the map stage before the tokens, so a token on the same spot stays on top.
 */
export function PatrolMarks({ items }: { items: readonly RatedPatrol[] }) {
  const open = useHostNavigate();
  return (
    <>
      {items.slice(0, ARENA_LAYOUT.patrolSpots.length).map(({ patrol, status }, index) => {
        const spot = ARENA_LAYOUT.patrolSpots[index];
        if (spot === undefined) return null;
        return (
          <button
            key={patrol.id}
            type="button"
            className={`sa-patrol sa-patrol--${status} sa-patrol-mark`}
            style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }}
            data-patrol={patrol.id}
            aria-label={`${nameOf(patrol)}, ${STATUS_NAME[status]}, ${lineOf(patrol, status)}. ${PATROLS.open}`}
            onClick={() => open('/schedule')}
          >
            <span className="sa-patrol-glyph" aria-hidden="true">
              <StatusEmblem status={status} size={34} decorative />
            </span>
            <span className="sa-patrol-mark__plate" aria-hidden="true">
              {nameOf(patrol)}
            </span>
          </button>
        );
      })}
    </>
  );
}
