import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { summonDelayMs } from './summoning';
import type { SummonSlot } from './summoning';

/**
 * The CSS animation delay for a slot, read from the clock once per slot and then kept. A delay that followed the clock on every
 * render would move a running animation forward each time the scene re-renders (a poll, a zoom, a pan). A scene that is mounted
 * afresh while the slot is playing reads the clock again, so it continues at the right frame instead of restarting.
 *
 * With `element`, the delay is read again when the work that drew it is over, before the browser paints. The browser counts a delay
 * from then, and on a slow machine that is 50 ms or more after the render for some Specters and almost nothing for others: a fifth
 * summon would start while four are still running. The layout effect covers a render that is committed in a later task.
 */
export function useSummonDelay(slot: SummonSlot | null, element?: RefObject<HTMLElement | null>): number | null {
  const kept = useRef<{ startMs: number; delayMs: number } | null>(null);
  const settle = (startMs: number) => {
    if (kept.current?.startMs !== startMs || !element?.current) return;
    kept.current.delayMs = startMs - Date.now();
    element.current.style.setProperty('--sa-summon-delay', `${kept.current.delayMs}ms`);
  };
  if (slot === null) kept.current = null;
  else if (kept.current?.startMs !== slot.startMs) {
    kept.current = { startMs: slot.startMs, delayMs: summonDelayMs(slot, Date.now()) };
    if (element !== undefined) queueMicrotask(() => settle(slot.startMs));
  }
  const startMs = slot?.startMs ?? null;
  useLayoutEffect(() => {
    if (startMs !== null) settle(startMs);
  }, [startMs]);
  return kept.current?.delayMs ?? null;
}
