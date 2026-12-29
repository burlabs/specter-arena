import { fixtureNavigations } from '@kirocrew/app-sdk';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { WaitItemV1 } from '../contracts/types';
import { NeedsYouPanel } from './NeedsYouPanel';
import type { WaitsView } from './useWaits';

const MIN = 60_000;
const AS_OF = 10_000_000;
const wait = (n: number, over: Partial<WaitItemV1> = {}): WaitItemV1 => ({
  contractVersion: 1,
  waitId: `wai_${n.toString(16).padStart(24, '0')}`,
  bindingId: `bnd_${n}`,
  source: 'bot',
  reasonCode: 'approval-pending',
  startedMs: AS_OF - n * MIN,
  endedMs: null,
  gapOverlap: false,
  chatKey: `chat-${n}-1794779970`,
  ...over,
});
const view = (over: Partial<WaitsView> = {}): WaitsView => ({ items: [], asOfMs: AS_OF, receivedAtMs: 0, unknownCount: 0, stale: false, freed: [], fresh: [], ...over });
const names: Record<string, string> = { bnd_7: 'Atlas', bnd_2: 'Dune', bnd_3: 'Harbor' };
const nameOf = (id: string) => names[id] ?? 'Someone';

describe('NeedsYouPanel', () => {
  it('is absent when nothing waits, apart from an empty status line', () => {
    const { container } = render(<NeedsYouPanel waits={view()} nameOf={nameOf} nowMs={0} />);
    expect(screen.queryByRole('region', { name: 'Needs you' })).toBeNull();
    expect(container.textContent).toBe('');
    expect(screen.getByRole('status').className).toBe('sa-visually-hidden');
  });

  it('announces the first wait in the status line that was already on the page (FP-65-AC14)', () => {
    const { rerender } = render(<NeedsYouPanel waits={view()} nameOf={nameOf} nowMs={0} />);
    const live = screen.getByRole('status');
    rerender(<NeedsYouPanel waits={view({ items: [wait(2)], fresh: [wait(2)] })} nameOf={nameOf} nowMs={0} />);
    expect(screen.getByRole('status')).toBe(live);
    expect(live.textContent).toBe('Dune: Needs approval');
  });

  it('lists every open wait in the order given with name, reason and elapsed time, one button each (FP-65-AC09, FP-65-AC14)', () => {
    render(<NeedsYouPanel waits={view({ items: [wait(7), wait(2, { source: 'helper', reasonCode: 'question-pending' })] })} nameOf={nameOf} nowMs={30_000} />);
    const panel = screen.getByRole('region', { name: 'Needs you' });
    const buttons = within(panel).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Atlas Needs approval 7 min', 'Dune Helper has a question 2 min']);
    expect(buttons[0]?.getAttribute('aria-describedby')).toBeTruthy();
    expect(document.getElementById(buttons[0]?.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Opens the chat in Crew.');
    expect(buttons[0]?.textContent).toContain('Atlas');
    expect(buttons[0]?.textContent).toContain('7 min');
    expect(buttons[0]?.className).toContain('sa-is-hot');
    expect(buttons[1]?.className).not.toContain('sa-is-hot');
    expect(within(panel).getByText('2')).toBeTruthy();
    for (const button of buttons) expect(button.tagName).toBe('BUTTON');
  });

  it('fills only the first row past five minutes', () => {
    render(<NeedsYouPanel waits={view({ items: [wait(9), wait(6), wait(1)] })} nameOf={nameOf} nowMs={0} />);
    expect(document.querySelectorAll('.sa-needs-you__row.sa-is-hot')).toHaveLength(1);
  });

  it('opens /chat?sid= with the encoded key, or /members for a key that fails validation (FP-65-AC08)', () => {
    render(<NeedsYouPanel waits={view({ items: [wait(7, { chatKey: 'member-x.memory-y:z' }), wait(2, { chatKey: 'dashboard:' })] })} nameOf={nameOf} nowMs={0} />);
    const [first, second] = screen.getAllByRole('button');
    if (first === undefined || second === undefined) throw new Error('two rows');
    fireEvent.click(first);
    fireEvent.click(second);
    expect(fixtureNavigations).toEqual(['/chat?sid=member-x.memory-y%3Az', '/members']);
  });

  it('says only "No longer waiting" for a freed wait, never approved, answered or expired (FP-65-AC11)', () => {
    const { container } = render(<NeedsYouPanel waits={view({ freed: [wait(3)] })} nameOf={nameOf} nowMs={0} />);
    expect(screen.getByText('No longer waiting')).toBeTruthy();
    expect(screen.getByText('Harbor')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(container.textContent).not.toMatch(/approved|answered|expired/i);
  });

  it('announces only the fresh waits, in a polite status line (FP-65-AC14)', () => {
    const { rerender } = render(<NeedsYouPanel waits={view({ items: [wait(7)] })} nameOf={nameOf} nowMs={0} />);
    const live = screen.getByRole('status');
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(live.textContent).toBe('');
    rerender(<NeedsYouPanel waits={view({ items: [wait(7), wait(2)], fresh: [wait(2)] })} nameOf={nameOf} nowMs={0} />);
    expect(screen.getByRole('status').textContent).toBe('Dune: Needs approval');
  });

  it('with a limit lists the longest waits first and the rest behind Show all, and never counts a freed row (FP-68-AC03)', () => {
    const items = [wait(9), wait(7), wait(3), wait(2)];
    const rows = () => [...document.querySelectorAll('[data-wait]')].map((row) => row.getAttribute('data-wait'));
    const { rerender } = render(<NeedsYouPanel waits={view({ items, freed: [wait(5)] })} nameOf={nameOf} nowMs={0} limit={3} />);
    expect(rows()).toEqual(items.slice(0, 3).map((item) => item.waitId));
    expect(screen.getByText('No longer waiting')).toBeTruthy();
    const more = screen.getByRole('button', { name: 'Show all 4' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(rows()).toEqual(items.map((item) => item.waitId));
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer', expanded: true }));
    expect(rows()).toHaveLength(3);
    rerender(<NeedsYouPanel waits={view({ items: items.slice(0, 3), freed: [wait(5)] })} nameOf={nameOf} nowMs={0} limit={3} />);
    expect(screen.queryByRole('button', { name: /^Show/ })).toBeNull();
  });

  it('says when the list is stale and how many chats have no recent reading', () => {
    render(<NeedsYouPanel waits={view({ items: [wait(7)], stale: true, unknownCount: 2 })} nameOf={nameOf} nowMs={0} />);
    expect(screen.getByText('Waits could not be refreshed, so this list may be out of date.')).toBeTruthy();
    expect(screen.getByText('2 chats have no recent reading.')).toBeTruthy();
  });
});
