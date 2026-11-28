import { useRef } from 'react';
import { summonDelayMs } from './summoning';
import type { SummonSlot } from './summoning';

/**
 * The CSS animation delay for a slot, read from the clock once per slot and then kept. A delay that followed the clock on every
 * render would move a running animation forward each time the scene re-renders (a poll, a zoom, a pan). A scene that is mounted
 * afresh while the slot is playing reads the clock again, so it continues at the right frame instead of restarting.
 */
export function useSummonDelay(slot: SummonSlot | null): number | null {
  const kept = useRef<{ startMs: number; delayMs: number } | null>(null);
  if (slot === null) {
    kept.current = null;
    return null;
  }
  if (kept.current === null || kept.current.startMs !== slot.startMs) kept.current = { startMs: slot.startMs, delayMs: summonDelayMs(slot, Date.now()) };
  return kept.current.delayMs;
}
