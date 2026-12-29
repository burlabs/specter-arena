import { STATUS } from './copy';
import type { ArenaStatusItem } from './arenaStatus';

/**
 * One line that summarises every critical state. It never claims health: with nothing to report it says there are no
 * active warnings, which is a statement about the list, not about the bots.
 */
export function ArenaStatusChip({ items }: { items: readonly ArenaStatusItem[] }) {
  const first = items[0];
  const label = first === undefined ? STATUS.calm : items.map((item) => item.text).join('. ');
  const tone = first === undefined ? 'calm' : first.severity;
  return (
    <span role="status" className={`sa-status-chip sa-status-chip--${tone}`} aria-label={`${STATUS.label}: ${label}`}>
      {first === undefined ? STATUS.calm : first.text}
      {items.length > 1 && <span className="sa-status-chip__more">{` ${STATUS.more(items.length - 1)}`}</span>}
    </span>
  );
}
