import { describe, expect, it } from 'vitest';
import css from '../../../arena/arena.css?raw';
import { sampleFrame } from '../../../../test-support/arena-frame.ts';
import { HERO_ANCHORS } from '../../../specters/heroes.ts';
import type { FrameTask } from '../../../arena/frame/sceneFrame.ts';
import { HERO_PLANE_UNITS, minionKey, minionOf, pivotOffset, pxToWorld, specOf, specterSpec, taskSpec } from './actorSpec.ts';

const HEROES = Object.keys(HERO_ANCHORS);

describe('hero specs', () => {
  it.each(HEROES)('%s wears its own approved sprite at its own anchor', (hero) => {
    const specter = { ...sampleFrame().specters[0]!, heroId: hero as keyof typeof HERO_ANCHORS };
    const spec = specterSpec(specter);
    expect(spec.artKey).toBe(`hero-${hero}-sprite`);
    expect(spec.anchor).toEqual(HERO_ANCHORS[hero as keyof typeof HERO_ANCHORS]);
    expect(spec.size).toBe(3.08);
    expect(spec.label).toBe(specter.displayName);
  });

  it('covers all eleven heroes', () => {
    expect(HEROES).toHaveLength(11);
  });

  it('gives a Bot with no hero no art and the centre anchor', () => {
    const spec = specterSpec({ ...sampleFrame().specters[0]!, heroId: null });
    expect(spec.artKey).toBeNull();
    expect(spec.anchor).toEqual([0.5, 0.9]);
  });
});

describe('minion specs', () => {
  const task = sampleFrame().tasks[0]!;
  const withSize = (size: FrameTask['size'], sizeClass: FrameTask['sizeClass']): FrameTask => ({ ...task, size, sizeClass });

  it('draws an encounter as the patchbrute at its CSS anchor and everything else as a patchling', () => {
    expect(minionOf(withSize('encounter', 'large'))).toBe('patchbrute');
    expect(taskSpec(withSize('encounter', 'large')).anchor).toEqual([0.56, 0.9]);
    expect(taskSpec(withSize('minion', 'small')).artKey).toBe(minionKey('patchling'));
    expect(taskSpec(withSize('minion', 'small')).anchor).toEqual([0.53, 0.9]);
  });

  it('scales a patchling by its size class the way the 2D Arena does and carries no label', () => {
    const small = taskSpec(withSize('minion', 'small')).size;
    const large = taskSpec(withSize('minion', 'large')).size;
    expect(large / small).toBeCloseTo(1.3 / 0.8);
    expect(taskSpec(withSize('minion', 'medium')).size).toBeCloseTo(pxToWorld(36.4));
    expect(taskSpec(task).label).toBeNull();
  });
});

describe('placement helpers', () => {
  it('converts the anchor to a plane offset once, putting the anchor point at the origin', () => {
    const offset = pivotOffset([0.25, 0.9], 2);
    expect(offset.x).toBeCloseTo(0.5);
    expect(offset.y).toBeCloseTo(0.8);
    expect(pivotOffset([0.5, 0.5], 3)).toEqual({ x: 0, y: 0 });
  });

  it('calibrates the hero plane to the 2D hero at fit and keeps the 2D hero-to-minion ratio', () => {
    expect(HERO_PLANE_UNITS).toBe(3.08);
    expect(HERO_PLANE_UNITS * 0.81).toBeGreaterThan(2.4);
    expect(HERO_PLANE_UNITS * 0.81).toBeLessThan(2.7);
    expect(pxToWorld(44)).toBe(HERO_PLANE_UNITS);
    expect(pxToWorld(22)).toBeCloseTo(HERO_PLANE_UNITS / 2);
  });

  it('finds a spec by id in the frame and not an unknown id', () => {
    const frame = sampleFrame();
    expect(specOf(frame, frame.specters[0]!.bindingId)?.kind).toBe('specter');
    expect(specOf(frame, frame.tasks[0]!.taskId)?.kind).toBe('task');
    expect(specOf(frame, 'nobody')).toBeUndefined();
  });
});

describe('the 2D Arena values the minion specs copy', () => {
  const block = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf('}', css.indexOf(`${selector} {`)));

  it('still carry the same anchors and the patchbrute size in arena.css', () => {
    expect(block('.specter-arena-root .sa-minion')).toContain('transform-origin: 53% 90%');
    const encounter = block('.specter-arena-root .sa-token--encounter .sa-minion');
    expect(encounter).toContain('transform-origin: 56% 90%');
    expect(encounter).toContain('width: 34px');
  });
});
