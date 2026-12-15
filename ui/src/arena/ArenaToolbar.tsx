import type { ReactNode } from 'react';
import type { SourceMode } from '../host';
import { Button } from '../observatory/ui';
import { ArenaStatusChip } from './ArenaStatusChip';
import { ModeBadge } from './ModeBadge';
import { TOOLBAR } from './copy';
import type { ArenaStatusItem } from './arenaStatus';

export interface ListControl {
  open: boolean;
  onToggle: () => void;
  /** The id of the region the toggle controls. */
  controls: string;
}

interface Props {
  mode: SourceMode;
  /** A second source badge, shown beside the first (a fixture recap is both recorded and fixture). */
  alsoMode?: SourceMode;
  /** The time the view is as of, or the period it covers. */
  when: ReactNode;
  items: readonly ArenaStatusItem[];
  /** Omitted while there is no list to show. */
  list?: ListControl;
}

/** The one row above the map: where the data comes from, how fresh it is, what is wrong, and the List control. */
export function ArenaToolbar({ mode, alsoMode, when, items, list }: Props) {
  return (
    <div className="sa-arena-toolbar" role="group" aria-label={TOOLBAR.label}>
      <ModeBadge mode={mode} />
      {alsoMode !== undefined && <ModeBadge mode={alsoMode} />}
      {when !== null && <span className="sa-arena-toolbar__when">{when}</span>}
      <ArenaStatusChip items={items} />
      {list !== undefined && (
        <Button variant="ghost" aria-expanded={list.open} aria-controls={list.controls} onClick={list.onToggle}>
          {list.open ? TOOLBAR.listHide : TOOLBAR.listShow}
        </Button>
      )}
    </div>
  );
}
