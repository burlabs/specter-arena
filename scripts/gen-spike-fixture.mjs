// TEST FIXTURE generator (FP-38): writes ui/spike/test-fixture.glb.json, a tiny glTF binary built from a box and a cone.
// Not an approved asset and not a character: plain colours, no texture, no external buffer, no animation.
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const FIXTURE_PATH = fileURLToPath(new URL('../ui/spike/test-fixture.glb.json', import.meta.url));
const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const FLOAT = 5126;
const ARRAY_BUFFER = 34962;
const CONE_SEGMENTS = 8;

/** @typedef {[number, number, number]} Vec3 */

/**
 * @param {Vec3} a
 * @param {Vec3} b
 * @param {Vec3} c
 * @returns {Vec3} unit normal of the triangle
 */
function normalOf(a, b, c) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const length = Math.hypot(n[0], n[1], n[2]);
  return [n[0] / length, n[1] / length, n[2] / length];
}

/**
 * @param {Vec3[][]} triangles
 * @returns {{ positions: number[], normals: number[] }} flat-shaded vertex data
 */
function flatShade(triangles) {
  /** @type {number[]} */
  const positions = [];
  /** @type {number[]} */
  const normals = [];
  for (const [a, b, c] of triangles) {
    const normal = normalOf(a, b, c);
    for (const vertex of [a, b, c]) {
      positions.push(...vertex);
      normals.push(...normal);
    }
  }
  return { positions, normals };
}

/** @returns {Vec3[][]} 12 triangles of a 1 x 1 x 1 box centred on the origin, wound counter-clockwise from outside */
function boxTriangles() {
  const h = 0.5;
  /** @type {Vec3[][]} */
  const quads = [
    [[h, -h, -h], [h, h, -h], [h, h, h], [h, -h, h]],
    [[-h, -h, h], [-h, h, h], [-h, h, -h], [-h, -h, -h]],
    [[-h, h, -h], [-h, h, h], [h, h, h], [h, h, -h]],
    [[-h, -h, h], [-h, -h, -h], [h, -h, -h], [h, -h, h]],
    [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]],
    [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]],
  ];
  return quads.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]]);
}

/** @returns {Vec3[][]} side and base triangles of a cone, radius 0.5, height 1, base at y = -0.5 */
function coneTriangles() {
  const apex = /** @type {Vec3} */ ([0, 0.5, 0]);
  const centre = /** @type {Vec3} */ ([0, -0.5, 0]);
  /** @type {Vec3[][]} */
  const triangles = [];
  for (let i = 0; i < CONE_SEGMENTS; i += 1) {
    const a0 = (i / CONE_SEGMENTS) * Math.PI * 2;
    const a1 = ((i + 1) / CONE_SEGMENTS) * Math.PI * 2;
    const p0 = /** @type {Vec3} */ ([Math.cos(a0) * 0.5, -0.5, Math.sin(a0) * 0.5]);
    const p1 = /** @type {Vec3} */ ([Math.cos(a1) * 0.5, -0.5, Math.sin(a1) * 0.5]);
    triangles.push([apex, p1, p0], [centre, p0, p1]);
  }
  return triangles;
}

/**
 * @param {number[]} values
 * @param {number} stride
 * @returns {{ min: number[], max: number[] }}
 */
function bounds(values, stride) {
  const min = Array(stride).fill(Infinity);
  const max = Array(stride).fill(-Infinity);
  values.forEach((value, index) => {
    const axis = index % stride;
    min[axis] = Math.min(min[axis], value);
    max[axis] = Math.max(max[axis], value);
  });
  return { min, max };
}

/** @param {Buffer} data @returns {Buffer} the data padded with `pad` to a 4-byte boundary */
const padTo4 = (data, pad = 0) => Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4, pad)]);

/** @returns {Buffer} a deterministic glTF binary (GLB) of a box and a cone: same bytes on every run */
export function buildFixtureGlb() {
  const meshes = [boxTriangles(), coneTriangles()].map(flatShade);
  /** @type {Buffer[]} */
  const parts = [];
  /** @type {object[]} */
  const bufferViews = [];
  /** @type {object[]} */
  const accessors = [];
  let offset = 0;
  const addAttribute = (/** @type {number[]} */ values, /** @type {boolean} */ withBounds) => {
    const bytes = Buffer.from(new Float32Array(values).buffer);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target: ARRAY_BUFFER });
    accessors.push({ bufferView: bufferViews.length - 1, componentType: FLOAT, count: values.length / 3, type: 'VEC3', ...(withBounds ? bounds(values, 3) : {}) });
    parts.push(bytes);
    offset += bytes.length;
    return accessors.length - 1;
  };
  const primitives = meshes.map(({ positions, normals }, material) => ({
    attributes: { POSITION: addAttribute(positions, true), NORMAL: addAttribute(normals, false) },
    material,
    mode: 4,
  }));
  const json = {
    asset: { version: '2.0', generator: 'scripts/gen-spike-fixture.mjs (TEST FIXTURE, generated from primitives, not an approved asset)' },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes: [
      { name: 'test-fixture-box', mesh: 0, translation: [0, 0.5, 0] },
      { name: 'test-fixture-cone', mesh: 1, translation: [1.4, 0.5, 0] },
    ],
    meshes: primitives.map((primitive) => ({ primitives: [primitive] })),
    materials: [
      { name: 'test-orange', pbrMetallicRoughness: { baseColorFactor: [0.95, 0.45, 0.1, 1], metallicFactor: 0, roughnessFactor: 0.8 } },
      { name: 'test-teal', pbrMetallicRoughness: { baseColorFactor: [0.1, 0.7, 0.65, 1], metallicFactor: 0, roughnessFactor: 0.8 } },
    ],
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }],
  };
  const jsonChunk = padTo4(Buffer.from(JSON.stringify(json)), 0x20);
  const binChunk = padTo4(Buffer.concat(parts));
  const header = Buffer.alloc(12);
  header.writeUInt32LE(GLB_MAGIC, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);
  const chunkHeader = (/** @type {number} */ length, /** @type {number} */ type) => {
    const buffer = Buffer.alloc(8);
    buffer.writeUInt32LE(length, 0);
    buffer.writeUInt32LE(type, 4);
    return buffer;
  };
  return Buffer.concat([header, chunkHeader(jsonChunk.length, CHUNK_JSON), jsonChunk, chunkHeader(binChunk.length, CHUNK_BIN), binChunk]);
}

/**
 * @param {string} [path]
 * @returns {number} bytes written
 */
export function writeFixture(path = FIXTURE_PATH) {
  const glb = buildFixtureGlb();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, glb);
  return glb.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`gen-spike-fixture: wrote ${writeFixture()} bytes to ${FIXTURE_PATH}`);
}
