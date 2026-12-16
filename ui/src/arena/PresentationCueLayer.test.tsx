import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CUE_HEAD_GAP_PX, PresentationCueLayer, createPresentationCueScheduler, groupXpCues } from './PresentationCueLayer';
import type { PresentationCue } from './PresentationCueLayer';
import { createSceneTransform, normalizedToDisplay } from './geometry';
import type { SceneTransform } from './geometry';
import { heroSizePx } from './minionSize';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const cue = (n: number, extra: Partial<PresentationCue> = {}): PresentationCue => ({ id: `c${n}`, workId: `w${n}`, bindingId: 'bot_a', committedXp: 100, durationMs: 1_800, ...extra });

const transform = createSceneTransform({ width: 1_000, height: 500 }, { width: 2_000, height: 1_000 }, 1);
const positions = new Map([
  ['bot_a', { x: 0.25, y: 0.5 }],
  ['bot_b', { x: 0.75, y: 0.5 }],
]);

interface Options {
  cues?: readonly PresentationCue[];
  onComplete?: (id: string) => void;
  drawn?: ReadonlySet<string>;
  animate?: boolean;
  levelUps?: ReadonlyMap<string, number>;
  scene?: SceneTransform;
}

const layer = (options: Options = {}) => (
  <PresentationCueLayer
    cues={options.cues ?? []}
    onComplete={options.onComplete ?? vi.fn()}
    positions={positions}
    transform={options.scene ?? transform}
    drawn={options.drawn ?? new Set(['bot_a', 'bot_b'])}
    animate={options.animate ?? true}
    levelUps={options.levelUps ?? new Map()}
  />
);

describe('groupXpCues', () => {
  it('sums the awards of one recipient when every one is a known positive integer', () => {
    expect(groupXpCues([cue(1, { committedXp: 10 }), cue(2, { committedXp: 5 })])).toEqual([{ key: 'bot_a', bindingId: 'bot_a', amount: 15 }]);
  });

  it('keeps recipients apart', () => {
    expect(groupXpCues([cue(1, { committedXp: 10 }), cue(2, { bindingId: 'bot_b', committedXp: 5 })]).map((group) => [group.bindingId, group.amount])).toEqual([
      ['bot_a', 10],
      ['bot_b', 5],
    ]);
  });

  it('drops a cue with no known recipient', () => {
    expect(groupXpCues([cue(1, { bindingId: null })])).toEqual([]);
  });

  it.each([null, 0, -4, 2.5, Number.NaN])('makes no +N for the credit %s', (committedXp) => {
    expect(groupXpCues([cue(1, { committedXp })])).toEqual([]);
  });

  it('does not sum across an unknown or non-positive award: each known award stands alone and the rest add nothing', () => {
    expect(groupXpCues([cue(1, { committedXp: 10 }), cue(2, { committedXp: null }), cue(3, { committedXp: -1 }), cue(4, { committedXp: 7 })]).map((group) => group.amount)).toEqual([10, 7]);
  });

  it('does not mutate its input', () => {
    const input = Object.freeze([Object.freeze(cue(1)), Object.freeze(cue(2, { committedXp: null }))]);
    expect(() => groupXpCues(input)).not.toThrow();
    expect(input).toHaveLength(2);
  });
});

