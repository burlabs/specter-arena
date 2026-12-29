import { OrthographicCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  BACK,
  clampCamera,
  FIT_CAMERA,
  fitHalfHeight,
  panByPixels,
  RIGHT,
  screenToGround,
  threeCameraParams,
  UP,
  viewHalfExtents,
  viewportOutline,
  worldToScreen,
  ZOOM_MAX,
  ZOOM_MIN,
  zoomAtPoint,
  zoomBy,
} from './blockoutCamera.ts';
import type { CameraState, Viewport } from './blockoutCamera.ts';
import { MARKERS, MAX_SURFACE_Y, MIN_SURFACE_Y, normalizedToWorld, PILOT, WORLD_DEPTH, WORLD_WIDTH } from './worldConfig.ts';

const VIEWPORTS: Record<string, Viewport> = { wide: { width: 1440, height: 662 }, tablet: { width: 1024, height: 600 }, narrow: { width: 390, height: 420 } };
const dot = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => a.x * b.x + a.y * b.y + a.z * b.z;

describe('camera basis', () => {
  it('is orthonormal', () => {
    expect(dot(RIGHT, RIGHT)).toBeCloseTo(1, 12);
    expect(dot(UP, UP)).toBeCloseTo(1, 12);
    expect(dot(BACK, BACK)).toBeCloseTo(1, 12);
    expect(dot(RIGHT, UP)).toBeCloseTo(0, 12);
    expect(dot(RIGHT, BACK)).toBeCloseTo(0, 12);
    expect(dot(UP, BACK)).toBeCloseTo(0, 12);
  });
});

describe('fit', () => {
  it.each(Object.entries(VIEWPORTS))('contains every projected scene-bound corner at %s size', (_name, viewport) => {
    for (const x of [-WORLD_WIDTH / 2, WORLD_WIDTH / 2]) {
      for (const z of [-WORLD_DEPTH / 2, WORLD_DEPTH / 2]) {
        for (const y of [MIN_SURFACE_Y, MAX_SURFACE_Y]) {
          const screen = worldToScreen(FIT_CAMERA, viewport, { x, y, z });
          expect(screen.x).toBeGreaterThanOrEqual(0);
          expect(screen.x).toBeLessThanOrEqual(viewport.width);
          expect(screen.y).toBeGreaterThanOrEqual(0);
          expect(screen.y).toBeLessThanOrEqual(viewport.height);
        }
      }
    }
  });

  it('is tight on the limiting axis and needs a larger view for a narrower container', () => {
    expect(fitHalfHeight(0.5)).toBeGreaterThan(fitHalfHeight(2));
    const viewport = VIEWPORTS.narrow!;
    const left = worldToScreen(FIT_CAMERA, viewport, { x: -WORLD_WIDTH / 2, y: 0, z: WORLD_DEPTH / 2 });
    expect(left.x).toBeLessThan(viewport.width * 0.05);
  });

  it('keeps the fitted camera centred on the world', () => {
    const centre = worldToScreen(FIT_CAMERA, VIEWPORTS.wide!, { x: 0, z: 0 });
    expect(centre.x).toBeCloseTo(720, 9);
  });
});

describe('projection round trips', () => {
  const states: CameraState[] = [FIT_CAMERA, { centerX: 10, centerZ: -5, zoom: 2 }, { centerX: -20, centerZ: 8, zoom: 3.5 }];
  it.each(states.map((state) => [JSON.stringify(state), state] as const))('normalized to world to screen and back (%s)', (_label, state) => {
    for (const viewport of Object.values(VIEWPORTS)) {
      for (const marker of MARKERS) {
        const screen = worldToScreen(state, viewport, marker);
        const ground = screenToGround(state, viewport, screen);
        expect(ground.x).toBeCloseTo(marker.x, 9);
        expect(ground.z).toBeCloseTo(marker.z, 9);
      }
    }
    const uv = { x: 0.3, y: 0.7 };
    const world = normalizedToWorld(uv);
    const ground = screenToGround(state, VIEWPORTS.wide!, worldToScreen(state, VIEWPORTS.wide!, world));
    expect(ground.x).toBeCloseTo(world.x, 9);
  });

  it('round-trips points above the ground at their own height', () => {
    const screen = worldToScreen(FIT_CAMERA, VIEWPORTS.wide!, { x: 4, y: 0.8, z: 2 });
    const ground = screenToGround(FIT_CAMERA, VIEWPORTS.wide!, screen, 0.8);
    expect(ground.x).toBeCloseTo(4, 9);
    expect(ground.z).toBeCloseTo(2, 9);
  });

  it('matches a real three OrthographicCamera built from the same parameters', () => {
    const state: CameraState = { centerX: 12, centerZ: -6, zoom: 2.5 };
    const viewport = VIEWPORTS.wide!;
    const params = threeCameraParams(state, viewport);
    const camera = new OrthographicCamera(params.left, params.right, params.top, params.bottom, params.near, params.far);
    camera.position.set(params.position.x, params.position.y, params.position.z);
    camera.lookAt(params.target.x, params.target.y, params.target.z);
    camera.updateMatrixWorld(true);
    for (const point of [...MARKERS, PILOT.bridgeCenter]) {
      const ndc = new Vector3(point.x, 0.5, point.z).project(camera);
      const mine = worldToScreen(state, viewport, { x: point.x, y: 0.5, z: point.z });
      expect(mine.x).toBeCloseTo(((ndc.x + 1) / 2) * viewport.width, 6);
      expect(mine.y).toBeCloseTo(((1 - ndc.y) / 2) * viewport.height, 6);
    }
  });
});

