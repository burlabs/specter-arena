// SPECTER-SPIKE-ONLY: how a developer panel reads the Arena's published scene (FP-42).
import { useMemo, useSyncExternalStore } from 'react';
import { publishedScene, subscribeScene } from '../arena/frame/framePublisher.ts';
import type { PublishedScene } from '../arena/frame/framePublisher.ts';
import type { ArenaSceneFrame } from '../arena/frame/sceneFrame.ts';

/** The mounted Arena's published scene, or null when none is mounted. Changes only when the Arena publishes a new frame. */
export const usePublishedScene = (): PublishedScene | null => useSyncExternalStore(subscribeScene, publishedScene);

/** The frame of the mounted Arena, or null before it has one. */
export function useSceneFrame(): ArenaSceneFrame | null {
  const scene = usePublishedScene();
  return useMemo(() => scene?.frame() ?? null, [scene]);
}
