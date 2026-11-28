import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnimatedMinion, MINION_DURATIONS_MS } from './AnimatedMinion';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('AnimatedMinion', () => {
  it('draws the sprite element when ready and the fallback drawing when not', () => {
    const ready = render(<AnimatedMinion minionType="patchling" animation="idle" animate spriteReady />);
    expect(ready.container.querySelector('.sa-minion__art')).not.toBeNull();
    ready.unmount();
    const patchling = render(<AnimatedMinion minionType="patchling" animation="idle" animate spriteReady={false} />);
    expect(patchling.container.querySelector('svg.sa-minion__fallback')).not.toBeNull();
    patchling.unmount();
    const brute = render(<AnimatedMinion minionType="patchbrute" animation="idle" animate spriteReady={false} />);
    expect(brute.container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 160 140');
  });

  it('marks animated and static presentation and the defeated pose', () => {
    const { container, rerender } = render(<AnimatedMinion minionType="patchling" animation="engaged" animate spriteReady />);
    expect(container.firstElementChild?.className).toContain('sa-is-animated');
    expect(container.firstElementChild?.className).toContain('sa-is-engaged');
    rerender(<AnimatedMinion minionType="patchling" animation="idle" animate={false} spriteReady defeated facing="right" />);
    expect(container.firstElementChild?.className).toContain('sa-is-static');
    expect(container.firstElementChild?.className).toContain('sa-is-defeated');
    expect(container.firstElementChild?.getAttribute('data-facing')).toBe('right');
  });

  it('strikes back toward the hero with a lunge direction and reports once after its duration', () => {
    const done = vi.fn();
    const { container } = render(<AnimatedMinion minionType="patchling" animation="attack" animate spriteReady requestId={3} lunge={-1} onAnimationComplete={done} />);
    const minion = container.querySelector<HTMLElement>('.sa-minion');
    expect(minion?.className).toContain('sa-is-attack');
    expect(minion?.style.getPropertyValue('--sa-lunge')).toBe('-1');
    expect(container.querySelector('.sa-minion-impact')).toBeNull();
    act(() => void vi.advanceTimersByTime(MINION_DURATIONS_MS.patchling.attack - 1));
    expect(done).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(done).toHaveBeenCalledWith(3);
  });

  it('reports an attack at once and draws it static when motion is off', () => {
    const done = vi.fn();
    const { container } = render(<AnimatedMinion minionType="patchbrute" animation="attack" animate={false} spriteReady requestId={4} onAnimationComplete={done} />);
    expect(container.querySelector('.sa-minion')?.className).toContain('sa-is-static');
    expect(done).toHaveBeenCalledWith(4);
  });

  it('starts no timer for a looping animation', () => {
    const spy = vi.spyOn(window, 'setTimeout');
    render(<AnimatedMinion minionType="patchbrute" animation="engaged" animate spriteReady />);
    expect(spy).not.toHaveBeenCalled();
  });

  it('reports a one-shot once, after its duration, with its effect drawn', () => {
    const done = vi.fn();
    const { container } = render(<AnimatedMinion minionType="patchbrute" animation="hit" animate spriteReady requestId={7} onAnimationComplete={done} />);
    expect(container.querySelector('.sa-minion-impact--patchbrute')).not.toBeNull();
    act(() => void vi.advanceTimersByTime(MINION_DURATIONS_MS.patchbrute.hit - 1));
    expect(done).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith(7);
    act(() => void vi.advanceTimersByTime(5_000));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('reports a static one-shot at once without a timer', () => {
    const done = vi.fn();
    const spy = vi.spyOn(window, 'setTimeout');
    const { container } = render(<AnimatedMinion minionType="patchling" animation="defeat" animate={false} spriteReady onAnimationComplete={done} />);
    expect(done).toHaveBeenCalledTimes(1);
    expect(spy).not.toHaveBeenCalled();
    expect(container.querySelector('.sa-minion-collapse--patchling')).not.toBeNull();
  });

  it('cancels the timer when it unmounts', () => {
    const done = vi.fn();
    const { unmount } = render(<AnimatedMinion minionType="patchling" animation="defeat" animate spriteReady onAnimationComplete={done} />);
    unmount();
    act(() => void vi.advanceTimersByTime(5_000));
    expect(done).not.toHaveBeenCalled();
  });

  it('copes with no completion callback', () => {
    render(<AnimatedMinion minionType="patchling" animation="hit" animate={false} spriteReady />);
    render(<AnimatedMinion minionType="patchling" animation="hit" animate spriteReady />);
    act(() => void vi.advanceTimersByTime(1_000));
  });

  it('carries the recoil direction and strength of a hit as custom properties, and nothing for other poses', () => {
    const { container, rerender } = render(<AnimatedMinion minionType="patchbrute" animation="hit" animate spriteReady requestId={4} recoil={-1} strong />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain('sa-is-hit');
    expect(root.className).toContain('sa-is-strong');
    expect(root.style.getPropertyValue('--sa-recoil')).toBe('-1');
    expect(root.style.getPropertyValue('--sa-recoil-mag')).toBe('1.8');
    rerender(<AnimatedMinion minionType="patchling" animation="hit" animate spriteReady requestId={5} />);
    const plain = container.firstElementChild as HTMLElement;
    expect(plain.className).not.toContain('sa-is-strong');
    expect(plain.style.getPropertyValue('--sa-recoil')).toBe('1');
    expect(plain.style.getPropertyValue('--sa-recoil-mag')).toBe('1');
    rerender(<AnimatedMinion minionType="patchling" animation="engaged" animate spriteReady />);
    expect((container.firstElementChild as HTMLElement).getAttribute('style')).toBeNull();
  });
});

describe('AnimatedMinion hit power', () => {
  const hit = (props: Partial<Parameters<typeof AnimatedMinion>[0]>) => {
    const { container } = render(<AnimatedMinion minionType="patchling" animation="hit" animate spriteReady {...props} />);
    return container.querySelector<HTMLElement>('.sa-minion');
  };

  it('recoils 1 for an attack, 1.8 for a milestone cast and 2.6 for an Ultimate, by the same hit duration', () => {
    expect(hit({})?.style.getPropertyValue('--sa-recoil-mag')).toBe('1');
    expect(hit({ strong: true })?.style.getPropertyValue('--sa-recoil-mag')).toBe('1.8');
    expect(hit({ strong: true, power: 'cast' })?.style.getPropertyValue('--sa-recoil-mag')).toBe('1.8');
    expect(hit({ strong: true, power: 'ultimate' })?.style.getPropertyValue('--sa-recoil-mag')).toBe('2.6');
    expect(hit({ power: 'ultimate' })?.style.getPropertyValue('--sa-recoil-mag')).toBe('2.6');
    expect(MINION_DURATIONS_MS.patchling.hit).toBe(320);
    expect(MINION_DURATIONS_MS.patchbrute.hit).toBe(420);
  });

  it('adds the larger flash only for an Ultimate, and only while it is a hit', () => {
    const ultimate = render(<AnimatedMinion minionType="patchbrute" animation="hit" animate spriteReady power="ultimate" />);
    expect(ultimate.container.querySelector('.sa-minion-impact--ultimate')).not.toBeNull();
    const plain = render(<AnimatedMinion minionType="patchbrute" animation="hit" animate spriteReady strong />);
    expect(plain.container.querySelector('.sa-minion-impact--ultimate')).toBeNull();
    const idle = render(<AnimatedMinion minionType="patchbrute" animation="idle" animate spriteReady power="ultimate" />);
    expect(idle.container.querySelector('.sa-minion-impact')).toBeNull();
    expect(idle.container.querySelector<HTMLElement>('.sa-minion')?.style.getPropertyValue('--sa-recoil-mag')).toBe('');
  });
});

describe('AnimatedMinion late hit', () => {
  const hit = (props: Partial<Parameters<typeof AnimatedMinion>[0]> = {}) => render(<AnimatedMinion minionType="patchling" animation="hit" animate spriteReady requestId={5} {...props} />);
  const late = (container: HTMLElement) => container.querySelector<HTMLElement>('.sa-minion')?.style.getPropertyValue('--sa-hit-late');

  it('starts a hit that was committed late that far into its animation, and not at all for one on time', () => {
    vi.setSystemTime(10_000);
    expect(late(hit({ hitStartMs: 10_000 }).container)).toBe('0ms');
    expect(late(hit({ hitStartMs: 9_870 }).container)).toBe('-130ms');
    expect(late(hit().container)).toBe('0ms');
    expect(late(hit({ hitStartMs: 10_400 }).container)).toBe('0ms');
  });

  it('never starts past the end of the hit, so a hit that was nearly missed still shows its last part', () => {
    vi.setSystemTime(10_000);
    expect(late(hit({ hitStartMs: 9_000 }).container)).toBe('-320ms');
    expect(late(render(<AnimatedMinion minionType="patchbrute" animation="hit" animate spriteReady requestId={6} hitStartMs={9_000} />).container)).toBe('-420ms');
  });

  it('keeps the start it first rendered with while the same hit re-renders, and takes a new one for the next hit', () => {
    vi.setSystemTime(10_000);
    const { container, rerender } = hit({ hitStartMs: 9_900 });
    expect(late(container)).toBe('-100ms');
    vi.setSystemTime(10_200);
    rerender(<AnimatedMinion minionType="patchling" animation="hit" animate spriteReady requestId={5} hitStartMs={9_900} />);
    expect(late(container)).toBe('-100ms');
    rerender(<AnimatedMinion minionType="patchling" animation="hit" animate spriteReady requestId={6} hitStartMs={10_150} />);
    expect(late(container)).toBe('-50ms');
  });

  it('reports the hit complete that much sooner, and leaves attack and defeat timing alone', () => {
    vi.setSystemTime(10_000);
    const done = vi.fn();
    hit({ hitStartMs: 9_900, onAnimationComplete: done });
    act(() => void vi.advanceTimersByTime(219));
    expect(done).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(done).toHaveBeenCalledWith(5);
    const attacked = vi.fn();
    render(<AnimatedMinion minionType="patchling" animation="attack" animate spriteReady requestId={7} hitStartMs={9_000} onAnimationComplete={attacked} />);
    act(() => void vi.advanceTimersByTime(MINION_DURATIONS_MS.patchling.attack - 1));
    expect(attacked).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(attacked).toHaveBeenCalledWith(7);
  });

  it('sets no start variable on an attack or an idle minion', () => {
    vi.setSystemTime(10_000);
    const attack = render(<AnimatedMinion minionType="patchling" animation="attack" animate spriteReady hitStartMs={9_000} />);
    expect(late(attack.container)).toBe('');
    const idle = render(<AnimatedMinion minionType="patchling" animation="idle" animate spriteReady hitStartMs={9_000} />);
    expect(idle.container.querySelector<HTMLElement>('.sa-minion')?.getAttribute('style')).toBeNull();
  });
});

