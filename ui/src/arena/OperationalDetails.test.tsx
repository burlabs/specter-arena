import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FooterLegend, OperationalDetails } from './OperationalDetails';

describe('OperationalDetails', () => {
  it('is a closed disclosure named "Operational details" that mounts its content', () => {
    render(
      <OperationalDetails status={[]}>
        <p>Routine prose</p>
      </OperationalDetails>,
    );
    const details = document.querySelector('details.sa-ops') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')?.textContent).toBe('Operational details');
    expect(screen.getByText('Routine prose')).toBeTruthy();
    expect(screen.getByText('No active warnings')).toBeTruthy();
  });

  it('opens from the keyboard summary and keeps the state when it re-renders', () => {
    const { rerender } = render(
      <OperationalDetails status={[]}>
        <p>One</p>
      </OperationalDetails>,
    );
    const details = document.querySelector('details.sa-ops') as HTMLDetailsElement;
    details.open = true;
    rerender(
      <OperationalDetails status={[]}>
        <p>Two</p>
      </OperationalDetails>,
    );
    expect((document.querySelector('details.sa-ops') as HTMLDetailsElement).open).toBe(true);
    expect(document.querySelector('details.sa-ops')).toBe(details);
  });

  it('lists every active warning in full, alerts marked', () => {
    render(
      <OperationalDetails
        status={[
          { code: 'stale-data', severity: 'alert', text: 'Showing older task data' },
          { code: 'roster-partial', severity: 'notice', text: 'Roster is partial' },
        ]}
      >
        <p>x</p>
      </OperationalDetails>,
    );
    const warnings = screen.getByRole('region', { name: 'Active warnings' });
    expect(warnings.querySelectorAll('li')).toHaveLength(2);
    expect(warnings.querySelector('li[data-severity="alert"]')?.textContent).toBe('Showing older task data');
    expect(screen.queryByText('No active warnings')).toBeNull();
  });

  it('opens the legend on its own state and fetches nothing', () => {
    const get = vi.fn();
    vi.stubGlobal('fetch', get);
    render(<FooterLegend />);
    fireEvent.click(screen.getByRole('button', { name: /What the states mean/ }));
    expect(screen.getAllByText(/Not observable yet/)).toHaveLength(1);
    expect(get).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
