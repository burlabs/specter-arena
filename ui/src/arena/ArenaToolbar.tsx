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
  /** Receives the element the scene draws its zoom and pause controls into, so they share this row. */
  hudHostRef?: (element: HTMLElement | null) => void;
}

/** The one row above the map: where the data comes from, how fresh it is, what is wrong, the List control and the map's zoom controls. */
export function ArenaToolbar({ mode, alsoMode, when, items, list, hudHostRef }: Props) {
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
      {hudHostRef !== undefined && <div className="sa-arena-toolbar__hud" ref={hudHostRef} />}
    </div>
  );
}
