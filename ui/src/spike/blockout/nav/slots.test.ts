import { describe, expect, it } from 'vitest';
import { deckLocal, distance, isWalkable } from './geometry.ts';
import { corridor, rock, testNav } from './navTestKit.ts';
import { findPath } from './pathfinder.ts';
import { PILOT_NAV } from './pilotNav.ts';
import { BRIDGE_MARGIN, buildSlots, poolSlots, SLOT_LATERAL } from './slots.ts';

describe('buildSlots on the pilot slice', () => {
  const slots = buildSlots(PILOT_NAV);

  it('is cached per config and gives every slot a unique stable id', () => {
    expect(buildSlots(PILOT_NAV)).toBe(slots);
    expect(new Set(slots.map((slot) => slot.id)).size).toBe(slots.length);
    expect(slots.map((slot) => slot.id)).toEqual(buildSlots({ ...PILOT_NAV }).map((slot) => slot.id));
  });

  it('only offers slots that are walkable ground and reachable from their pool entry', () => {
    expect(slots.length).toBeGreaterThan(40);
    for (const slot of slots) {
      expect(isWalkable(PILOT_NAV, slot.point, 'ground')).toBe(true);
      const entry = slot.pool === 'foe' ? PILOT_NAV.entries.foe : PILOT_NAV.entries.ally;
      expect(findPath(PILOT_NAV, entry, slot.point)).not.toBeNull();
    }
  });

  it('keeps any two slots at least a click diameter apart, so click targets never overlap', () => {
    const minimum = 2 * Math.max(PILOT_NAV.clickShapes.specter, PILOT_NAV.clickShapes.task);
    for (const [index, a] of slots.entries()) for (const b of slots.slice(index + 1)) expect(distance(a.point, b.point)).toBeGreaterThanOrEqual(minimum - 1e-6);
  });

  it('puts allied slots before the bridge, foe slots after it, and none on the deck or in the water', () => {
    const deck = PILOT_NAV.decks[0]!;
    for (const slot of poolSlots(PILOT_NAV, 'ally')) expect(deckLocal(deck, slot.point).along).toBeLessThan(-deck.length / 2 - BRIDGE_MARGIN / 2);
    for (const slot of poolSlots(PILOT_NAV, 'foe')) expect(deckLocal(deck, slot.point).along).toBeGreaterThan(deck.length / 2 + BRIDGE_MARGIN / 2);
    expect(poolSlots(PILOT_NAV, 'grove').length).toBeGreaterThanOrEqual(6);
  });

  it('holds more than eleven Bots on the allied side and clearing without a cap', () => {
    expect(poolSlots(PILOT_NAV, 'ally').length + poolSlots(PILOT_NAV, 'grove').length).toBeGreaterThanOrEqual(30);
    expect(poolSlots(PILOT_NAV, 'foe').length).toBeGreaterThanOrEqual(12);
  });

  it('names slots by side and row, and a blocker removes slots instead of adding any', () => {
    const entries = { ally: { x: 0, z: 0 }, foe: { x: 60, z: 0 }, grove: { x: 30, z: 0 } };
    const open = testNav([corridor([[0, 0], [60, 0]], 3)], [], { entries });
    const blocked = testNav([corridor([[0, 0], [60, 0]], 3)], [rock('r', 22, 0, 1.2)], { entries });
    expect(buildSlots(blocked).length).toBeLessThan(buildSlots(open).length);
    for (const slot of buildSlots(open)) expect(slot.id).toMatch(/^(ally|foe):r\d+[clr]$|^grove:ring\d:\d+$/);
  });

  it('stages each side in a grid around its own entry when the two entries are cut apart', () => {
    const cut = testNav([corridor([[0, 0], [10, 0]], 3), corridor([[40, 0], [50, 0]], 3)], [], { entries: { ally: { x: 0, z: 0 }, foe: { x: 50, z: 0 }, grove: { x: 5, z: 0 } } });
    const slots = buildSlots(cut);
    const ally = slots.filter((slot) => slot.pool === 'ally');
    const foe = slots.filter((slot) => slot.pool === 'foe');
    expect(ally.length).toBeGreaterThan(2);
    expect(foe.length).toBeGreaterThan(2);
    expect(ally[0]!.id).toBe('ally:s0_0');
    for (const slot of ally) expect(slot.point.x).toBeLessThan(15);
    for (const slot of foe) expect(slot.point.x).toBeGreaterThan(35);
  });

  it('spaces rows and lanes by the proposed constants', () => {
    expect(SLOT_LATERAL).toBeGreaterThanOrEqual(2 * PILOT_NAV.clickShapes.specter);
  });
});
