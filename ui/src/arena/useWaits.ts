import { useCallback, useEffect, useRef, useState } from 'react';
import type { WaitItemV1 } from '../contracts/types';
import { useHostApi, waitsPath } from '../host';
import { usePolled } from '../observatory/usePolled';
import { arenaFailureOf } from './useArenaWork';
import { FREED_MS, longestFirst, parseWaits } from './waits';

interface WaitsSnapshot {
  items: WaitItemV1[];
  asOfMs: number;
  unknownCount: number;
  receivedAtMs: number;
}

export interface WaitsView {
  /** Open waits, longest first. */
  items: readonly WaitItemV1[];
  asOfMs: number;
  /** When the answer arrived, by the browser clock; elapsed time adds only the time since then. */
  receivedAtMs: number;
  unknownCount: number;
  /** The newest read failed: the list is the last good one. */
  stale: boolean;
  /** Waits that were listed and are gone, shown as "No longer waiting" for a few seconds. */
  freed: readonly WaitItemV1[];
  /** Waits first seen in the newest read; none on the first read. Only these are announced. */
  fresh: readonly WaitItemV1[];
}

interface Freed {
  wait: WaitItemV1;
  untilMs: number;
}

/**
 * The open waits (`GET /api/waits`), polled like the work stream. A 404 means the backend has no waits route, and the
 * feature is hidden (null). A failed read keeps the last list and marks it stale. A wait is freed only when a newer
 * read succeeded and did not count more unknown chats, so a lost reading never looks like an answer.
 */
export function useWaits(): WaitsView | null {
  const api = useHostApi();
  const load = useCallback(async (): Promise<WaitsSnapshot> => {
    const body = parseWaits(await api.getJson<unknown>(waitsPath()));
    return { items: longestFirst(body.items), asOfMs: body.asOfMs, unknownCount: body.unknownCount, receivedAtMs: Date.now() };
  }, [api]);
  const polled = usePolled(load, 'arena-waits');
  const snapshot = polled.data;
  const previous = useRef<WaitsSnapshot | null>(null);
  const [freed, setFreed] = useState<readonly Freed[]>([]);
  const [fresh, setFresh] = useState<readonly WaitItemV1[]>([]);

  useEffect(() => {
    if (snapshot === null || snapshot === previous.current) return;
    const before = previous.current;
    previous.current = snapshot;
    if (before === null) return;
    const now = new Set(snapshot.items.map((wait) => wait.waitId));
    const was = new Set(before.items.map((wait) => wait.waitId));
    setFresh(snapshot.items.filter((wait) => !was.has(wait.waitId)));
    const gone = snapshot.unknownCount > before.unknownCount ? [] : before.items.filter((wait) => !now.has(wait.waitId));
    const untilMs = snapshot.receivedAtMs + FREED_MS;
    setFreed((list) => [...list.filter((entry) => !now.has(entry.wait.waitId)), ...gone.map((wait) => ({ wait, untilMs }))]);
  }, [snapshot]);

  const nextExpiry = freed.reduce((soonest, entry) => Math.min(soonest, entry.untilMs), Infinity);
  useEffect(() => {
    if (nextExpiry === Infinity) return;
    // A display timer, not a read: it only drops freed rows whose few seconds are over.
    const timer = setTimeout(() => setFreed((list) => list.filter((entry) => entry.untilMs > Date.now())), Math.max(0, nextExpiry - Date.now()));
    return () => clearTimeout(timer);
  }, [nextExpiry]);

  if (polled.error !== null && arenaFailureOf(polled.error) === 'unsupported') return null;
  if (snapshot === null) return null;
  return {
    items: snapshot.items,
    asOfMs: snapshot.asOfMs,
    receivedAtMs: snapshot.receivedAtMs,
    unknownCount: snapshot.unknownCount,
    stale: polled.error !== null,
    freed: freed.map((entry) => entry.wait),
    fresh,
  };
}
