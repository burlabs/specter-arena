// SPECTER-SPIKE-ONLY: T10 Haunted Tree A loader and instances (FP-45 spike). The only blockout file that parses a model.
import { AnimationMixer, TextureLoader } from 'three';
import type { AnimationClip, Group, Material, Mesh, Object3D, Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { fetchModelBytes, SPIKE_BASE_URL } from '../../spikeAssets.ts';
import type { FetchFn } from '../../spikeAssets.ts';
import { TREE_BYTES, TREE_CLIP, TREE_FILE, TREE_SHA256 } from './treeConfig.ts';
import type { TreePlacement } from './treeConfig.ts';

export const TREE_URL = `${SPIKE_BASE_URL}${TREE_FILE}`;

export type TreeAsset = { scene: Object3D; clip: AnimationClip | null; bytes: number; sha256: string };
type Parsed = { scene: Object3D; animations: AnimationClip[] };

/**
 * Parses a binary glTF. Embedded textures go through `TextureLoader` (an `<img>` on a blob URL, covered by the host frame's
 * `img-src blob:`) instead of three's default `ImageBitmapLoader`, which `fetch`es the blob URL under `connect-src 'self'`.
 * Precaution: a Chromium run under the same policy loads with either loader (checked), but the installed Crew's frame was not run.
 */
export function parseGlb(bytes: ArrayBuffer): Promise<Parsed> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.register((parser) => {
      parser.textureLoader = new TextureLoader(parser.options.manager);
      return { name: 'specter-arena-img-textures' };
    });
    loader.parse(bytes, '', resolve, reject);
  });
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export type TreeLoadDeps = { fetchFn?: FetchFn; parse?: (bytes: ArrayBuffer) => Promise<Parsed>; digest?: (bytes: ArrayBuffer) => Promise<string>; url?: string };

/** Fetches the model through the host's UI route, checks its length and sha256 against the pinned values, then parses it. Rejects with a readable reason. */
export async function loadHauntedTree(signal?: AbortSignal, deps: TreeLoadDeps = {}): Promise<TreeAsset> {
  const { fetchFn = (input, init) => fetch(input, init), parse = parseGlb, digest = sha256Hex, url = TREE_URL } = deps;
  const fetched = await fetchModelBytes(fetchFn, url, signal);
  if (!fetched.ok) throw new Error(`tree model fetch failed: ${fetched.error}`);
  const sha256 = await digest(fetched.bytes);
  if (fetched.bytes.byteLength !== TREE_BYTES || sha256 !== TREE_SHA256) throw new Error(`tree model bytes do not match the pinned asset (${fetched.bytes.byteLength} bytes, sha256 ${sha256})`);
  const gltf = await parse(fetched.bytes);
  return { scene: gltf.scene, clip: gltf.animations.find((clip) => clip.name === TREE_CLIP) ?? null, bytes: fetched.bytes.byteLength, sha256 };
}

const MAX_STEP_S = 0.1;

type Instance = { id: string; root: Object3D; mixer: AnimationMixer; phase: () => void };

/**
 * One clone per placement, all sharing the asset's geometry, materials and textures. Each clone has its own mixer and a random phase.
 * `tick(nowMs, animate)` returns true while the clips run. With `animate` false the trees rest at frame 0 and no mixer is updated.
 */
export function createTreeLayer(world: Group, asset: TreeAsset, placements: readonly TreePlacement[], groundHeight: (x: number, z: number) => number, random: () => number = Math.random) {
  const instances: Instance[] = placements.map((placement) => {
    const root = asset.scene.clone(true);
    root.name = placement.id;
    root.position.set(placement.x, groundHeight(placement.x, placement.z), placement.z);
    root.rotation.y = placement.yaw;
    root.scale.setScalar(placement.scale);
    world.add(root);
    const mixer = new AnimationMixer(root);
    const action = asset.clip === null ? null : mixer.clipAction(asset.clip);
    action?.play();
    const phase = () => {
      if (action !== null && asset.clip !== null) action.time = random() * asset.clip.duration;
    };
    phase();
    return { id: placement.id, root, mixer, phase };
  });
  let last: number | null = null;
  let resting = false;
  let disposed = false;

  return {
    instances: instances.map((instance) => instance.root),
    tick(nowMs: number, animate: boolean): boolean {
      if (disposed || asset.clip === null) return false;
      if (!animate) {
        if (!resting) for (const instance of instances) instance.mixer.setTime(0);
        resting = true;
        last = null;
        return false;
      }
      if (resting) for (const instance of instances) instance.phase();
      resting = false;
      const step = last === null ? 0 : Math.min(MAX_STEP_S, Math.max(0, (nowMs - last) / 1000));
      last = nowMs;
      for (const instance of instances) instance.mixer.update(step);
      return instances.length > 0;
    },
    /** Removes every instance, then frees the shared geometry, materials and textures once. */
    dispose(): void {
      if (disposed) return;
      disposed = true;
      const materials = new Set<Material>();
      const geometries = new Set<{ dispose: () => void }>();
      for (const instance of instances) {
        instance.mixer.stopAllAction();
        instance.mixer.uncacheRoot(instance.root);
        world.remove(instance.root);
      }
      asset.scene.traverse((node) => {
        const mesh = node as Mesh;
        if (mesh.geometry !== undefined) geometries.add(mesh.geometry);
        for (const material of Array.isArray(mesh.material) ? mesh.material : mesh.material === undefined ? [] : [mesh.material]) materials.add(material);
      });
      const textures = new Set<Texture>();
      for (const material of materials) {
        for (const value of Object.values(material)) if ((value as Texture | null)?.isTexture === true) textures.add(value as Texture);
        material.dispose();
      }
      for (const texture of textures) texture.dispose();
      for (const geometry of geometries) geometry.dispose();
    },
  };
}

export type TreeLayer = ReturnType<typeof createTreeLayer>;
