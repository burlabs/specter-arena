import { rosterBody, setArenaScenario, setTaskScenario, useAppApi } from '@kirocrew/app-sdk';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RosterItemV1 } from '../../contracts/types';
import { ArenaView } from '../ArenaView';
import { clearSceneArtCache } from '../sceneAssetCache';
import { specterOf } from '../testData';
import { publishedScene, publishScene } from './framePublisher';

const collector = { state: 'running', reasonCode: null, sinceMs: 1 };
const bots: RosterItemV1[] = rosterBody('default').items;
const heroes = () => new Map(bots.map((bot) => [bot.bindingId, specterOf(bot, 'Vesper')]));
const mount = () => render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={heroes()} xp={new Map()} />);
const percent = (value: string) => Number.parseFloat(value) / 100;

beforeEach(() => {
  clearSceneArtCache();
  setArenaScenario('arena');
});
afterEach(() => {
  cleanup();
  setArenaScenario(null);
  setTaskScenario(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the live Arena publishes its scene', () => {
  it('publishes a live frame keyed by the roster’s bindingIds, with the 2D scene’s own placements', async () => {
    const { container } = mount();
    await screen.findByRole('group', { name: 'Arena map' });
    const scene = await waitFor(() => {
      const published = publishedScene();
      if (published === null) throw new Error('nothing published');
      return published;
    });
    const frame = scene.frame();
    expect(frame.mode).toBe('live');
    expect(frame.specters.map((specter) => specter.bindingId).sort()).toEqual(bots.map((bot) => bot.bindingId).sort());
    const tokens = [...container.querySelectorAll<HTMLElement>('[data-sprite="specter"]')];
    expect(tokens.length).toBeGreaterThan(0);
    for (const token of tokens) {
      const placed = frame.specters.find((specter) => specter.bindingId === token.dataset.token)?.placement;
      expect(percent(token.style.left)).toBeCloseTo(placed!.x, 4);
      expect(percent(token.style.top)).toBeCloseTo(placed!.y, 4);
    }
    for (const token of container.querySelectorAll<HTMLElement>('[data-sprite="enemy"]')) {
      const placed = frame.tasks.find((task) => task.taskId === token.dataset.token)?.placement;
      expect(percent(token.style.left)).toBeCloseTo(placed!.x, 4);
      expect(percent(token.style.top)).toBeCloseTo(placed!.y, 4);
    }
  });

  it('builds nothing until a renderer asks, and returns the same frame for repeated asks', async () => {
    mount();
    await screen.findByRole('group', { name: 'Arena map' });
    const scene = await waitFor(() => publishedScene() ?? Promise.reject(new Error('nothing published')));
    expect(scene.frame()).toBe(scene.frame());
  });

  it('follows a selection made in the scene, and does not change what the 2D scene shows', async () => {
    const { container } = mount();
    await screen.findByRole('group', { name: 'Arena map' });
    const token = container.querySelector<HTMLElement>('[data-sprite="specter"]')!;
    fireEvent.click(token);
    await waitFor(() => expect(publishedScene()?.frame().selection).toEqual({ kind: 'specter', bindingId: token.dataset.token }));
    expect(token.getAttribute('aria-pressed')).toBe('true');
  });

  it('lets a renderer set the Arena selection through the published seam, and clear it', async () => {
    const { container } = mount();
    await screen.findByRole('group', { name: 'Arena map' });
    const token = container.querySelector<HTMLElement>('[data-sprite="specter"]')!;
    const scene = await waitFor(() => publishedScene() ?? Promise.reject(new Error('nothing published')));
    act(() => scene.select({ kind: 'specter', bindingId: token.dataset.token! }));
    await waitFor(() => expect(token.getAttribute('aria-pressed')).toBe('true'));
    expect(publishedScene()?.frame().selection).toEqual({ kind: 'specter', bindingId: token.dataset.token });
    act(() => publishedScene()!.select(null));
    await waitFor(() => expect(token.getAttribute('aria-pressed')).toBe('false'));
  });

  it('reads no more from Crew than before, and only reads', async () => {
    const get = vi.spyOn(useAppApi(), 'get');
    const post = vi.spyOn(useAppApi(), 'post');
    mount();
    await screen.findByRole('group', { name: 'Arena map' });
    const reads = get.mock.calls.length;
    publishedScene()?.frame();
    publishedScene()?.clock.nowMs();
    expect(get.mock.calls.length).toBe(reads);
    expect(post).not.toHaveBeenCalled();
  });

  it('withdraws the scene when the Arena unmounts, so no renderer outlives it', async () => {
    const { unmount } = mount();
    await screen.findByRole('group', { name: 'Arena map' });
    await waitFor(() => expect(publishedScene()).not.toBeNull());
    unmount();
    expect(publishedScene()).toBeNull();
  });
});

describe('a recap publishes a recap frame and moves the generation per period', () => {
  const TUESDAY = new Date(2026, 10, 24, 15, 0, 0);
  const flush = async () => {
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
  };
  const choose = async (name: string) => {
    fireEvent.click(within(screen.getByRole('group', { name: 'Arena view' })).getByRole('button', { name }));
    await flush();
  };

  it('switches from live to recap and back with a new generation each time, and never two scenes at once', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    vi.setSystemTime(TUESDAY);
    mount();
    await flush();
    const live = publishedScene()!;
    expect(live.frame().mode).toBe('live');
    const liveStale = vi.fn();
    const staleGuard = live.gate.guard(liveStale);
    await choose('Today');
    const recap = publishedScene()!;
    expect(recap.frame().mode).toBe('recap');
    expect(recap.clock.mode).toBe('recap');
    expect(recap).not.toBe(live);
    staleGuard('late click after the mode changed');
    expect(liveStale).not.toHaveBeenCalled();
    await choose('Live');
    expect(publishedScene()!.frame().mode).toBe('live');
  });

  it('keeps the recap clock on the playback cursor', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    vi.setSystemTime(TUESDAY);
    mount();
    await flush();
    await choose('Today');
    const slider = screen.getByRole('slider', { name: 'Playback position' }) as HTMLInputElement;
    expect(publishedScene()!.clock.nowMs()).toBe(0);
    fireEvent.change(slider, { target: { value: slider.max } });
    await flush();
    expect(publishedScene()!.clock.nowMs()).toBeGreaterThan(0);
  });
});

describe('the publisher', () => {
  it('notifies subscribers and accepts a withdrawal', async () => {
    const { subscribeScene } = await import('./framePublisher');
    const seen = vi.fn();
    const unsubscribe = subscribeScene(seen);
    publishScene(null);
    unsubscribe();
    publishScene(null);
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
