import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { POLL_MS } from '../observatory/usePolled';
import { nextCelebrations, nextMilestoneRises } from './celebrations';
import type { PresentationCue } from './PresentationCueLayer';
import type { SceneModel } from './sceneModel';

export const CUE_DURATION_MS = 1_800;

/** `float` plays the cue, `static` shows it without motion, `off` shows none. */
export type CueMode = 'float' | 'static' | 'off';

/** Hidden tab and paused collector show nothing; reduced motion and a user pause keep the cue but stop its motion. */
export const cueModeOf = ({ animate, hidden, collectorPaused }: { animate: boolean; hidden: boolean; collectorPaused: boolean }): CueMode =>
  hidden || collectorPaused ? 'off' : animate ? 'float' : 'static';

interface Seen {
  model: SceneModel;
  receivedAtMs: number;
}

export interface ArenaCelebrations {
  cues: readonly PresentationCue[];
  /** Work ids whose defeat animation is playing right now. */
  celebrating: ReadonlySet<string>;
  complete: (id: string) => void;
  /** Milestone rises seen between the last two visible polls, replaced at each poll that has any. Each id is `workId@receivedAtMs`. */
  rises: readonly MilestoneRise[];
}

export interface MilestoneRise {
  id: string;
  workId: string;
}

/**
 * Session memory only. Each new work poll is compared with the one before it; a defeat is celebrated once, and only
 * when the user watched it happen. First load, a hidden tab, a long gap and a scene-clock reset all re-baseline
 * silently, and with motion off a defeat shows its static label instead and its XP cue is drawn without float. Nothing here is stored or sent.
 * A milestone count that rose between the same two polls is reported once in `rises`, under the same gating.
 */
export function useArenaScene(scene: SceneModel | null, receivedAtMs: number | null, mode: CueMode, owners: ReadonlyMap<string, string>): ArenaCelebrations {
  const previous = useRef<Seen | null>(null);
  const hiddenSincePrevious = useRef(false);
  const [cues, setCues] = useState<readonly PresentationCue[]>([]);
  const [rises, setRises] = useState<readonly MilestoneRise[]>([]);

  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === 'hidden') hiddenSincePrevious.current = true;
    };
    onChange();
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  useEffect(() => {
    if (scene === null || receivedAtMs === null) return;
    const before = previous.current;
    previous.current = { model: scene, receivedAtMs };
    if (before === null || before.receivedAtMs === receivedAtMs) return;
    const visibleSincePrev = !hiddenSincePrevious.current;
    hiddenSincePrevious.current = false;
    const context = { visibleSincePrev, gapMs: receivedAtMs - before.receivedAtMs, pollMs: POLL_MS };
    const ids = nextCelebrations(before.model, scene, context);
    const risen = nextMilestoneRises(before.model, scene, context);
    if (mode === 'float' && risen.length > 0) setRises(risen.map((workId) => ({ id: `${workId}@${receivedAtMs}`, workId })));
    if (mode === 'off' || ids.length === 0) return;
    const fresh = ids.flatMap((workId): PresentationCue[] => {
      const enemy = scene.enemies.find((candidate) => candidate.workId === workId);
      return enemy === undefined ? [] : [{ id: `${workId}@${receivedAtMs}`, workId, bindingId: owners.get(workId) ?? null, committedXp: enemy.committedXp, durationMs: CUE_DURATION_MS }];
    });
    setCues((current) => [...current, ...fresh]);
  }, [scene, receivedAtMs, mode, owners]);

  useEffect(() => {
    if (mode === 'off') setCues((current) => (current.length === 0 ? current : []));
    if (mode !== 'float') setRises((current) => (current.length === 0 ? current : []));
  }, [mode]);

  const complete = useCallback((id: string) => setCues((current) => current.filter((cue) => cue.id !== id)), []);
  const celebrating = useMemo(() => new Set(mode === 'float' ? cues.map((cue) => cue.workId) : []), [cues, mode]);
  return { cues, celebrating, complete, rises };
}
