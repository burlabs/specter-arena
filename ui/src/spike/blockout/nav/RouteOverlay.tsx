// SPECTER-SPIKE-ONLY: T08 development-only route-inspection overlay (FP-43). SVG over the canvas, drawn from the same camera and nav data.
import { worldToScreen } from '../blockoutCamera.ts';
import type { CameraState, Viewport } from '../blockoutCamera.ts';
import type { WorldPoint } from '../worldConfig.ts';
import type { Assignment } from './assignment.ts';
import type { NavConfig } from './navTypes.ts';
import { overlayGeometry } from './overlayGeometry.ts';
import type { Polygon } from './overlayGeometry.ts';

type Props = { config: NavConfig; assignment: Assignment | undefined; camera: CameraState; viewport: Viewport };

export function RouteOverlay({ config, assignment, camera, viewport }: Props) {
  const geometry = overlayGeometry(config, assignment);
  const project = (point: WorldPoint & { layer?: 'ground' | 'deck' }) => {
    const y = point.layer === 'deck' ? (config.decks[0]?.height ?? 0) : 0;
    const screen = worldToScreen(camera, viewport, { x: point.x, y, z: point.z });
    return `${screen.x.toFixed(1)},${screen.y.toFixed(1)}`;
  };
  const polygons = (list: readonly Polygon[], className: string) =>
    list.map((polygon) => <polygon key={polygon.id} className={className} points={polygon.points.map(project).join(' ')} />);
  return (
    <svg className="specter-arena-route-overlay" data-testid="route-overlay" width={viewport.width} height={viewport.height} viewBox={`0 0 ${viewport.width} ${viewport.height}`} aria-hidden="true">
      <g data-layer="walkable">{polygons(geometry.walkable, 'overlay-walkable')}</g>
      <g data-layer="decks">{polygons(geometry.decks, 'overlay-deck')}</g>
      <g data-layer="visual-bounds">{polygons(geometry.visualBounds, 'overlay-visual')}</g>
      <g data-layer="footprints">{polygons(geometry.footprints, 'overlay-footprint')}</g>
      <g data-layer="inflated">{polygons(geometry.inflated, 'overlay-inflated')}</g>
      <g data-layer="paths">
        {geometry.paths.map((path) => (
          <polyline key={path.key} className={`overlay-path ${path.status}`} data-path={path.key} points={path.points.map(project).join(' ')} />
        ))}
      </g>
      <g data-layer="slots">
        {geometry.slots.map((slot) => {
          const [x, y] = project(slot.point).split(',');
          return <circle key={slot.id} className={slot.usedBy === null ? 'overlay-slot' : 'overlay-slot used'} data-slot={slot.id} data-used-by={slot.usedBy ?? ''} cx={x} cy={y} r={3} />;
        })}
      </g>
    </svg>
  );
}
