// SPECTER-SPIKE-ONLY: T09 actor layer (FP-44). Draws the Arena's real entities as hybrid actors where the navigator seats them. Reads the frame, writes nothing back.
import { Group } from 'three';
import type { ArenaSceneFrame } from '../../../arena/frame/sceneFrame.ts';
import { entityOfSelection } from '../../../arena/frame/sceneFrame.ts';
import type { Vec3 } from '../blockoutCamera.ts';
import { RIGHT } from '../blockoutCamera.ts';
import type { Navigator, Pose } from '../nav/navigator.ts';
import type { ClickShapes } from '../nav/navTypes.ts';
import { specOf } from './actorSpec.ts';
import type { ActorSpec } from './actorSpec.ts';
import { createActor } from './actor.ts';
import type { Actor } from './actor.ts';
import type { createArtStore } from './artStore.ts';

export type ArtStore = ReturnType<typeof createArtStore>;

/** What a DOM overlay needs to follow an actor: world positions of the documented anchors, never image bounds. */
export type ActorAnchor = { id: string; kind: 'specter' | 'task'; label: string | null; ground: Vec3; head: Vec3; selected: boolean; placeholder: boolean; cue: boolean };

const sameLook = (a: ActorSpec, b: ActorSpec): boolean => a.artKey === b.artKey && a.size === b.size && a.anchor[0] === b.anchor[0] && a.anchor[1] === b.anchor[1] && a.label === b.label;

const screenRightOf = (from: { x: number; z: number }, to: { x: number; z: number }): number => (to.x - from.x) * RIGHT.x + (to.z - from.z) * RIGHT.z;

export function createActorLayer(world: Group, navigator: Navigator, art: ArtStore, clickShapes: ClickShapes) {
  const group = new Group();
  group.name = 'frame-entities';
  world.add(group);
  const actors = new Map<string, Actor>();
  let frame: ArenaSceneFrame | null = null;

  /** A minion turns toward the Bot it is engaged with, on screen; with no opponent it keeps the 2D Arena's default, facing left. Specters are never mirrored. */
  const facingLeft = (id: string, poses: ReadonlyMap<string, Pose>): boolean => {
    const own = poses.get(id);
    const task = frame?.tasks.find((entry) => entry.taskId === id);
    const opponent = task?.engagedBy.map((bindingId) => poses.get(bindingId)).find((pose) => pose !== undefined);
    return own === undefined || opponent === undefined ? true : screenRightOf(own, opponent) < 0;
  };

  const place = (nowMs: number): boolean => {
    const poses = navigator.poses(nowMs);
    for (const [id, actor] of actors) {
      if (poses.has(id)) continue;
      group.remove(actor.root);
      actor.dispose();
      actors.delete(id);
    }
    const selected = entityOfSelection(frame?.selection ?? null);
    for (const [id, pose] of poses) {
      let actor = actors.get(id);
      const spec = frame === null ? undefined : specOf(frame, id);
      if (actor !== undefined && spec !== undefined && !sameLook(actor.spec, spec)) {
        group.remove(actor.root);
        actor.dispose();
        actors.delete(id);
        actor = undefined;
      }
      if (actor === undefined) {
        if (spec === undefined) continue;
        actor = createActor(spec, clickShapes[spec.kind]);
        actors.set(id, actor);
        group.add(actor.root);
      }
      const key = actor.spec.artKey;
      const state = key === null ? null : art.state(key);
      if (state?.status === 'ready' && actor.placeholder()) actor.setArt(state.texture);
      actor.root.position.set(pose.x, pose.y, pose.z);
      actor.setSelected(id === selected);
      const specter = frame?.specters.find((entry) => entry.bindingId === id);
      const task = frame?.tasks.find((entry) => entry.taskId === id);
      actor.setCondition({ unknown: specter?.condition === 'unknown', defeated: task?.defeated === true });
      if (actor.spec.minion !== null) actor.setFlipped(facingLeft(id, poses));
      actor.pose((specter ?? task)?.motion ?? 'idle', nowMs, frame?.animate ?? false);
    }
    return navigator.moving(nowMs);
  };

  return {
    actors,
    navigator,
    group,
    /** Seats the frame's entities and draws them. Returns true while any actor is still walking. */
    sync(next: ArenaSceneFrame | null, nowMs = 0): boolean {
      frame = next;
      if (next === null) navigator.reset();
      else navigator.update(next, nowMs, next.animate);
      return place(nowMs);
    },
    /** Moves walking actors and advances idle motion to `nowMs`. Returns true while any is still walking. */
    tick: place,
    /** True while the frame asks for motion and there is an actor to move. */
    animating: (): boolean => frame?.animate === true && actors.size > 0,
    anchors(): ActorAnchor[] {
      return [...actors.values()].map((actor) => {
        const { root, spec } = actor;
        const ground = { x: root.position.x, y: root.position.y, z: root.position.z };
        const head = actor.anchors.head.position;
        return {
          id: spec.id,
          kind: spec.kind,
          label: spec.label ?? (actor.placeholder() ? 'task' : null),
          ground,
          head: { x: ground.x + head.x, y: ground.y + head.y, z: ground.z + head.z },
          selected: actor.ring.visible,
          placeholder: actor.placeholder(),
          cue: frame?.cues.some((cue) => cue.bindingId === spec.id) ?? false,
        };
      });
    },
    dispose(): void {
      for (const actor of actors.values()) actor.dispose();
      actors.clear();
      art.dispose();
    },
  };
}
