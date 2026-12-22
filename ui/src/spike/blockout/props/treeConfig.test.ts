import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isWalkable, segmentWalkable } from '../nav/geometry.ts';
import { findPath } from '../nav/pathfinder.ts';
import { PILOT_NAV } from '../nav/pilotNav.ts';
import { distanceToPolyline, PILOT } from '../worldConfig.ts';
import { TREE_BYTES, TREE_FILE, TREE_HEIGHT_M, TREE_SCALE, TREE_SHA256, PILOT_TREES, treeBlocker, treeCanopyRadius } from './treeConfig.ts';

const HERO_HEIGHT_UNITS = 2.5;
const tree = PILOT_TREES[0]!;

describe('Haunted Tree A scale and footprint', () => {
  it('stands clearly taller than a hero (about 2.5 units) at the chosen scale', () => {
    expect(TREE_HEIGHT_M * TREE_SCALE).toBeCloseTo(6.13, 2);
    expect((TREE_HEIGHT_M * TREE_SCALE) / HERO_HEIGHT_UNITS).toBeGreaterThan(2);
  });

  it('scales the footprint circle (centre -0.068, -0.052, r 0.255 m) and honours yaw', () => {
    expect(treeBlocker({ id: 't', x: 10, z: 20, yaw: 0, scale: 6 })).toEqual({ x: 10 + -0.068 * 6, z: 20 + -0.052 * 6, r: 0.255 * 6 });
    const turned = treeBlocker({ id: 't', x: 0, z: 0, yaw: Math.PI / 2, scale: 1 });
    expect(turned.x).toBeCloseTo(-0.052, 10);
    expect(turned.z).toBeCloseTo(0.068, 10);
    expect(treeCanopyRadius(tree)).toBeGreaterThan(treeBlocker(tree).r);
  });

  it('puts the tree beside the jungle branch without closing it', () => {
    const blocker = treeBlocker(tree);
    expect(distanceToPolyline(blocker, PILOT.branch)).toBeGreaterThan(blocker.r + PILOT_NAV.clearance + PILOT.branchWidth / 2 - 0.5);
    expect(findPath(PILOT_NAV, PILOT_NAV.entries.ally, PILOT_NAV.entries.grove)).not.toBeNull();
  });
});

describe('the footprint blocks pathing', () => {
  const blocker = treeBlocker(tree);
  const at = (dx: number, dz = 0) => ({ x: blocker.x + dx, z: blocker.z + dz });

  it('refuses the trunk circle plus the actor clearance and allows just outside it', () => {
    const reach = blocker.r + PILOT_NAV.clearance;
    expect(PILOT_NAV.blockers.some((entry) => entry.id === 'tree-trunk' && entry.shape.kind === 'circle' && entry.shape.r === blocker.r)).toBe(true);
    // Open ground around the tree: the clearing, large enough to hold the circle.
    const probe = { ...PILOT_NAV, surfaces: [{ id: 'open', shape: { kind: 'circle' as const, x: blocker.x, z: blocker.z, r: 40 } }], blockers: PILOT_NAV.blockers.filter((entry) => entry.kind === 'trunk') };
    expect(isWalkable(probe, at(0), 'ground')).toBe(false);
    expect(isWalkable(probe, at(reach - 0.05), 'ground')).toBe(false);
    expect(isWalkable(probe, at(reach + 0.05), 'ground')).toBe(true);
    expect(segmentWalkable(probe, at(-8), at(8), 'ground')).toBe(false);
  });

  it('sends a route around the tree when the tree stands in a corridor', () => {
    const corridor = { id: 'corridor', shape: { kind: 'band' as const, points: [{ x: -12, z: 0 }, { x: 12, z: 0 }], halfWidth: 6 } };
    const nav = { ...PILOT_NAV, surfaces: [corridor], blockers: [{ id: 'tree-trunk', kind: 'trunk' as const, shape: { kind: 'circle' as const, x: 0, z: 0, r: treeBlocker({ ...tree, x: 0, z: 0 }).r } }], decks: [] };
    const from = { x: -10, z: 0 };
    const to = { x: 10, z: 0 };
    expect(segmentWalkable(nav, from, to, 'ground')).toBe(false);
    const path = findPath(nav, from, to);
    expect(path).not.toBeNull();
    expect(path!.points.some((point) => Math.abs(point.z) > 1)).toBe(true);
  });
});

describe('the pinned asset', () => {
  const bytes = readFileSync(resolve(process.cwd(), 'ui/spike', TREE_FILE));

  it('is the 1K-bark WebP GLB the manifest names, under the 4 MiB scene-asset cap', () => {
    expect(bytes.byteLength).toBe(TREE_BYTES);
    expect(TREE_BYTES).toBeLessThan(4 * 1024 * 1024);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(TREE_SHA256);
    expect(bytes.readUInt32LE(0)).toBe(0x46546c67);
  });
});
