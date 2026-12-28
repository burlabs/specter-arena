import { StatusEmblem } from '../arena/StatusEmblem';
import { PATROLS, STATUS_NAME } from './copy';
import { STATUS_ORDER, layoutOf, rateAll } from './order';
import { useSchedule } from './useSchedule';

/**
 * The away card's "Patrols now" line (FP-66 design, item 4): a small emblem and a count for each status, trouble first. Current
 * state, not history. Absent until the schedule is read, and when it cannot be.
 */
export function PatrolsNow() {
  const { state, ageMs } = useSchedule();
  if (state.status !== 'ready' || state.patrols.length === 0) return null;
  const { shown } = layoutOf(rateAll(state.patrols, ageMs), Date.now());
  return (
    <p className="sa-patrols-now">
      <b>{PATROLS.now}</b>
      {STATUS_ORDER.map((status) => {
        const count = shown.filter((item) => item.status === status).length;
        if (count === 0) return null;
        return (
          <span key={status}>
            <StatusEmblem status={status} size={20} decorative />
            {`${count} ${STATUS_NAME[status].toLowerCase()}`}
          </span>
        );
      })}
    </p>
  );
}
