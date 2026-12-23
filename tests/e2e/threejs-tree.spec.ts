import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { worldToScreen } from '../../ui/src/spike/blockout/blockoutCamera.ts';
import type { CameraState, Viewport } from '../../ui/src/spike/blockout/blockoutCamera.ts';
import { PILOT_TREES, TREE_BYTES, TREE_HEIGHT_M, TREE_SHA256 } from '../../ui/src/spike/blockout/props/treeConfig.ts';

test.use({ locale: 'en-US', timezoneId: 'UTC' });
test.describe.configure({ timeout: 300_000 });

const SHOT_DIR = process.env.BLOCKOUT_SHOT_DIR ?? '';
const MODEL = '/spike/props/haunted-tree-a-v03.glb.json';
/** The Crew host frame's policy (kiro_crew/apps/app_frame.py `frame_csp`, Crew 0.16.1) without `sandbox` and `frame-ancestors`, which only a response header can carry. */
const HOST_FRAME_CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'none'; worker-src 'none'; frame-src 'none'; child-src 'none'; manifest-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

const panel = (page: Page) => page.getByRole('region', { name: 'Three.js blockout (developer only)' });
const stage = (page: Page) => page.getByTestId('blockout-stage');

async function openUnderHostCsp(page: Page, query: string) {
  await page.route('**/', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': HOST_FRAME_CSP } });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`./?spike=1&${query}`);
  await expect(panel(page)).toBeVisible();
  await expect(page.getByTestId('blockout-readout')).toContainText('WebGL2yes');
  await stage(page).scrollIntoViewIfNeeded();
}

async function shoot(locator: Locator, name: string): Promise<void> {
  const png = await locator.screenshot();
  if (SHOT_DIR === '') return;
  mkdirSync(SHOT_DIR, { recursive: true });
  writeFileSync(join(SHOT_DIR, name), png);
}

async function readState(page: Page): Promise<{ camera: CameraState; viewport: Viewport }> {
  const camera = /center (-?[\d.]+), (-?[\d.]+); zoom ([\d.]+)/.exec((await page.getByTestId('blockout-camera').textContent()) ?? '')!;
  const size = /(\d+) x (\d+)/.exec((await page.getByTestId('blockout-viewport').textContent()) ?? '')!;
  return { camera: { centerX: Number(camera[1]), centerZ: Number(camera[2]), zoom: Number(camera[3]) }, viewport: { width: Number(size[1]), height: Number(size[2]) } };
}

/** Wheel-zooms about the tree's base so it stays under the pointer. */
async function zoomOnTree(page: Page, notches: number): Promise<void> {
  const { camera, viewport } = await readState(page);
  const tree = PILOT_TREES[0]!;
  const at = worldToScreen(camera, viewport, { x: tree.x, z: tree.z, y: (TREE_HEIGHT_M * tree.scale) / 2 });
  const box = (await stage(page).boundingBox())!;
  await page.mouse.move(box.x + at.x, box.y + at.y);
  for (let notch = 0; notch < notches; notch += 1) await page.mouse.wheel(0, -100);
  await page.waitForTimeout(200);
}

const placed = (page: Page) => expect(page.getByTestId('blockout-tree')).toContainText('placed, 1 instance', { timeout: 30_000 });

test('T1 the GLB loads through the host static route rules under the host frame CSP, with the pinned bytes', async ({ page }) => {
  const modelResponses: { status: number; contentType: string }[] = [];
  const violations: string[] = [];
  page.on('response', (response) => {
    if (response.url().endsWith(MODEL)) modelResponses.push({ status: response.status(), contentType: response.headers()['content-type'] ?? '' });
  });
  page.on('console', (message) => {
    if (/Content Security Policy|Refused to/i.test(message.text())) violations.push(message.text());
  });
  await openUnderHostCsp(page, 'scenario=arena-perf-1&navbots=3&actorheroes=reeve,ember,lume');
  await placed(page);
  const readout = (await page.getByTestId('blockout-tree').textContent()) ?? '';
  expect(readout).toBe(`placed, 1 instance, ${TREE_BYTES} bytes, sha256 ${TREE_SHA256}`);
  expect(modelResponses[0]).toEqual({ status: 200, contentType: 'application/json' });
  expect(violations).toEqual([]);

  const bytes = await page.evaluate(async (url) => {
    const body = await (await fetch(url)).arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', body);
    return { length: body.byteLength, magic: Array.from(new Uint8Array(body, 0, 4)), sha256: Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('') };
  }, `.${MODEL}`);
  expect(bytes).toEqual({ length: TREE_BYTES, magic: [0x67, 0x6c, 0x54, 0x46], sha256: TREE_SHA256 });

  // The names the host refuses stay refused, so a `.glb` that worked here could not hide a 403 on Crew.
  const refused = await page.request.get(MODEL.replace('.glb.json', '.glb'));
  expect(refused.status()).toBe(403);
  const hash = createHash('sha256').update(await (await page.request.get(MODEL)).body()).digest('hex');
  expect(hash).toBe(TREE_SHA256);
  if (SHOT_DIR !== '') writeFileSync(join(SHOT_DIR, 'tree-load-evidence.json'), `${JSON.stringify({ readout, modelResponses, cspViolations: violations, pageFetch: bytes, glbName: refused.status() }, null, 2)}\n`);
});

test('T2 the tree stands at the gameplay camera on dark and light ground, with a close-up', async ({ page }) => {
  await openUnderHostCsp(page, 'scenario=arena-perf-1&navbots=3&actorheroes=reeve,ember,lume');
  await placed(page);
  await page.waitForTimeout(500);
  await shoot(stage(page), 'tree-gameplay-dark.png');
  await zoomOnTree(page, 4);
  await shoot(stage(page), 'tree-gameplay-zoom-dark.png');
  await zoomOnTree(page, 5);
  await shoot(stage(page), 'tree-closeup-dark.png');
});

test('T3 the tree on light ground', async ({ page }) => {
  await openUnderHostCsp(page, 'scenario=arena-perf-1&navbots=3&actorheroes=reeve,ember,lume&actorground=light');
  await placed(page);
  await page.waitForTimeout(500);
  await shoot(stage(page), 'tree-gameplay-light.png');
  await zoomOnTree(page, 4);
  await shoot(stage(page), 'tree-gameplay-zoom-light.png');
  await zoomOnTree(page, 5);
  await shoot(stage(page), 'tree-closeup-light.png');
});

test('T4 frame time with the tree present and absent', async ({ page }) => {
  const runs: { tree: boolean; line: string; renderer: string }[] = [];
  for (const tree of [false, true, false, true, false, true]) {
    await page.goto('about:blank');
    await openUnderHostCsp(page, `scenario=arena-perf-1&navbots=3&actorheroes=reeve,ember,lume&tree=${tree ? 1 : 0}`);
    if (tree) await placed(page);
    else await expect(page.getByTestId('blockout-tree')).toHaveText('none');
    await page.waitForTimeout(500);
    await panel(page).getByRole('button', { name: 'Measure frame time' }).click();
    await expect(page.getByTestId('blockout-frame')).toContainText('interval avg', { timeout: 60_000 });
    const line = ((await page.getByTestId('blockout-frame').textContent()) ?? '').replace('Measure frame time', '').trim();
    const renderer = ((await page.getByTestId('blockout-readout').locator('dd').nth(3).textContent()) ?? '').trim();
    runs.push({ tree, line, renderer });
    console.log(`FRAME_TIME tree=${tree} ${line}`);
  }
  if (SHOT_DIR !== '') writeFileSync(join(SHOT_DIR, 'tree-frame-time.json'), `${JSON.stringify(runs, null, 2)}\n`);
});
