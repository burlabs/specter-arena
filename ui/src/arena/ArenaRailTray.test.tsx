import { rosterBody } from '@kirocrew/app-sdk';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RosterItemV1 } from '../contracts/types';
import { ArenaRailTray } from './ArenaRailTray';
import { buildSceneModel } from './sceneModel';
import { NOW, specterOf } from './testData';

const bots: RosterItemV1[] = rosterBody('default').items;
const [first, second] = bots as [RosterItemV1, RosterItemV1];

function tray(selected: string | null = null) {
  const specters = new Map([[first.bindingId, specterOf(first, 'Vesper')]]);
  const model = buildSceneModel({ mode: 'FIXTURE', nowMs: NOW, roster: bots, specters: [...specters.values()], xp: [], tasks: [] });
  const onSelect = vi.fn();
  render(<ArenaRailTray model={model} bots={bots} specters={specters} selection={selected === null ? null : { kind: 'specter', bindingId: selected }} onSelect={onSelect} />);
  return onSelect;
}

describe('ArenaRailTray', () => {
  it('lists one named button per Specter on the field and none for bots without one', () => {
    tray();
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]?.getAttribute('aria-label')).toMatch(/^Atlas, /);
    expect(screen.getByRole('list', { name: 'Specters on the field' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: new RegExp(second.displayName ?? 'zzz') })).toBeNull();
  });

  it('selects the Specter on click and marks the selected one pressed', () => {
    const onSelect = tray(first.bindingId);
    const button = screen.getByRole('button');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(onSelect).toHaveBeenCalledWith({ kind: 'specter', bindingId: first.bindingId });
  });

  it('leaves an unselected Specter unpressed', () => {
    tray();
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false');
  });
});
