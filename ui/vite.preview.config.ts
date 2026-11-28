import { createReadStream, existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

const fromUi = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const SHEET_URL = /^\/(?:[^?]*\/)?ultimates\/((?:[a-z]+-(?:charge|launch|flight|impact|dissipate)\.webp)|manifest\.json)(?:\?.*)?$/;

/**
 * Serves the Ultimate sheets from ui/ultimates/ the way Crew serves the app's ui/ folder, in the dev server and in `vite preview`
 * (which the e2e tests run). The sheets are not copied into preview-dist: the per-PR preview upload does not grow, and a deployed
 * preview shows the missing-art state, which is a live check of that path.
 */
function ultimateSheets(): Plugin {
  const serve = (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const name = SHEET_URL.exec(request.url ?? '')?.[1];
    const file = name === undefined ? undefined : fromUi(`./ultimates/${name}`);
    if (file === undefined || !existsSync(file)) return next();
    response.setHeader('Content-Type', name?.endsWith('.json') ? 'application/json' : 'image/webp');
    response.setHeader('Cache-Control', 'no-cache');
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
export default defineConfig({
  root: fromUi('./preview'),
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
});
