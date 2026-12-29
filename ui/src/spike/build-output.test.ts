// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HOST_EXTERNALS } from '../../host-modules.ts';

const CONFIG = fileURLToPath(new URL('../../vite.config.ts', import.meta.url));
const PRODUCTION_CAP_CHARS = 380_000;

let outDir = '';
let bundle = '';

beforeAll(async () => {
  outDir = mkdtempSync(join(tmpdir(), 'specter-spike-build-'));
  const cwd = process.cwd();
  const nodeEnv = process.env.NODE_ENV;
  process.chdir(fileURLToPath(new URL('../../..', import.meta.url)));
  process.env.NODE_ENV = 'production';
  try {
    await build({ configFile: CONFIG, mode: 'spike', logLevel: 'silent', build: { outDir, emptyOutDir: true } });
  } finally {
    process.chdir(cwd);
    process.env.NODE_ENV = nodeEnv;
  }
  bundle = readFileSync(join(outDir, 'index.mjs'), 'utf8');
  // The size is reported, not capped: the spike build exceeds the production cap by design.
  console.log(`spike build: ${bundle.length} characters, ${gzipSync(bundle).length} bytes gzipped (production cap ${PRODUCTION_CAP_CHARS})`);
}, 120_000);

afterAll(() => rmSync(outDir, { recursive: true, force: true }));

const importedSpecifiers = () =>
  [...bundle.matchAll(/(?:^|[\s;])import\s*(?:[^'"]*?\sfrom\s*)?["']([^"']+)["']/g)].map((match) => match[1]);

describe('spike build (--mode spike)', () => {
  it('writes a single index.mjs that carries the spike marker and three', () => {
    expect(readdirSync(outDir)).toEqual(['index.mjs']);
    expect(bundle).toContain('SPECTER-SPIKE-ONLY');
    expect(bundle).toContain('WebGLRenderer');
    expect(bundle).toContain('specter-arena:three-spike:v1');
  });

  it('is larger than the production cap by design', () => {
    expect(bundle.length).toBeGreaterThan(PRODUCTION_CAP_CHARS);
  });

  it('leaves React and the host modules external and imports no other bare specifier', () => {
    expect(bundle).not.toMatch(/__CLIENT_INTERNALS|__SECRET_INTERNALS|react\.transitional\.element|jsxDEV/);
    for (const specifier of importedSpecifiers()) expect(HOST_EXTERNALS).toContain(specifier);
  });

  it('does not bake the spike model or texture into the bundle', () => {
    expect(bundle).not.toContain('Z2xURg');
    expect(bundle).not.toContain('iVBORw0KGgo');
  });
});
