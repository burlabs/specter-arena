import { cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BattlefieldScene } from './BattlefieldScene';
import { drawnModelOf, isDrawn } from './drawn';
import { clearSceneArtCache } from './sceneAssetCache';
import { buildSceneModel } from './sceneModel';
import { botOf, inputsOf, specterOf, taskOf } from './testData';
import { NO_PLACEMENT, useScenePlacement } from './useScenePlacement';

const atlas = botOf(1, { displayName: 'Atlas', state: 'working' });
const brindle = botOf(2, { displayName: 'Brindle' });
const model = buildSceneModel(inputsOf({ roster: [atlas, brindle], specters: [specterOf(atlas, 'Vesper')], tasks: [taskOf(1, atlas)] }));
const props = { selection: null, onSelect: vi.fn(), motion: { animate: false, paused: false, togglePause: vi.fn() }, cues: [], celebrating: new Set<string>(), onCueComplete: vi.fn() };
const spots = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-scene-node]')].map((node) => [node.dataset.token, node.style.left, node.style.top]);

beforeEach(() => clearSceneArtCache());
afterEach(cleanup);

describe('drawnModelOf', () => {
  it('keeps every enemy and only the Bots that have a Specter', () => {
    const drawn = drawnModelOf(model);
    expect(drawn.specters.map((specter) => specter.bindingId)).toEqual([atlas.bindingId]);
    expect(drawn.enemies).toBe(model.enemies);
    expect(model.specters.filter(isDrawn)).toEqual(drawn.specters);
  });
});

describe('useScenePlacement', () => {
  it('places each drawn Bot and task, and the same inputs give the same spots', () => {
    const drawn = drawnModelOf(model);
    const first = renderHook(() => useScenePlacement(drawn)).result.current;
    const second = renderHook(() => useScenePlacement(drawn)).result.current;
    expect([...first.specters.keys()]).toEqual([atlas.bindingId]);
    expect([...first.enemies.keys()]).toEqual(model.enemies.map((enemy) => enemy.workId));
    expect(second.specters).toEqual(first.specters);
    expect(second.enemies).toEqual(first.enemies);
  });

  it('keeps a Bot where it stood when the model changes around it', () => {
    const drawn = drawnModelOf(model);
    const { result, rerender } = renderHook(({ scene }) => useScenePlacement(scene), { initialProps: { scene: drawn } });
    const before = result.current.specters.get(atlas.bindingId);
    rerender({ scene: { ...drawn, enemies: [] } });
    expect(result.current.specters.get(atlas.bindingId)).toEqual(before);
  });

  it('gives no placement while there is no model', () => {
    expect(renderHook(() => useScenePlacement(null)).result.current).toBe(NO_PLACEMENT);
  });
});

describe('BattlefieldScene placement prop', () => {
  it('draws the same spots whether it places itself or is handed the Arena’s placement', () => {
    const own = render(<BattlefieldScene model={model} {...props} />);
    const ownSpots = spots(own.container);
    own.unmount();
    const placement = renderHook(() => useScenePlacement(drawnModelOf(model))).result.current;
    const given = render(<BattlefieldScene model={model} {...props} placement={placement} />);
    expect(ownSpots.length).toBeGreaterThan(1);
    expect(spots(given.container)).toEqual(ownSpots);
  });

  it('draws where it is told to', () => {
    const placement = { specters: new Map([[atlas.bindingId, { x: 0.25, y: 0.75 }]]), enemies: new Map(model.enemies.map((enemy) => [enemy.workId, { x: 0.5, y: 0.5 }])) };
    const { container } = render(<BattlefieldScene model={model} {...props} placement={placement} />);
    const hero = container.querySelector<HTMLElement>(`[data-token="${atlas.bindingId}"]`)!;
    expect([hero.style.left, hero.style.top]).toEqual(['25%', '75%']);
  });
});
