import { useEffect } from 'react';

export const LAST_VISIT_KEY = 'specter-arena:last-visit:v1'; // stored as {"v":1,"atMs":<integer>}
export const AWAY_MIN_MS = 30 * 60_000;
export const AWAY_MAX_MS = 7 * 24 * 3_600_000;
export const CLOCK_MS = 60_000;

export interface AwayPeriod {
  fromMs: number;
  toMs: number;
  capped: boolean;
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The stored time, or null when it is missing, invalid or after `nowMs` (a clock that moved back counts as no time). */
export function readLastVisit(nowMs: number): number | null {
  try {
    const raw = storage()?.getItem(LAST_VISIT_KEY) ?? null;
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { v, atMs } = value as { v?: unknown; atMs?: unknown };
    if (v !== 1 || typeof atMs !== 'number' || !Number.isSafeInteger(atMs) || atMs < 0 || atMs > nowMs) return null;
    return atMs;
  } catch {
    return null;
  }
}

/** Keeps the later of the stored and the new time, so two tabs never move it back. A refused write is ignored. */
export function writeLastVisit(nowMs: number): void {
  try {
    const target = storage();
    if (target === null) return;
    const at = Math.max(readLastVisit(nowMs) ?? 0, Math.trunc(nowMs));
    target.setItem(LAST_VISIT_KEY, JSON.stringify({ v: 1, atMs: at }));
  } catch {
    // shortcut: a browser that refuses storage simply never shows the card; upgrade only if that proves common.
  }
}

/** The period to recap, or null when the absence was under 30 minutes (exactly 30 counts) or there is no usable last visit. Over 7 days is the last 7 days, capped. */
export function awayPeriodOf(lastMs: number | null, nowMs: number): AwayPeriod | null {
  if (lastMs === null || lastMs > nowMs || nowMs - lastMs < AWAY_MIN_MS) return null;
  if (nowMs - lastMs > AWAY_MAX_MS) return { fromMs: nowMs - AWAY_MAX_MS, toMs: nowMs, capped: true };
  return { fromMs: lastMs, toMs: nowMs, capped: false };
}

/**
 * While `active`: writes every 60 s the tab is visible, when it is hidden, and when the page is left. The first write is a minute in, so opening reads the old time.
 * `onReturn` gets the period when the owner comes back to this open page after a qualifying absence: a tab that was hidden, or a computer that slept.
 * Time watched in another tab is not an absence. Pass a stable function.
 */
export function useLastVisitClock(active: boolean, onReturn?: (period: AwayPeriod) => void): void {
  useEffect(() => {
    if (!active) return undefined;
    let seenMs = Date.now();
    const save = () => {
      seenMs = Date.now();
      writeLastVisit(seenMs);
    };
    const checkReturn = () => {
      const nowMs = Date.now();
      const period = awayPeriodOf(Math.max(seenMs, readLastVisit(nowMs) ?? 0), nowMs);
      seenMs = nowMs;
      if (period !== null) onReturn?.(period);
    };
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      checkReturn();
      save();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') save();
      else checkReturn();
    };
    const timer = window.setInterval(tick, CLOCK_MS);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', save);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', save);
    };
  }, [active, onReturn]);
}
