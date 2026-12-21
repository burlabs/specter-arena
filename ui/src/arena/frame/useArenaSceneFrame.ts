import { useEffect, useMemo, useState } from 'react';
import type { ExchangeSnapshot } from '../exchangePlanner';
import type { PresentationCue } from '../PresentationCueLayer';
import type { Placement } from '../sceneLayout';
import type { SceneModel } from '../sceneModel';
import type { ArenaSelection } from '../selection';
import type { SummonSlot } from '../summoning';
import type { AnimationClock } from './animationClock';
import { publishScene } from './framePublisher';
import { createGenerationGate, generationKeyOf } from './presentationGeneration';
import { buildSceneFrame } from './sceneFrame';
import type { ArenaSceneFrame, FrameMode } from './sceneFrame';

export interface ArenaSceneFrameSource {
  mode: FrameMode;
  /** What the scene shows: a different target (a recap period) is a different presentation and moves the generation. */
  target: string;
  /** Null while the first poll is pending: nothing is published. */
  model: SceneModel | null;
  placement: Placement;
  selection: ArenaSelection | null;
  exchanges: ExchangeSnapshot;
  cues: readonly PresentationCue[];
  summons: ReadonlyMap<string, SummonSlot> | null;
  clock: AnimationClock;
  animate: boolean;
  /** The Arena's own selection setter, handed to a renderer that picks. */
  onSelect: (selection: ArenaSelection | null) => void;
}

/**
 * Publishes the Arena's scene as an `ArenaSceneFrame` for a renderer that asks for one. Nothing is built unless a renderer calls
 * `frame()`, so the default 2D app pays nothing, and nothing here starts a timer, reads Crew or keeps state of its own. The frame is
 * built from the same values the 2D scene is given.
 */
export function useArenaSceneFrame(source: ArenaSceneFrameSource): (() => ArenaSceneFrame) | null {
  const [gate] = useState(createGenerationGate);
  const generation = gate.track(generationKeyOf(source.mode, source.target));
  const { mode, model, placement, selection, exchanges, cues, summons, clock, animate, onSelect } = source;
  const frame = useMemo(() => {
    if (model === null) return null;
    let built: ArenaSceneFrame | null = null;
    return () => (built ??= buildSceneFrame({ mode, generation, model, placement, selection, exchanges, cues, summons, clockMs: clock.nowMs(), animate }));
  }, [mode, generation, model, placement, selection, exchanges, cues, summons, clock, animate]);

  useEffect(() => {
    publishScene(frame === null ? null : { frame, clock, gate, select: onSelect });
  }, [frame, clock, gate, onSelect]);
  useEffect(
    () => () => {
      gate.advance();
      publishScene(null);
    },
    [gate],
  );
  return frame;
}
