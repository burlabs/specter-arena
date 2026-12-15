import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ArenaStatusChip } from './ArenaStatusChip';
import type { ArenaStatusItem } from './arenaStatus';

const item = (code: ArenaStatusItem['code'], severity: ArenaStatusItem['severity'], text: string): ArenaStatusItem => ({ code, severity, text });

describe('ArenaStatusChip', () => {
  it('says "No active warnings" when calm and never claims health', () => {
    render(<ArenaStatusChip items={[]} />);
    const chip = screen.getByRole('status', { name: 'Arena status: No active warnings' });
    expect(chip.textContent).toBe('No active warnings');
    expect(chip.getAttribute('data-severity')).toBe('none');
    expect(document.body.textContent?.toLowerCase()).not.toMatch(/healthy|all good|ok\b/);
  });

  it('shows the first item and the rest as +N more, and names every item', () => {
    render(<ArenaStatusChip items={[item('stale-data', 'alert', 'Showing older task data'), item('coverage-gap', 'notice', '1 bot has a collection gap'), item('roster-partial', 'notice', 'Roster is partial')]} />);
    const chip = screen.getByRole('status', { name: 'Arena status: Showing older task data. 1 bot has a collection gap. Roster is partial' });
    expect(chip.textContent).toBe('Showing older task data+2 more');
    expect(chip.getAttribute('data-severity')).toBe('alert');
  });

  it('shows one item without a count, and marks notices apart from alerts', () => {
    render(<ArenaStatusChip items={[item('roster-partial', 'notice', 'Roster is partial')]} />);
    const chip = screen.getByRole('status');
    expect(chip.textContent).toBe('Roster is partial');
    expect(chip.getAttribute('data-severity')).toBe('notice');
  });
});
