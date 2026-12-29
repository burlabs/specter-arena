// SPECTER-SPIKE-ONLY: T07 fixed oblique orthographic camera, as pure math (FP-39). No three import: the same numbers drive the renderer,
// the minimap outline and the tests.
import { MAX_SURFACE_Y, MIN_SURFACE_Y, WORLD_DEPTH, WORLD_WIDTH } from './worldConfig.ts';
import type { WorldPoint } from './worldConfig.ts';

export const YAW_DEG = 45;
export const PITCH_DEG = 35;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 4;
export const FIT_PADDING = 1.04;
export const CAMERA_DISTANCE = 120;

/** Logical camera: independent of the container size, so it survives an inspector resize. */
export type CameraState = { centerX: number; centerZ: number; zoom: number };
export type Viewport = { width: number; height: number };
export type Vec3 = { x: number; y: number; z: number };
export type ScreenPoint = { x: number; y: number };

const yaw = (YAW_DEG * Math.PI) / 180;
const pitch = (PITCH_DEG * Math.PI) / 180;
/** Unit vector from the target towards the camera. */
export const BACK: Vec3 = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) };
export const RIGHT: Vec3 = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
export const UP: Vec3 = { x: -Math.sin(yaw) * Math.sin(pitch), y: Math.cos(pitch), z: -Math.cos(yaw) * Math.sin(pitch) };

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

export const FIT_CAMERA: CameraState = { centerX: 0, centerZ: 0, zoom: 1 };

const aspectOf = (viewport: Viewport) => Math.max(1, viewport.width) / Math.max(1, viewport.height);

function sceneBoundsCorners(): Vec3[] {
  const corners: Vec3[] = [];
  for (const x of [-WORLD_WIDTH / 2, WORLD_WIDTH / 2]) for (const z of [-WORLD_DEPTH / 2, WORLD_DEPTH / 2]) for (const y of [MIN_SURFACE_Y, MAX_SURFACE_Y]) corners.push({ x, y, z });
  return corners;
}

/** Half-height of the view, in world units, at zoom 1: the smallest that contains the projected scene bounds for this aspect ratio. */
export function fitHalfHeight(aspect: number): number {
  let across = 0;
  let down = 0;
  for (const corner of sceneBoundsCorners()) {
    across = Math.max(across, Math.abs(dot(corner, RIGHT)));
    down = Math.max(down, Math.abs(dot(corner, UP)));
  }
  return Math.max(down, across / aspect) * FIT_PADDING;
}

export function viewHalfExtents(state: CameraState, viewport: Viewport): { halfWidth: number; halfHeight: number } {
  const aspect = aspectOf(viewport);
  const halfHeight = fitHalfHeight(aspect) / state.zoom;
  return { halfWidth: halfHeight * aspect, halfHeight };
}

export const clampZoom = (zoom: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));

/** Keeps the target on the ground rectangle, shrunk to nothing at zoom 1 so the fitted view cannot drift. `+ 0` turns a clamped -0 into 0 so equal states compare equal. */
export function clampCamera(state: CameraState): CameraState {
  const zoom = clampZoom(state.zoom);
  const room = 1 - 1 / zoom;
  const limitX = (WORLD_WIDTH / 2) * room;
  const limitZ = (WORLD_DEPTH / 2) * room;
  return { zoom, centerX: Math.min(limitX, Math.max(-limitX, state.centerX)) + 0, centerZ: Math.min(limitZ, Math.max(-limitZ, state.centerZ)) + 0 };
}

export const zoomBy = (state: CameraState, factor: number): CameraState => clampCamera({ ...state, zoom: state.zoom * factor });

/** Zooms about a pointer position: the ground point under the pointer stays under it. */
export function zoomAtPoint(state: CameraState, viewport: Viewport, screen: ScreenPoint, factor: number): CameraState {
  const before = screenToGround(state, viewport, screen);
  const zoomed = zoomBy(state, factor);
  const after = screenToGround(zoomed, viewport, screen);
  return clampCamera({ ...zoomed, centerX: zoomed.centerX + before.x - after.x, centerZ: zoomed.centerZ + before.z - after.z });
}

/** Moves the view so the ground follows a pointer drag of (dx, dy) pixels. */
export function panByPixels(state: CameraState, viewport: Viewport, dx: number, dy: number): CameraState {
  const { halfWidth, halfHeight } = viewHalfExtents(state, viewport);
  const across = (-dx * 2 * halfWidth) / Math.max(1, viewport.width);
  const down = (dy * 2 * halfHeight) / Math.max(1, viewport.height);
  const t = (-down * UP.y) / BACK.y;
  return clampCamera({
    ...state,
    centerX: state.centerX + across * RIGHT.x + down * UP.x + t * BACK.x,
    centerZ: state.centerZ + across * RIGHT.z + down * UP.z + t * BACK.z,
  });
}

export function worldToScreen(state: CameraState, viewport: Viewport, point: WorldPoint & { y?: number }): ScreenPoint {
  const relative = { x: point.x - state.centerX, y: point.y ?? 0, z: point.z - state.centerZ };
  const { halfWidth, halfHeight } = viewHalfExtents(state, viewport);
  return {
    x: ((dot(relative, RIGHT) / halfWidth + 1) / 2) * viewport.width,
    y: ((1 - dot(relative, UP) / halfHeight) / 2) * viewport.height,
  };
}

/** The point on the plane at height `y` that a screen position looks at. */
export function screenToGround(state: CameraState, viewport: Viewport, screen: ScreenPoint, y = 0): WorldPoint {
  const { halfWidth, halfHeight } = viewHalfExtents(state, viewport);
  const across = (screen.x / viewport.width) * 2 * halfWidth - halfWidth;
  const down = halfHeight - (screen.y / viewport.height) * 2 * halfHeight;
  const t = (y - down * UP.y) / BACK.y;
  return { x: state.centerX + across * RIGHT.x + down * UP.x + t * BACK.x, z: state.centerZ + across * RIGHT.z + down * UP.z + t * BACK.z };
}

/** The camera frustum's footprint on the ground: top-left, top-right, bottom-right, bottom-left. */
export function viewportOutline(state: CameraState, viewport: Viewport): WorldPoint[] {
  const { width, height } = viewport;
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ].map((corner) => screenToGround(state, viewport, corner));
}

export type ThreeCameraParams = { position: Vec3; target: Vec3; left: number; right: number; top: number; bottom: number; near: number; far: number };

export function threeCameraParams(state: CameraState, viewport: Viewport): ThreeCameraParams {
  const { halfWidth, halfHeight } = viewHalfExtents(state, viewport);
  const target = { x: state.centerX, y: 0, z: state.centerZ };
  return {
    position: { x: target.x + BACK.x * CAMERA_DISTANCE, y: BACK.y * CAMERA_DISTANCE, z: target.z + BACK.z * CAMERA_DISTANCE },
    target,
    left: -halfWidth,
    right: halfWidth,
    top: halfHeight,
    bottom: -halfHeight,
    near: 1,
    far: CAMERA_DISTANCE * 2,
  };
}
