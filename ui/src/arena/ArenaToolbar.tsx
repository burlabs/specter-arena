import type { ReactNode } from 'react';
import { Button } from '../observatory/ui';
import { ArenaStatusChip } from './ArenaStatusChip';
import { TOOLBAR } from './copy';
import type { ArenaStatusItem } from './arenaStatus';

interface Props {
  /** The source badge(s) and any time or period text, in order. The source badge must always be among them. */
  lead: ReactNode;
  status: readonly ArenaStatusItem[];
  listOpen: boolean;
  listId: string;
  /** Without it the List button is not shown (there is nothing on the field to list). */
  onToggleList?: () => void;
}

/** The one row above the map: where the data comes from, how fresh it is, what is wrong, and the List toggle. */
export function ArenaToolbar({ lead, status, listOpen, listId, onToggleList }: Props) {
  return (
    <div className="sa-arena-toolbar" role="group" aria-label={TOOLBAR.label}>
      <div className="sa-arena-toolbar__lead">{lead}</div>
      <ArenaStatusChip items={status} />
      {onToggleList !== undefined && (
        <Button aria-expanded={listOpen} aria-controls={listId} onClick={onToggleList}>
          {TOOLBAR.list}
        </Button>
      )}
    </div>
  );
}
