import { describe, expect, it } from 'vitest';
import { MINION_BASE_PX } from '../arena/minionSize';
import { engagementVector } from '../arena/StrikeLayer';
import { ULTIMATE_ANCHOR, ULTIMATE_FRAME, ULTIMATE_PHASES } from '../arena/ultimateManifest';
import { EFFECT_EXTENT, STAGE_MARGIN, STAGE_UNITS, TARGET_X, showcaseUltimateShot, stageLayout } from './showcaseStage';

describe('showcase stage', () => {
  it('holds the measured effect box with a margin, and keeps the target inside the attack reach', () => {
    expect(STAGE_UNITS.width).toBeCloseTo(EFFECT_EXTENT.right - EFFECT_EXTENT.left + 2 * STAGE_MARGIN, 9);
    expect(TARGET_X + MINION_BASE_PX / 44).toBeLessThan(EFFECT_EXTENT.right);
    expect(TARGET_X).toBeGreaterThan(1.5);
  });

  it('scales with the stage width and keeps every effect edge inside the stage', () => {
    for (const width of [300, 340, 620]) {
      const layout = stageLayout(width);
      const unit = layout.zoom * 44;
      expect(layout.hero.left + EFFECT_EXTENT.left * unit).toBeGreaterThanOrEqual(0);
      expect(layout.hero.left + EFFECT_EXTENT.right * unit).toBeLessThanOrEqual(width + 1e-9);
      expect(layout.hero.top + EFFECT_EXTENT.top * unit).toBeGreaterThanOrEqual(0);
      expect(layout.hero.top + EFFECT_EXTENT.bottom * unit).toBeLessThanOrEqual(layout.heightPx);
      expect(layout.target.left).toBeGreaterThan(layout.hero.left + unit);
    }
    expect(stageLayout(0).zoom).toBeGreaterThan(0);
  });
});

describe('showcase Ultimate placement', () => {
  it.each([300, 390, 620, 900])('flies from the hero sprite centre to the target sprite centre on a %s px stage', (width) => {
    const layout = stageLayout(width);
    const { geometry, framePx } = showcaseUltimateShot(layout, width);
    const unit = layout.zoom * 44;
    const { dx, dy } = engagementVector(geometry);
    expect(framePx).toBeCloseTo(3 * unit, 9);
    expect(geometry.stageWidth).toBe(width);
    expect(geometry.stageHeight).toBe(layout.heightPx);
    expect(dx).toBeCloseTo(layout.target.left + (layout.zoom * MINION_BASE_PX) / 2 - (layout.hero.left + unit / 2), 6);
    expect(dy).toBeCloseTo(layout.target.top + (layout.zoom * MINION_BASE_PX) / 2 - (layout.hero.top + unit / 2), 6);
    expect(dx).toBeGreaterThan(unit);
  });

  it.each([300, 390, 620, 900])('keeps the painted part of every phase frame inside a %s px stage', (width) => {
    const layout = stageLayout(width);
    const { geometry, framePx } = showcaseUltimateShot(layout, width);
    const { dx, dy } = engagementVector(geometry);
    const casterX = geometry.from.x * width;
    const casterY = geometry.from.y * layout.heightPx - 34;
    const height = framePx * (ULTIMATE_FRAME.height / ULTIMATE_FRAME.width);
    const slack = 0.2 * framePx;
    for (const phase of ULTIMATE_PHASES) {
      const [ax, ay] = ULTIMATE_ANCHOR[phase];
      const atTarget = phase === 'impact' || phase === 'dissipate';
      const anchorX = casterX + (atTarget ? dx : 0);
      const anchorY = casterY + (atTarget ? dy : 0);
      expect(anchorX - ax * framePx, phase).toBeGreaterThanOrEqual(-slack);
      expect(anchorX + (1 - ax) * framePx, phase).toBeLessThanOrEqual(width + slack);
      expect(anchorY - ay * height, phase).toBeGreaterThanOrEqual(-slack);
      expect(anchorY + (1 - ay) * height, phase).toBeLessThanOrEqual(layout.heightPx + slack);
    }
  });
});
