import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BattlefieldScene } from './BattlefieldScene';
import { clearSceneArtCache } from './sceneAssetCache';
import { buildSceneModel } from './sceneModel';
import { botOf, inputsOf, specterOf } from './testData';
import { cornerRect, minimapBox } from './overlayCorner';

const FRAME = { width: 800, height: 450 };
const atlas = botOf(1, { displayName: 'Atlas', state: 'working' });
const brindle = botOf(2, { displayName: 'Brindle' });
const dune = botOf(3, { displayName: 'Dune' });
const ember = botOf(4, { displayName: 'Ember' });
const roster = [atlas, brindle, dune, ember];
const model = buildSceneModel(inputsOf({ roster, specters: roster.map((bot, index) => specterOf(bot, ['Vesper', 'Wisp', 'Murk', 'Cinder'][index] as string)) }));
const motion = { animate: false, paused: false, togglePause: vi.fn() };
const props = { model, selection: null, onSelect: vi.fn(), motion, cues: [], celebrating: new Set<string>(), onCueComplete: vi.fn() };

const rectOf = (x: number, y: number, width: number, height: number) => ({ x, y, left: x, top: y, right: x + width, bottom: y + height, width, height, toJSON: () => ({}) }) as DOMRect;

/** The first token stands over `corners[0]`, the second over `corners[1]`, and so on; the viewport is 800 x 450. */
function placeTokensOver(corners: readonly ('bottom-right' | 'bottom-left' | 'top-right' | 'top-left')[]) {
  const open = minimapBox(FRAME.width);
  let next = 0;
  const owner = new Map<Element, number>();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.classList.contains('sa-arena-viewport')) return rectOf(0, 0, FRAME.width, FRAME.height);
    if (this.hasAttribute('data-scene-node')) {
      if (!owner.has(this)) owner.set(this, next++);
      const corner = corners[(owner.get(this) ?? 0) % corners.length] as (typeof corners)[number];
      const spot = cornerRect(corner, FRAME, open);
      return rectOf(spot.x + 4, spot.y + 4, 40, 40);
    }
    return rectOf(0, 0, 0, 0);
  });
}

beforeEach(() => clearSceneArtCache());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the overview overlay', () => {
  it('stays on the bottom right while no token is under it', () => {
    const { container } = render(<BattlefieldScene {...props} />);
    expect(container.querySelector<HTMLElement>('.sa-arena-overlay')?.dataset.corner).toBe('bottom-right');
    expect(screen.getByRole('button', { name: 'Hide overview' }).hasAttribute('disabled')).toBe(false);
  });

  it('moves to a free corner when a token stands under the bottom right', () => {
    placeTokensOver(['bottom-right']);
    const { container } = render(<BattlefieldScene {...props} />);
    expect(container.querySelector<HTMLElement>('.sa-arena-overlay')?.dataset.corner).toBe('bottom-left');
    expect(container.querySelector('.sa-arena-minimap__frame')).not.toBeNull();
  });

  it('shrinks to its button, and says why, when every corner has a token under it', () => {
    placeTokensOver(['bottom-right', 'bottom-left', 'top-right', 'top-left']);
    const { container } = render(<BattlefieldScene {...props} />);
    const button = screen.getByRole('button', { name: 'Overview hidden' });
    expect(button.hasAttribute('disabled')).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector<HTMLElement>('#' + CSS.escape(button.getAttribute('aria-controls') ?? ''))?.hidden).toBe(true);
    const overlay = container.querySelector<HTMLElement>('.sa-arena-overlay');
    expect(overlay?.style.width).toBe('132px');
  });

  it('closes to its button when the user closes it', () => {
    render(<BattlefieldScene {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide overview' }));
    expect(screen.getByRole('button', { name: 'Show overview' }).getAttribute('aria-expanded')).toBe('false');
  });
});
