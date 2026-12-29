// SPECTER-SPIKE-ONLY: T08 route-inspection geometry (FP-43). World-space polygons for the development overlay; no React, no renderer.
import type { WorldPoint } from '../worldConfig.ts';
import type { Assignment } from './assignment.ts';
import { findPath } from './pathfinder.ts';
import type { NavConfig, Shape } from './navTypes.ts';
import { buildSlots } from './slots.ts';

export type Polygon = { id: string; points: readonly WorldPoint[] };
export type OverlaySlot = { id: string; point: WorldPoint; usedBy: string | null };
export type OverlayPath = { key: string; status: 'staged' | 'no-route' | 'too-close'; layerChanges: boolean; points: readonly (WorldPoint & { layer: 'ground' | 'deck' })[] };

const CIRCLE_SIDES = 28;

export function circlePolygon(x: number, z: number, r: number): WorldPoint[] {
  return Array.from({ length: CIRCLE_SIDES }, (_, index) => {
    const angle = (index / CIRCLE_SIDES) * Math.PI * 2;
    return { x: x + Math.cos(angle) * r, z: z + Math.sin(angle) * r };
  });
}

/** One rectangle per segment, plus (for walkable ground) a disc at each joint: the union is the band with round joints. */
function bandPolygons(id: string, points: readonly WorldPoint[], halfWidth: number, joints: boolean): Polygon[] {
  const out: Polygon[] = (joints ? points : []).map((point, index) => ({ id: `${id}:joint${index}`, points: circlePolygon(point.x, point.z, halfWidth) }));
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]!;
    const b = points[index]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = (-(b.z - a.z) / length) * halfWidth;
    const nz = ((b.x - a.x) / length) * halfWidth;
    out.push({ id: `${id}:seg${index}`, points: [{ x: a.x + nx, z: a.z + nz }, { x: b.x + nx, z: b.z + nz }, { x: b.x - nx, z: b.z - nz }, { x: a.x - nx, z: a.z - nz }] });
  }
  return out;
}

export function shapePolygons(id: string, shape: Shape, grow: number, joints = false): Polygon[] {
  return shape.kind === 'circle' ? [{ id, points: circlePolygon(shape.x, shape.z, Math.max(0.01, shape.r + grow)) }] : bandPolygons(id, shape.points, Math.max(0.01, shape.halfWidth + grow), joints);
}

export type OverlayGeometry = {
  walkable: Polygon[];
  footprints: Polygon[];
  inflated: Polygon[];
  visualBounds: Polygon[];
  decks: Polygon[];
  slots: OverlaySlot[];
  paths: OverlayPath[];
};

export function overlayGeometry(config: NavConfig, assignment: Assignment | undefined): OverlayGeometry {
  const used = new Map<string, string>();
  for (const seat of assignment?.seats.values() ?? []) used.set(seat.slotId, seat.id);
  const paths: OverlayPath[] = [];
  for (const reservation of assignment?.reservations ?? []) {
    const bot = assignment!.seats.get(reservation.bindingId);
    const task = assignment!.seats.get(reservation.taskId);
    if (bot === undefined || task === undefined || reservation.status === 'list-only') continue;
    const path = findPath(config, bot.point, task.point);
    if (path !== null) paths.push({ key: reservation.key, status: reservation.status, layerChanges: path.points.some((point) => point.layer === 'deck'), points: path.points });
  }
  return {
    walkable: config.surfaces.flatMap((surface) => shapePolygons(surface.id, surface.shape, -config.clearance, true)),
    footprints: config.blockers.flatMap((blocker) => shapePolygons(blocker.id, blocker.shape, 0)),
    inflated: config.blockers.flatMap((blocker) => shapePolygons(`${blocker.id}:inflated`, blocker.shape, config.clearance)),
    visualBounds: config.props.flatMap((prop) => shapePolygons(prop.id, prop.shape, 0)),
    decks: config.decks.map((deck) => {
      const half = deck.length / 2;
      const across = deck.halfWidth - config.clearance;
      const corner = (along: number, side: number): WorldPoint => ({
        x: deck.center.x + deck.tangent.x * along - deck.tangent.z * side,
        z: deck.center.z + deck.tangent.z * along + deck.tangent.x * side,
      });
      return { id: deck.id, points: [corner(-half, across), corner(half, across), corner(half, -across), corner(-half, -across)] };
    }),
    slots: buildSlots(config).map((slot) => ({ id: slot.id, point: slot.point, usedBy: used.get(slot.id) ?? null })),
    paths,
  };
}
