import { useId, useState } from 'react';
import { useHostNavigate } from '../host';
import { StatusEmblem } from '../arena/StatusEmblem';
import { Button } from '../observatory/ui';
import { PATROLS, STATUS_NAME, lineOf, nameOf } from './copy';
import { STATUS_ORDER, layoutOf } from './order';
import type { RatedPatrol } from './order';
import type { PatrolStatus } from './status';
import type { ScheduleState } from './useSchedule';

/** Each patrol with its one status, from the first matching row. */
export function Tile({ item, onOpen }: { item: RatedPatrol; onOpen: () => void }) {
  const { patrol, status } = item;
  return (
    <li>
      <button type="button" className={`sa-patrol sa-patrol--${status} sa-patrol-tile`} data-patrol={patrol.id} onClick={onOpen}>
        {/* The accessible name is the visible text, so it holds the status name, the job name and the line. */}
        <StatusEmblem status={status} size={72} decorative />
        <strong className="sa-patrol-tile__state">
          {STATUS_NAME[status]}
        </strong>
        <span className="sa-patrol-tile__name">
          {nameOf(patrol)}
        </span>
        <span className="sa-patrol-tile__line">
          {lineOf(patrol, status)}
        </span>
      </button>
    </li>
  );
}

/** The statuses the closed board counts: the ones that need a look. */
export const TROUBLE: readonly PatrolStatus[] = ['down', 'lost', 'held', 'unknown'];

/**
 * "Patrols now: 2 down, 1 lost, 2 held (13 jobs)." Trouble only, in board order, so the line stays short enough to share the footer row
 * on a phone. Old one-time failures are not counted (D-5) but are in the job total.
 */
export function countsLine(shown: readonly RatedPatrol[], total: number): string {
  const parts = STATUS_ORDER.filter((status) => TROUBLE.includes(status)).flatMap((status) => {
    const count = shown.filter((item) => item.status === status).length;
    return count === 0 ? [] : [`${count} ${STATUS_NAME[status].toLowerCase()}`];
  });
  return `${PATROLS.now}: ${parts.length === 0 ? PATROLS.noTrouble : parts.join(', ')} (${PATROLS.jobs(total)}).`;
}

/**
 * The patrol board under the map, closed by default so the map keeps its share of the Arena (F2-1). The summary line is always shown:
 * the trouble counts, or why there are none, and the check-ins note (AC16, AC17). Opening it shows the tiles in board order (AC10),
 * the collapsed old failures (AC11) and the count the map does not draw (AC12). It only reads: a tile opens the schedule in Crew (AC13).
 */
export function PatrolBoard({ state, rated, nowMs }: { state: ScheduleState; rated: readonly RatedPatrol[]; nowMs: number }) {
  const open = useHostNavigate();
  const onOpen = () => open('/schedule');
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const layout = layoutOf(rated, nowMs);
  const notDrawn = rated.length - layout.marked.length;
  const hasTiles = state.status === 'ready' && rated.length > 0;
  const summary =
    state.status === 'loading'
      ? PATROLS.loading
      : state.status === 'unavailable'
        ? PATROLS.unavailable
        : state.status === 'failed'
          ? PATROLS.failed
          : rated.length === 0
            ? PATROLS.empty
            : countsLine(layout.shown, rated.length);
  return (
    <section className="sa-patrol-board" aria-label={PATROLS.title}>
      <div className="sa-patrol-board__bar">
        {hasTiles ? (
          <Button aria-expanded={expanded} aria-controls={panelId} onClick={() => setExpanded((value) => !value)}>
            {PATROLS.title}
          </Button>
        ) : (
          <h3>{PATROLS.title}</h3>
        )}
        <p className="sa-patrol-board__summary" role="status">
          {`${summary} ${PATROLS.checkIns}`}
        </p>
      </div>
      <div id={panelId} className="sa-patrol-board__panel" hidden={!(hasTiles && expanded)}>
        {hasTiles && expanded && (
          <>
            <p className="sa-help">{`${PATROLS.lead}${notDrawn > 0 ? ` ${PATROLS.notDrawn(notDrawn)}` : ''}`}</p>
            <ul className="sa-patrol-board__tiles">
              {layout.shown.map((item) => (
                <Tile key={item.patrol.id} item={item} onOpen={onOpen} />
              ))}
            </ul>
            {layout.oldFailures.length > 0 && (
              <details className="sa-patrol-board__old">
                <summary>{PATROLS.oldFailures(layout.oldFailures.length)}</summary>
                <ul className="sa-patrol-board__tiles">
                  {layout.oldFailures.map((item) => (
                    <Tile key={item.patrol.id} item={item} onOpen={onOpen} />
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </section>
  );
}