describe('stationary markers', () => {
  it('project to the same pixels when only the container is resized back and forth', () => {
    const state: CameraState = { centerX: 5, centerZ: 3, zoom: 2 };
    const wide = VIEWPORTS.wide!;
    const first = MARKERS.map((marker) => worldToScreen(state, wide, marker));
    worldToScreen(state, VIEWPORTS.narrow!, MARKERS[0]!);
    expect(MARKERS.map((marker) => worldToScreen(state, wide, marker))).toEqual(first);
  });

  it('shift by exactly the pan delta when the camera pans', () => {
    const viewport = VIEWPORTS.wide!;
    const zoomed = { centerX: 0, centerZ: 0, zoom: 3 };
    const panned = panByPixels(zoomed, viewport, 40, -25);
    const before = worldToScreen(zoomed, viewport, PILOT.bridgeCenter);
    const after = worldToScreen(panned, viewport, PILOT.bridgeCenter);
    expect(after.x - before.x).toBeCloseTo(40, 6);
    expect(after.y - before.y).toBeCloseTo(-25, 6);
  });
});

describe('zoom and pan bounds', () => {
  it('clamps zoom between fit and the maximum', () => {
    expect(zoomBy(FIT_CAMERA, 0.5).zoom).toBe(ZOOM_MIN);
    expect(zoomBy(FIT_CAMERA, 100).zoom).toBe(ZOOM_MAX);
    expect(zoomBy(FIT_CAMERA, 2).zoom).toBe(2);
  });

  it('cannot pan away at fit and is bounded when zoomed', () => {
    expect(panByPixels(FIT_CAMERA, VIEWPORTS.wide!, 300, 300)).toEqual(FIT_CAMERA);
    const far = clampCamera({ centerX: 1000, centerZ: -1000, zoom: 4 });
    expect(far.centerX).toBeCloseTo((WORLD_WIDTH / 2) * 0.75, 9);
    expect(far.centerZ).toBeCloseTo((-WORLD_DEPTH / 2) * 0.75, 9);
  });

  it('keeps the ground point under the pointer fixed while zooming', () => {
    const viewport = VIEWPORTS.wide!;
    const pointer = { x: 900, y: 200 };
    const start: CameraState = { centerX: 0, centerZ: 0, zoom: 1.5 };
    const underBefore = screenToGround(start, viewport, pointer);
    const zoomed = zoomAtPoint(start, viewport, pointer, 1.5);
    expect(zoomed.zoom).toBeCloseTo(2.25, 9);
    const underAfter = screenToGround(zoomed, viewport, pointer);
    expect(underAfter.x).toBeCloseTo(underBefore.x, 6);
    expect(underAfter.z).toBeCloseTo(underBefore.z, 6);
  });

  it('shrinks the view extents as zoom grows', () => {
    const wide = viewHalfExtents(FIT_CAMERA, VIEWPORTS.wide!);
    const zoomed = viewHalfExtents({ ...FIT_CAMERA, zoom: 2 }, VIEWPORTS.wide!);
    expect(zoomed.halfHeight).toBeCloseTo(wide.halfHeight / 2, 9);
    expect(zoomed.halfWidth / zoomed.halfHeight).toBeCloseTo(1440 / 662, 9);
  });
});

describe('viewport outline', () => {
  it('is the frustum footprint: its corners project back to the container corners', () => {
    const state: CameraState = { centerX: 8, centerZ: 4, zoom: 2 };
    const viewport = VIEWPORTS.tablet!;
    const outline = viewportOutline(state, viewport);
    expect(outline).toHaveLength(4);
    const corners = [
      [0, 0],
      [viewport.width, 0],
      [viewport.width, viewport.height],
      [0, viewport.height],
    ];
    outline.forEach((point, index) => {
      const screen = worldToScreen(state, viewport, point);
      expect(screen.x).toBeCloseTo(corners[index]![0]!, 6);
      expect(screen.y).toBeCloseTo(corners[index]![1]!, 6);
    });
  });

  it('shrinks when zooming in and moves with the pan', () => {
    const viewport = VIEWPORTS.wide!;
    const area = (points: { x: number; z: number }[]) => Math.abs(points.reduce((sum, p, i) => sum + p.x * points[(i + 1) % 4]!.z - points[(i + 1) % 4]!.x * p.z, 0) / 2);
    const fit = area(viewportOutline(FIT_CAMERA, viewport));
    const zoomed = area(viewportOutline({ ...FIT_CAMERA, zoom: 2 }, viewport));
    expect(zoomed).toBeCloseTo(fit / 4, 6);
    const panned = viewportOutline(panByPixels({ ...FIT_CAMERA, zoom: 2 }, viewport, 100, 0), viewport);
    expect(panned[0]).not.toEqual(viewportOutline({ ...FIT_CAMERA, zoom: 2 }, viewport)[0]);
  });
});

describe('three camera parameters', () => {
  it('looks at the target from along the fixed oblique direction with a symmetric ortho box', () => {
    const state: CameraState = { centerX: 3, centerZ: 2, zoom: 2 };
    const viewport = VIEWPORTS.wide!;
    const params = threeCameraParams(state, viewport);
    expect(params.target).toEqual({ x: 3, y: 0, z: 2 });
    expect(params.right).toBe(-params.left);
    expect(params.top).toBe(-params.bottom);
    expect(params.right / params.top).toBeCloseTo(viewport.width / viewport.height, 9);
    expect(params.position.y).toBeGreaterThan(0);
    expect(params.far).toBeGreaterThan(params.near);
  });
});
