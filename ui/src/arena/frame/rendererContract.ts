import type { GenerationGate } from './presentationGeneration';
import type { ArenaSceneFrame } from './sceneFrame';

/** Presentation lifecycle only. A renderer reports that it can draw, that it lost its context, or that it was disposed. */
export type RendererLifecycleEvent = 'ready' | 'lost' | 'disposed';

/**
 * Everything a renderer may tell the app: which entity was picked, and where it is in its own life. Nothing here carries a
 * command or a value that the app records; the app stays read-only.
 */
export interface SceneRendererCallbacks {
  /** A Bot's `bindingId` or a task id, or null to clear. `selectionOfEntity` turns it into an `ArenaSelection`. */
  onSelect: (entityId: string | null) => void;
  onLifecycle: (event: RendererLifecycleEvent) => void;
}

export interface SceneRenderer {
  /** Draws `frame`. Called as often as the frame changes; a renderer keeps no copy of the app's state. */
  update: (frame: ArenaSceneFrame) => void;
  dispose: () => void;
}

/** Callbacks that do nothing once `gate` has moved past `generation` (default: the generation current now). */
export const guardCallbacks = (callbacks: SceneRendererCallbacks, gate: GenerationGate, generation: number = gate.current()): SceneRendererCallbacks => ({
  onSelect: gate.guard(callbacks.onSelect, generation),
  onLifecycle: gate.guard(callbacks.onLifecycle, generation),
});
