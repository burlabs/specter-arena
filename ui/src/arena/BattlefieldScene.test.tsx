import { useAppApi } from '@kirocrew/app-sdk';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setSceneAssetsFailing } from '@kirocrew/app-sdk';
import { HERO_GAP_PX } from './heroPlacement';
import { laneSlots } from './laneSlots';
import { BattlefieldScene } from './BattlefieldScene';
import { EMPTY_SNAPSHOT } from './exchangePlanner';
import type { ExchangeSnapshot } from './exchangePlanner';
import { heroSizePx } from './minionSize';
import type { PresentationCue } from './PresentationCueLayer';
import { clearSceneArtCache } from './sceneAssetCache';
import { buildSceneModel } from './sceneModel';
import type { ArenaSelection } from './selection';
import type { SceneWaits } from './waits';
import type { ReactNode } from 'react';
import { PatrolMarks } from '../patrols/PatrolMarks';
import { patrolOf } from '../patrols/testData';
import { botOf, creditedOf, inputsOf, specterOf, taskOf, xpOf } from './testData';

const atlas = botOf(1, { displayName: 'Atlas', state: 'working' });
const brindle = botOf(2, { displayName: 'Brindle' });
const dune = botOf(3, { displayName: 'Dune', state: 'unknown' });

const work = [
  taskOf(1, atlas, { kind: 'worker', runMs: 90_000 }),
  taskOf(2, atlas, { kind: 'bot-turn', runMs: 300_000 }),
  taskOf(3, atlas, { kind: 'worker', runMs: 1_000_000 }),
  creditedOf(4, atlas, { kind: 'worker', runMs: 600_000, xpCredited: 14 }),
];

const model = buildSceneModel(inputsOf({ roster: [atlas, brindle, dune], specters: [specterOf(atlas, 'Vesper'), specterOf(brindle, 'Wisp'), specterOf(dune, 'Murk')], xp: [xpOf(atlas, 250, 3)], tasks: work }));
const motion = { animate: true, paused: false, togglePause: vi.fn() };

function show(props: { selection?: ArenaSelection | null; onSelect?: (s: ArenaSelection) => void; animate?: boolean; paused?: boolean; toggle?: () => void; cues?: PresentationCue[]; celebrating?: Set<string>; onCueComplete?: (id: string) => void } = {}) {
  return render(
    <BattlefieldScene
      model={model}
     
      selection={props.selection ?? null}
      onSelect={props.onSelect ?? vi.fn()}
      motion={{ animate: props.animate ?? true, paused: props.paused ?? false, togglePause: props.toggle ?? motion.togglePause }}
      cues={props.cues ?? []}
      celebrating={props.celebrating ?? new Set()}
      onCueComplete={props.onCueComplete ?? vi.fn()}
    />,
  );
}

beforeEach(() => clearSceneArtCache());
afterEach(() => {
  setSceneAssetsFailing(false);
  vi.restoreAllMocks();
});

describe('a waiting Specter', () => {
  it('is announced as Waiting on you, never as No turn running, and is not engaging', () => {
    const fenn = botOf(4, { displayName: 'Fenn', state: 'waiting' });
    const waitingModel = buildSceneModel(inputsOf({ roster: [fenn], specters: [specterOf(fenn, 'Hollow')] }));
    render(<BattlefieldScene model={waitingModel} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} />);
    const token = screen.getByRole('button', { name: /^Fenn, Waiting on you, Level 1$/ });
    expect(token.className).not.toContain('sa-is-engaging');
    expect(token.getAttribute('aria-label')).not.toContain('No turn running');
  });
});

describe('tokens', () => {
  it('has one named button per specter and per enemy with a sprite marker each', () => {
    const { container } = show();
    expect(container.querySelectorAll('[data-sprite]')).toHaveLength(3 + 4);
    expect(container.querySelectorAll('[data-scene-node]')).toHaveLength(7);
    expect(screen.getByRole('button', { name: /^Atlas ×3 attempts, Working, Level 3, 3 open attempts$/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Brindle, No turn running, Level 1$/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Dune.*Coverage unknown/ })).toBeTruthy();
  });

  it('names each token by its bot, so two bots with the same hero name are told apart, and never prints the hero name', () => {
    const twinA = botOf(4, { displayName: 'Twin A' });
    const twinB = botOf(5, { displayName: 'Twin B' });
    const twins = buildSceneModel(inputsOf({ roster: [twinA, twinB], specters: [specterOf(twinA, 'Vesper'), specterOf(twinB, 'Vesper')], tasks: [] }));
    const { container } = render(<BattlefieldScene model={twins} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} />);
    const labels = [...container.querySelectorAll('.sa-token--specter .sa-token__label')].map((node) => node.textContent);
    expect(labels).toEqual(['Twin A', 'Twin B']);
    expect(screen.getByRole('button', { name: /^Twin A,/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Twin B,/ })).toBeTruthy();
    expect(container.textContent).not.toContain('Vesper');
    expect(container.querySelector('.sa-token--specter')?.getAttribute('aria-label')).not.toContain('Vesper');
  });

  it('keeps the whole bot name in the accessible name of a token whose printed name is truncated', () => {
    const longName = 'A very long bot name that cannot fit under a token';
    const long = botOf(6, { displayName: longName });
    const longModel = buildSceneModel(inputsOf({ roster: [long], specters: [specterOf(long, 'Vesper')], tasks: [] }));
    const { container } = render(<BattlefieldScene model={longModel} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} />);
    expect(container.querySelector('.sa-token__label')?.textContent).toBe(longName);
    expect(container.querySelector('.sa-token--specter')?.getAttribute('aria-label')).toContain(longName);
  });

  it('draws no token for a bot that has no Specter yet, and keeps it out of the keyboard order', () => {
    const noHero = buildSceneModel(inputsOf({ roster: [atlas, brindle], specters: [specterOf(atlas, 'Vesper')], tasks: [work[0]!] }));
    const { container } = render(<BattlefieldScene model={noHero} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} />);
    expect(container.querySelectorAll('[data-sprite="specter"]')).toHaveLength(1);
    expect(container.querySelector(`[data-token="${brindle.bindingId}"]`)).toBeNull();
    expect(screen.queryByText(/no Specter yet/i)).toBeNull();
    const first = container.querySelector<HTMLElement>('[data-scene-node]')!;
    first.focus();
    fireEvent.keyDown(first, { key: 'End' });
    expect(document.activeElement).toBe(container.querySelectorAll('[data-scene-node]')[1]);
  });

  it('shows one specter node for three attempts with a count badge, never clones', () => {
    const { container } = show();
    expect(container.querySelectorAll('[data-token="' + atlas.bindingId + '"]')).toHaveLength(1);
    expect(screen.getByText('×3 attempts')).toBeTruthy();
  });

  it('names enemies by their kind and run time, state, progress and the word task, and never by size', () => {
    show();
    expect(screen.getByRole('button', { name: 'Worker task · 1 min, Running, Progress unknown, task' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bot turn · 5 min, Running, Progress unknown, task' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Worker task · 16 min, Running, Progress unknown, task' })).toBeTruthy();
  });

  it('gives every token an accessible name that contains the words printed on it (WCAG 2.5.3)', () => {
    const { container } = show();
    const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}+\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    const tokens = [...container.querySelectorAll<HTMLElement>('[data-scene-node]')];
    expect(tokens).toHaveLength(7);
    for (const token of tokens) {
      expect(words(token.getAttribute('aria-label') ?? ''), token.getAttribute('aria-label') ?? '').toContain(words(token.textContent ?? ''));
    }
  });

  it('shows the defeated pose with its committed XP and no animation class', () => {
    show();
    const shipped = screen.getByRole('button', { name: /^Worker task · 10 min, Defeated.*\+14 XP, task$/ });
    expect(within(shipped).getByText('+14 XP')).toBeTruthy();
    expect(shipped.className).toContain('sa-is-defeated');
    expect(shipped.querySelector('.sa-is-animated')).toBeNull();
    expect(shipped.querySelector('.sa-is-static')).not.toBeNull();
  });

  it('draws one engagement line per engaged pair, one for each running task of the bot', () => {
    const { container } = show();
    expect(container.querySelectorAll('.sa-arena-engage')).toHaveLength(3);
    expect(container.querySelector('[data-engage]')?.getAttribute('data-engage')).toBe(`${atlas.bindingId}:${work[0]?.taskId}`);
  });

  it('marks the selected token with aria-pressed and reports selections', () => {
    const onSelect = vi.fn();
    show({ onSelect, selection: { kind: 'work', workId: work[2]!.taskId } });
    expect(screen.getByRole('button', { name: /^Worker task · 16 min/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /^Worker task · 10 min/ }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: /^Worker task · 10 min/ }));
    expect(onSelect).toHaveBeenCalledWith({ kind: 'work', workId: work[3]!.taskId });
    fireEvent.click(screen.getByRole('button', { name: /^Atlas ×3 attempts/ }));
    expect(onSelect).toHaveBeenCalledWith({ kind: 'specter', bindingId: atlas.bindingId });
  });
});

