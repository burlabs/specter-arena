import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';
import { ULTIMATE_HEROES, ULTIMATE_PHASES, ULTIMATE_SHEETS } from '../check-provenance.mjs';
import { BEGIN_MARKER, END_MARKER, rowsOf, run as runProvenance, withRows } from '../gen-ultimate-provenance.mjs';

const DIR = 'ui/ultimates';
const FRAMES = { charge: 8, launch: 6, flight: 12, impact: 10, dissipate: 8 };
const ANCHORS = { charge: [0.5, 0.5], launch: [0.79, 0.5], flight: [0.79, 0.5], impact: [0.5, 0.63], dissipate: [0.5, 0.63] };
const NAMES = {
  vell: 'Veil Lance',
  stitch: 'Rewire Bolt',
  reeve: 'Soul Crescent',
  rattle: 'Gravebone Bolt',
  ember: 'Cinder Comet',
  shard: 'Prism Spear',
  poly: 'Mind Pulse',
  tide: 'Undertow Orb',
  lume: 'Beacon Comet',
  moss: 'Spore Swarm',
  bur: 'Avalanche Shard',
};

/** @param {string} path */
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

/**
 * Canvas size and alpha flag of a WebP file written by libwebp with an alpha channel (a VP8X chunk first).
 * @param {Buffer} bytes
 */
function webpHeader(bytes) {
  assert.equal(bytes.toString('latin1', 0, 4), 'RIFF');
  assert.equal(bytes.toString('latin1', 8, 12), 'WEBP');
  assert.equal(bytes.toString('latin1', 12, 16), 'VP8X');
  return { alpha: (bytes[20] & 0x10) !== 0, width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
}

const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, 'utf8'));

describe('ui/ultimates', () => {
  it('holds exactly the 55 named WebP sheets and the manifest, and no PNG original', () => {
    const files = readdirSync(DIR).sort();
    assert.deepEqual(files, ['manifest.json', ...ULTIMATE_SHEETS.map((path) => path.slice(DIR.length + 1))].sort());
    assert.equal(ULTIMATE_SHEETS.length, ULTIMATE_HEROES.length * ULTIMATE_PHASES.length);
    assert.equal(files.filter((name) => name.endsWith('.png')).length, 0);
  });

  it('records the fixed encoder settings and the kit source', () => {
    assert.equal(manifest.schemaVersion, 1);
    assert.deepEqual(manifest.frameSize, [512, 384]);
    assert.equal(manifest.encoding.format, 'webp');
    assert.equal(manifest.encoding.quality, 90);
    assert.equal(manifest.encoding.alphaQuality, 100);
    assert.equal(manifest.source.sha256, 'ef4a98db01c2bd7622416c09c52d3b2b31adffac6003d1315368bfae00c85141');
  });

  it('keeps names, frame counts, anchors and loop flags of the kit for all 11 heroes', () => {
    assert.deepEqual(Object.keys(manifest.heroes), [...ULTIMATE_HEROES]);
    for (const hero of ULTIMATE_HEROES) {
      assert.equal(manifest.heroes[hero].spellName, NAMES[/** @type {keyof typeof NAMES} */ (hero)]);
      assert.deepEqual(Object.keys(manifest.heroes[hero].phases), [...ULTIMATE_PHASES]);
      for (const phase of ULTIMATE_PHASES) {
        const entry = manifest.heroes[hero].phases[phase];
        assert.equal(entry.file, `${hero}-${phase}.webp`);
        assert.equal(entry.frames, FRAMES[/** @type {keyof typeof FRAMES} */ (phase)]);
        assert.deepEqual(entry.anchor, ANCHORS[/** @type {keyof typeof ANCHORS} */ (phase)]);
        assert.equal(entry.loop, phase === 'flight');
      }
    }
  });

  it('matches every file to its recorded sha256 and byte count, with the pixel size frames x 512 by 384', () => {
    let total = 0;
    for (const hero of ULTIMATE_HEROES) {
      for (const phase of ULTIMATE_PHASES) {
        const entry = manifest.heroes[hero].phases[phase];
        const path = `${DIR}/${entry.file}`;
        const bytes = readFileSync(path);
        assert.equal(sha256(path), entry.sha256, path);
        assert.equal(bytes.length, entry.bytes, path);
        assert.match(entry.sourceSha256, /^[0-9a-f]{64}$/);
        assert.notEqual(entry.sourceSha256, entry.sha256);
        const header = webpHeader(bytes);
        assert.deepEqual([header.width, header.height], [entry.frames * 512, 384], path);
        assert.deepEqual([entry.width, entry.height], [entry.frames * 512, 384], path);
        assert.equal(header.alpha, true, path);
        assert.ok(bytes.length < 8 * 1024 * 1024, `${path} is under the host's 8 MiB file limit`);
        total += bytes.length;
      }
    }
    assert.equal(total, 12_505_854);
  });

  it('has a provenance row per sheet that matches the manifest and names both sha256 values', () => {
    assert.equal(runProvenance({ argv: ['--check'], log: () => {} }), 0);
    const doc = readFileSync('docs/provenance.md', 'utf8');
    for (const row of rowsOf(manifest)) assert.ok(doc.includes(row), row.slice(0, 80));
    assert.match(doc, /Created by Eric Jeffers using ChatGPT \(OpenAI\) image generation and code-based processing\./);
    assert.doesNotMatch(doc, /CONFIRM WITH ERIC/);
  });
});

