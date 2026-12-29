import { useState } from 'react';
import type { ArenaSelection } from './selection';

/** What the Arena keeps while the page shows another section: which Specter or task is open and whether the rail and the list are open. */
export interface ArenaMemory {
  selection: ArenaSelection | null;
  setSelection: (selection: ArenaSelection | null) => void;
  railOpen: boolean;
  setRailOpen: (open: boolean | ((open: boolean) => boolean)) => void;
  listOpen: boolean;
  setListOpen: (open: boolean | ((open: boolean) => boolean)) => void;
}

/** Held by whoever outlives the Arena (the page), so opening a profile and coming back finds the Arena as it was left. */
export function useArenaMemory(): ArenaMemory {
  const [selection, setSelection] = useState<ArenaSelection | null>(null);
  const [railOpen, setRailOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  return { selection, setSelection, railOpen, setRailOpen, listOpen, setListOpen };
}
