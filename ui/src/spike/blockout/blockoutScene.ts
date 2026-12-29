// SPECTER-SPIKE-ONLY: T07 procedural blockout scene (FP-39). All geometry is generated here; no model, no texture.
import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
} from 'three';
import { ribbonData } from './ribbon.ts';
import { BRIDGE_LENGTH, BRIDGE_TANGENT, MARKERS, PILOT, surfaceHeight, WORLD_DEPTH, WORLD_WIDTH } from './worldConfig.ts';
import type { MarkerKind } from './worldConfig.ts';

export const PALETTE = {
  background: 0x14101f,
  ground: 0x2a2140,
  river: 0x0f0b1c,
  lane: 0x5d4a8a,
  branch: 0x4a3b73,
  bridge: 0x7a64b0,
  edge: 0xcbb8ff,
} as const;

export const MARKER_COLORS: Record<MarkerKind, number> = {
  'ally-entry': 0x4ad1c4,
  'foe-entry': 0xe86a92,
  'encounter-ally': 0x4ad1c4,
  'encounter-foe': 0xe86a92,
};

const GROUND_SEGMENTS = { x: 100, z: 56 } as const;
const RIBBON_STEP = 1.5;
const LIFT = 0.06;

function groundGeometry(): PlaneGeometry {
  const geometry = new PlaneGeometry(WORLD_WIDTH, WORLD_DEPTH, GROUND_SEGMENTS.x, GROUND_SEGMENTS.z);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index += 1) positions.setY(index, surfaceHeight(positions.getX(index), positions.getZ(index)));
  geometry.computeVertexNormals();
  return geometry;
}

function ribbonGeometry(points: readonly { x: number; z: number }[], width: number): BufferGeometry {
  const { positions, indices } = ribbonData(points, width, RIBBON_STEP, surfaceHeight, LIFT);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const material = (color: number) => new MeshStandardMaterial({ color, flatShading: true, roughness: 1, metalness: 0, side: DoubleSide });

function outlined(mesh: Mesh): LineSegments {
  const lines = new LineSegments(new EdgesGeometry(mesh.geometry), new LineBasicMaterial({ color: PALETTE.edge }));
  lines.position.copy(mesh.position);
  lines.rotation.copy(mesh.rotation);
  return lines;
}

function addBridge(group: Group): void {
  const angle = Math.atan2(-BRIDGE_TANGENT.z, BRIDGE_TANGENT.x);
  const rail = (side: number) => {
    const mesh = new Mesh(new BoxGeometry(BRIDGE_LENGTH, PILOT.bridgeRailHeight, 0.4), material(PALETTE.bridge));
    mesh.position.set(PILOT.bridgeCenter.x - BRIDGE_TANGENT.z * side, PILOT.bridgeHeight + PILOT.bridgeRailHeight / 2, PILOT.bridgeCenter.z + BRIDGE_TANGENT.x * side);
    mesh.rotation.y = angle;
    return mesh;
  };
  const deck = new Mesh(new BoxGeometry(BRIDGE_LENGTH, 0.3, PILOT.laneWidth), material(PALETTE.bridge));
  deck.position.set(PILOT.bridgeCenter.x, PILOT.bridgeHeight - 0.15, PILOT.bridgeCenter.z);
  deck.rotation.y = angle;
  for (const part of [deck, rail(PILOT.laneWidth / 2 - 0.2), rail(-(PILOT.laneWidth / 2 - 0.2))]) group.add(part, outlined(part));
}

export type BlockoutScene = { scene: Scene; markers: Map<string, Mesh>; world: Group };

export function buildBlockoutScene(): BlockoutScene {
  const scene = new Scene();
  scene.background = new Color(PALETTE.background);
  const sun = new DirectionalLight(0xffffff, 2.4);
  sun.position.set(-30, 60, 20);
  scene.add(sun, new AmbientLight(0xb8a8ff, 0.9));

  const world = new Group();
  world.name = 'blockout';
  const ground = new Mesh(groundGeometry(), material(PALETTE.ground));
  ground.name = 'ground';
  world.add(ground);
  world.add(new Mesh(ribbonGeometry(PILOT.river, PILOT.riverHalfWidth * 2), material(PALETTE.river)));
  world.add(new Mesh(ribbonGeometry(PILOT.lane, PILOT.laneWidth), material(PALETTE.lane)));
  world.add(new Mesh(ribbonGeometry(PILOT.branch, PILOT.branchWidth), material(PALETTE.branch)));
  const clearing = new Mesh(new CylinderGeometry(PILOT.clearingRadius, PILOT.clearingRadius, 0.12, 24), material(PALETTE.branch));
  clearing.position.set(PILOT.clearing.x, surfaceHeight(PILOT.clearing.x, PILOT.clearing.z) + LIFT, PILOT.clearing.z);
  world.add(clearing, outlined(clearing));
  addBridge(world);

  const markers = new Map<string, Mesh>();
  for (const marker of MARKERS) {
    const mesh = new Mesh(new ConeGeometry(0.9, 2.4, 6), material(MARKER_COLORS[marker.kind]));
    mesh.position.set(marker.x, surfaceHeight(marker.x, marker.z) + 1.2, marker.z);
    mesh.userData.markerId = marker.id;
    markers.set(marker.id, mesh);
    world.add(mesh);
  }
  scene.add(world);
  return { scene, markers, world };
}
