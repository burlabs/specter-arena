import { rosterBody, setArenaScenario, useAppApi } from '@kirocrew/app-sdk';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { RosterItemV1 } from '../contracts/types';
import { ArenaView } from './ArenaView';
import { closeOnEscape } from './ArenaLive';
import * as planner from './exchangePlanner';
import { clearSceneArtCache } from './sceneAssetCache';
import { specterOf } from './testData';

vi.mock('./exchangePlanner', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./exchangePlanner')>();
  return { ...actual, advance: vi.fn(actual.advance) };
});

const running: { state: string; reasonCode: string | null; sinceMs: number } = { state: 'running', reasonCode: null, sinceMs: 1 };
const bots: RosterItemV1[] = rosterBody('default').items;
const specters = new Map(bots.slice(0, 3).map((bot, index) => [bot.bindingId, specterOf(bot, `Wisp${index + 1}`)]));
const arena = (collector = running, complete = true) => <ArenaView bots={bots} complete={complete} collector={collector} rosterRevision={1} specters={specters} xp={new Map()} />;
const settle = () => screen.findByRole('group', { name: 'Arena map' });
const inspectorBody = () => document.getElementById('sa-arena-inspector-body') as HTMLElement;
const listButton = () => screen.getByRole('button', { name: /^(List|Hide list)$/ });
const footer = () => document.querySelector('details.sa-ops') as HTMLDetailsElement;

beforeEach(() => {
  clearSceneArtCache();
  setArenaScenario('arena');
});
afterEach(() => {
  setArenaScenario(null);
  vi.restoreAllMocks();
});

