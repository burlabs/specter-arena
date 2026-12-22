// SPECTER-SPIKE-ONLY: T10 Haunted Tree A placement (FP-45 spike). Pure data and geometry; imports no three, so navigation can use it.
import { PILOT } from '../worldConfig.ts';
import type { WorldPoint } from '../worldConfig.ts';

/** Where the model is served from: `ui/spike/props/`, beside `ui/dist/`. The `.json` name is the host's allowed extension; the bytes are a binary glTF. */
export const TREE_FILE = 'props/haunted-tree-a-v03.glb.json';
/** sha256 of the bytes behind `TREE_FILE`: the 1K-bark WebP variant of `env-haunted-tree-a-v03` (3,689,824 bytes, under the 4 MiB scene-asset cap). */
export const TREE_SHA256 = '8255822deec42a5d614dbc49950bdaccdc453f7de3f9bb73d17c352b40b372bf';
export const TREE_BYTES = 3_689_824;
export const TREE_CLIP = 'ambient-creak';

/** The asset's own size, in glTF metres (manifest `bounds`): the tree is 1.0215 m tall and 0.97 m wide. */
export const TREE_HEIGHT_M = 1.0215;
export const TREE_WIDTH_M = 0.9673;
/** Trunk core cross-section, tree-local metres on X/Z (`footprint.json` `blockingCircle`). Never foliage. */
export const TREE_BLOCKER_M = { x: -0.068, z: -0.052, r: 0.255 } as const;

/**
 * World units per glTF metre. Heroes stand about 2.5 units tall (`docs/migration/actors.md`); at 6 the tree is 6.13 units, about 2.45
 * heroes, which reads as a tree rather than a bush at the gameplay camera. The trunk blocker becomes a 1.53 unit circle. A proposed
 * presentation choice: the "approved detailed tree reference" (roadmap T10) is not in the repository (MIGRATION_BASELINE C14).
 */
export const TREE_SCALE = 6;
/** Distance from the branch centre line to the tree's origin: the root spread (0.42 m, 2.5 units) then just meets the path edge. */
const TREE_OFFSET = 4;
/** How far along the branch (0 = lane, 1 = clearing) the tree stands: past the encounter crowd at the bridge, short of the clearing. */
const TREE_ALONG = 0.7;

export type TreePlacement = { id: string; x: number; z: number; yaw: number; scale: number };

/** The trunk blocker circle of a placement, in world units. */
export function treeBlocker(tree: TreePlacement): { x: number; z: number; r: number } {
  const cos = Math.cos(tree.yaw);
  const sin = Math.sin(tree.yaw);
  const { x, z, r } = TREE_BLOCKER_M;
  // three's rotation.y of `yaw` maps local (x, z) to (x cos + z sin, -x sin + z cos).
  return { x: tree.x + (x * cos + z * sin) * tree.scale, z: tree.z + (-x * sin + z * cos) * tree.scale, r: r * tree.scale };
}

/** The canopy's reach, for the overlay: half the model's width, scaled. Drawn only, never tested for movement. */
export const treeCanopyRadius = (tree: TreePlacement): number => (TREE_WIDTH_M / 2) * tree.scale;

function besideBranch(): WorldPoint {
  const [from, to] = PILOT.branch;
  const length = Math.hypot(to.x - from.x, to.z - from.z) || 1;
  const middle = { x: from.x + (to.x - from.x) * TREE_ALONG, z: from.z + (to.z - from.z) * TREE_ALONG };
  return { x: middle.x - ((to.z - from.z) / length) * TREE_OFFSET, z: middle.z + ((to.x - from.x) / length) * TREE_OFFSET };
}

/** The pilot slice's one tree, beside the jungle branch. Derived from `PILOT`, not typed. */
export const PILOT_TREES: readonly TreePlacement[] = [{ id: 'tree', ...besideBranch(), yaw: 0, scale: TREE_SCALE }];
