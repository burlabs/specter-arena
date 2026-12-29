import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { HOST_EXTERNALS } from './host-modules.ts';

// npm scripts run from the repo root; every path is resolved from this file so the
// build lands in ui/dist whatever the working directory.
const fromUi = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// `vite build --mode spike` (npm run build:spike) swaps the entry for the Three.js compatibility spike (FP-38). The default build never
// reaches ui/src/spike/, so three is not in ui/dist/index.mjs; the spike build is for a scratch clone, never for a release.
export default defineConfig(({ mode }) => ({
  root: fromUi('.'),
  plugins: [react()],
  build: {
    lib: {
      entry: fromUi(mode === 'spike' ? './src/spike/entry.tsx' : './src/mount.tsx'),
      formats: ['es'],
      fileName: () => 'index.mjs',
    },
    outDir: fromUi('./dist'),
    emptyOutDir: true,
    rollupOptions: {
      external: [...HOST_EXTERNALS],
      // Vite already shortens names in an ES library build but keeps indentation, notes and file-name comments. This drops only those.
      output: { minify: { codegen: true }, comments: false },
    },
  },
  test: {
    root: fromUi('.'),
    environment: 'jsdom',
    css: { include: [/(observatory|specters|work|arena|data)\.css/] },
    alias: { '@kirocrew/app-sdk': fromUi('./fixtures/app-sdk.ts') },
    include: ['src/**/*.test.{ts,tsx}', 'fixtures/**/*.test.ts'],
    setupFiles: [fromUi('./fixtures/vitest.setup.ts')],
    coverage: {
      provider: 'v8',
      reportsDirectory: fromUi('../coverage/ui'),
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}'],
      thresholds: { lines: 90, branches: 90 },
    },
  },
}));
