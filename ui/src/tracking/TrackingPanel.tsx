import { EMBLEMS, StatusEmblem } from '../arena/StatusEmblem';
import { Time } from '../observatory/Time';
import { nameOf } from '../observatory/model';
import { Button, Panel } from '../observatory/ui';
import { CUT, FAILED, KEPT } from './copy';
import type { Tracking } from './useTracking';

const mark = (status: 'untracked' | 'gone') => (
  <>
    <StatusEmblem status={status} size={24} decorative />
    {EMBLEMS[status].name}
  </>
);

/** The bots that are untracked or gone from Crew, above the Roster. Nothing is drawn while there are none. */
export function TrackingPanel({ items, truncated, failed, change }: Tracking) {
  return (
    <div className="sa-tracking">
      {failed && <p role="alert">{FAILED}</p>}
      {!!items?.length && (
        <Panel label="Untracked and gone">
          {items.map((item) => (
            <div key={item.bindingId} role="group" aria-label={nameOf(item)} className="sa-header__actions">
              <strong>{nameOf(item)}</strong>
              {mark(item.tracked ? 'gone' : 'untracked')}
              {' since '}
              <Time ms={item.sinceMs} />
              {!item.tracked && item.goneFromCrew && mark('gone')}
              <Button onClick={() => change(item.bindingId, !item.tracked)}>{item.tracked ? 'Untrack' : 'Track again'}</Button>
            </div>
          ))}
          {truncated && <p className="sa-help">{CUT}</p>}
          <p className="sa-help">{KEPT}</p>
        </Panel>
      )}
    </div>
  );
}
