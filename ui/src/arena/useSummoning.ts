import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CADENCE_MIN_MS } from './exchangePlanner';
import { planSummons } from './summoning';
import type { SummonSlot } from './summoning';
import { useSummoningStrip } from './summoningStrip';

export interface Summoning {
  /** The strip's same-origin URL once it is decoded, else null. */
  stripUrl: string | null;
  slots: ReadonlyMap<string, SummonSlot>;
  /** Binding id to the time, on the `Date.now()` clock, before which the Specter starts no attack, cast or Ultimate: its summon end plus `COMBAT_REST_MS`. A hold outlives its slot. */
  holdUntil: ReadonlyMap<string, number>;
  /** Called when a Specter's frame animation ends. */
  onEnd: (bindingId: string) => void;
  /** The entrance is waiting for the strip to decode: the Specters are held back so that they do not show and then vanish. */
  pending: boolean;
}

const NO_SLOTS: ReadonlyMap<string, SummonSlot> = new Map();
const NO_HOLDS: ReadonlyMap<string, number> = new Map();

/**
 * A Specter starts no attack, cast or Ultimate until this long after its summon ends, which is the exchange cadence floor. The
 * planner only moves a due time that falls before a hold, so a hold that ended with the summon would let a due time just after
 * it start the first exchange sooner than this.
 */
export const COMBAT_REST_MS = CADENCE_MIN_MS;

interface Entry {
  slots: ReadonlyMap<string, SummonSlot>;
  holds: ReadonlyMap<string, number>;
}
const NO_ENTRY: Entry = { slots: NO_SLOTS, holds: NO_HOLDS };

/**
 * The first poll of a freshly loaded page can return before the strip has decoded. The entrance waits for the strip for this long
 * after the scene is ready; after that the Specters appear at once. The age is read at render, so there is no timer.
 */
export const PENDING_MAX_MS = 1500;

/** A slot is ignored this long after its end, so a lost `animationend` leaves nothing behind. */
const END_GRACE_MS = 250;

/**
 * The Arena entrance: once per mounted live Arena, when its first scene is ready, every drawn Specter is summoned in one plan.
 * That is the only time anything is planned. A Specter that is assigned or becomes visible later appears at once, and so does
 * everyone when motion is off, the page is hidden, the user paused, the collector is paused or the strip is not decoded: that
 * still uses up the entrance, so resuming never replays it. A strip that is still decoding when the scene is ready holds the
 * entrance back for up to `PENDING_MAX_MS` instead of using it up. There is no timer here: each slot ends on its own `animationend`,
 * and a hold ends by the clock the exchange planner already wakes on.
 *
 * @param heroIds binding ids of the drawn Specters
 * @param sceneReady the first scene has been built, so `heroIds` is the real list (it may be empty)
 * @param allowed motion is on and the collector is not paused
 */
export function useSummoning(heroIds: readonly string[], sceneReady: boolean, allowed: boolean): Summoning {
  const strip = useSummoningStrip(allowed);
  const consumed = useRef(false);
  const decodingSinceMs = useRef<number | null>(null);
  const [entry, setEntry] = useState<Entry>(NO_ENTRY);

  useLayoutEffect(() => {
    if (!sceneReady || consumed.current) return;
    const now = Date.now();
    const decoding = strip.status === 'idle' || strip.status === 'loading';
    if (allowed && decoding && heroIds.length > 0) {
      decodingSinceMs.current ??= now;
      if (now - decodingSinceMs.current < PENDING_MAX_MS) return;
    }
    consumed.current = true;
    if (!allowed || strip.status !== 'ready' || heroIds.length === 0) return;
    if (decodingSinceMs.current !== null && now - decodingSinceMs.current >= PENDING_MAX_MS) return;
    const { slots } = planSummons(heroIds, now);
    if (slots.length > 0) setEntry({ slots: new Map(slots.map((slot) => [slot.bindingId, slot])), holds: new Map(slots.map((slot) => [slot.bindingId, slot.endMs + COMBAT_REST_MS])) });
  }, [sceneReady, allowed, strip.status, heroIds]);

  useLayoutEffect(() => {
    if (!allowed) setEntry((current) => (current === NO_ENTRY ? current : NO_ENTRY));
  }, [allowed]);

  const onEnd = useCallback((bindingId: string) => {
    setEntry((current) => {
      if (!current.slots.has(bindingId)) return current;
      const slots = new Map(current.slots);
      slots.delete(bindingId);
      return { slots, holds: current.holds };
    });
  }, []);

  const slots = useMemo(() => {
    const now = Date.now();
    const live = [...entry.slots].filter(([, slot]) => now < slot.endMs + END_GRACE_MS);
    return live.length === entry.slots.size ? entry.slots : new Map(live);
  }, [entry.slots]);

  const waitingForStrip = strip.status === 'idle' || strip.status === 'loading';
  const pending = allowed && sceneReady && !consumed.current && heroIds.length > 0 && waitingForStrip && (decodingSinceMs.current === null || Date.now() - decodingSinceMs.current < PENDING_MAX_MS);
  return { stripUrl: strip.url, slots: allowed ? slots : NO_SLOTS, holdUntil: allowed ? entry.holds : NO_HOLDS, onEnd, pending };
}
