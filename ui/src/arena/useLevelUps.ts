import { useEffect, useRef, useState } from 'react';
import { POLL_MS } from '../observatory/usePolled';
import { levelSnapshotsOf, nextLevelUps } from './levelUps';
import type { LevelSnapshot } from './levelUps';
import type { SceneModel } from './sceneModel';
import type { CueMode } from './useArenaScene';

export const LEVEL_UP_MS = 1_200;

const NONE: ReadonlyMap<string, number> = new Map();

interface Seen {
  levels: ReadonlyMap<string, LevelSnapshot>;
  atMs: number;
}

/**
 * Session memory only. Each new scene is compared with the one before it, and a Specter whose level the user watched rise
 * between two visible scenes carries its new level for about a second. Nothing is shown on first load, after a hidden tab
 * or a long gap, or when either reading was a placeholder; nothing is stored or sent.
 */
export function useLevelUps(scene: SceneModel | null, mode: CueMode): ReadonlyMap<string, number> {
  const previous = useRef<Seen | null>(null);
  const hiddenSincePrevious = useRef(false);
  const modeNow = useRef(mode);
  modeNow.current = mode;
  const [active, setActive] = useState<ReadonlyMap<string, number>>(NONE);

  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === 'hidden') hiddenSincePrevious.current = true;
    };
    onChange();
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  useEffect(() => {
    if (scene === null) return;
    const atMs = Date.now();
    const before = previous.current;
    const levels = levelSnapshotsOf(scene);
    previous.current = { levels, atMs };
    const visibleSincePrev = !hiddenSincePrevious.current;
    hiddenSincePrevious.current = false;
    if (before === null) return;
    const risen = nextLevelUps(before.levels, levels, { visibleSincePrev, gapMs: atMs - before.atMs, pollMs: POLL_MS });
    if (risen.length === 0 || modeNow.current === 'off') return;
    setActive(new Map(risen.map((bindingId) => [bindingId, levels.get(bindingId)?.level ?? 0])));
  }, [scene]);

  useEffect(() => {
    if (active.size === 0) return undefined;
    const timer = window.setTimeout(() => setActive(NONE), LEVEL_UP_MS);
    return () => window.clearTimeout(timer);
  }, [active]);

  useEffect(() => {
    if (mode === 'off') setActive(NONE);
  }, [mode]);

  return mode === 'off' ? NONE : active;
}