describe('gen-ultimate-provenance', () => {
  it('replaces only the generated block and refuses a document without it', () => {
    const doc = `before\n${BEGIN_MARKER}\nold\n${END_MARKER}\nafter\n`;
    assert.equal(withRows(doc, ['row 1', 'row 2']), `before\n${BEGIN_MARKER}\nrow 1\nrow 2\n${END_MARKER}\nafter\n`);
    assert.throws(() => withRows('no block', []), /has no/);
  });

  it('prints the rows without writing when given no flag', () => {
    /** @type {string[]} */
    const lines = [];
    assert.equal(runProvenance({ argv: [], log: (line) => lines.push(line) }), 0);
    assert.equal(lines.length, 55);
    assert.match(lines[0] ?? '', /^\| `ui\/ultimates\/vell-charge\.webp` \| `vell-charge\.png` \(4096 x 384 RGBA PNG, \d+ bytes, sha256 `[0-9a-f]{64}`\), re-encoded as WebP quality 90 \| 4096 x 384 RGBA \| \d+ \| `[0-9a-f]{64}` \|/);
  });

  it('writes the rows with --write, and --check reports a document that differs', () => {
    const doc = `intro\n${BEGIN_MARKER}\nstale\n${END_MARKER}\noutro\n`;
    const manifestText = readFileSync(`${DIR}/manifest.json`, 'utf8');
    /** @type {Record<string, string>} */
    const files = { 'ui/ultimates/manifest.json': manifestText, 'docs/provenance.md': doc };
    /** @type {string[]} */
    const lines = [];
    const options = { log: (/** @type {string} */ line) => lines.push(line), read: (/** @type {string} */ path) => files[path] ?? '', write: (/** @type {string} */ path, /** @type {string} */ text) => void (files[path] = text) };
    assert.equal(runProvenance({ ...options, argv: ['--check'] }), 1);
    assert.match(lines.at(-1) ?? '', /differs from ui\/ultimates\/manifest\.json; run with --write/);
    assert.equal(runProvenance({ ...options, argv: ['--write'] }), 0);
    assert.match(lines.at(-1) ?? '', /wrote 55 rows to docs\/provenance\.md/);
    assert.equal((files['docs/provenance.md'] ?? '').split('\n').filter((line) => line.startsWith('| `ui/ultimates/')).length, 55);
    assert.ok((files['docs/provenance.md'] ?? '').startsWith('intro\n'));
    assert.ok((files['docs/provenance.md'] ?? '').endsWith('outro\n'));
    assert.equal(runProvenance({ ...options, argv: ['--check'] }), 0);
  });
});
