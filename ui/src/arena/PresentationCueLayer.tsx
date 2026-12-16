import { useEffect, useMemo } from 'react';
import { XP } from '../work/copy';
import { ARENA } from './copy';
import { normalizedToDisplay } from './geometry';
import type { SceneTransform } from './geometry';
import { heroSizePx } from './minionSize';
import type { Point } from './sceneLayout';

/** The gap between the top of the hero sprite and the bottom of the cue. */
export const CUE_HEAD_GAP_PX = 12;

/** A celebration of an outcome the ledger already committed. It carries no reward value of its own. */
export interface PresentationCue {
  id: string;
  workId: string;
  /** The task's own recipient Specter, or null when the task has no known owner: then nothing is drawn on the map. */
  bindingId: string | null;
  committedXp: number | null;
  durationMs: number;
}

export interface XpCueGroup {
  key: string;
  bindingId: string;
  amount: number;
}

const isAward = (xp: number | null): xp is number => xp !== null && Number.isInteger(xp) && xp > 0;

/**
 * What to draw per recipient. Awards to one Specter are summed only when every one of them is a known positive
 * integer; if any is unknown, zero or negative, each known award is drawn on its own and the rest add nothing.
 */
export function groupXpCues(cues: readonly PresentationCue[]): XpCueGroup[] {
  const byBinding = new Map<string, PresentationCue[]>();
  for (const cue of cues) {
    if (cue.bindingId === null) continue;
    byBinding.set(cue.bindingId, [...(byBinding.get(cue.bindingId) ?? []), cue]);
  }
  return [...byBinding].flatMap(([bindingId, group]): XpCueGroup[] => {
    if (group.every((cue) => isAward(cue.committedXp))) return [{ key: bindingId, bindingId, amount: group.reduce((sum, cue) => sum + (cue.committedXp ?? 0), 0) }];
    return group.filter((cue) => isAward(cue.committedXp)).map((cue) => ({ key: `${bindingId}:${cue.id}`, bindingId, amount: cue.committedXp ?? 0 }));
  });
}

type TimerApi = { set: (callback: () => void, delayMs: number) => unknown; clear: (handle: unknown) => void };

const WINDOW_TIMERS: TimerApi = {
  set: (callback, delayMs) => window.setTimeout(callback, delayMs),
  clear: (handle) => window.clearTimeout(handle as number),
};

/** One pending timer per cue id; scheduling an id again replaces its timer. */
export function createPresentationCueScheduler(timers: TimerApi = WINDOW_TIMERS) {
  const pending = new Map<string, unknown>();
  return {
    schedule(id: string, delayMs: number, callback: () => void) {
      const existing = pending.get(id);
      if (existing !== undefined) timers.clear(existing);
      pending.set(
        id,
        timers.set(() => {
          pending.delete(id);
          callback();
        }, delayMs),
      );
    },
    cancelAll() {
      for (const handle of pending.values()) timers.clear(handle);
      pending.clear();
    },
    pendingCount: () => pending.size,
  };
}

function CueClock({ cue, onComplete }: { cue: PresentationCue; onComplete: (id: string) => void }) {
  const scheduler = useMemo(() => createPresentationCueScheduler(), []);
  useEffect(() => {
    scheduler.schedule(cue.id, cue.durationMs, () => onComplete(cue.id));
    return () => scheduler.cancelAll();
  }, [scheduler, cue.id, cue.durationMs, onComplete]);
  return null;
}

interface LayerProps {
  cues: readonly PresentationCue[];
  onComplete: (id: string) => void;
  /** Where each Specter stands, in 0..1 map coordinates. */
  positions: ReadonlyMap<string, Point>;
  transform: SceneTransform;
  /** The Specters that are drawn. A recipient that is not drawn gets no cue. */
  drawn: ReadonlySet<string>;
  /** False draws the cue where it stands, with no float. */
  animate: boolean;
  /** The new level of each Specter whose level-up accent is showing. */
  levelUps: ReadonlyMap<string, number>;
}

/** Hidden from assistive technology: the same facts are in the list view and the live region. */
export function PresentationCueLayer({ cues, onComplete, positions, transform, drawn, animate, levelUps }: LayerProps) {
  const groups = groupXpCues(cues);
  const heroPx = heroSizePx(transform.displayed.width, transform.displayed.height);
  const anchors = [...new Set([...groups.map((group) => group.bindingId), ...levelUps.keys()])].filter((id) => drawn.has(id) && positions.has(id));
  return (
    <div className="sa-xp-layer" aria-hidden="true">
      {cues.map((cue) => (
        <CueClock key={cue.id} cue={cue} onComplete={onComplete} />
      ))}
      {anchors.map((bindingId) => {
        const display = normalizedToDisplay(positions.get(bindingId) as Point, transform);
        const level = levelUps.get(bindingId);
        return (
          <div key={bindingId} className="sa-xp-anchor" data-cue-for={bindingId} style={{ left: display.x, top: display.y - (heroPx + CUE_HEAD_GAP_PX) }}>
            {level !== undefined && <span className="sa-level-tag">{XP.levelWord(level)}</span>}
            {groups
              .filter((group) => group.bindingId === bindingId)
              .map((group) => (
                <span key={group.key} className={`sa-xp-cue${animate ? '' : ' sa-xp-cue--static'}`}>
                  {ARENA.xpAward(group.amount)}
                </span>
              ))}
          </div>
        );
      })}
    </div>
  );
}
