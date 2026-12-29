import { useCallback, useEffect, useRef, useState } from 'react';
import type { XpSummaryV1 } from '../contracts/types';
import { POLL_MS } from '../observatory/usePolled';
import type { PresentationCue } from './PresentationCueLayer';
import { nextShortTurnCredits, shortTurnCuesOf } from './shortTurnCues';
import type { XpReadingSnapshot } from './shortTurnCues';
import { CUE_DURATION_MS } from './useArenaScene';
import type { CueMode } from './useArenaScene';

interface Seen extends XpReadingSnapshot {
  atMs: number;
}

/**
 * Session memory only. Each new XP reading is compared with the one before it, and a short-turn credit the user watched
 * land is cued once above its recipient Specter. First load, a hidden tab, a long gap and an unknown earlier reading all
 * re-baseline silently; with the cue mode `off` nothing is drawn. Nothing is stored or sent.
 */
export function useShortTurnCues(summaries: ReadonlyMap<string, XpSummaryV1>, complete: boolean, mode: CueMode): { cues: readonly PresentationCue[]; complete: (id: string) => void } {
  const previous = useRef<Seen | null>(null);
  const hiddenSincePrevious = useRef(false);
  const modeNow = useRef(mode);
  modeNow.current = mode;
  const [cues, setCues] = useState<readonly PresentationCue[]>([]);

  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === 'hidden') hiddenSincePrevious.current = true;
    };
    onChange();
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  useEffect(() => {
    const before = previous.current;
    if (before !== null && before.summaries === summaries && before.complete === complete) return;
    const atMs = Date.now();
    if (before !== null && before.summaries === summaries) {
      previous.current = { summaries, complete, atMs: before.atMs };
      return;
    }
    const reading: Seen = { summaries, complete, atMs };
    previous.current = reading;
    const visibleSincePrev = !hiddenSincePrevious.current;
    hiddenSincePrevious.current = false;
    if (before === null) return;
    const credits = nextShortTurnCredits(before, reading, { visibleSincePrev, gapMs: atMs - before.atMs, pollMs: POLL_MS });
    if (credits.length === 0 || modeNow.current === 'off') return;
    const fresh = shortTurnCuesOf(credits, CUE_DURATION_MS);
    setCues((current) => [...current.filter((cue) => !fresh.some((added) => added.id === cue.id)), ...fresh]);
  }, [summaries, complete]);

  useEffect(() => {
    if (mode === 'off') setCues((current) => (current.length === 0 ? current : []));
  }, [mode]);

  const finish = useCallback((id: string) => setCues((current) => current.filter((cue) => cue.id !== id)), []);
  return { cues: mode === 'off' ? [] : cues, complete: finish };
}
