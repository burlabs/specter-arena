// SPECTER-SPIKE-ONLY: T07 minimap (FP-39). Drawn from the same world configuration and the same camera state as the canvas.
import { viewportOutline } from './blockoutCamera.ts';
import type { CameraState, Viewport } from './blockoutCamera.ts';
import type { ActorAnchor } from './actors/actorLayer.ts';
import { MARKERS, PILOT, WORLD_DEPTH, WORLD_WIDTH } from './worldConfig.ts';
import type { WorldPoint } from './worldConfig.ts';

const points = (list: readonly WorldPoint[]) => list.map((point) => `${point.x},${point.z}`).join(' ');

type Props = { camera: CameraState; viewport: Viewport; onRecenter: (point: WorldPoint) => void; actors?: readonly ActorAnchor[] };

export function BlockoutMinimap({ camera, viewport, onRecenter, actors = [] }: Props) {
  const outline = viewportOutline(camera, viewport);
  const recenter = (event: React.MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    onRecenter({ x: ((event.clientX - box.left) / box.width - 0.5) * WORLD_WIDTH, z: ((event.clientY - box.top) / box.height - 0.5) * WORLD_DEPTH });
  };
  return (
    <svg
      className="specter-arena-blockout-minimap"
      data-testid="blockout-minimap"
      viewBox={`${-WORLD_WIDTH / 2} ${-WORLD_DEPTH / 2} ${WORLD_WIDTH} ${WORLD_DEPTH}`}
      role="img"
      aria-label="Blockout minimap. Click to centre the camera."
      onClick={recenter}
    >
      <rect x={-WORLD_WIDTH / 2} y={-WORLD_DEPTH / 2} width={WORLD_WIDTH} height={WORLD_DEPTH} className="minimap-ground" />
      <polyline points={points(PILOT.river)} className="minimap-river" strokeWidth={PILOT.riverHalfWidth * 2} />
      <polyline points={points(PILOT.lane)} className="minimap-lane" strokeWidth={PILOT.laneWidth} />
      <polyline points={points(PILOT.branch)} className="minimap-branch" strokeWidth={PILOT.branchWidth} />
      <circle cx={PILOT.clearing.x} cy={PILOT.clearing.z} r={PILOT.clearingRadius} className="minimap-branch" />
      <circle cx={PILOT.bridgeCenter.x} cy={PILOT.bridgeCenter.z} r={2} className="minimap-bridge" />
      {MARKERS.map((marker) => (
        <circle key={marker.id} cx={marker.x} cy={marker.z} r={1.8} className={`minimap-marker ${marker.kind}`} />
      ))}
      {actors.map((actor) => (
        <circle key={actor.id} cx={actor.ground.x} cy={actor.ground.z} r={actor.selected ? 2.6 : 1.4} className={`minimap-actor ${actor.kind}${actor.selected ? ' is-selected' : ''}`} data-actor={actor.id} />
      ))}
      <polygon points={points(outline)} className="minimap-viewport" data-testid="blockout-minimap-viewport" />
    </svg>
  );
}