describe('the default Arena view', () => {
  it('shows the toolbar, the map and the tray, and none of the prose that moved to the footer', async () => {
    render(arena());
    await settle();
    const toolbar = screen.getByRole('group', { name: 'Arena toolbar' });
    expect(within(toolbar).getByText('FIXTURE — demo data, not Crew activity')).toBeTruthy();
    expect(within(toolbar).getByText(/^As of/)).toBeTruthy();
    expect(within(toolbar).getByRole('status', { name: /^Arena status:/ })).toBeTruthy();
    expect(within(toolbar).getByRole('button', { name: 'List' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Arena' }).className).toContain('sa-visually-hidden');
    const outside = (text: RegExp) => screen.queryAllByText(text).filter((node) => node.closest('details.sa-ops') === null);
    expect(outside(/^Collector is running/)).toEqual([]);
    expect(outside(/^Attacks show live activity/)).toEqual([]);
    expect(outside(/^Coverage: /)).toEqual([]);
    expect(screen.queryByRole('group', { name: 'Arena summary' })?.closest('details.sa-ops')).not.toBeNull();
    expect(screen.queryByRole('table', { name: 'Tasks' })).toBeNull();
    expect(screen.queryByRole('button', { name: /inspector/i })).toBeNull();
    expect(footer().open).toBe(false);
  });

  it('keeps every removed piece of prose in the footer, with the data intact', async () => {
    render(arena(running, false));
    await settle();
    const ops = within(footer());
    expect(ops.getByText(/^Collector is running/)).toBeTruthy();
    expect(ops.getByText(/^Attacks show live activity/)).toBeTruthy();
    expect(ops.getByText(/^Coverage: \d+ bots? (has|have) a collection gap/)).toBeTruthy();
    expect(ops.getByText(/roster is partial/)).toBeTruthy();
    expect(ops.getByRole('group', { name: 'Arena summary' })).toBeTruthy();
    expect(footer().querySelector('details.sa-bots-on-field')).not.toBeNull();
    expect(ops.getByRole('button', { name: /What the states mean/ })).toBeTruthy();
    expect(ops.getByRole('list', { name: 'Notes' })).toBeTruthy();
  });

  it('shows the roster notes the page hands to the footer', async () => {
    render(
      <ArenaView
        bots={bots}
        complete
        collector={{ ...running, sinceMs: Date.UTC(2026, 10, 24) }}
        rosterRevision={1}
        specters={specters}
        xp={new Map()}
        operational={{ notes: [{ code: 'cron-turns-not-observable', count: null }], rosterTruncated: true, itemCount: 10, persistFailed: true }}
      />,
    );
    await settle();
    const notes = within(footer()).getByRole('list', { name: 'Notes' });
    expect(within(notes).getByText(/Scheduled \(cron\) turns are not observable/)).toBeTruthy();
    expect(within(notes).getByText(/Roster truncated: showing the first 10 bots/)).toBeTruthy();
    expect(within(notes).getByText(/Selection won't be remembered/)).toBeTruthy();
    expect(within(footer()).getByText(/Since/)).toBeTruthy();
  });

  it('opens the footer without a request and without restarting the exchange planner', async () => {
    const get = vi.spyOn(useAppApi(), 'get');
    render(arena());
    await settle();
    await waitFor(() => expect(document.querySelectorAll('.sa-token--specter').length).toBeGreaterThan(0));
    const advance = vi.mocked(planner.advance);
    const requests = get.mock.calls.length;
    const ticks = advance.mock.calls.length;
    expect(ticks).toBeGreaterThan(0);
    fireEvent.click(within(footer()).getByText('Operational details'));
    expect(footer().open).toBe(true);
    fireEvent.click(within(footer()).getByRole('button', { name: /What the states mean/ }));
    fireEvent.click(within(footer()).getByText('Operational details'));
    expect(get.mock.calls.length).toBe(requests);
    expect(advance.mock.calls.length).toBe(ticks);
  });
});

describe('critical states stay visible with the footer closed', () => {
  it('shows a paused collector in the chip and the paused plate', async () => {
    render(arena({ state: 'paused', reasonCode: 'paused', sinceMs: 1 }));
    await settle();
    expect(footer().open).toBe(false);
    expect(screen.getByRole('status', { name: /Arena status: Collection paused/ })).toBeTruthy();
    expect(screen.getByText('Collection paused').closest('details.sa-ops')).toBeNull();
  });

  it('shows a stopped collector with the reason words', async () => {
    render(arena({ state: 'stopped', reasonCode: 'auth-stopped', sinceMs: 1 }));
    await settle();
    expect(screen.getByRole('status', { name: /Crew stopped accepting the collector's access/ })).toBeTruthy();
  });

  it('shows a refused task read in the chip next to the error, and a Retry', async () => {
    vi.spyOn(useAppApi(), 'get').mockImplementation(() => Promise.resolve(new Response('{}', { status: 403 })));
    render(arena());
    expect(await screen.findByText('Not permitted')).toBeTruthy();
    expect(screen.getByRole('status', { name: /Tasks not permitted/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  });

  it('shows stale data in the chip and keeps the alert banner with Retry', async () => {
    vi.useFakeTimers();
    const real = useAppApi().get.bind(useAppApi());
    let down = false;
    vi.spyOn(useAppApi(), 'get').mockImplementation((path: string) => (down && path.includes('/tasks') ? Promise.resolve(new Response('{}', { status: 500 })) : real(path)));
    const { act } = await import('@testing-library/react');
    render(arena());
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    down = true;
    await act(async () => void (await vi.advanceTimersByTimeAsync(15_000)));
    for (let i = 0; i < 12; i += 1) await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(screen.getByRole('status', { name: /Arena status: Showing older data/ })).toBeTruthy();
    expect(within(screen.getByRole('alert')).getByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(footer().open).toBe(false);
    vi.useRealTimers();
  });

  it('reports no active warnings only when nothing is wrong, and a partial roster otherwise', async () => {
    const { unmount } = render(arena(running, false));
    await settle();
    expect(screen.getByRole('status', { name: /Partial roster/ })).toBeTruthy();
    unmount();
    setArenaScenario('arena-empty');
    render(<ArenaView bots={[]} complete collector={running} rosterRevision={1} specters={new Map()} xp={new Map()} />);
    await screen.findByText('No bots are on the roster yet');
    expect(screen.getByRole('status', { name: /Arena status:/ })).toBeTruthy();
  });
});

describe('the List control', () => {
  it('mounts the list only while open, names it with aria-controls, and unmounts it again', async () => {
    render(arena());
    await settle();
    const toggle = listButton();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    const region = document.getElementById(toggle.getAttribute('aria-controls') ?? '') as HTMLElement;
    expect(region).not.toBeNull();
    expect(region.childElementCount).toBe(0);
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toBe('Hide list');
    expect(within(region).getByRole('table', { name: 'Tasks' })).toBeTruthy();
    fireEvent.click(toggle);
    expect(region.childElementCount).toBe(0);
  });

  it('makes no request when the list opens', async () => {
    const get = vi.spyOn(useAppApi(), 'get');
    render(arena());
    await settle();
    const requests = get.mock.calls.length;
    fireEvent.click(listButton());
    expect(get.mock.calls.length).toBe(requests);
  });
});

describe('selection and Escape', () => {
  const trayButton = () => within(screen.getByRole('list', { name: 'Specter tray' })).getAllByRole('button')[0] as HTMLElement;

  it.each([
    ['a tray button', async () => trayButton()],
    ['a map token', async () => document.querySelector('.sa-token--specter [data-scene-node], [data-scene-node][data-sprite="specter"]') as HTMLElement],
    [
      'a list row',
      async () => {
        fireEvent.click(listButton());
        return within(screen.getByRole('table', { name: 'Specters' })).getAllByRole('button')[0] as HTMLElement;
      },
    ],
    [
      'a rail row',
      async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Show Specter rail' }));
        return within(screen.getByRole('complementary', { name: 'Specters' })).getAllByRole('button').find((button) => button.classList.contains('sa-arena-rail__row')) as HTMLElement;
      },
    ],
  ])('opens the inspector from %s, and Escape closes it and returns focus', async (_name, opener) => {
    render(arena());
    await settle();
    const target = await opener();
    expect(target).toBeTruthy();
    expect(inspectorBody().hidden).toBe(true);
    target.focus();
    fireEvent.click(target);
    await waitFor(() => expect(inspectorBody().hidden).toBe(false));
    await within(inspectorBody()).findByRole('heading', { level: 2 });
    fireEvent.keyDown(document.activeElement ?? target, { key: 'Escape' });
    await waitFor(() => expect(inspectorBody().hidden).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(target));
  });

  it('closes the inspector on Escape pressed on the map, in the list, or in the tray, but not before there is a selection', async () => {
    render(arena());
    await settle();
    fireEvent.click(listButton());
    const row = within(screen.getByRole('table', { name: 'Specters' })).getAllByRole('button')[0] as HTMLElement;
    fireEvent.keyDown(row, { key: 'Escape' });
    expect(inspectorBody().hidden).toBe(true);
    fireEvent.click(row);
    await waitFor(() => expect(inspectorBody().hidden).toBe(false));
    fireEvent.keyDown(screen.getByRole('group', { name: 'Arena map' }), { key: 'Escape' });
    expect(inspectorBody().hidden).toBe(true);
    fireEvent.click(row);
    await waitFor(() => expect(inspectorBody().hidden).toBe(false));
    fireEvent.keyDown(within(screen.getByRole('list', { name: 'Specter tray' })).getAllByRole('button')[0] as HTMLElement, { key: 'Escape' });
    expect(inspectorBody().hidden).toBe(true);
  });

  it('leaves an Escape that comes from outside the Arena, such as the assign dialog, alone', async () => {
    render(
      <>
        {arena()}
        <dialog open aria-label="Assign">
          <button type="button">Cancel</button>
        </dialog>
      </>,
    );
    await settle();
    fireEvent.click(within(screen.getByRole('list', { name: 'Specter tray' })).getAllByRole('button')[0] as HTMLElement);
    await waitFor(() => expect(inspectorBody().hidden).toBe(false));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Cancel' }), { key: 'Escape' });
    expect(inspectorBody().hidden).toBe(false);
  });

  it('selecting does not request anything new', async () => {
    const get = vi.spyOn(useAppApi(), 'get');
    render(arena());
    await settle();
    const requests = get.mock.calls.filter((call) => /\/tasks\?/.test(String(call[0]))).length;
    fireEvent.click(trayButton());
    await waitFor(() => expect(inspectorBody().hidden).toBe(false));
    expect(get.mock.calls.filter((call) => /\/tasks\?/.test(String(call[0]))).length).toBe(requests);
  });
});

describe('closeOnEscape', () => {
  const keyEvent = (init: { key: string; target?: HTMLElement; defaultPrevented?: boolean }) => {
    const stop = vi.fn();
    const event = { key: init.key, target: init.target ?? document.body, defaultPrevented: init.defaultPrevented ?? false, stopPropagation: stop } as unknown as ReactKeyboardEvent<HTMLElement>;
    return { event, stop };
  };

  it('closes and stops the event for Escape while something is selected', () => {
    const close = vi.fn();
    const { event, stop } = keyEvent({ key: 'Escape' });
    closeOnEscape(true, close)(event);
    expect(close).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['another key', { key: 'a' }, true],
    ['nothing selected', { key: 'Escape' }, false],
    ['a handled event', { key: 'Escape', defaultPrevented: true }, true],
    ['a text input', { key: 'Escape', target: document.createElement('input') }, true],
    ['a textarea', { key: 'Escape', target: document.createElement('textarea') }, true],
  ])('does nothing for %s', (_name, init, selected) => {
    const close = vi.fn();
    const { event, stop } = keyEvent(init);
    closeOnEscape(selected, close)(event);
    expect(close).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
  });
});

describe('narrow screens', () => {
  it('uses the same single stacked structure with the tray first and no inspector column', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(arena());
    await settle();
    const layout = document.querySelector('.sa-arena-layout') as HTMLElement;
    expect(layout.className).toBe('sa-arena-layout sa-is-rail-collapsed sa-is-inspector-collapsed');
    expect(screen.getByRole('list', { name: 'Specter tray' })).toBeTruthy();
    expect(inspectorBody().hidden).toBe(true);
    vi.unstubAllGlobals();
  });
});