describe('PresentationCueLayer', () => {
  it('renders nothing visible and stays hidden from assistive technology', () => {
    const { container } = render(layer());
    expect(container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });

  it('draws +N XP above the recipient, at the hero head gap above the display point of its own Specter', () => {
    const { container } = render(layer({ cues: [cue(1, { committedXp: 40 })] }));
    const anchor = container.querySelector<HTMLElement>('[data-cue-for="bot_a"]')!;
    const display = normalizedToDisplay(positions.get('bot_a')!, transform);
    expect(anchor.textContent).toBe('+40 XP');
    expect(anchor.style.left).toBe(`${display.x}px`);
    expect(anchor.style.top).toBe(`${display.y - (heroSizePx(transform.displayed.width, transform.displayed.height) + CUE_HEAD_GAP_PX)}px`);
    expect(container.querySelector('[data-cue-for="bot_b"]')).toBeNull();
  });

  it('gives two Bots wearing the same hero separate cues, keyed by bindingId', () => {
    const { container } = render(layer({ cues: [cue(1, { committedXp: 10 }), cue(2, { bindingId: 'bot_b', committedXp: 20 })] }));
    expect([...container.querySelectorAll('[data-cue-for]')].map((node) => [node.getAttribute('data-cue-for'), node.textContent])).toEqual([
      ['bot_a', '+10 XP'],
      ['bot_b', '+20 XP'],
    ]);
  });

  it('draws nothing for a recipient that is not drawn, and still completes the cue', () => {
    const onComplete = vi.fn();
    const { container } = render(layer({ cues: [cue(1)], drawn: new Set(['bot_b']), onComplete }));
    expect(container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
    act(() => void vi.advanceTimersByTime(1_800));
    expect(onComplete).toHaveBeenCalledWith('c1');
  });

  it('draws nothing for a recipient with no placement or an unknown owner', () => {
    const { container } = render(layer({ cues: [cue(1, { bindingId: 'bot_z' }), cue(2, { bindingId: null })], drawn: new Set(['bot_z']) }));
    expect(container.querySelectorAll('.sa-xp-cue')).toHaveLength(0);
  });

  it('draws no number for an unknown, zero or negative credit', () => {
    const { container } = render(layer({ cues: [cue(1, { committedXp: null }), cue(2, { committedXp: 0 }), cue(3, { committedXp: -5 })] }));
    expect(container.textContent).toBe('');
  });

  it('sums grouped awards to one recipient into a single label', () => {
    const { container } = render(layer({ cues: [cue(1, { committedXp: 10 }), cue(2, { committedXp: 15 })] }));
    expect([...container.querySelectorAll('.sa-xp-cue')].map((node) => node.textContent)).toEqual(['+25 XP']);
  });

  it('floats when motion is on and carries the static class when it is off', () => {
    const floating = render(layer({ cues: [cue(1)] }));
    expect(floating.container.querySelector('.sa-xp-cue')?.classList.contains('sa-xp-cue--static')).toBe(false);
    floating.unmount();
    const still = render(layer({ cues: [cue(1)], animate: false }));
    expect(still.container.querySelector('.sa-xp-cue')?.classList.contains('sa-xp-cue--static')).toBe(true);
  });

  it('is decorative: no interactive element and no role', () => {
    const { container } = render(layer({ cues: [cue(1)], levelUps: new Map([['bot_a', 5]]) }));
    expect(container.querySelectorAll('button, a, input, [role]')).toHaveLength(0);
  });

  it('shows the Level tag beside the cue for a level-up, and alone when nothing was credited', () => {
    const both = render(layer({ cues: [cue(1, { committedXp: 3 })], levelUps: new Map([['bot_a', 5]]) }));
    expect(both.container.querySelector('[data-cue-for="bot_a"]')?.textContent).toBe('Level 5+3 XP');
    both.unmount();
    const alone = render(layer({ levelUps: new Map([['bot_b', 2]]) }));
    expect(alone.container.querySelector('[data-cue-for="bot_b"]')?.textContent).toBe('Level 2');
  });

  it('moves with the container: the cue is recomputed from the new transform after a resize', () => {
    const view = render(layer({ cues: [cue(1)] }));
    const before = view.container.querySelector<HTMLElement>('[data-cue-for]')!.style.left;
    const resized = createSceneTransform({ width: 600, height: 500 }, { width: 2_000, height: 1_000 }, 1);
    view.rerender(layer({ cues: [cue(1)], scene: resized }));
    const after = view.container.querySelector<HTMLElement>('[data-cue-for]')!.style;
    expect(after.left).toBe(`${normalizedToDisplay(positions.get('bot_a')!, resized).x}px`);
    expect(after.left).not.toBe(before);
  });

  it('follows the zoom: at 2.5x the cue sits above the zoomed display point', () => {
    const zoomed = createSceneTransform({ width: 1_000, height: 500 }, { width: 2_000, height: 1_000 }, 2.5);
    const { container } = render(layer({ cues: [cue(1)], scene: zoomed }));
    const display = normalizedToDisplay(positions.get('bot_a')!, zoomed);
    const anchor = container.querySelector<HTMLElement>('[data-cue-for="bot_a"]')!;
    expect(anchor.style.left).toBe(`${display.x}px`);
    expect(anchor.style.top).toBe(`${display.y - (heroSizePx(zoomed.displayed.width, zoomed.displayed.height) + CUE_HEAD_GAP_PX)}px`);
  });

  it('accepts frozen cues and a frozen drawn set', () => {
    const frozen = Object.freeze([Object.freeze(cue(1))]);
    expect(() => render(layer({ cues: frozen, drawn: Object.freeze(new Set(['bot_a'])) }))).not.toThrow();
  });

  it('completes a cue once after its duration and cancels on unmount', () => {
    const onComplete = vi.fn();
    const { unmount } = render(layer({ cues: [cue(1)], onComplete }));
    act(() => void vi.advanceTimersByTime(1_799));
    expect(onComplete).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(onComplete).toHaveBeenCalledWith('c1');
    const later = vi.fn();
    const second = render(layer({ cues: [cue(2)], onComplete: later }));
    second.unmount();
    unmount();
    act(() => void vi.advanceTimersByTime(10_000));
    expect(later).not.toHaveBeenCalled();
  });
});

describe('scheduler', () => {
  it('replaces a timer scheduled twice for one id and counts pending', () => {
    const scheduler = createPresentationCueScheduler();
    const first = vi.fn();
    const second = vi.fn();
    scheduler.schedule('a', 100, first);
    scheduler.schedule('a', 100, second);
    expect(scheduler.pendingCount()).toBe(1);
    vi.advanceTimersByTime(100);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(scheduler.pendingCount()).toBe(0);
  });

  it('cancels everything', () => {
    const scheduler = createPresentationCueScheduler();
    const run = vi.fn();
    scheduler.schedule('a', 10, run);
    scheduler.schedule('b', 10, run);
    scheduler.cancelAll();
    vi.advanceTimersByTime(100);
    expect(run).not.toHaveBeenCalled();
  });
});
