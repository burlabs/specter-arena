// SPECTER-SPIKE-ONLY: T07 blockout panel (FP-39). React HUD and inspector sit outside the canvas; the canvas only draws the scene.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import css from './blockout.css?inline';
import { clampCamera, FIT_CAMERA, panByPixels, worldToScreen, zoomAtPoint, zoomBy } from './blockoutCamera.ts';
import type { CameraState, Viewport } from './blockoutCamera.ts';
import { ActorLabels } from './actors/ActorLabels.tsx';
import type { ActorAnchor } from './actors/actorLayer.ts';
import type { ArtSource } from './actors/artStore.ts';
import { BlockoutMinimap } from './BlockoutMinimap.tsx';
import { startBlockout } from './blockoutRenderer.ts';
import type { BlockoutHandle, BlockoutOptions, FrameStats, TreeStatus } from './blockoutRenderer.ts';
import type { Assignment } from './nav/assignment.ts';
import { limitBots, withHeroes } from './nav/devNav.ts';
import type { HeroId } from '../../contracts/types.ts';
import type { NavConfig } from './nav/navTypes.ts';
import { PILOT_NAV } from './nav/pilotNav.ts';
import { RouteOverlay } from './nav/RouteOverlay.tsx';
import { usePublishedScene, useSceneFrame } from '../useSceneFrame.ts';
import { entityOfSelection, selectionOfEntity } from '../../arena/frame/sceneFrame.ts';
import { createGesture } from './actors/gesture.ts';
import { handOffFocus } from './actors/handoff.ts';
import { MARKERS, worldToNormalized } from './worldConfig.ts';
import type { WorldPoint } from './worldConfig.ts';

const PAN_STEP_PX = 60;
const ZOOM_STEP = 1.25;
const MEASURE_FRAMES = 120;
const WHEEL_ZOOM_PER_NOTCH = 1.1;

function useBlockoutStyle(): void {
  useLayoutEffect(() => {
    const element = document.createElement('style');
    element.setAttribute('data-specter-arena-blockout', '');
    element.textContent = css;
    document.head.appendChild(element);
    return () => element.remove();
  }, []);
}

const format = (value: number | null) => (value === null ? 'n/a' : value.toFixed(2));
const px = (value: number) => Math.round(value);

export type BlockoutPanelProps = { createRenderer?: BlockoutOptions['createRenderer']; nav?: NavConfig; botLimit?: number | null; heroes?: readonly HeroId[] | null; depthProbe?: boolean; lightGround?: boolean; loadArt?: ArtSource; makeTexture?: BlockoutOptions['makeTexture']; loadTree?: BlockoutOptions['loadTree'] };

const sameAnchors = (a: readonly ActorAnchor[], b: readonly ActorAnchor[]) =>
  a.length === b.length && a.every((left, index) => JSON.stringify(left) === JSON.stringify(b[index]));