describe('hero placement and minion size', () => {
  const heroSpots = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-sprite="specter"]')].map((node) => [node.dataset.token, node.style.left, node.style.top]);
  const percent = (text: string) => Number.parseFloat(text);
  const props = { selection: null, onSelect: vi.fn(), motion, cues: [], celebrating: new Set<string>(), onCueComplete: vi.fn() };

  it('stands every hero on a lane or jungle slot, at least a hero gap apart', () => {
    const { container } = render(<BattlefieldScene model={model} {...props} />);
    const spots = heroSpots(container);
    expect(spots).toHaveLength(3);
    const points = spots.map(([, left, top]) => ({ x: percent(left as string) / 100, y: percent(top as string) / 100 }));
    for (const point of points) expect(laneSlots().some((slot) => Math.abs(slot.point.x - point.x) < 1e-4 && Math.abs(slot.point.y - point.y) < 1e-4)).toBe(true);
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        expect(Math.hypot(((points[i] as { x: number }).x - (points[j] as { x: number }).x) * 1672, ((points[i] as { y: number }).y - (points[j] as { y: number }).y) * 941)).toBeGreaterThanOrEqual(HERO_GAP_PX);
      }
    }
  });

  it('draws each task beside its own hero, closer to it than to any other hero', () => {
    const { container } = render(<BattlefieldScene model={model} {...props} />);
    const at = (el: Element) => {
      const style = (el as HTMLElement).style;
      return { x: percent(style.left) / 100, y: percent(style.top) / 100 };
    };
    const heroes = new Map([...container.querySelectorAll('[data-sprite="specter"]')].map((el) => [el.getAttribute('data-token') as string, at(el)]));
    const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot((a.x - b.x) * 1672, (a.y - b.y) * 941);
    let checked = 0;
    for (const enemy of model.enemies) {
      const owner = enemy.engagedBy.find((id) => heroes.has(id));
      if (owner === undefined) continue;
      const el = container.querySelector(`[data-token="${enemy.workId}"]`) as Element;
      const mine = dist(at(el), heroes.get(owner) as { x: number; y: number });
      expect(mine).toBeLessThan(275);
      for (const [id, point] of heroes) if (id !== owner) expect(dist(at(el), point)).toBeGreaterThan(mine);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('puts every hero on the same spot at every mount', () => {
    const one = heroSpots(render(<BattlefieldScene model={model} {...props} />).container);
    cleanup();
    const again = heroSpots(render(<BattlefieldScene model={model} {...props} />).container);
    expect(again).toEqual(one);
    expect(one).toHaveLength(3);
  });

  it('does not move a hero on a later poll, and a joining bot leaves the others where they stand', () => {
    const { container, rerender } = render(<BattlefieldScene model={model} {...props} />);
    const before = heroSpots(container);
    const polled = buildSceneModel(inputsOf({ roster: [atlas, brindle, dune], specters: [specterOf(atlas, 'Vesper'), specterOf(brindle, 'Wisp'), specterOf(dune, 'Murk')], xp: [xpOf(atlas, 251, 3)], tasks: work }));
    rerender(<BattlefieldScene model={polled} {...props} />);
    expect(heroSpots(container)).toEqual(before);
    const fenn = botOf(4, { displayName: 'Fenn' });
    const joined = buildSceneModel(inputsOf({ roster: [atlas, brindle, dune, fenn], specters: [specterOf(atlas, 'Vesper'), specterOf(brindle, 'Wisp'), specterOf(dune, 'Murk'), specterOf(fenn, 'Hollow')], tasks: work }));
    rerender(<BattlefieldScene model={joined} {...props} />);
    const after = heroSpots(container);
    expect(after).toHaveLength(4);
    for (const spot of before) expect(after).toContainEqual(spot);
  });

  it('sets the minion scale from the size class on each token and a base size on the stage', () => {
    const { container } = render(<BattlefieldScene model={model} {...props} />);
    const byClass = new Map<string, string>();
    for (const token of container.querySelectorAll<HTMLElement>('[data-sprite="enemy"]')) byClass.set(token.dataset.sizeClass as string, token.style.getPropertyValue('--sa-minion-scale'));
    expect(Object.fromEntries(byClass)).toEqual({ small: '0.8', medium: '1', large: '1.3' });
    expect(container.querySelector<HTMLElement>('.sa-arena-stage')?.style.getPropertyValue('--sa-minion-base')).toBe('36.40px');
  });

  it('draws the overview on a corner of the map frame, beside the viewport and not inside the pan area', () => {
    const { container } = render(<BattlefieldScene model={model} {...props} />);
    const minimap = container.querySelector('.sa-arena-minimap');
    const overlay = container.querySelector<HTMLElement>('.sa-arena-overlay');
    expect(minimap).not.toBeNull();
    expect(container.querySelector('.sa-arena-frame')?.contains(minimap)).toBe(true);
    expect(container.querySelector('.sa-arena-viewport')?.contains(minimap)).toBe(false);
    expect(overlay?.dataset.corner).toBe('bottom-right');
    expect(overlay?.className).toContain('sa-arena-overlay--bottom-right');
  });

  it('draws the zoom and pause controls in the host it is given, and above the map without one', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const inline = render(<BattlefieldScene model={model} {...props} />);
    expect(inline.container.querySelector('.sa-arena-scene > .sa-arena-hud')).not.toBeNull();
    inline.unmount();
    const hosted = render(<BattlefieldScene model={model} {...props} hudHost={host} />);
    expect(host.querySelector('.sa-arena-hud')).not.toBeNull();
    expect(hosted.container.querySelector('.sa-arena-hud')).toBeNull();
    host.remove();
  });
});

