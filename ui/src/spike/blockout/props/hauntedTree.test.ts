import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AnimationClip, BoxGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, NumberKeyframeTrack, Texture, TextureLoader } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createTreeLayer, loadHauntedTree, parseGlb, sha256Hex, TREE_URL } from './hauntedTree.ts';
import type { TreeAsset } from './hauntedTree.ts';
import { TREE_BYTES, TREE_FILE, TREE_SHA256 } from './treeConfig.ts';
import type { TreePlacement } from './treeConfig.ts';

const treeBytes = () => {
  const file = readFileSync(resolve(process.cwd(), 'ui/spike', TREE_FILE));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};
const respond = (bytes: ArrayBuffer, status = 200) => async () => new Response(bytes, { status, headers: { 'content-type': 'application/json' } });
const emptyScene = { scene: new Group(), animations: [] as AnimationClip[] };

describe('loadHauntedTree', () => {
  it('fetches the .glb.json URL, pins its length and sha256, and hands the bytes to the parser', async () => {
    const bytes = treeBytes();
    const requested: string[] = [];
    const clip = new AnimationClip('ambient-creak', 5, []);
    const parse = vi.fn(async () => ({ scene: new Group(), animations: [new AnimationClip('other', 1, []), clip] }));
    const asset = await loadHauntedTree(undefined, {
      fetchFn: async (url) => {
        requested.push(url);
        return respond(bytes)();
      },
      parse,
    });
    expect(requested).toEqual([TREE_URL]);
    expect(TREE_URL.endsWith('/spike/props/haunted-tree-a-v03.glb.json')).toBe(true);
    expect(asset).toMatchObject({ clip, bytes: TREE_BYTES, sha256: TREE_SHA256 });
    expect(parse).toHaveBeenCalledWith(bytes);
  });

  it('uses the browser fetch and crypto by default, and finds no clip when the file has none', async () => {
    const bytes = treeBytes();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(respond(bytes));
    const asset = await loadHauntedTree(undefined, { parse: async () => emptyScene });
    expect(fetchSpy).toHaveBeenCalledWith(TREE_URL, { signal: undefined });
    expect(asset.clip).toBeNull();
    fetchSpy.mockRestore();
  });

  it('rejects an HTTP refusal, a network error and bytes that are not the pinned asset', async () => {
    await expect(loadHauntedTree(undefined, { fetchFn: respond(new ArrayBuffer(0), 403), parse: async () => emptyScene })).rejects.toThrow('tree model fetch failed: HTTP 403');
    await expect(loadHauntedTree(undefined, { fetchFn: async () => Promise.reject(new Error('offline')), parse: async () => emptyScene })).rejects.toThrow('offline');
    const parse = vi.fn(async () => emptyScene);
    await expect(loadHauntedTree(undefined, { fetchFn: respond(new Uint8Array([1, 2, 3]).buffer), parse })).rejects.toThrow('do not match the pinned asset (3 bytes');
    expect(parse).not.toHaveBeenCalled();
  });

  it('hashes with SHA-256', async () => {
    expect(await sha256Hex(new TextEncoder().encode('abc').buffer as ArrayBuffer)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('parseGlb', () => {
  it('swaps three\'s fetch-based ImageBitmapLoader for an <img> TextureLoader (the host frame\'s connect-src is self only)', async () => {
    let register: ((parser: { textureLoader: unknown; options: { manager: undefined } }) => { name: string }) | undefined;
    const parse = vi.spyOn(GLTFLoader.prototype, 'parse').mockImplementation(function (this: GLTFLoader, _data, _path, onLoad) {
      (onLoad as (gltf: unknown) => void)({ scene: new Group(), animations: [] });
    });
    const registerSpy = vi.spyOn(GLTFLoader.prototype, 'register').mockImplementation(function (this: GLTFLoader, callback) {
      register = callback as unknown as typeof register;
      return this;
    });
    await parseGlb(new ArrayBuffer(4));
    const parser = { textureLoader: null as unknown, options: { manager: undefined } };
    expect(register!(parser).name).toBe('specter-arena-img-textures');
    expect(parser.textureLoader).toBeInstanceOf(TextureLoader);
    parse.mockRestore();
    registerSpy.mockRestore();
  });

  it('rejects when the loader does', async () => {
    const parse = vi.spyOn(GLTFLoader.prototype, 'parse').mockImplementation(function (this: GLTFLoader, _data, _path, _onLoad, onError) {
      onError?.(new ErrorEvent('error', { message: 'bad glb' }) as unknown as ErrorEvent);
    });
    await expect(parseGlb(new ArrayBuffer(4))).rejects.toBeInstanceOf(ErrorEvent);
    parse.mockRestore();
  });
});

function fakeAsset(): TreeAsset & { texture: Texture } {
  const root = new Group();
  root.name = 'env-haunted-tree-a';
  const geometry = new BoxGeometry(1, 1, 1);
  geometry.morphAttributes.position = [new Float32BufferAttribute(Array.from(geometry.getAttribute('position').array, (value) => value * 1.1), 3)];
  const texture = new Texture();
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ map: texture }));
  mesh.name = 'foliage_1';
  mesh.updateMorphTargets();
  root.add(mesh);
  const clip = new AnimationClip('ambient-creak', 5, [new NumberKeyframeTrack('foliage_1.morphTargetInfluences[0]', [0, 2.5, 5], [0, 1, 0])]);
  return { scene: root, clip, bytes: 1, sha256: 'x', texture };
}

const PLACEMENTS: TreePlacement[] = [
  { id: 'a', x: 1, z: 2, yaw: 0, scale: 6 },
  { id: 'b', x: 8, z: 2, yaw: 1, scale: 6 },
];
const influence = (root: { getObjectByName: (name: string) => unknown }) => (root.getObjectByName('foliage_1') as Mesh).morphTargetInfluences![0]!;

describe('createTreeLayer', () => {
  it('places one clone per placement at its ground height and scale, sharing geometry and materials', () => {
    const world = new Group();
    const asset = fakeAsset();
    const layer = createTreeLayer(world, asset, PLACEMENTS, () => 0.5);
    expect(world.children).toHaveLength(2);
    const [first, second] = layer.instances;
    expect(first!.position.toArray()).toEqual([1, 0.5, 2]);
    expect(first!.scale.x).toBe(6);
    expect(second!.rotation.y).toBe(1);
    expect((first!.getObjectByName('foliage_1') as Mesh).geometry).toBe((asset.scene.getObjectByName('foliage_1') as Mesh).geometry);
  });

  it('starts each tree at a random phase and advances only while animating, capping a long gap', () => {
    const phases = [0.5, 0.1];
    const layer = createTreeLayer(new Group(), fakeAsset(), PLACEMENTS, () => 0, () => phases.shift() ?? 0.5);
    expect(layer.tick(0, true)).toBe(true);
    const [a, b] = layer.instances;
    expect(influence(a!)).toBeCloseTo(1, 5); // phase 0.5 of 5 s = the peak
    expect(influence(b!)).toBeCloseTo(0.2, 5);
    layer.tick(60_000, true); // a minute-long gap counts as one 0.1 s step
    expect(influence(a!)).toBeCloseTo(1 - 0.1 / 2.5, 5);
  });

  it('rests at frame 0 for reduced motion, stops updating, and re-randomises the phase on resume', () => {
    const layer = createTreeLayer(new Group(), fakeAsset(), PLACEMENTS, () => 0, () => 0.5);
    expect(layer.tick(0, false)).toBe(false);
    expect(influence(layer.instances[0]!)).toBe(0);
    expect(layer.tick(1000, false)).toBe(false);
    expect(influence(layer.instances[0]!)).toBe(0);
    expect(layer.tick(2000, true)).toBe(true);
    expect(influence(layer.instances[0]!)).toBeCloseTo(1, 5);
  });

  it('does not animate an asset that has no clip', () => {
    const asset = { ...fakeAsset(), clip: null };
    const layer = createTreeLayer(new Group(), asset, PLACEMENTS, () => 0);
    expect(layer.tick(0, true)).toBe(false);
  });

  it('removes the clones and disposes the shared geometry, material and texture once on dispose', () => {
    const world = new Group();
    const asset = fakeAsset();
    const mesh = asset.scene.getObjectByName('foliage_1') as Mesh;
    const geometryDispose = vi.spyOn(mesh.geometry, 'dispose');
    const materialDispose = vi.spyOn(mesh.material as MeshStandardMaterial, 'dispose');
    const textureDispose = vi.spyOn(asset.texture, 'dispose');
    const layer = createTreeLayer(world, asset, PLACEMENTS, () => 0);
    layer.dispose();
    layer.dispose();
    expect(world.children).toHaveLength(0);
    expect(geometryDispose).toHaveBeenCalledTimes(1);
    expect(materialDispose).toHaveBeenCalledTimes(1);
    expect(textureDispose).toHaveBeenCalledTimes(1);
    expect(layer.tick(5000, true)).toBe(false);
  });
});

