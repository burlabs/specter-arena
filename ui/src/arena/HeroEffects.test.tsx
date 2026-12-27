import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HERO_IDS } from '../contracts/types';
import css from './arena.css?raw';
import { AttackEffect, CastEffect } from './HeroEffects';

// Vi has no effect layers until PR 4 (Quill Dart and Slipstream); PR 4 removes this filter.
const EFFECT_HERO_IDS = HERO_IDS.filter((id) => id !== 'vi');

describe('HeroEffects', () => {
  it.each(EFFECT_HERO_IDS)('draws an attack and a cast layer for %s, hidden from assistive technology, with every class styled', (heroId) => {
    for (const Layer of [AttackEffect, CastEffect]) {
      const { container, unmount } = render(<Layer heroId={heroId} />);
      const root = container.firstElementChild;
      expect(root?.getAttribute('aria-hidden')).toBe('true');
      expect(root?.className).toContain(`sa-fx-${heroId}-`);
      const classes = new Set([...container.querySelectorAll('[class]'), root!].flatMap((element) => element.getAttribute('class')!.split(/\s+/)));
      // Three first-of-a-kind modifiers are unstyled in the export too; the base class carries their style.
      for (const name of classes) if (!/(projectile|ray|drop)--one$/.test(name)) expect(css, `${heroId} ${name}`).toContain(`.${name}`);
      unmount();
    }
  });

  it('draws nothing yet for vi, whose effect layers arrive in PR 4', () => {
    expect(render(<AttackEffect heroId="vi" />).container.innerHTML).toBe('');
    expect(render(<CastEffect heroId="vi" />).container.innerHTML).toBe('');
  });

  it('draws nothing for a hero id it does not know', () => {
    expect(render(<AttackEffect heroId="newcomer" />).container.innerHTML).toBe('');
    expect(render(<CastEffect heroId="newcomer" />).container.innerHTML).toBe('');
  });
});
