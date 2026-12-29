import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FIT_CAMERA } from '../blockoutCamera.ts';
import { ActorLabels } from './ActorLabels.tsx';
import type { ActorAnchor } from './actorLayer.ts';

const viewport = { width: 800, height: 400 };
const anchor = (extra: Partial<ActorAnchor> = {}): ActorAnchor => ({ id: 'a', kind: 'specter', label: 'Reeve', ground: { x: 0, y: 0, z: 0 }, head: { x: 0, y: 2, z: 0 }, selected: false, placeholder: false, cue: false, ...extra });

describe('ActorLabels', () => {
  it('is decorative and places a label at the projected head anchor', () => {
    render(<ActorLabels anchors={[anchor()]} camera={FIT_CAMERA} viewport={viewport} />);
    expect(screen.getByTestId('actor-labels').getAttribute('aria-hidden')).toBe('true');
    const label = screen.getByText('Reeve');
    expect(label.getAttribute('data-actor')).toBe('a');
    expect(label.getAttribute('data-art')).toBe('sprite');
    expect(label.style.left).not.toBe('');
  });

  it('marks a placeholder, a selection and the XP cue, and skips a task with no label or cue', () => {
    render(<ActorLabels anchors={[anchor({ placeholder: true, selected: true, cue: true }), anchor({ id: 'b', kind: 'task', label: null })]} camera={FIT_CAMERA} viewport={viewport} />);
    const label = screen.getByText('Reeve');
    expect(label.className).toContain('is-placeholder');
    expect(label.className).toContain('is-selected');
    expect(label.getAttribute('data-art')).toBe('placeholder');
    expect(label.querySelector('.actor-cue')).not.toBeNull();
    expect(screen.getByTestId('actor-labels').querySelectorAll('[data-actor]')).toHaveLength(1);
  });

  it('draws nothing for an actor outside the view', () => {
    render(<ActorLabels anchors={[anchor({ head: { x: 500, y: 0, z: 500 } })]} camera={FIT_CAMERA} viewport={viewport} />);
    expect(screen.queryByText('Reeve')).toBeNull();
  });
});
