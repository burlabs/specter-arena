import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SummoningEffect } from './SummoningEffect';

afterEach(() => vi.useRealTimers());

/**
 * jsdom has no AnimationEvent, so the event is a plain one that carries the animation's name. React listens for the unprefixed or
 * the webkit-prefixed name depending on what the environment's style object has; both are sent and only the one React listens for counts.
 */
const animationEnd = (target: Element, animationName: string) => {
  for (const type of ['animationend', 'webkitAnimationEnd']) {
    const event = new Event(type, { bubbles: true });
    Object.defineProperty(event, 'animationName', { value: animationName });
    fireEvent(target, event);
  }
};

describe('SummoningEffect', () => {
  it('is hidden from assistive technology, carries the slot id and sets the delay from the clock', () => {
    vi.useFakeTimers({ now: 10_000 });
    const { container } = render(<SummoningEffect slot={{ bindingId: 'bnd_a', startMs: 10_600, endMs: 11_880 }} onEnd={vi.fn()} />);
    const effect = container.querySelector<HTMLElement>('.sa-hero__summon');
    expect(effect?.getAttribute('aria-hidden')).toBe('true');
    expect(effect?.getAttribute('data-summon')).toBe('bnd_a');
    expect(effect?.style.getPropertyValue('--sa-summon-delay')).toBe('600ms');
    expect(effect?.textContent).toBe('');
  });

  it('uses a negative delay for a slot that has already started', () => {
    vi.useFakeTimers({ now: 10_000 });
    const { container } = render(<SummoningEffect slot={{ bindingId: 'bnd_a', startMs: 9_500, endMs: 10_780 }} onEnd={vi.fn()} />);
    expect(container.querySelector<HTMLElement>('.sa-hero__summon')?.style.getPropertyValue('--sa-summon-delay')).toBe('-500ms');
  });

  it('counts its delay from the end of the work that drew it, so on a slow machine a later Specter is not pulled forward', async () => {
    vi.useFakeTimers({ now: 10_000, toFake: ['Date'] });
    const delayOf = (element: HTMLElement) => Number.parseInt(element.querySelector<HTMLElement>('.sa-hero__summon')?.style.getPropertyValue('--sa-summon-delay') ?? '', 10);
    const first = render(<SummoningEffect slot={{ bindingId: 'bnd_a', startMs: 10_000, endMs: 11_280 }} onEnd={vi.fn()} />);
    vi.setSystemTime(10_050);
    await Promise.resolve();
    const paintedAtFirst = Date.now();
    vi.setSystemTime(10_200);
    const second = render(<SummoningEffect slot={{ bindingId: 'bnd_b', startMs: 11_300, endMs: 12_580 }} onEnd={vi.fn()} />);
    await Promise.resolve();
    expect(paintedAtFirst + delayOf(first.container)).toBe(10_000);
    expect(Date.now() + delayOf(second.container)).toBe(11_300);
  });

  it('keeps its delay when it re-renders later', () => {
    vi.useFakeTimers({ now: 10_000 });
    const slot = { bindingId: 'bnd_a', startMs: 10_600, endMs: 11_880 };
    const { container, rerender } = render(<SummoningEffect slot={slot} onEnd={vi.fn()} />);
    vi.setSystemTime(10_900);
    rerender(<SummoningEffect slot={slot} onEnd={vi.fn()} />);
    expect(container.querySelector<HTMLElement>('.sa-hero__summon')?.style.getPropertyValue('--sa-summon-delay')).toBe('600ms');
  });

  it('calls onEnd once for the frame animation and for no other animation', () => {
    const onEnd = vi.fn();
    const { container } = render(<SummoningEffect slot={{ bindingId: 'bnd_a', startMs: 0, endMs: 1280 }} onEnd={onEnd} />);
    const effect = container.querySelector('.sa-hero__summon') as HTMLElement;
    animationEnd(effect, 'sa-arena-summon-window');
    expect(onEnd).not.toHaveBeenCalled();
    animationEnd(effect, 'sa-arena-summon-frames');
    expect(onEnd).toHaveBeenCalledExactlyOnceWith('bnd_a');
  });
});
