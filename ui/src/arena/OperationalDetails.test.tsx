import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FooterLegend, OperationalDetails } from './OperationalDetails';

describe('OperationalDetails', () => {
  it('is a native details element named Operational details, closed by default, whose summary is the keyboard target', () => {
    render(
      <OperationalDetails>
        <p>Collector words</p>
      </OperationalDetails>,
    );
    const details = document.querySelector('details.sa-ops') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    const summary = screen.getByText('Operational details');
    expect(summary.tagName).toBe('SUMMARY');
    expect(summary.hasAttribute('tabindex')).toBe(false);
    expect(details.querySelector(':scope > summary')).toBe(summary);
    summary.focus();
    expect(document.activeElement).toBe(summary);
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    expect(screen.getByText('Collector words')).toBeTruthy();
  });

  it('makes no request when it opens or closes', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    render(
      <OperationalDetails>
        <FooterLegend />
      </OperationalDetails>,
    );
    const summary = screen.getByText('Operational details');
    fireEvent.click(summary);
    fireEvent.click(summary);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('keeps the legend open state to itself', () => {
    render(<FooterLegend />);
    const toggle = screen.getByRole('button', { name: /What the states mean/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByText(/Not observable yet/)).toHaveLength(1);
  });
});
