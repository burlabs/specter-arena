import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { WarbandMemberV1, WarbandStateV1 } from '../contracts/types';
import { EmblemGuide } from './EmblemGuide';
import { WarbandSection } from './WarbandSection';
import { WarbandSpirits } from './WarbandSpirits';
import type { WarbandsView } from './warbands';

const member = (n: number, state: WarbandStateV1 = 'working', sinceMs: number | null = null): WarbandMemberV1 => ({ contractVersion: 1, memberId: `att_${n.toString(16).padStart(24, '0')}`, bindingId: 'bnd_1', state, sinceMs });
const view = (items: WarbandMemberV1[], extra: Partial<WarbandsView> = {}): WarbandsView => ({ contractVersion: 1, items, asOfMs: 1_000_000, truncated: false, stale: false, ...extra });
const states = (container: HTMLElement) => [...container.querySelectorAll('[data-spirit]')].map((node) => node.getAttribute('data-spirit'));
const more = (container: HTMLElement) => container.querySelector('.sa-warband')?.getAttribute('data-more');

describe('WarbandSpirits', () => {
  it('draws nothing for no helper, or for one that only waits (FP-69-AC10)', () => {
    expect(render(<WarbandSpirits members={[]} />).container.innerHTML).toBe('');
    expect(render(<WarbandSpirits members={[member(1, 'waiting', 1)]} />).container.innerHTML).toBe('');
  });

  it('stands one helper in the middle of the arc', () => {
    const { container } = render(<WarbandSpirits members={[member(1)]} />);
    expect(container.querySelector('[data-spirit]')?.getAttribute('transform')).toBe('translate(0 53)');
    expect(more(container)).toBe('');
  });

  it('draws five at most, working then unknown then resting, and leaves the waiting one to its wisp (FP-69-AC09, FP-69-AC10)', () => {
    const { container } = render(<WarbandSpirits members={(['resting', 'working', 'unknown', 'working', 'waiting', 'resting', 'working', 'resting'] as const).map((state, i) => member(i, state))} />);
    expect(states(container)).toEqual(['working', 'working', 'working', 'unknown', 'resting']);
    expect(more(container)).toBe('+2');
  });

  it('gives each state its own drawing, not only a colour (FP-69-AC14)', () => {
    const { container } = render(<WarbandSpirits members={[member(1), member(2, 'unknown'), member(3, 'resting', 1)]} />);
    expect(new Set([...container.querySelectorAll('[data-spirit]')].map((node) => node.getAttribute('d'))).size).toBe(3);
  });

  it('is decorative, holds no control and puts "+N" in no text (FP-69-AC16)', () => {
    const { container } = render(<WarbandSpirits members={Array.from({ length: 9 }, (_, i) => member(i))} />);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    expect(more(container)).toBe('+4');
    expect(container.textContent).toBe('');
    expect(container.querySelector('button, a, [tabindex]')).toBeNull();
  });
});

describe('WarbandSection (FP-69-AC11)', () => {
  it('is absent for a Bot with no helper, and without warbands', () => {
    expect(render(<WarbandSection bindingId="bnd_2" warbands={view([member(1)])} />).container.innerHTML).toBe('');
    expect(render(<WarbandSection bindingId="bnd_1" warbands={null} />).container.innerHTML).toBe('');
  });

  it('lists every member with its state, the waiting one included, and the totals; only a wait and a rest have a length (FP-69-AC12)', () => {
    render(<WarbandSection bindingId="bnd_1" warbands={view([member(1), member(2, 'waiting', 1_000_000 - 120_000), member(3, 'resting', 1_000_000 - 360_000), member(4, 'unknown')])} />);
    expect(screen.getByRole('heading', { name: 'Warband of 4 helpers: 1 working, 1 waiting, 1 unknown, 1 resting' })).toBeTruthy();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Helper 1: working', 'Helper 2: waiting for 2 min', 'Helper 3: resting for 6 min', 'Helper 4: unknown']);
    expect(screen.queryByText(/out of date/)).toBeNull();
    expect(document.querySelector('a, button')).toBeNull();
  });

  it('says when the list may be out of date or was cut (FP-69-AC18)', () => {
    render(<WarbandSection bindingId="bnd_1" warbands={view([member(1)], { stale: true })} />);
    expect(screen.getByText('This list may be incomplete or out of date.')).toBeTruthy();
  });
});

describe('the emblem guide', () => {
  it('names the spirits only when the backend has warbands (FP-69-AC18)', () => {
    const { rerender } = render(<EmblemGuide />);
    expect(screen.queryByText(/Spirits are/)).toBeNull();
    rerender(<EmblemGuide warbands />);
    expect(screen.getByText(/open eyes working, closed eyes resting, dashed unknown/)).toBeTruthy();
  });
});
