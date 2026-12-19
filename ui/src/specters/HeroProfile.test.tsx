import { useAppApi } from '@kirocrew/app-sdk';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rosterBody } from '@kirocrew/app-sdk';
import { clearSceneArtCache } from '../arena/sceneAssetCache';
import type { RosterItemV1 } from '../contracts/types';
import type { XpView } from '../work/useXp';
import { summaryOf } from '../work/testData';
import { clearAssetCache } from './assetCache';
import { HeroProfile } from './HeroProfile';
import { heroOf } from './testData';

const [atlas, brindle] = rosterBody('default').items as [RosterItemV1, RosterItemV1];
const reeve = (bot: RosterItemV1) => heroOf({ bindingId: bot.bindingId, heroId: 'reeve', displayName: 'Reeve', name: 'Reeve', epithet: 'The steady warden', personality: 'Patient and exact.' });
const ready = (level: number, totalXp: number): XpView => ({ status: 'ready', summary: summaryOf({ bindingId: atlas.bindingId, level, totalXp, levelFloorXp: 0, nextLevelXp: totalXp + 100 }) });

beforeEach(() => {
  vi.useFakeTimers();
  clearAssetCache();
  clearSceneArtCache();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const flush = async () => {
  for (let index = 0; index < 6; index += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
};
const bar = (scope: HTMLElement) => within(scope).getByRole('list', { name: 'Abilities' });
const slots = (scope: HTMLElement) => within(bar(scope)).getAllByRole('listitem').map((item) => item.textContent);
const profiles = () => screen.getAllByRole('region');

describe('HeroProfile', () => {
  it('shows the hero, both names, level, XP and personality, with the ability bar locked by level', () => {
    render(<HeroProfile bot={atlas} specter={reeve(atlas)} xp={ready(1, 20)} />);
    const [profile] = profiles() as [HTMLElement];
    expect(within(profile).getByRole('heading', { level: 3, name: 'Reeve' })).toBeTruthy();
    expect(profile.textContent).toContain('The steady warden');
    expect(profile.textContent).toContain('Patient and exact.');
    expect(profile.textContent).toContain('Level 1 · 20 XP');
    expect(profile.textContent).toContain('Atlas’s Specter');
    expect(slots(profile)).toEqual(['AttackUnlocked', 'CastUnlocks at Lv. 2', 'UltimateUnlocks at Lv. 5', 'Exalted UltimateUnlocks at Lv. 10']);
    expect(within(profile).getByRole('button', { name: 'Cast' }).hasAttribute('disabled')).toBe(true);
    expect(within(profile).getByRole('img', { name: 'Reeve and a practice target, large preview' })).toBeTruthy();
  });

  it('gives two Bots wearing Reeve their own level, XP and unlocks', () => {
    render(
      <>
        <HeroProfile bot={atlas} specter={reeve(atlas)} xp={ready(1, 20)} />
        <HeroProfile bot={brindle} specter={reeve(brindle)} xp={ready(6, 900)} />
      </>,
    );
    const [first, second] = profiles() as [HTMLElement, HTMLElement];
    expect(first.textContent).toContain('Level 1 · 20 XP');
    expect(second.textContent).toContain('Level 6 · 900 XP');
    expect(slots(first)).toEqual(['AttackUnlocked', 'CastUnlocks at Lv. 2', 'UltimateUnlocks at Lv. 5', 'Exalted UltimateUnlocks at Lv. 10']);
    expect(slots(second)).toEqual(['AttackUnlocked', 'CastUnlocked', 'UltimateUnlocked', 'Exalted UltimateUnlocks at Lv. 10']);
    expect(within(first).queryAllByRole('button', { name: 'Cast' })).toHaveLength(1);
    expect(within(second).getByRole('button', { name: 'Cast' }).hasAttribute('disabled')).toBe(false);
  });

  it('shows Exalted as not available yet, even at level 10', () => {
    render(<HeroProfile bot={atlas} specter={reeve(atlas)} xp={ready(10, 5000)} />);
    const [profile] = profiles() as [HTMLElement];
    expect(slots(profile)[3]).toBe('Exalted UltimateNot available yet');
    expect(within(profile).getByRole('button', { name: 'Exalted Ultimate' }).hasAttribute('disabled')).toBe(true);
  });

  it('never shows an unread level as Level 1: it says so and locks Cast, Ultimate and Exalted', () => {
    for (const xp of [{ status: 'loading' } as const, { status: 'failed', failure: 'offline' } as const]) {
      const { unmount } = render(<HeroProfile bot={atlas} specter={reeve(atlas)} xp={xp} />);
      const [profile] = profiles() as [HTMLElement];
      expect(profile.textContent).not.toContain('Level 1');
      expect(profile.textContent).not.toContain('0 XP');
      expect(slots(profile)).toEqual(['AttackUnlocked', 'CastUnavailable until the level is read', 'UltimateUnavailable until the level is read', 'Exalted UltimateUnavailable until the level is read']);
      unmount();
    }
  });

  it('says when the backend cannot supply XP, not that it failed', () => {
    render(<HeroProfile bot={atlas} specter={reeve(atlas)} xp={{ status: 'failed', failure: 'unsupported' }} />);
    expect(screen.getByText('Not supported by this backend')).toBeTruthy();
  });

  it('plays Attack at the practice target without any request or write', async () => {
    const api = useAppApi();
    const post = vi.spyOn(api, 'post');
    const get = vi.spyOn(api, 'get');
    render(<HeroProfile bot={atlas} specter={reeve(atlas)} xp={ready(1, 20)} />);
    await flush();
    const [profile] = profiles() as [HTMLElement];
    fireEvent.click(within(profile).getByRole('button', { name: 'Attack' }));
    expect(profile.querySelector('[data-animation]')?.getAttribute('data-animation')).toBe('attack');
    await act(async () => void (await vi.advanceTimersByTimeAsync(4_000)));
    expect(post).not.toHaveBeenCalled();
    const paths = get.mock.calls.map(([path]) => String(path));
    expect(paths.filter((path) => /xp|task|work|attempt/.test(path))).toEqual([]);
  });

  it('plays only its own Bot’s stage: pressing Attack on one profile leaves the other idle', async () => {
    render(
      <>
        <HeroProfile bot={atlas} specter={reeve(atlas)} xp={ready(6, 900)} />
        <HeroProfile bot={brindle} specter={reeve(brindle)} xp={ready(6, 900)} />
      </>,
    );
    await flush();
    const [first, second] = profiles() as [HTMLElement, HTMLElement];
    fireEvent.click(within(first).getByRole('button', { name: 'Attack' }));
    expect(first.querySelector('[data-animation]')?.getAttribute('data-animation')).toBe('attack');
    expect(second.querySelector('[data-animation]')?.getAttribute('data-animation')).toBe('idle');
  });

  it('keeps the avatar pack steps and address behind a Crew avatar button', () => {
    render(<HeroProfile bot={atlas} specter={reeve(atlas)} xp={ready(1, 20)} />);
    expect(screen.queryByRole('link', { name: /avatar pack$/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Crew avatar' }));
    expect((screen.getByRole('link', { name: 'Download Reeve’s avatar pack' }) as HTMLAnchorElement).href).toContain('specters-reeve.pack.json');
  });
});
