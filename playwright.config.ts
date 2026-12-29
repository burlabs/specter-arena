import { defineConfig, devices } from '@playwright/test';

// Serves the built FIXTURE harness (the same ui/preview-dist the preview workflow
// uploads) rather than a dev server, so the smoke test checks the deployed artifact.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 15_000,
  retries: 0,
  // On GitHub, `github` puts the name of each failed test on the run page, readable without the job log.
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  use: { baseURL: 'http://127.0.0.1:4173/' },
  // The 3D pages are drawn by the CPU here (no GPU), and two at once slow each other down past their limits: one at a time.
  projects: [
    { name: 'chromium', testIgnore: '**/threejs-*.spec.ts', use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium-3d', testMatch: '**/threejs-*.spec.ts', workers: 1, use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'npx vite preview --config ui/vite.preview.config.ts --host 127.0.0.1',
    url: 'http://127.0.0.1:4173/',
    timeout: 30_000,
    reuseExistingServer: false,
  },
});
