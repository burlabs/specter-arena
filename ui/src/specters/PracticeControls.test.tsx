import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { practiceAbilitiesOf } from '../arena/usePracticeExchange';
import { PracticeControls } from './PracticeControls';
import type { PracticeShowcase } from './usePracticeShowcase';

const showcaseOf = (heroId: string, ultimateReady: boolean): PracticeShowcase =>
  ({ motion: true, practice: { playing: false, play: vi.fn() }, ultimateReady, heroFailed: false, abilities: practiceAbilitiesOf(heroId) }) as unknown as PracticeShowcase;

describe('PracticeControls', () => {
  it('disables the Ultimate of a hero with none, says it is not available, and shows no loading note', () => {
    render(<PracticeControls showcase={showcaseOf('newcomer', false)} mode="preview" />);
    expect((screen.getByRole('button', { name: 'Ultimate' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Not available yet')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('leaves a known hero with sheets ready unchanged', () => {
    render(<PracticeControls showcase={showcaseOf('vell', true)} mode="preview" />);
    expect((screen.getByRole('button', { name: 'Ultimate' }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText('Not available yet')).toBeNull();
  });

  it('shows the loading note for a known hero whose sheets are not ready', () => {
    render(<PracticeControls showcase={showcaseOf('vell', false)} mode="preview" />);
    expect(screen.getByRole('status')).toBeTruthy();
  });
});
