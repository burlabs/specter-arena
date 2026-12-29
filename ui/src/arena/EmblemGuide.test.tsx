import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmblemGuide } from './EmblemGuide';

describe('EmblemGuide (FP-65-AC19)', () => {
  it('is closed by default and takes no space while closed', () => {
    const { container } = render(<EmblemGuide />);
    const button = screen.getByRole('button', { name: 'What the emblems mean' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    const panel = container.querySelector(`#${CSS.escape(button.getAttribute('aria-controls') ?? '')}`);
    expect(panel?.hasAttribute('hidden')).toBe(true);
  });

  it('opens by click and lists each emblem with its name and meaning', () => {
    render(<EmblemGuide />);
    const button = screen.getByRole('button', { name: 'What the emblems mean' });
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Needs approval')).toBeTruthy();
    expect(screen.getByText('A tool call is waiting for you')).toBeTruthy();
    expect(screen.getByText('Has a question')).toBeTruthy();
    expect(screen.getByText('Unknown')).toBeTruthy();
    expect(document.querySelectorAll('[data-emblem-entry]')).toHaveLength(10);
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens from the keyboard and closes on Escape with focus back on its button', () => {
    render(<EmblemGuide />);
    const button = screen.getByRole('button', { name: 'What the emblems mean' });
    button.focus();
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(screen.getByText('Unknown'), { key: 'Escape' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});
