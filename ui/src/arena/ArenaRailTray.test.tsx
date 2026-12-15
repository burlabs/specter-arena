import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArenaRailTray } from './ArenaRailTray';
import { buildSceneModel } from './sceneModel';
import { NOW, botOf, specterOf } from './testData';

const first = botOf(1, { displayName: 'Atlas', state: 'working', running: 1 });
const second = botOf(2, { displayName: 'Brindle' });
const third = botOf(3, { displayName: 'Cinder' });
const specters = new Map([
  [first.bindingId, specterOf(first, 'Wisp')],
  [second.bindingId, specterOf(second, 'Hush')],
]);
const model = buildSceneModel({ mode: 'FIXTURE', nowMs: NOW, roster: [first, second, third], specters: [...specters.values()], xp: [], tasks: [] });

describe('ArenaRailTray', () => {
  it('has one named button per drawn Specter, and none for a bot with no Specter', () => {
    render(<ArenaRailTray model={model} bots={[first, second, third]} specters={specters} selection={null} onSelect={vi.fn()} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    for (const button of buttons) expect(button.getAttribute('aria-label')).toMatch(/^(Atlas|Brindle), .+/);
    expect(screen.queryByRole('button', { name: /Cinder/ })).toBeNull();
    expect(screen.getByRole('list', { name: 'Specter tray' })).toBeTruthy();
  });

  it('marks the selected Specter pressed and selects on click', () => {
    const onSelect = vi.fn();
    render(<ArenaRailTray model={model} bots={[first, second, third]} specters={specters} selection={{ kind: 'specter', bindingId: second.bindingId }} onSelect={onSelect} />);
    expect(screen.getByRole('button', { name: /^Brindle/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /^Atlas/ }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: /^Atlas/ }));
    expect(onSelect).toHaveBeenCalledWith({ kind: 'specter', bindingId: first.bindingId });
  });

  it('names a Specter by its display name alone when the bot is not on the roster list it was given', () => {
    render(<ArenaRailTray model={model} bots={[]} specters={specters} selection={null} onSelect={vi.fn()} />);
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Atlas', 'Brindle']);
  });

  it('draws initials for a Specter whose record is missing', () => {
    render(<ArenaRailTray model={model} bots={[first, second]} specters={new Map()} selection={null} onSelect={vi.fn()} />);
    expect(screen.queryAllByRole('button')).toHaveLength(2);
    expect(document.querySelectorAll('.sa-token__placeholder')).toHaveLength(2);
  });
});
