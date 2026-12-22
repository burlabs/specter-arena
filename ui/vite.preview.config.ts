import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

const fromUi = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const SHEET_URL = /^\/(?:[^?]*\/)?ultimates\/((?:[a-z]+-(?:charge|launch|flight|impact|dissipate)\.webp)|manifest\.json)(?:\?.*)?$/;
const SPIKE_URL = /^\/(?:[^?]*\/)?spike\/(test-fixture\.[a-z0-9.]+|props\/[a-z0-9.-]+)(?:\?.*)?$/;
/** The host answers 404 for a UI file over this size (`_UI_MAX_BYTES`, Crew 0.15.0). */
const HOST_UI_MAX_BYTES = 8 * 1024 * 1024;
/** The Crew host's UI route answers 403 to any extension outside this list (kiro_crew/apps/routes_static.py `_ALLOWED_EXTENSIONS`, Crew 0.15.0). */
const HOST_UI_EXTENSIONS = ['.mjs', '.js', '.css', '.json', '.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.woff', '.woff2', '.ttf', '.map'];
const STRIP_URL = /^\/(?:[^?]*\/)?summoning\/(abyssal-summoning-strip\.png)(?:\?.*)?$/;

/** Serves the spike's test fixture from ui/spike/, answering 403 to any type the Crew host refuses. */
function serveSpikeFile(name: string, response: ServerResponse, next: () => void): void {
  const extension = extname(name).toLowerCase();
  if (!HOST_UI_EXTENSIONS.includes(extension)) {
    // Like the host, the extension is judged before the file is looked up, so a refused type cannot work here and fail on Crew.
    response.statusCode = 403;
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ error: `file type '${extension}' not allowed` }));
    return;
  }
  const file = fromUi(`./spike/${name}`);
  if (!existsSync(file)) return next();
  if (statSync(file).size > HOST_UI_MAX_BYTES) {
    response.statusCode = 404;
    response.end(JSON.stringify({ error: 'not found' }));
    return;
  }
  response.setHeader('Content-Type', 'application/json');
  response.setHeader('Cache-Control', 'no-cache');
  createReadStream(file).pipe(response);
}

/**
 * Serves the Ultimate sheets from ui/ultimates/ and the Abyssal Summoning strip from ui/summoning/ the way Crew serves the app's ui/
 * folder, in the dev server and in `vite preview` (which the e2e tests run). They are not copied into preview-dist: the per-PR
 * preview upload does not grow, and a deployed preview shows the missing-art state, which is a live check of that path.
 */
function ultimateSheets(): Plugin {
  const serve = (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const url = request.url ?? '';
    const spike = SPIKE_URL.exec(url)?.[1];
    if (spike !== undefined) return serveSpikeFile(spike, response, next);
    const strip = STRIP_URL.exec(url)?.[1];
    const sheet = SHEET_URL.exec(url)?.[1];
    const file = strip !== undefined ? fromUi(`./summoning/${strip}`) : sheet !== undefined ? fromUi(`./ultimates/${sheet}`) : undefined;
    if (file === undefined || !existsSync(file)) return next();
    // Like the Crew host's UI route: the browser may keep the file but revalidates it, and an unchanged file answers 304.
    const { size, mtimeMs } = statSync(file);
    const etag = `"${size.toString(16)}-${Math.round(mtimeMs).toString(16)}"`;
    response.setHeader('Content-Type', strip !== undefined ? 'image/png' : sheet?.endsWith('.json') ? 'application/json' : 'image/webp');
    response.setHeader('Cache-Control', 'no-cache');
    response.setHeader('ETag', etag);
    if (request.headers['if-none-match'] === etag) {
      response.statusCode = 304;
      response.end();
      return;
    }
    createReadStream(file).pipe(response);
  };
  return {
    name: 'specter-arena-ultimate-sheets',
    configureServer: (server) => void server.middlewares.use(serve),
    configurePreviewServer: (server) => void server.middlewares.use(serve),
  };
}

// The FIXTURE harness is a normal app build with React bundled in, kept apart from the
// ui/dist library bundle. A relative base lets the same output serve from /pr-<n>/.
// `--mode spike` (npm run build:preview:spike) defines __SPECTER_THREE_SPIKE__ so the harness can load the Three.js spike on ?spike=1 (FP-38).
// The default preview build, which the per-PR preview upload uses, does not contain three.
export default defineConfig(({ mode }) => ({
  root: fromUi('./preview'),
  define: { __SPECTER_THREE_SPIKE__: JSON.stringify(mode === 'spike') },
  base: './',
  plugins: [react(), ultimateSheets()],
  resolve: { alias: { '@kirocrew/app-sdk': fromUi('./fixtures/app-sdk.ts') } },
  build: {
    outDir: fromUi('./preview-dist'),
    emptyOutDir: true,
  },
  // The dev server serves only the Vite root by default; real-art.ts reads the PNGs in ../backend.
  server: { fs: { allow: [fromUi('..')] } },
  preview: { port: 4173, strictPort: true },
}));
