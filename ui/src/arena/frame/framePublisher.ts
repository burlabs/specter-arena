import type { AnimationClock } from './animationClock';
import type { GenerationGate } from './presentationGeneration';
import type { ArenaSelection } from '../selection';
import type { ArenaSceneFrame } from './sceneFrame';

/**
 * What a renderer reads from the Arena that is mounted now: a function that returns the current frame (built on first call, so
 * the default app builds nothing), the clock to read each animation frame, and the gate that guards its callbacks.
 */
export interface PublishedScene {
  frame: () => ArenaSceneFrame;
  clock: AnimationClock;
  gate: GenerationGate;
  /** Sets the Arena's selection. Only the Three.js spike panels call it, behind the spike flag; the 2D app never does. */
  select: (selection: ArenaSelection | null) => void;
}

let published: PublishedScene | null = null;
const listeners = new Set<() => void>();

/** Called by the Arena only. Null when it unmounts, so no renderer outlives the scene it draws. */
export function publishScene(next: PublishedScene | null): void {
  published = next;
  listeners.forEach((listener) => listener());
}

export const publishedScene = (): PublishedScene | null => published;

export function subscribeScene(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
