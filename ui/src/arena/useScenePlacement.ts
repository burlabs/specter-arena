import { useMemo, useRef } from 'react';
import { placeHeroes } from './heroPlacement';
import { assignFans, assignSlots, blockedSlots, fanTaskPoints, placeScene, slotIdsOf } from './sceneLayout';
import type { Placement, Point } from './sceneLayout';
import type { SceneModel } from './sceneModel';

export const NO_PLACEMENT: Placement = { specters: new Map(), enemies: new Map() };

/**
 * Where every drawn Bot and task stands, in map-normalised points. Each memory ref keeps the last answer so a hero, a fan seat
 * or a slot stays put while the scene changes around it. One owner computes this per mounted Arena and both the 2D scene and the
 * frame read the same result. `model` is the drawn model (`drawnModelOf`); null gives no placement.
 */
export function useScenePlacement(model: SceneModel | null): Placement {
  const heroMemory = useRef<ReadonlyMap<string, Point>>(new Map());
  const fanMemory = useRef<ReadonlyMap<string, number>>(new Map());
  const slotMemory = useRef<ReadonlyMap<string, number>>(new Map());
  const heroBindingIds = useMemo(() => (model === null ? [] : model.specters.map((specter) => specter.bindingId)), [model]);
  const heroPoints = useMemo(() => {
    const next = placeHeroes(heroMemory.current, heroBindingIds);
    heroMemory.current = next;
    return next;
  }, [heroBindingIds]);
  const fans = useMemo(() => {
    if (model === null) return new Map<string, number>();
    const next = assignFans(fanMemory.current, model, heroPoints);
    fanMemory.current = next;
    return next;
  }, [model, heroPoints]);
  const slots = useMemo(() => {
    if (model === null) return new Map<string, number>();
    const next = assignSlots(slotMemory.current, slotIdsOf(model, fans), undefined, blockedSlots(heroPoints.values(), fanTaskPoints(model, heroPoints, fans)));
    slotMemory.current = next;
    return next;
  }, [model, heroPoints, fans]);
  return useMemo(() => (model === null ? NO_PLACEMENT : placeScene(model, slots, heroPoints, fans)), [model, slots, heroPoints, fans]);
}
