import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FIXTURE_PATH, buildFixtureGlb, writeFixture } from '../gen-spike-fixture.mjs';

/** @param {Buffer} glb */
function parse(glb) {
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'));
  const binOffset = 20 + jsonLength;
  return { json, binLength: glb.readUInt32LE(binOffset), binType: glb.readUInt32LE(binOffset + 4), jsonLength };
}

test('the GLB header, chunk lengths and total length agree', () => {
  const glb = buildFixtureGlb();
  assert.equal(glb.readUInt32LE(0), 0x46546c67);
  assert.equal(glb.readUInt32LE(4), 2);
  assert.equal(glb.readUInt32LE(8), glb.length);
  const { json, binLength, binType, jsonLength } = parse(glb);
  assert.equal(glb.readUInt32LE(16), 0x4e4f534a);
  assert.equal(binType, 0x004e4942);
  assert.equal(jsonLength % 4, 0);
  assert.equal(binLength % 4, 0);
  assert.equal(json.buffers[0].byteLength <= binLength, true);
  assert.equal(glb.length, 12 + 8 + jsonLength + 8 + binLength);
});

test('the model is a box and a cone with plain colours, no texture, no external buffer, no animation', () => {
  const { json } = parse(buildFixtureGlb());
  assert.equal(json.meshes.length, 2);
  assert.deepEqual(json.nodes.map((/** @type {{ name: string }} */ node) => node.name), ['test-fixture-box', 'test-fixture-cone']);
  assert.equal(json.textures, undefined);
  assert.equal(json.images, undefined);
  assert.equal(json.animations, undefined);
  assert.equal(json.buffers[0].uri, undefined);
  assert.match(json.asset.generator, /not an approved asset/);
  assert.ok(json.accessors[0].min.every(Number.isFinite));
});

test('the model is a few kilobytes and deterministic', () => {
  const first = buildFixtureGlb();
  assert.ok(first.length < 8192, `${first.length} bytes`);
  assert.deepEqual(buildFixtureGlb(), first);
});

test('the committed fixture is exactly what the generator writes', () => {
  assert.deepEqual(readFileSync(FIXTURE_PATH), buildFixtureGlb());
});

test('writeFixture creates missing directories and reports the byte count', () => {
  const dir = mkdtempSync(join(tmpdir(), 'spike-fixture-'));
  try {
    const path = join(dir, 'a', 'b', 'fixture.glb.json');
    assert.equal(writeFixture(path), buildFixtureGlb().length);
    assert.deepEqual(readFileSync(path), buildFixtureGlb());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
