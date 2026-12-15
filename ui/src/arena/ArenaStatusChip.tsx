import { STATUS } from './copy';
import type { ArenaStatusItem } from './arenaStatus';

/** One short line for everything the Arena has to warn about. Calm is "No active warnings", never "healthy": an unknown reading is not an OK one. */
export function ArenaStatusChip({ items }: { items: readonly ArenaStatusItem[] }) {
  const first = items[0];
  const name = first === undefined ? STATUS.none : items.map((item) => item.text).join('. ');
  const severity = items.some((item) => item.severity === 'alert') ? 'alert' : items.length > 0 ? 'notice' : 'none';
  return (
    <span role="status" className="sa-status-chip" data-severity={severity} aria-label={`${STATUS.label}: ${name}`}>
      <span className="sa-status-chip__dot" aria-hidden="true" />
      <span>{first === undefined ? STATUS.none : first.text}</span>
      {items.length > 1 && <span className="sa-status-chip__more">{STATUS.more(items.length - 1)}</span>}
    </span>
  );
}
