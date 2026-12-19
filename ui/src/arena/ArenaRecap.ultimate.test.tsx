import { setArenaScenario, setTaskScenario, rosterBody } from '@kirocrew/app-sdk';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RosterItemV1 } from '../contracts/types';
import { ArenaView } from './ArenaView';
import { clearSceneArtCache } from './sceneAssetCache';
import { specterOf } from './testData';

/** Every hero's sheets count as decoded, so the planner may start an Ultimate wherever its rotation reaches one. */
vi.mock('./ultimateAssets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ultimateAssets')>();
  const ready = { ready: new Set(['vell', 'stitch', 'reeve', 'rattle', 'ember', 'shard', 'poly', 'tide', 'lume', 'moss', 'bur']), failed: new Set<string>() };
  return { ...actual, useUltimateAssets: () => ready, warmUltimate: () => undefined, touchUltimate: () => undefined };
});

const collector = { state: 'running', reasonCode: null, sinceMs: 1 };
const bots: RosterItemV1[] = rosterBody('default').items;
const TUESDAY = new Date(2026, 10, 24, 15, 0, 0);

const flush = async () => {
  for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
};
const run = async (ms: number, step = 100, watch?: () => void) => {
  for (let elapsed = 0; elapsed < ms; elapsed += step) {
    await act(async () => void (await vi.advanceTimersByTimeAsync(step)));
    watch?.();
  }
};
const mount = () => render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map(bots.map((bot) => [bot.bindingId, specterOf(bot, bot.bindingId)]))} xp={new Map()} />);
const choose = async (name: string) => {
  fireEvent.click(within(screen.getByRole('group', { name: 'Arena view' })).getByRole('button', { name }));
  await flush();
};
const layers = () => document.querySelectorAll('.sa-ult').length;
const heroes = () => document.querySelectorAll('.sa-hero.sa-is-attack, .sa-hero.sa-is-cast, .sa-hero.sa-is-ultimate').length;

beforeEach(() => {
  clearSceneArtCache();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  vi.setSystemTime(TUESDAY);
  setArenaScenario('arena');
});
afterEach(() => {
  cleanup();
  setArenaScenario(null);
  setTaskScenario(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Ultimates in a recap (shared contract SC-5)', () => {
  it('plays Attack only while the recap plays (no historical level), stops at once on Pause, and does not catch up on Play', async () => {
    mount();
    await flush();
    await choose('Today');
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    let ultimates = 0;
    let moves = 0;
    await run(70_000, 100, () => {
      ultimates = Math.max(ultimates, layers());
      moves = Math.max(moves, heroes());
    });
    expect(moves).toBeGreaterThan(0);
    expect(ultimates).toBe(0);
    expect(document.querySelector('.sa-hero.sa-is-cast, .sa-hero.sa-is-ultimate')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    await flush();
    expect(layers()).toBe(0);
    expect(heroes()).toBe(0);
    await run(30_000, 500, () => {
      expect(layers()).toBe(0);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await run(1_500, 100, () => {
      expect(layers()).toBe(0);
    });
  }, 60_000);

  it('Exit to live starts a clean live Arena', async () => {
    mount();
    await flush();
    await choose('Today');
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await run(20_000);
    fireEvent.click(screen.getByRole('button', { name: 'Exit to live' }));
    await flush();
    expect(layers()).toBe(0);
    expect(document.querySelector('.sa-hero.sa-is-ultimate')).toBeNull();
  }, 60_000);

  it('draws no layer at all with reduced motion requested', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    mount();
    await flush();
    await choose('Today');
    await run(60_000, 500, () => {
      expect(layers()).toBe(0);
      expect(heroes()).toBe(0);
    });
  }, 60_000);
});
