import { fixtureNavigations, rosterBody, setArenaScenario, setWaitScenario } from '@kirocrew/app-sdk';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RosterItemV1 } from '../contracts/types';
import { ArenaView } from './ArenaView';
import { clearSceneArtCache } from './sceneAssetCache';
import { xpOf } from './testData';

const collector = { state: 'running', reasonCode: null, sinceMs: 1 };
const bots: RosterItemV1[] = rosterBody('default').items;

beforeEach(() => clearSceneArtCache());
afterEach(() => {
  setArenaScenario(null);
  vi.restoreAllMocks();
});

function view() {
  const first = bots[0];
  if (first === undefined) throw new Error('no bots');
  return render(<ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={new Map()} xp={new Map([[first.bindingId, xpOf(first, 120, 2)]])} />);
}
const settle = () => screen.findByRole('group', { name: 'Arena map' });

describe('the live Arena with waits (FP-65)', () => {
  it('has no Needs you panel when nothing waits, and an emblem guide beside the mode bar', async () => {
    setArenaScenario('arena');
    view();
    await settle();
    expect(screen.queryByRole('region', { name: 'Needs you' })).toBeNull();
    expect(screen.getByRole('button', { name: 'What the emblems mean' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('lists an own-chat wait by Bot name and opens its chat on click', async () => {
    setArenaScenario('arena');
    setWaitScenario('own');
    view();
    await settle();
    const panel = await screen.findByRole('region', { name: 'Needs you' });
    const row = within(panel).getByRole('button', { name: /^Atlas\s*Needs approval\s*7 min$/ });
    fireEvent.click(row);
    expect(fixtureNavigations).toEqual(['/chat?sid=member-bot1-0123456789ab.memory-bot1']);
  });

  it('changes no XP figure (FP-65-AC12)', async () => {
    setArenaScenario('arena');
    view();
    await settle();
    const before = within(screen.getByRole('group', { name: 'Arena summary' })).getByText('Committed XP').nextElementSibling?.textContent;
    cleanup();
    setWaitScenario('twelve');
    view();
    await settle();
    await screen.findByRole('region', { name: 'Needs you' });
    expect(within(screen.getByRole('group', { name: 'Arena summary' })).getByText('Committed XP').nextElementSibling?.textContent).toBe(before);
    expect(before).toBe('120');
  });

  it('hides the feature when the backend has no waits route', async () => {
    setArenaScenario('arena');
    setWaitScenario('unsupported');
    view();
    await settle();
    expect(screen.queryByRole('region', { name: 'Needs you' })).toBeNull();
  });
});