export function BlockoutPanel({ createRenderer, nav = PILOT_NAV, botLimit = null, heroes = null, depthProbe = false, lightGround = false, loadArt, makeTexture, loadTree }: BlockoutPanelProps) {
  useBlockoutStyle();
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<BlockoutHandle | null>(null);
  const viewportRef = useRef<Viewport>({ width: 0, height: 0 });
  const cameraRef = useRef<CameraState>(FIT_CAMERA);
  const [camera, setCameraState] = useState<CameraState>(FIT_CAMERA);
  const [viewport, setViewport] = useState<Viewport>({ width: 0, height: 0 });
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [assignment, setAssignment] = useState<Assignment | undefined>(undefined);
  const [failure, setFailure] = useState<string | null>(null);
  const [info, setInfo] = useState<{ webgl2: boolean | null; renderer: string | null }>({ webgl2: null, renderer: null });
  const [stats, setStats] = useState<FrameStats | null>(null);
  const [anchors, setAnchors] = useState<ActorAnchor[]>([]);
  const [tree, setTree] = useState<TreeStatus | null>(null);

  const setCamera = (next: CameraState) => {
    cameraRef.current = next;
    setCameraState(next);
  };
  const edit = (change: (state: CameraState, size: Viewport) => CameraState) => setCamera(change(cameraRef.current, viewportRef.current));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return undefined;
    const started = startBlockout({ canvas, createRenderer, onInfo: setInfo, nav, loadArt, makeTexture, loadTree, onTree: setTree, depthProbe, lightGround, onActors: (next) => setAnchors((last) => (sameAnchors(last, next) ? last : next)) });
    if ('failure' in started) {
      setFailure(started.failure);
      return undefined;
    }
    handleRef.current = started.handle;
    return () => {
      handleRef.current = null;
      started.handle.dispose();
    };
  }, [createRenderer, nav, loadArt, makeTexture, loadTree, depthProbe, lightGround]);

  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null) return undefined;
    const measure = (width: number, height: number) => {
      const next = { width: Math.max(1, Math.floor(width)), height: Math.max(1, Math.floor(height)) };
      viewportRef.current = next;
      setViewport(next);
    };
    measure(stage.clientWidth, stage.clientHeight);
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box !== undefined) measure(box.width, box.height);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const published = useSceneFrame();
  const frame = useMemo(() => withHeroes(limitBots(published, botLimit), heroes), [published, botLimit, heroes]);
  useEffect(() => {
    handleRef.current?.setFrame(frame);
    setAssignment(handleRef.current?.assignment());
  }, [frame, failure]);

  useEffect(() => {
    if (viewport.width > 0) handleRef.current?.update(camera, viewport);
  }, [camera, viewport, failure]);

  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null) return undefined;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = stage.getBoundingClientRect();
      const factor = WHEEL_ZOOM_PER_NOTCH ** (-Math.sign(event.deltaY));
      edit((state, size) => zoomAtPoint(state, size, { x: event.clientX - box.left, y: event.clientY - box.top }, factor));
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, []);

  const scene = usePublishedScene();
  const gesture = useRef(createGesture());
  const pending = useRef<((id: string | null) => void) | null>(null);
  const pointAt = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    gesture.current.down({ x: event.clientX, y: event.clientY });
    pending.current = scene === null ? null : scene.gate.guard((id: string | null) => scene.select(selectionOfEntity(scene.frame(), id)));
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const delta = gesture.current.move({ x: event.clientX, y: event.clientY });
    if (delta !== null) edit((state, size) => panByPixels(state, size, delta.x, delta.y));
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const at = pointAt(event);
    const select = pending.current;
    pending.current = null;
    if (gesture.current.up() !== 'click') return;
    const id = handleRef.current?.pick(at.x, at.y) ?? null;
    if (id !== null) select?.(id);
  };
  const cancelGesture = () => {
    gesture.current.cancel();
    pending.current = null;
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handOffFocus();
    } else if (event.key === 'Escape') scene?.select(null);
  };
  const selectedId = entityOfSelection(frame?.selection ?? null);
  const selectedName = frame === null || selectedId === null ? null : (frame.specters.find((specter) => specter.bindingId === selectedId)?.displayName ?? frame.tasks.find((task) => task.taskId === selectedId)?.title ?? null);

  const recenter = (point: WorldPoint) => edit((state) => clampCamera({ ...state, centerX: point.x, centerZ: point.z }));
  const measureFrames = () => {
    void handleRef.current?.measure(MEASURE_FRAMES).then(setStats);
  };

  return (
    <section className="specter-arena-blockout-root" data-specter-spike="SPECTER-SPIKE-ONLY" aria-label="Three.js blockout (developer only)">
      <p className="specter-arena-blockout-banner">
        TEST FIXTURE: T07 blockout. Developer panel, not a feature. The four cones are fixtures, not Bots. Gold and blue markers are the Arena's real Bots and tasks from its published frame. Geometry is procedural.
      </p>
      <div className="specter-arena-blockout-body">
        <div className="specter-arena-blockout-main">
          <div className="specter-arena-blockout-toolbar" role="toolbar" aria-label="Blockout camera">
            <button type="button" onClick={() => edit((state, size) => panByPixels(state, size, PAN_STEP_PX, 0))}>Pan left</button>
            <button type="button" onClick={() => edit((state, size) => panByPixels(state, size, -PAN_STEP_PX, 0))}>Pan right</button>
            <button type="button" onClick={() => edit((state, size) => panByPixels(state, size, 0, PAN_STEP_PX))}>Pan up</button>
            <button type="button" onClick={() => edit((state, size) => panByPixels(state, size, 0, -PAN_STEP_PX))}>Pan down</button>
            <button type="button" onClick={() => edit((state) => zoomBy(state, ZOOM_STEP))}>Zoom in</button>
            <button type="button" onClick={() => edit((state) => zoomBy(state, 1 / ZOOM_STEP))}>Zoom out</button>
            <button type="button" onClick={() => setCamera(FIT_CAMERA)}>Fit</button>
            <button type="button" aria-pressed={inspectorOpen} onClick={() => setInspectorOpen((open) => !open)}>Inspector</button>
            <button type="button" aria-pressed={overlayOpen} onClick={() => setOverlayOpen((open) => !open)}>Route overlay</button>
          </div>
          <div className="specter-arena-blockout-stage" ref={stageRef} data-testid="blockout-stage">
            <canvas
              ref={canvasRef}
              className="specter-arena-blockout-canvas"
              data-testid="blockout-canvas"
              role="img"
              aria-label="Blockout scene: the middle lane, a river with a bridge, a jungle branch and four fixture markers. Click a Bot or task to select it. For the keyboard use the camera buttons, and press Enter here to move to the Arena's rail and List."
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={cancelGesture}
              onKeyDown={onKeyDown}
              tabIndex={0}
            />
            <div className="specter-arena-blockout-hud">
              {viewport.width > 0 ? <ActorLabels anchors={anchors} camera={camera} viewport={viewport} /> : null}
              {overlayOpen && viewport.width > 0 ? <RouteOverlay config={nav} assignment={assignment} camera={camera} viewport={viewport} /> : null}
              {viewport.width > 0 ? <BlockoutMinimap camera={camera} viewport={viewport} onRecenter={recenter} actors={anchors} /> : null}
            </div>
          </div>
        </div>
        {inspectorOpen ? (
          <aside className="specter-arena-blockout-inspector" aria-label="Blockout inspector" data-testid="blockout-inspector">
            <h3>Fixture markers</h3>
            <ul>
              {MARKERS.map((marker) => {
                const uv = worldToNormalized(marker);
                return (
                  <li key={marker.id}>
                    {marker.label}: u {uv.x.toFixed(3)}, v {uv.y.toFixed(3)}
                  </li>
                );
              })}
            </ul>
          </aside>
        ) : null}
      </div>
      <p aria-live="polite" className="specter-arena-blockout-selected" data-testid="blockout-selected">
        {selectedName === null ? 'Nothing selected.' : `Selected: ${selectedName}. Press Enter on the scene to move to the rail and List.`}
      </p>
      {failure !== null ? <p role="status" className="specter-arena-blockout-failure">{failure}. The 2D Arena above is unchanged.</p> : null}
      <dl className="specter-arena-blockout-readout" data-testid="blockout-readout">
        <dt>camera</dt>
        <dd data-testid="blockout-camera">{`center ${camera.centerX.toFixed(2)}, ${camera.centerZ.toFixed(2)}; zoom ${camera.zoom.toFixed(3)}`}</dd>
        <dt>container</dt>
        <dd data-testid="blockout-viewport">{`${viewport.width} x ${viewport.height}`}</dd>
        <dt>WebGL2</dt>
        <dd>{info.webgl2 === null ? 'unknown' : info.webgl2 ? 'yes' : 'no'}</dd>
        <dt>renderer</dt>
        <dd>{info.renderer ?? 'none'}</dd>
        <dt>Arena frame</dt>
        <dd data-testid="blockout-entities">
          {frame === null ? 'none yet' : `${frame.specters.filter((specter) => specter.placement !== null).length} Bots and ${frame.tasks.filter((task) => task.placement !== null).length} tasks, ${frame.mode} frame, generation ${frame.generation}`}
        </dd>
        <dt>routes</dt>
        <dd data-testid="blockout-routes">
          {assignment === undefined
            ? 'none yet'
            : `routes r${assignment.revision.routes}, obstacles r${assignment.revision.obstacles}; ${assignment.seats.size} seated, ${assignment.listOnly.length} list-only, ${assignment.reservations.filter((pair) => pair.status === 'no-route').length} with no route`}
        </dd>
        <dt>markers (px)</dt>
        <dd data-testid="blockout-markers">
          {viewport.width === 0
            ? 'n/a'
            : MARKERS.map((marker) => {
                const screen = worldToScreen(camera, viewport, { x: marker.x, y: 1.2, z: marker.z });
                return `${marker.id} ${px(screen.x)},${px(screen.y)}`;
              }).join('; ')}
        </dd>
        <dt>tree</dt>
        <dd data-testid="blockout-tree">
          {tree === null ? 'none' : tree.status === 'placed' ? `placed, ${tree.instances} instance, ${tree.bytes} bytes, sha256 ${tree.sha256}` : tree.status === 'failed' ? `failed: ${tree.reason}` : 'loading'}
        </dd>
        <dt>frame time</dt>
        <dd data-testid="blockout-frame">
          {stats === null ? 'not measured' : `${stats.frames} frames, interval avg ${format(stats.avgFrameMs)} ms, max ${format(stats.maxFrameMs)} ms, render avg ${format(stats.avgRenderMs)} ms`}
          {' '}
          <button type="button" onClick={measureFrames}>Measure frame time</button>
        </dd>
      </dl>
    </section>
  );
}
