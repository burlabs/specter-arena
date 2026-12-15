import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ArenaStatusChip } from './ArenaStatusChip';

describe('ArenaStatusChip', () => {
  it('says there are no active warnings, and never calls anything healthy', () => {
    render(<ArenaStatusChip items={[]} />);
    const chip = screen.getByRole('status');
    expect(chip.textContent).toBe('No active warnings');
    expect(chip.getAttribute('aria-label')).toBe('Arena status: No active warnings');
    expect(chip.className).toContain('sa-status-chip--calm');
    expect(document.body.textContent?.toLowerCase()).not.toMatch(/healthy|\bok\b|all good/);
  });

  it('shows the first item and counts the rest, while the accessible name lists them all', () => {
    render(
      <ArenaStatusChip
        items={[
          { code: 'stale-data', severity: 'alert', text: 'Showing older data' },
          { code: 'coverage-gap', severity: 'notice', text: '1 bot has a collection gap' },
          { code: 'roster-partial', severity: 'notice', text: 'Partial roster' },
        ]}
      />,
    );
    const chip = screen.getByRole('status');
    expect(chip.textContent).toBe('Showing older data +2 more');
    expect(chip.getAttribute('aria-label')).toBe('Arena status: Showing older data. 1 bot has a collection gap. Partial roster');
    expect(chip.className).toContain('sa-status-chip--alert');
  });

  it('shows a single item with no count', () => {
    render(<ArenaStatusChip items={[{ code: 'roster-partial', severity: 'notice', text: 'Partial roster' }]} />);
    expect(screen.getByRole('status').textContent).toBe('Partial roster');
    expect(screen.getByRole('status').className).toContain('sa-status-chip--notice');
  });
});
