import { rosterBody, setArenaScenario } from '@kirocrew/app-sdk';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RosterItemV1 } from '../contracts/types';
import { ArenaView } from './ArenaView';
import { clearSceneArtCache } from './sceneAssetCache';
import { specterOf } from './testData';

const strip = vi.hoisted(() => ({ state: { status: 'ready', url: '/apps/specter-arena/ui/summoning/abyssal-summoning-strip.png' } as { status: string; url: string | null }, calls: 0 }));
vi.mock('./summoningStrip', () => ({
  useSummoningStrip: () => {
    strip.calls += 1;
    return strip.state;
  },
}));

const running = { state: 'running', reasonCode: null, sinceMs: 1 };
const bots: RosterItemV1[] = rosterBody('default').items;
const specterMap = (count: number) => new Map(bots.slice(0, count).map((bot, index) => [bot.bindingId, specterOf(bot, `Wisp${index + 1}`)]));
const arena = (specters = specterMap(3), collector = running) => <ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={specters} xp={new Map()} />;
const summons = () => document.querySelectorAll('.sa-hero__summon');
const drawn = () => document.querySelectorAll('.sa-token--specter img.sa-hero__img');
const settled = async (count: number) => {
  await screen.findByRole('group', { name: 'Arena map' });
  await waitFor(() => expect(drawn()).toHaveLength(count));
};
const choose = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Arena view' })).getByRole('button', { name }));

beforeEach(() => {
  clearSceneArtCache();
  setArenaScenario('arena');
  strip.state = { status: 'ready', url: '/apps/specter-arena/ui/summoning/abyssal-summoning-strip.png' };
  strip.calls = 0;
});
afterEach(() => {
  cleanup();
  setArenaScenario(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the Arena entrance', () => {
  it('summons every drawn Specter when the live Arena opens, and gives each its own start', async () => {
    render(arena());
    await settled(3);
    expect(summons()).toHaveLength(3);
    expect(document.querySelectorAll('.sa-token--specter.sa-is-summoning')).toHaveLength(3);
    const delays = [...document.querySelectorAll<HTMLElement>('.sa-hero__summon')].map((element) => Number.parseInt(element.style.getPropertyValue('--sa-summon-delay'), 10));
    expect(new Set(delays).size).toBe(3);
  });

  it('summons nobody again for a poll, new XP, a new roster array or a Specter that appears later', async () => {
    const { rerender } = render(arena());
    await settled(3);
    const before = [...summons()].map((element) => element.getAttribute('data-summon'));
    rerender(<ArenaView bots={[...bots]} complete collector={running} rosterRevision={2} specters={specterMap(3)} xp={new Map()} />);
    rerender(arena(specterMap(4)));
    await settled(4);
    expect([...summons()].map((element) => element.getAttribute('data-summon'))).toEqual(before);
    const fourth = bots[3]?.bindingId ?? '';
    expect(document.querySelector(`[data-token="${fourth}"]`)?.className).not.toContain('sa-is-summoning');
    expect(document.querySelector(`[data-token="${fourth}"] .sa-hero__summon`)).toBeNull();
  });

  it('plays nothing in a recap, requests no strip there, and plays a fresh entrance after Exit to live', async () => {
    render(arena());
    await settled(3);
    choose('Today');
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Arena map' })).toBeNull());
    expect(summons()).toHaveLength(0);
    const calls = strip.calls;
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(strip.calls).toBe(calls);
    choose('Live');
    await settled(3);
    expect(summons()).toHaveLength(3);
  });

  it('shows everyone at once under reduced motion, and the entrance stays used up', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const { rerender } = render(arena());
    await settled(3);
    expect(summons()).toHaveLength(0);
    expect(document.querySelectorAll('.sa-is-summoning')).toHaveLength(0);
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    rerender(arena(specterMap(3)));
    expect(summons()).toHaveLength(0);
  });

  it('shows everyone at once while the collector is paused, and does not replay when it resumes', async () => {
    const { rerender } = render(arena(specterMap(3), { state: 'paused', reasonCode: null, sinceMs: 1 }));
    await settled(3);
    expect(summons()).toHaveLength(0);
    rerender(arena(specterMap(3), running));
    expect(summons()).toHaveLength(0);
  });

  it('holds the Specters back while the strip decodes, then plays the entrance once it is ready', async () => {
    strip.state = { status: 'loading', url: null };
    const { rerender } = render(arena());
    await settled(3);
    expect(summons()).toHaveLength(0);
    expect(document.querySelector('.sa-arena-stage')?.className).toContain('sa-is-summon-pending');
    strip.state = { status: 'ready', url: '/s.png' };
    rerender(arena(specterMap(3)));
    expect(summons()).toHaveLength(3);
    expect(document.querySelector('.sa-arena-stage')?.className).not.toContain('sa-is-summon-pending');
  });

  it('shows everyone at once when the strip failed, and a strip that arrives later does not replay', async () => {
    strip.state = { status: 'failed', url: null };
    const { rerender } = render(arena());
    await settled(3);
    expect(summons()).toHaveLength(0);
    expect(document.querySelector('.sa-arena-stage')?.className).not.toContain('sa-is-summon-pending');
    strip.state = { status: 'ready', url: '/s.png' };
    rerender(arena(specterMap(3)));
    expect(summons()).toHaveLength(0);
  });

  it('ends a Specter\'s summon on its frame animation and keeps the others playing', async () => {
    render(arena());
    await settled(3);
    const first = document.querySelector('.sa-hero__summon') as HTMLElement;
    for (const type of ['animationend', 'webkitAnimationEnd']) {
      const event = new Event(type, { bubbles: true });
      Object.defineProperty(event, 'animationName', { value: 'sa-arena-summon-frames' });
      act(() => void first.dispatchEvent(event));
    }
    await waitFor(() => expect(summons()).toHaveLength(2));
    expect(document.querySelectorAll('.sa-token--specter.sa-is-summoning')).toHaveLength(2);
  });
});