describe('roving focus', () => {
  it('has one tab stop and moves it with the arrow keys, Home and End', () => {
    const { container } = show();
    const stops = () => [...container.querySelectorAll<HTMLElement>('[data-scene-node]')].filter((node) => node.tabIndex === 0);
    expect(stops()).toHaveLength(1);
    const first = stops()[0]!;
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    const second = stops()[0]!;
    expect(second).not.toBe(first);
    expect(document.activeElement).toBe(second);
    fireEvent.keyDown(second, { key: 'ArrowDown' });
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(second);
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(document.activeElement).toBe(container.querySelectorAll('[data-scene-node]')[6]);
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document.activeElement!, { key: 'x' });
    expect(stops()).toHaveLength(1);
  });

  it('ignores keys that do not come from a token', () => {
    show();
    fireEvent.keyDown(screen.getByRole('group', { name: 'Arena map' }), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(document.body);
  });
});

describe('camera and controls', () => {
  it('zooms in steps inside 1 to 2.5, announces it, and fits and resets', () => {
    show();
    const zoom = () => screen.getByLabelText('Zoom').textContent;
    expect(zoom()).toBe('1.00×');
    expect(screen.getByRole('button', { name: 'Zoom out' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoom()).toBe('1.25×');
    for (let i = 0; i < 8; i += 1) fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoom()).toBe('2.50×');
    expect(screen.getByRole('button', { name: 'Zoom in' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(zoom()).toBe('2.25×');
    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    expect(zoom()).toBe('2.25×');
    fireEvent.click(screen.getByRole('button', { name: 'Fit map' }));
    expect(zoom()).toBe('1.00×');
    expect(screen.getByLabelText('Zoom').getAttribute('aria-live')).toBe('polite');
  });

  it('pans by dragging the map but not by pressing a token, and stops when the pointer is released', () => {
    const { container } = show();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    const viewport = screen.getByRole('group', { name: 'Arena map' });
    const stage = container.querySelector<HTMLElement>('.sa-arena-stage')!;
    const left = () => stage.style.left;
    const before = left();
    fireEvent.pointerDown(screen.getByRole('button', { name: /^Worker task · 10 min/ }), { clientX: 10, clientY: 10 });
    fireEvent.pointerMove(viewport, { clientX: 60, clientY: 10 });
    expect(left()).toBe(before);
    fireEvent.pointerDown(viewport, { clientX: 100, clientY: 100 });
    fireEvent.pointerMove(viewport, { clientX: 60, clientY: 90 });
    expect(left()).not.toBe(before);
    const moved = left();
    fireEvent.pointerUp(viewport);
    fireEvent.pointerMove(viewport, { clientX: 0, clientY: 0 });
    expect(left()).toBe(moved);
    fireEvent.pointerDown(viewport, { clientX: 1, clientY: 1 });
    fireEvent.pointerLeave(viewport);
    fireEvent.pointerCancel(viewport);
    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    expect(left()).toBe(before);
  });

  describe('touch (FP-68-AC04 to AC06)', () => {
    const touch = (id: number, clientX: number, clientY: number) => ({ pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX, clientY });
    const setup = () => {
      const { container } = show();
      const viewport = screen.getByRole('group', { name: 'Arena map' });
      return { viewport, token: screen.getByRole('button', { name: /^Brindle,/ }), left: () => container.querySelector<HTMLElement>('.sa-arena-stage')!.style.left, zoom: () => screen.getByLabelText('Zoom').textContent };
    };

    it('leaves one finger at 1x to the page, and moves the map with it above 1x, from a token too', () => {
      const { viewport, token, left } = setup();
      const still = left();
      expect(viewport.className).not.toContain('sa-is-zoomed');
      fireEvent.pointerDown(viewport, touch(1, 100, 100));
      fireEvent.pointerMove(viewport, touch(1, 60, 100));
      fireEvent.pointerCancel(viewport, touch(1, 60, 100));
      expect(left()).toBe(still);
      fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
      expect(viewport.className).toContain('sa-is-zoomed');
      const zoomed = Number.parseFloat(left());
      fireEvent.pointerDown(token, touch(1, 100, 100));
      fireEvent.pointerMove(token, touch(1, 60, 100));
      expect(Number.parseFloat(left())).toBeCloseTo(zoomed - 40);
    });

    it('zooms with two fingers even when one is on a token, ignores a third, and does not drag with the one that stays', () => {
      const { viewport, token, left, zoom } = setup();
      fireEvent.pointerDown(viewport, touch(1, 100, 100));
      fireEvent.pointerDown(token, touch(2, 200, 100));
      fireEvent.pointerDown(viewport, touch(3, 300, 300));
      fireEvent.pointerMove(viewport, touch(3, 0, 0));
      expect(zoom()).toBe('1.00×');
      fireEvent.pointerMove(token, touch(2, 300, 100));
      expect(zoom()).toBe('2.00×');
      fireEvent.pointerUp(token, touch(2, 300, 100));
      const settled = left();
      fireEvent.pointerMove(viewport, touch(1, 10, 100));
      expect(left()).toBe(settled);
      expect(zoom()).toBe('2.00×');
    });

    it('forgets a finger whose end never arrived when a new first finger lands', () => {
      const { viewport, zoom } = setup();
      fireEvent.pointerDown(viewport, touch(2, 200, 100));
      fireEvent.pointerDown(viewport, touch(1, 100, 100));
      fireEvent.pointerMove(viewport, touch(1, 0, 100));
      expect(zoom()).toBe('1.00×');
    });
  });

  it('toggles the animation pause through the motion gate only', () => {
    const toggle = vi.fn();
    const { rerender, container } = show({ toggle });
    expect(container.querySelector('.sa-arena-scene')?.className).toContain('sa-is-animated');
    fireEvent.click(screen.getByRole('button', { name: 'Pause animation' }));
    expect(toggle).toHaveBeenCalledTimes(1);
    rerender(<BattlefieldScene model={model} selection={null} onSelect={vi.fn()} motion={{ animate: false, paused: true, togglePause: toggle }} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Resume animation' }).getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('.sa-arena-scene')?.className).toContain('sa-is-static');
  });

  it('toggles the overview', () => {
    show();
    const button = screen.getByRole('button', { name: 'Hide overview' });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'Show overview' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('makes no request of its own besides the scene art reads, whatever the user does', async () => {
    const get = vi.spyOn(useAppApi(), 'get');
    const post = vi.spyOn(useAppApi(), 'post');
    const { container } = show();
    await waitFor(() => expect(container.querySelector('[data-map="ready"]')).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pause animation' }));
    fireEvent.click(screen.getByRole('button', { name: /^Worker task · 10 min/ }));
    fireEvent(window, new Event('resize'));
    expect(post).not.toHaveBeenCalled();
    expect(get.mock.calls.every(([path]) => /\/scene-assets\//.test(String(path)))).toBe(true);
    expect(get.mock.calls.length).toBeLessThanOrEqual(6);
  });
});

describe('art', () => {
  it('draws every Specter as a sprite image and never as a CSS variable', async () => {
    const { container } = show();
    await waitFor(() => expect(container.querySelector('.sa-hero__img')).not.toBeNull());
    const sprite = container.querySelector('.sa-hero__img');
    expect(sprite?.tagName).toBe('IMG');
    expect(sprite?.getAttribute('src')).toMatch(/^(?:blob:|data:image\/png;base64,)/);
    expect(sprite?.getAttribute('alt')).toBe('');
    await waitFor(() => expect(container.querySelectorAll('.sa-hero')).toHaveLength(3));
    expect(container.querySelectorAll('.sa-token__placeholder')).toHaveLength(0);
    expect(container.querySelector<HTMLElement>('.sa-arena-scene')?.getAttribute('style') ?? '').not.toContain('hero');
  });

  it('shows the initials placeholder for a hero whose sprite fails, and keeps the token selectable', async () => {
    setSceneAssetsFailing(true);
    const { container } = show();
    await waitFor(() => expect(container.querySelector('[data-map="failed"]')).not.toBeNull());
    expect(container.querySelectorAll('.sa-hero')).toHaveLength(0);
    expect(container.querySelectorAll('.sa-token__placeholder')).toHaveLength(3);
  });

  it('idles only while motion is allowed', async () => {
    const { container, rerender } = show();
    await waitFor(() => expect(container.querySelector('.sa-hero')).not.toBeNull());
    expect(container.querySelector('.sa-hero')?.className).toContain('sa-is-animated');
    rerender(<BattlefieldScene model={model} selection={null} onSelect={vi.fn()} motion={{ animate: false, paused: true, togglePause: vi.fn() }} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} />);
    expect(container.querySelector('.sa-hero')?.className).toContain('sa-is-static');
    expect(container.querySelector('.sa-hero')?.className).not.toContain('sa-is-animated');
  });

  it('puts loaded art in CSS variables as blob URLs and uses sprites for the minions', async () => {
    const { container } = show();
    await waitFor(() => expect(container.querySelector('[data-map="ready"]')).not.toBeNull());
    const section = container.querySelector<HTMLElement>('.sa-arena-scene')!;
    await waitFor(() => expect(section.style.getPropertyValue('--sa-sprite-patchbrute')).toContain('blob:'));
    expect(section.style.getPropertyValue('--sa-map')).toContain('blob:');
    expect(section.style.getPropertyValue('--sa-sprite-patchling')).toContain('blob:');
    expect(container.querySelectorAll('.sa-minion__art').length).toBe(4);
    expect(container.querySelector('.sa-arena-map')?.className).toContain('sa-has-art');
  });

  it('shows a plate and the drawn fallbacks when the art fails, and stays selectable', async () => {
    setSceneAssetsFailing(true);
    const onSelect = vi.fn();
    const { container } = show({ onSelect });
    await waitFor(() => expect(container.querySelector('[data-map="failed"]')).not.toBeNull());
    expect(screen.getByText('Map art is not available. Positions are still correct.')).toBeTruthy();
    await act(async () => undefined);
    expect(container.querySelectorAll('svg.sa-minion__fallback').length).toBe(4);
    fireEvent.click(screen.getByRole('button', { name: /^Worker task · 16 min/ }));
    expect(onSelect).toHaveBeenCalled();
  });
});

describe('reduced motion', () => {
  it('adds no animated class and starts no timer when animation is off', () => {
    const spy = vi.spyOn(window, 'setTimeout');
    const { container } = show({ animate: false });
    expect(container.querySelectorAll('.sa-is-animated')).toHaveLength(0);
    expect(container.querySelectorAll('.sa-is-static').length).toBeGreaterThan(0);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('empty model', () => {
  it('draws only the map when there is nothing to show', () => {
    const empty = buildSceneModel(inputsOf());
    const { container } = render(<BattlefieldScene model={empty} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} />);
    expect(container.querySelectorAll('[data-scene-node]')).toHaveLength(0);
    expect(screen.getByRole('group', { name: 'Arena map' })).toBeTruthy();
  });
});

describe('celebration', () => {
  const shipped = model.enemies.find((enemy) => enemy.title === 'Worker task · 10 min')!;
  const cue: PresentationCue = { id: 'c1', workId: shipped.workId, bindingId: atlas.bindingId, committedXp: 100, durationMs: 1_800 };

  it('plays the defeat animation on the celebrating enemy only, and shows the cue', () => {
    const { container } = show({ cues: [cue], celebrating: new Set([shipped.workId]) });
    expect(container.querySelectorAll('.sa-minion.sa-is-defeat.sa-is-animated')).toHaveLength(1);
    expect(container.querySelector(`[data-token="${shipped.workId}"] .sa-is-defeat`)).not.toBeNull();
    expect(container.querySelector(`[data-cue-for="${atlas.bindingId}"]`)?.textContent).toBe('+100 XP');
  });

  const rectOf = (container: HTMLElement) => {
    const stage = container.querySelector<HTMLElement>('.sa-arena-stage')!;
    const token = container.querySelector<HTMLElement>(`[data-token="${atlas.bindingId}"]`)!;
    const anchor = container.querySelector<HTMLElement>(`[data-cue-for="${atlas.bindingId}"]`)!;
    const hero = parseFloat(stage.style.getPropertyValue('--sa-hero-size'));
    const stageLeft = parseFloat(stage.style.left);
    const stageTop = parseFloat(stage.style.top);
    const tokenX = stageLeft + (parseFloat(token.style.left) / 100) * parseFloat(stage.style.width);
    const tokenY = stageTop + (parseFloat(token.style.top) / 100) * parseFloat(stage.style.height);
    return { cueX: parseFloat(anchor.style.left), cueY: parseFloat(anchor.style.top), tokenX, tokenY, hero };
  };

  it('puts the cue exactly one hero height and the gap above the recipient token, at zoom 1', () => {
    const { container } = show({ cues: [cue] });
    const { cueX, cueY, tokenX, tokenY, hero } = rectOf(container);
    expect(cueX).toBeCloseTo(tokenX, 1);
    expect(cueY).toBeCloseTo(tokenY - (hero + 12), 1);
  });

  it('keeps that alignment at the maximum zoom', () => {
    const { container } = show({ cues: [cue] });
    for (let step = 0; step < 6; step += 1) fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByLabelText('Zoom').textContent).toBe('2.50×');
    const { cueX, cueY, tokenX, tokenY, hero } = rectOf(container);
    expect(cueX).toBeCloseTo(tokenX, 1);
    expect(cueY).toBeCloseTo(tokenY - (hero + 12), 1);
  });

  it('keeps that alignment after the container is resized', () => {
    let notify: ((entries: unknown[]) => void) | null = null;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: (entries: unknown[]) => void) {
          notify = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const { container } = show({ cues: [cue] });
    const wide = rectOf(container);
    act(() => notify?.([{ contentRect: { width: 500, height: 400 } }]));
    const narrow = rectOf(container);
    expect(narrow.cueX).not.toBeCloseTo(wide.cueX, 0);
    expect(narrow.cueX).toBeCloseTo(narrow.tokenX, 1);
    expect(narrow.cueY).toBeCloseTo(narrow.tokenY - (narrow.hero + 12), 1);
    vi.unstubAllGlobals();
  });

  it('shows the cue without float when motion is off', () => {
    const { container } = show({ cues: [cue], animate: false });
    expect(container.querySelector('.sa-xp-cue')?.classList.contains('sa-xp-cue--static')).toBe(true);
    expect(container.querySelector('.sa-arena-scene.sa-is-static')).not.toBeNull();
  });

  it('draws nothing when the recipient is not on the map', () => {
    const { container } = show({ cues: [{ ...cue, bindingId: 'bnd_unknown' }, { ...cue, id: 'c2', bindingId: null }] });
    expect(container.querySelector('.sa-xp-cue')).toBeNull();
  });

  it('draws no cue for a recipient that has no Specter yet, because it is not drawn', () => {
    const undrawn = buildSceneModel(inputsOf({ roster: [atlas], specters: [], tasks: work }));
    const { container } = render(<BattlefieldScene model={undrawn} selection={null} onSelect={vi.fn()} motion={motion} cues={[cue]} celebrating={new Set()} onCueComplete={vi.fn()} />);
    expect(container.querySelector('[data-token="' + atlas.bindingId + '"]')).toBeNull();
    expect(container.querySelector('.sa-xp-cue')).toBeNull();
  });

  it('marks only the leveling Specter with the accent and a Level tag', () => {
    const { container } = render(
      <BattlefieldScene model={model} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} levelUps={new Map([[atlas.bindingId, 5]])} />,
    );
    expect(container.querySelectorAll('.sa-token--specter.sa-is-levelup')).toHaveLength(1);
    expect(container.querySelector(`[data-token="${atlas.bindingId}"]`)?.classList.contains('sa-is-levelup')).toBe(true);
    expect(container.querySelector('.sa-level-tag')?.textContent).toBe('Level 5');
  });

  it('keeps every defeated enemy a still, labelled pose when nothing is celebrating', () => {
    const { container } = show();
    expect(container.querySelectorAll('.sa-is-defeat')).toHaveLength(0);
    expect(container.querySelector(`[data-token="${shipped.workId}"] .sa-is-defeated`)).not.toBeNull();
    expect(container.querySelector('.sa-xp-cue')).toBeNull();
  });

  it('reports completion of a cue to its owner', () => {
    vi.useFakeTimers();
    const onCueComplete = vi.fn();
    show({ cues: [cue], celebrating: new Set([shipped.workId]), onCueComplete });
    act(() => void vi.advanceTimersByTime(1_800));
    expect(onCueComplete).toHaveBeenCalledExactlyOnceWith('c1');
    vi.useRealTimers();
  });
});

describe('exchanges and the paused collector', () => {
  const attacking = (kind: 'attack' | 'cast', recoilFrom: string | null = atlas.bindingId): ExchangeSnapshot => ({
    heroes: new Map([[atlas.bindingId, { exchangeId: 7, kind, workId: model.enemies[0]!.workId }]]),
    ultimates: new Map(),
    enemies: new Map([[model.enemies[0]!.workId, { exchangeId: 7, strong: kind === 'cast', power: kind, impactMs: Date.now(), bindingId: recoilFrom }]]),
    counters: new Map(),
    flinches: new Map(),
    layers: 1,
  });

  it('draws the hero attack layer and the enemy hit for the exchange, and nothing without one', async () => {
    const { container, rerender } = show();
    await waitFor(() => expect(container.querySelector('.sa-hero')).not.toBeNull());
    expect(container.querySelector('.sa-hero__fx')).toBeNull();
    expect(container.querySelector('.sa-is-hit')).toBeNull();
    expect(container.querySelector('.sa-strike')).toBeNull();
    const props = { model, selection: null, onSelect: vi.fn(), motion, cues: [], celebrating: new Set<string>(), onCueComplete: vi.fn() };
    rerender(<BattlefieldScene {...props} exchanges={attacking('attack')} />);
    await waitFor(() => expect(container.querySelector('.sa-hero.sa-is-attack')).not.toBeNull());
    expect(container.querySelector('.sa-hero__fx')).not.toBeNull();
    expect(container.querySelectorAll('.sa-strike--attack')).toHaveLength(1);
    const hit = container.querySelector<HTMLElement>('.sa-minion.sa-is-hit');
    expect(hit).not.toBeNull();
    expect(['-1', '1']).toContain(hit?.style.getPropertyValue('--sa-recoil'));
    rerender(<BattlefieldScene {...props} exchanges={attacking('cast', null)} />);
    await waitFor(() => expect(container.querySelector('.sa-hero.sa-is-cast')).not.toBeNull());
    expect(container.querySelectorAll('.sa-strike--cast')).toHaveLength(1);
    expect(container.querySelector('.sa-minion.sa-is-hit.sa-is-strong')).not.toBeNull();
    expect(container.querySelector<HTMLElement>('.sa-minion.sa-is-hit')?.style.getPropertyValue('--sa-recoil')).toBe('1');
  });

  it('draws an Ultimate from the snapshot: the layer after the strike layer, the hero gesture, and a harder minion hit', async () => {
    const work = model.enemies[0]!.workId;
    const props = { model, selection: null, onSelect: vi.fn(), motion, cues: [], celebrating: new Set<string>(), onCueComplete: vi.fn() };
    const { container, rerender } = show();
    await waitFor(() => expect(container.querySelector('.sa-hero')).not.toBeNull());
    expect(container.querySelectorAll('.sa-ult')).toHaveLength(0);
    const ultimate: ExchangeSnapshot = {
      ...attacking('attack'),
      heroes: new Map([[atlas.bindingId, { exchangeId: 8, kind: 'ultimate', workId: work }]]),
      ultimates: new Map([[atlas.bindingId, { exchangeId: 8, workId: work, startMs: 0, elapsedMs: 0 }]]),
      enemies: new Map([[work, { exchangeId: 8, strong: true, power: 'ultimate', impactMs: Date.now(), bindingId: atlas.bindingId }]]),
    };
    rerender(<BattlefieldScene {...props} exchanges={ultimate} />);
    await waitFor(() => expect(container.querySelector('.sa-hero.sa-is-ultimate')).not.toBeNull());
    const stage = container.querySelector('.sa-arena-stage') as HTMLElement;
    const layers = [...stage.children].map((child) => child.className);
    expect(layers.indexOf('sa-ult-layer')).toBe(layers.indexOf('sa-strike-layer') + 1);
    expect(stage.querySelectorAll('.sa-ult')).toHaveLength(1);
    expect(stage.querySelector('.sa-ult')?.getAttribute('data-ultimate')).toBe('vell');
    expect(stage.querySelectorAll('.sa-strike')).toHaveLength(0);
    expect(container.querySelector('.sa-hero__fx')).toBeNull();
    expect(Number.parseFloat((stage.querySelector('.sa-ult') as HTMLElement).style.getPropertyValue('--sa-ult-w'))).toBeCloseTo(3 * heroSizePx(Number.parseFloat(stage.style.width), Number.parseFloat(stage.style.height)), 1);
    const hit = container.querySelector<HTMLElement>('.sa-minion.sa-is-hit');
    expect(hit?.style.getPropertyValue('--sa-recoil-mag')).toBe('2.6');
    expect(hit?.style.getPropertyValue('--sa-hit-late')).toMatch(/^-?\d+ms$/);
    expect(hit?.querySelector('.sa-minion-impact--ultimate')).not.toBeNull();
    rerender(<BattlefieldScene {...props} exchanges={EMPTY_SNAPSHOT} />);
    expect(container.querySelectorAll('.sa-ult')).toHaveLength(0);
  });

  it('draws the minion strike toward its hero, then the hero flinch, and no damage anywhere', async () => {
    const work = model.enemies[0]!.workId;
    const props = { model, selection: null, onSelect: vi.fn(), motion, cues: [], celebrating: new Set<string>(), onCueComplete: vi.fn() };
    const empty = { heroes: new Map(), ultimates: new Map(), enemies: new Map(), layers: 0 };
    const { container, rerender } = show();
    await waitFor(() => expect(container.querySelector('.sa-hero')).not.toBeNull());
    rerender(<BattlefieldScene {...props} exchanges={{ ...empty, counters: new Map([[work, { exchangeId: 9, bindingId: atlas.bindingId }]]), flinches: new Map() }} />);
    const strike = container.querySelector<HTMLElement>('.sa-minion.sa-is-attack');
    expect(strike).not.toBeNull();
    expect(['-1', '1']).toContain(strike?.style.getPropertyValue('--sa-lunge'));
    expect(container.querySelector('.sa-hero.sa-is-attack, .sa-hero.sa-is-cast')).toBeNull();
    rerender(<BattlefieldScene {...props} exchanges={{ ...empty, counters: new Map(), flinches: new Map([[atlas.bindingId, { exchangeId: 9, workId: work }]]) }} />);
    await waitFor(() => expect(container.querySelector('.sa-hero.sa-is-flinch')).not.toBeNull());
    expect(container.querySelector('.sa-hero__fx')).toBeNull();
    expect(container.querySelector('.sa-minion.sa-is-attack')).toBeNull();
    expect(container.textContent ?? '').not.toMatch(/\d\s?%|damage|health/i);
  });

  it('shows one status plate and no exchange effect when the collector is paused', () => {
    const { container, rerender } = show();
    expect(container.querySelector('.sa-arena-plate--paused')).toBeNull();
    rerender(<BattlefieldScene model={model} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} collectorPaused />);
    const plate = container.querySelector('.sa-arena-plate--paused');
    expect(plate?.getAttribute('role')).toBe('status');
    expect(plate?.textContent).toBe('Collection paused. Nothing new is being recorded.');
  });
});

describe('the waiting marker and XP words', () => {
  const waiting = (reasonCode: string) => botOf(4, { displayName: 'Fenn', state: 'waiting', condition: { ...botOf(4).condition, state: 'waiting', reasonCode } });
  const scene = (bot: ReturnType<typeof botOf>, xpStatus?: 'loading' | 'failed') => buildSceneModel(inputsOf({ roster: [bot], specters: [specterOf(bot, 'Hollow')], xpStatus }));
  const draw = (m: ReturnType<typeof scene>) => render(<BattlefieldScene model={m} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} />);

  it('draws the awaiting-approval marker for approval-pending only, as a hidden drawing', () => {
    const approval = draw(scene(waiting('approval-pending')));
    expect(approval.container.querySelectorAll('svg.sa-token__marker')).toHaveLength(1);
    expect(approval.container.querySelector('svg.sa-token__marker')?.getAttribute('aria-hidden')).toBe('true');
    approval.unmount();
    expect(draw(scene(waiting('question-pending'))).container.querySelectorAll('svg.sa-token__marker')).toHaveLength(0);
  });

  it('leaves the level out of the name while the ledger has not been read', () => {
    draw(scene(botOf(1, { displayName: 'Atlas' }), 'loading'));
    expect(screen.getByRole('button', { name: /^Atlas, No turn running$/ })).toBeTruthy();
  });
});

describe('summons', () => {
  const slotsOf = () => {
    const entering = Date.now() + 400;
    return new Map(model.specters.map((specter) => [specter.bindingId, { bindingId: specter.bindingId, startMs: entering, endMs: entering + 1280 }]));
  };
  const draw = (summons?: { stripUrl: string | null; slots: ReadonlyMap<string, { bindingId: string; startMs: number; endMs: number }>; onEnd: (id: string) => void }) =>
    render(<BattlefieldScene model={model} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} summons={summons} />);
  const stageHtml = (container: HTMLElement) => container.querySelector('.sa-arena-stage')?.innerHTML ?? '';

  it('leaves the markup exactly as it is without the prop, and with a prop that has no slots', async () => {
    const plain = draw();
    await waitFor(() => expect(plain.container.querySelectorAll('img.sa-hero__img')).toHaveLength(3));
    const plainHtml = stageHtml(plain.container);
    expect(plain.container.querySelector('.sa-hero__summon, .sa-summon-defs, .sa-is-summoning')).toBeNull();
    cleanup();
    const idle = draw({ stripUrl: '/strip.png', slots: new Map(), onEnd: vi.fn() });
    await waitFor(() => expect(idle.container.querySelectorAll('img.sa-hero__img')).toHaveLength(3));
    expect(stageHtml(idle.container)).toBe(plainHtml);
  });

  it('draws one effect per slot, marks the tokens, and puts the filter definition in the stage once', async () => {
    const { container } = draw({ stripUrl: '/apps/specter-arena/ui/summoning/abyssal-summoning-strip.png', slots: slotsOf(), onEnd: vi.fn() });
    await waitFor(() => expect(container.querySelectorAll('.sa-hero__summon')).toHaveLength(3));
    expect(container.querySelectorAll('.sa-token--specter.sa-is-summoning')).toHaveLength(3);
    expect(container.querySelectorAll('.sa-hero.sa-is-summoning')).toHaveLength(3);
    expect(container.querySelectorAll('.sa-arena-stage svg.sa-summon-defs filter#sa-summon-key')).toHaveLength(1);
    expect(container.querySelector<HTMLElement>('.sa-arena-scene')?.style.getPropertyValue('--sa-summon-strip')).toBe('url("/apps/specter-arena/ui/summoning/abyssal-summoning-strip.png")');
    expect(container.querySelector<HTMLElement>('.sa-token--specter')?.style.getPropertyValue('--sa-summon-delay')).toMatch(/^\d{1,3}ms$/);
    expect(container.querySelectorAll('.sa-token--enemy .sa-hero__summon')).toHaveLength(0);
  });

  it('draws nothing while the strip is not decoded, and nothing when motion is off', async () => {
    const waiting = draw({ stripUrl: null, slots: slotsOf(), onEnd: vi.fn() });
    await waitFor(() => expect(waiting.container.querySelectorAll('img.sa-hero__img')).toHaveLength(3));
    expect(waiting.container.querySelector('.sa-hero__summon, .sa-summon-defs, .sa-is-summoning')).toBeNull();
    cleanup();
    const still = render(
      <BattlefieldScene model={model} selection={null} onSelect={vi.fn()} motion={{ animate: false, paused: true, togglePause: vi.fn() }} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} summons={{ stripUrl: '/s.png', slots: slotsOf(), onEnd: vi.fn() }} />,
    );
    await waitFor(() => expect(still.container.querySelectorAll('img.sa-hero__img')).toHaveLength(3));
    expect(still.container.querySelector('.sa-hero__summon, .sa-is-summoning')).toBeNull();
  });
});

describe('bound Specters and wisps (FP-65)', () => {
  const mark = (waitId: string, reason: 'approval-pending' | 'question-pending', hot = false, elapsed = '2 min') => ({ waitId, reason, hot, elapsed });
  const waitsFor = (over: Partial<SceneWaits> = {}): SceneWaits => ({ own: new Map(), wisps: new Map(), freed: new Set(), hot: new Set(), ...over });
  const draw = (waits: SceneWaits, animate = true) =>
    render(<BattlefieldScene model={model} selection={null} onSelect={vi.fn()} motion={{ ...motion, animate }} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} waits={waits} />);
  const token = (container: HTMLElement, id: string) => container.querySelector<HTMLElement>(`[data-token="${id}"]`);

  it('binds a Specter whose own chat waits, with the reason emblem and elapsed time, and says both in its name (FP-65-AC17)', () => {
    const { container } = draw(waitsFor({ own: new Map([[atlas.bindingId, mark('wai_1', 'approval-pending', true, '7 min')]]) }));
    const atlasToken = token(container, atlas.bindingId);
    expect(atlasToken?.querySelector('.sa-bound.sa-is-hot')).not.toBeNull();
    expect(atlasToken?.querySelector('.sa-bound__tag')?.getAttribute('data-elapsed')).toBe('7 min');
    expect(atlasToken?.querySelector('.sa-bound__tag [data-emblem="approval"]')).not.toBeNull();
    expect(atlasToken?.getAttribute('aria-label')).toContain('Needs approval, 7 min');
    expect(token(container, brindle.bindingId)?.querySelector('.sa-bound')).toBeNull();
  });

  it('draws a bound wisp beside the Bot for a helper wait, and the Specter keeps its own state (FP-65-AC10)', () => {
    const before = token(draw(waitsFor()).container, brindle.bindingId)?.className;
    cleanup();
    const { container } = draw(waitsFor({ wisps: new Map([[brindle.bindingId, [mark('wai_2', 'question-pending'), mark('wai_3', 'approval-pending')]]]) }));
    const brindleToken = token(container, brindle.bindingId);
    expect(brindleToken?.querySelectorAll('.sa-wisp')).toHaveLength(2);
    expect(brindleToken?.querySelector('.sa-wisp [data-emblem="question"]')).not.toBeNull();
    expect(brindleToken?.querySelector(':scope > .sa-bound')).toBeNull();
    expect(brindleToken?.className).toBe(before);
    expect(brindleToken?.getAttribute('aria-label')).toContain('Helper has a question, 2 min');
  });

  it('replaces the old approval marker with the approval emblem, and draws it only while no bound tag says it', () => {
    const fenn = botOf(4, { displayName: 'Fenn', state: 'waiting', condition: { ...botOf(4).condition, state: 'waiting', reasonCode: 'approval-pending' } });
    const fennModel = buildSceneModel(inputsOf({ roster: [fenn], specters: [specterOf(fenn, 'Hollow')] }));
    const plain = render(<BattlefieldScene model={fennModel} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} />);
    expect(plain.container.querySelector('svg.sa-token__marker[data-emblem="approval"]')).not.toBeNull();
    plain.unmount();
    const bound = render(<BattlefieldScene model={fennModel} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} waits={waitsFor({ own: new Map([[fenn.bindingId, mark('wai_4', 'approval-pending')]]) })} />);
    expect(bound.container.querySelector('svg.sa-token__marker')).toBeNull();
    expect(bound.container.querySelector('.sa-bound__tag [data-emblem="approval"]')).not.toBeNull();
  });

  it('shows the same static mark and text without motion (FP-65-AC13)', () => {
    const waits = waitsFor({ own: new Map([[atlas.bindingId, mark('wai_1', 'approval-pending')]]) });
    const moving = draw(waits, true);
    const label = token(moving.container, atlas.bindingId)?.getAttribute('aria-label');
    const tag = token(moving.container, atlas.bindingId)?.querySelector('.sa-bound__tag')?.getAttribute('data-elapsed');
    moving.unmount();
    const still = draw(waits, false);
    expect(still.container.querySelector('.sa-arena-scene')?.className).toContain('sa-is-static');
    expect(token(still.container, atlas.bindingId)?.getAttribute('aria-label')).toBe(label);
    expect(token(still.container, atlas.bindingId)?.querySelector('.sa-bound__tag')?.getAttribute('data-elapsed')).toBe(tag);
    expect(tag).toBe('2 min');
    expect(token(still.container, atlas.bindingId)?.querySelector('.sa-bound')).not.toBeNull();
  });

  it('leaves the fight as it is while a helper waits: same tokens, poses, strikes and hits (FP-65-AC21)', async () => {
    const enemy = model.enemies[0]!.workId;
    const exchanges: ExchangeSnapshot = {
      heroes: new Map([[atlas.bindingId, { exchangeId: 7, kind: 'attack', workId: enemy }]]),
      ultimates: new Map(),
      enemies: new Map([[enemy, { exchangeId: 7, strong: false, power: 'attack', impactMs: Date.now(), bindingId: atlas.bindingId }]]),
      counters: new Map(),
      flinches: new Map(),
      layers: 1,
    };
    const fightOf = async (waits: SceneWaits) => {
      const { container } = render(<BattlefieldScene model={model} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} exchanges={exchanges} waits={waits} />);
      await waitFor(() => expect(container.querySelector('.sa-hero.sa-is-attack .sa-hero__fx, .sa-hero.sa-is-attack')).not.toBeNull());
      await waitFor(() => expect(container.querySelectorAll('img.sa-hero__img')).toHaveLength(3));
      const fight = [...container.querySelectorAll('.sa-token, .sa-hero, .sa-hero__fx, .sa-minion, .sa-strike')].map((node) => `${node.getAttribute('class')} ${node.getAttribute('data-token') ?? ''}`);
      cleanup();
      return fight;
    };
    const plain = await fightOf(waitsFor());
    expect(plain.some((node) => node.includes('sa-strike--attack'))).toBe(true);
    expect(plain.some((node) => node.includes('sa-is-hit'))).toBe(true);
    expect(await fightOf(waitsFor({ wisps: new Map([[atlas.bindingId, [mark('wai_2', 'question-pending')]]]) }))).toEqual(plain);
  });

  it('draws the same Specters, minions and fight with and without patrols (FP-67-AC18)', async () => {
    const enemy = model.enemies[0]!.workId;
    const exchanges: ExchangeSnapshot = {
      ...EMPTY_SNAPSHOT,
      heroes: new Map([[atlas.bindingId, { exchangeId: 7, kind: 'attack', workId: enemy }]]),
      enemies: new Map([[enemy, { exchangeId: 7, strong: false, power: 'attack', impactMs: Date.now(), bindingId: atlas.bindingId }]]),
    };
    const fightOf = async (patrolMarks: ReactNode) => {
      const { container } = render(<BattlefieldScene model={model} selection={null} onSelect={vi.fn()} motion={motion} cues={[]} celebrating={new Set()} onCueComplete={vi.fn()} exchanges={exchanges} patrolMarks={patrolMarks} />);
      await waitFor(() => expect(container.querySelectorAll('img.sa-hero__img')).toHaveLength(3));
      const fight = [...container.querySelectorAll('.sa-token, .sa-hero, .sa-hero__fx, .sa-minion, .sa-strike')].map((node) => `${node.getAttribute('class')} ${node.getAttribute('data-token') ?? ''}`);
      const marks = container.querySelectorAll('.sa-patrol-mark').length;
      cleanup();
      return { fight, marks };
    };
    const plain = await fightOf(null);
    const patrolled = await fightOf(<PatrolMarks items={[{ patrol: patrolOf(), status: 'running' }]} />);
    expect(plain.fight.some((node) => node.includes('sa-strike--attack'))).toBe(true);
    expect([plain.marks, patrolled.marks]).toEqual([0, 1]);
    expect(patrolled.fight).toEqual(plain.fight);
  });

  it('breaks the chains of a freed Bot once, and rings a Specter past five minutes on the minimap', () => {
    const { container } = draw(waitsFor({ freed: new Set([dune.bindingId]), hot: new Set([atlas.bindingId]) }));
    expect(token(container, dune.bindingId)?.querySelector('.sa-bound.sa-is-freed')).not.toBeNull();
    expect(container.querySelectorAll('.sa-arena-minimap__ring')).toHaveLength(1);
    expect(container.querySelector(`[data-ring="${atlas.bindingId}"]`)).not.toBeNull();
  });
});
