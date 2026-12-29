import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NeedsYouBar } from './NeedsYouBar';

let tell: ((visible: boolean) => void) | null = null;
const disconnect = vi.fn();

function stubObserver() {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        tell = (visible) => act(() => callback([{ isIntersecting: visible }]));
      }
      observe() {}
      disconnect = disconnect;
    },
  );
}

afterEach(() => {
  cleanup();
  tell = null;
  disconnect.mockClear();
  vi.unstubAllGlobals();
});

function show(hot = false) {
  const target = createRef<HTMLElement>();
  const view = render(
    <>
      <section ref={target}>
        <button type="button">First wait</button>
        <button type="button">Second wait</button>
      </section>
      <NeedsYouBar count={3} hot={hot} target={target} />
    </>,
  );
  const scrollIntoView = vi.fn();
  if (target.current !== null) target.current.scrollIntoView = scrollIntoView;
  return { ...view, scrollIntoView };
}
const bar = () => screen.queryByRole('button', { name: 'Needs you 3' });

describe('NeedsYouBar (FP-68-AC10, FP-68-AC11)', () => {
  it('stays hidden in a browser without IntersectionObserver', () => {
    show();
    expect(bar()).toBeNull();
  });

  it('shows only while the panel is off screen, and is no live region', () => {
    stubObserver();
    const { unmount } = show();
    expect(bar()).toBeNull();
    tell?.(false);
    expect(bar()).not.toBeNull();
    expect(bar()?.closest('[aria-live], [role="status"]')).toBeNull();
    tell?.(true);
    expect(bar()).toBeNull();
    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('scrolls to the panel and focuses its first row', () => {
    stubObserver();
    const { scrollIntoView } = show();
    tell?.(false);
    fireEvent.click(bar()!);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.activeElement?.textContent).toBe('First wait');
  });

  it('has the brighter edge once a wait is past five minutes', () => {
    stubObserver();
    show(true);
    tell?.(false);
    expect(bar()?.className).toContain('sa-is-hot');
  });
});
