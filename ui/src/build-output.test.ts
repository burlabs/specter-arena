// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import { HOST_EXTERNALS } from '../host-modules.ts';

// The cap is 480,000, set once for FP-65, FP-66 and FP-67 together from 471,306 characters measured at the FP-67 tip of the stack (FP-65 alone measured 442,755; main measured 424,128) with about 1.8% headroom; it replaces 470,627, which FP-65 had set from 432,000 plus its own 18,627 characters plus 20,000 for FP-66 and FP-67. The previous cap was 432,000, set from 424,044 characters after FP-64 PR 4 (Vi's Quill Dart, Slipstream and ground shadow; main measured 418,522) with about 2% headroom. The previous cap was 420,000, set from 412,009 characters after FP-41 PR 1 (the hero-first Roster profile, the shared practice stage and controls, the Arena memory) with about 2% headroom. The previous cap was 412,000, set from 399,479 characters after FP-37 F2 (the map fills its column, the overview overlays a free corner) with about 3% headroom. The previous cap was 399,000, set from 387,417 characters after FP-37 PR 1 (the Arena-first shell: status chip, toolbar, footer, tray). The previous cap was 380,000, set from 368,394 characters after the FP-31 Ultimate engine.
const BUNDLE_BUDGET_CHARS = 480_000;

const CONFIG = fileURLToPath(new URL('../vite.config.ts', import.meta.url));
const DIST = fileURLToPath(new URL('../dist', import.meta.url));

let bundle = '';

beforeAll(async () => {
  // Built from the repo root, the way `npm run build` runs, to prove the output does
  // not depend on the working directory.
  // Vitest sets NODE_ENV=test, which would switch the JSX transform to the dev runtime
  // the host does not provide; `npm run build` runs with production semantics.
  const cwd = process.cwd();
  const nodeEnv = process.env.NODE_ENV;
  process.chdir(fileURLToPath(new URL('../..', import.meta.url)));
  process.env.NODE_ENV = 'production';
  try {
    await build({ configFile: CONFIG, mode: 'production', logLevel: 'silent' });
  } finally {
    process.chdir(cwd);
    process.env.NODE_ENV = nodeEnv;
  }
  bundle = readFileSync(`${DIST}/index.mjs`, 'utf8');
}, 60_000);

const importedSpecifiers = () =>
  [...bundle.matchAll(/(?:^|[\s;])import\s*(?:[^'"]*?[\s}]from\s*)?["']([^"']+)["']/g)].map((match) => match[1]);

describe('library build', () => {
  it('writes exactly ui/dist/index.mjs', () => {
    expect(readdirSync(DIST)).toEqual(['index.mjs']);
  });

  it('default-exports the app component and exports nothing named mount', () => {
    expect(bundle).toMatch(/export\s*\{[^}]*\bas\s+default\b[^}]*\}|export\s+default\b/);
    expect(bundle).not.toMatch(/export\s*\{[^}]*\bmount\b[^}]*\}/);
    expect(bundle).not.toMatch(/\bfunction\s+mount\b|\bmount\s*=/);
  });

  it('imports host modules as bare specifiers and nothing else', () => {
    const imports = importedSpecifiers();
    expect(imports).toContain('@kirocrew/app-sdk');
    expect(imports).toContain('react/jsx-runtime');
    expect(imports).not.toContain('react-dom/client');
    for (const specifier of imports) expect(HOST_EXTERNALS).toContain(specifier);
  });

  it('does not inline React or embed local paths', () => {
    expect(bundle).not.toMatch(/__CLIENT_INTERNALS|__SECRET_INTERNALS|react\.transitional\.element|jsxDEV/);
    expect(bundle).not.toContain(fileURLToPath(new URL('..', import.meta.url)));
    expect(bundle.length).toBeLessThan(BUNDLE_BUDGET_CHARS);
  });

  it('ships no build notes or file-name comments', () => {
    expect(bundle).not.toContain('// ui/src/');
    expect(bundle).not.toContain('@__PURE__');
  });

  it('inlines no raster art', () => {
    // The bundle holds the bare data-URL prefix (the asset caches build a URL at run time); a payload or a PNG header would be art.
    expect(bundle).not.toMatch(/data:image\/[a-z.+-]+;base64,[A-Za-z0-9+/=]{64}/);
    expect(bundle).not.toContain('iVBORw0KGgo');
    expect(bundle).not.toMatch(/["'`][\w./-]+\.(?:png|jpe?g|gif|webp)["'`]/);
  });

  it('ships its scoped stylesheet as a string and no CSS import', () => {
    expect(bundle).toContain('data-specter-arena');
    expect(bundle).toContain('data-specter-arena-work');
    expect(bundle).toContain('data-specter-arena-scene');
    expect(bundle).toContain('data-specter-arena-data');
    expect(bundle).toContain('.specter-arena-root');
    expect(bundle).not.toContain('@import');
  });

  it('carries no fixture or diagnostic marker', () => {
    expect(bundle).not.toContain('SPECTER-FIXTURE-ONLY');
    expect(bundle).not.toContain('SPECTER-DIAGNOSTIC-ONLY');
    expect(bundle).not.toContain('SPECTER-SPIKE-ONLY');
    expect(bundle).not.toContain('work-bodies');
    expect(bundle).not.toContain('data-bodies');
    expect(bundle).not.toContain('arena-scenarios');
    expect(bundle).not.toContain('__specterFixtureCalls');
  });

  it('carries no Three.js: the spike is behind the build mode and the default build never reaches it', () => {
    expect(bundle).not.toContain('WebGLRenderer');
    expect(bundle).not.toContain('GLTFLoader');
    expect(bundle).not.toContain('OrthographicCamera');
    expect(bundle).not.toMatch(/\bthree\b.{0,20}\bREVISION\b|specter-arena:three-spike/);
    expect(importedSpecifiers().filter((specifier) => /three/i.test(specifier))).toEqual([]);
  });
});
