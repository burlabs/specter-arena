import { rosterBody, setArenaScenario, useAppApi } from '@kirocrew/app-sdk';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RosterItemV1 } from '../contracts/types';
import { escapeCloses } from './ArenaLive';
import { ArenaView } from './ArenaView';
import { clearSceneArtCache } from './sceneAssetCache';
import { specterOf } from './testData';

const collector = { state: 'running', reasonCode: null, sinceMs: 1 };
const bots: RosterItemV1[] = rosterBody('default').items;
const specters = new Map(bots.slice(0, 3).map((bot) => [bot.bindingId, specterOf(bot, `Spec ${bot.bindingId.slice(-2)}`)]));

beforeEach(() => clearSceneArtCache());
afterEach(() => {
  setArenaScenario(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function arena(props: { collector?: typeof collector; withSpecters?: boolean } = {}) {
  return render(
    <ArenaView bots={bots} complete collector={props.collector ?? collector} rosterRevision={1} specters={props.withSpecters === false ? new Map() : specters} xp={new Map()} />,
  );
}
const settle = () => screen.findByRole('group', { name: 'Arena map' });
const inspectorBody = () => document.getElementById('sa-arena-inspector-body') as HTMLElement;
const inspectorOpen = () => !inspectorBody().hidden;
const openList = () => fireEvent.click(screen.getByRole('button', { name: 'List' }));

describe('selecting opens the inspector', () => {
  it('opens from a map token', async () => {
    setArenaScenario('arena');
    arena();
    await settle();
    expect(inspectorOpen()).toBe(false);
    fireEvent.click(document.querySelector('[data-scene-node="specter"]') as HTMLElement);
    expect(inspectorOpen()).toBe(true);
  });

  it('opens from a tray button, from a rail row and from a list row', async () => {
    setArenaScenario('arena');
    arena();
    await settle();
    fireEvent.click(within(screen.getByRole('list', { name: 'Specters on the field' })).getAllByRole('button')[0]!);
    expect(inspectorOpen()).toBe(true);
    fireEvent.click(within(inspectorBody()).getAllByRole('button', { name: 'Close inspector' })[0]!);
    expect(inspectorOpen()).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Show Specter rail' }));
    fireEvent.click(within(document.getElementById('sa-arena-rail-body') as HTMLElement).getAllByRole('button', { name: /Atlas/ })[0]!);
    expect(inspectorOpen()).toBe(true);
    fireEvent.click(within(inspectorBody()).getAllByRole('button', { name: 'Close inspector' })[0]!);

    openList();
    fireEvent.click(within(screen.getByRole('table', { name: 'Tasks' })).getAllByRole('button')[0]!);
    expect(inspectorOpen()).toBe(true);
  });
});

describe('Escape', () => {
  it('closes the inspector from the map and returns focus to the token that opened it', async () => {
    setArenaScenario('arena');
    arena();
    await settle();
    const token = document.querySelector('[data-scene-node="specter"]') as HTMLElement;
    token.focus();
    fireEvent.click(token);
    await waitFor(() => expect(inspectorOpen()).toBe(true));
    fireEvent.keyDown(screen.getByRole('group', { name: 'Arena map' }), { key: 'Escape' });
    expect(inspectorOpen()).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(token));
  });

  it('closes the inspector from the tray and from the list, and returns focus to the opener', async () => {
    setArenaScenario('arena');
    arena();
    await settle();
    const tray = within(screen.getByRole('list', { name: 'Specters on the field' })).getAllByRole('button')[0]!;
    tray.focus();
    fireEvent.click(tray);
    await waitFor(() => expect(inspectorOpen()).toBe(true));
    fireEvent.keyDown(tray, { key: 'Escape' });
    expect(inspectorOpen()).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(tray));

    openList();
    const row = within(screen.getByRole('table', { name: 'Tasks' })).getAllByRole('button')[0]!;
    row.focus();
    fireEvent.click(row);
    await waitFor(() => expect(inspectorOpen()).toBe(true));
    fireEvent.keyDown(row, { key: 'Escape' });
    expect(inspectorOpen()).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(row));
  });

  it('leaves the inspector open when Escape closes a dialog outside the Arena', async () => {
    setArenaScenario('arena');
    render(
      <>
        <ArenaView bots={bots} complete collector={collector} rosterRevision={1} specters={specters} xp={new Map()} />
        <dialog open aria-label="Assign">
          <button type="button">Close</button>
        </dialog>
      </>,
    );
    await settle();
    fireEvent.click(document.querySelector('[data-scene-node="specter"]') as HTMLElement);
    expect(inspectorOpen()).toBe(true);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Close' }), { key: 'Escape' });
    expect(inspectorOpen()).toBe(true);
  });

  it('does nothing without a selection, for other keys, for a handled event, or inside a field or dialog', () => {
    const close = vi.fn();
    const input = document.createElement('input');
    const inDialog = document.createElement('dialog');
    inDialog.setAttribute('open', '');
    const inner = document.createElement('button');
    inDialog.append(inner);
    const event = (key: string, target: EventTarget, defaultPrevented = false) => ({ key, target, defaultPrevented, stopPropagation: vi.fn() }) as never;
    escapeCloses(event('Escape', document.body), false, close);
    escapeCloses(event('Enter', document.body), true, close);
    escapeCloses(event('Escape', document.body, true), true, close);
    escapeCloses(event('Escape', input), true, close);
    escapeCloses(event('Escape', inner), true, close);
    expect(close).not.toHaveBeenCalled();
    const stop = event('Escape', document.body);
    escapeCloses(stop, true, close);
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('the List toggle', () => {
  it('mounts and unmounts the list, and names what it controls', async () => {
    setArenaScenario('arena');
    arena();
    await settle();
    const toggle = screen.getByRole('button', { name: 'List' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('region', { name: 'Arena list' })).toBeNull();
    expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')?.hidden).toBe(true);
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const list = screen.getByRole('region', { name: 'Arena list' });
    expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')?.contains(list)).toBe(true);
    fireEvent.click(toggle);
    expect(screen.queryByRole('region', { name: 'Arena list' })).toBeNull();
  });

  it('is not offered while the arena has nothing to list', () => {
    setArenaScenario('arena');
    arena();
    expect(screen.queryByRole('button', { name: 'List' })).toBeNull();
    expect(screen.getByText('FIXTURE — demo data, not Crew activity')).toBeTruthy();
  });
});

describe('critical states stay visible with Operational details closed', () => {
  const chip = () => screen.getByRole('status', { name: /^Arena status:/ });
  const ops = () => document.querySelector('details.sa-ops') as HTMLDetailsElement;

  it('shows a paused collector in the chip and on the map', async () => {
    setArenaScenario('arena');
    arena({ collector: { state: 'paused', reasonCode: null, sinceMs: 1 } });
    await settle();
    expect(ops().open).toBe(false);
    expect(chip().textContent).toContain('Collection paused');
    expect(chip().getAttribute('data-severity')).toBe('alert');
    expect(document.querySelectorAll('.sa-arena-plate--paused')).toHaveLength(1);
  });

  it('shows a forbidden read as the error state and in the chip', async () => {
    setArenaScenario('arena');
    vi.spyOn(useAppApi(), 'get').mockImplementation(() => Promise.resolve(new Response('{}', { status: 403 })));
    arena();
    expect(await screen.findByText('Not permitted')).toBeTruthy();
    expect(chip().textContent).toContain('Task read not permitted');
    expect(ops().open).toBe(false);
  });

  it('shows stale data as the alert banner and in the chip, and calm otherwise', async () => {
    setArenaScenario('arena');
    vi.useFakeTimers();
    const real = useAppApi().get.bind(useAppApi());
    let down = false;
    vi.spyOn(useAppApi(), 'get').mockImplementation((path: string) => (down && path.includes('/tasks') ? Promise.resolve(new Response('{}', { status: 500 })) : real(path)));
    arena();
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(chip().textContent).not.toContain('Showing older task data');
    down = true;
    await act(async () => void (await vi.advanceTimersByTimeAsync(15_000)));
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(screen.getByRole('alert').textContent).toMatch(/Showing data from/);
    expect(chip().textContent).toContain('Showing older task data');
    expect(ops().open).toBe(false);
  });

  it('keeps the FIXTURE label in the toolbar while Operational details is closed', async () => {
    setArenaScenario('arena');
    arena();
    await settle();
    const toolbar = screen.getByRole('group', { name: 'Arena controls' });
    expect(within(toolbar).getByText('FIXTURE — demo data, not Crew activity')).toBeTruthy();
    expect(screen.queryByText('LIVE')).toBeNull();
  });
});

describe('Operational details', () => {
  it('holds the routine prose, counts and legends that left the default view, and the collector sentence only there', async () => {
    setArenaScenario('arena');
    arena();
    await settle();
    const ops = document.querySelector('details.sa-ops') as HTMLElement;
    expect(within(ops).getByText(/^Attacks show live activity, not progress\./)).toBeTruthy();
    expect(within(ops).getByRole('group', { name: 'Arena summary' })).toBeTruthy();
    expect(within(ops).getByRole('button', { name: /What the states mean/ })).toBeTruthy();
    expect(screen.getAllByText(/^Collector is running\./)).toHaveLength(1);
    expect(ops.contains(screen.getByText(/^Collector is running\./))).toBe(true);
    expect(screen.queryByRole('heading', { name: 'Arena', level: 2 })?.className).toContain('sa-visually-hidden');
  });

  it('opening it makes no request and does not remount the scene', async () => {
    setArenaScenario('arena');
    arena();
    await settle();
    const scene = document.querySelector('.sa-arena-scene');
    const get = vi.spyOn(useAppApi(), 'get');
    const ops = document.querySelector('details.sa-ops') as HTMLDetailsElement;
    ops.open = true;
    fireEvent(ops, new Event('toggle'));
    fireEvent.click(within(ops).getByRole('button', { name: /What the states mean/ }));
    expect(get).not.toHaveBeenCalled();
    expect(document.querySelector('.sa-arena-scene')).toBe(scene);
    expect(ops.open).toBe(true);
  });
});
