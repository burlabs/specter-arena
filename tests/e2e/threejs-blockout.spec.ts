import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { ConsoleMessage, Locator, Page } from '@playwright/test';
import { viewportOutline, worldToScreen } from '../../ui/src/spike/blockout/blockoutCamera.ts';
import type { CameraState, Viewport } from '../../ui/src/spike/blockout/blockoutCamera.ts';
import { MARKERS, PILOT, WORLD_DEPTH, WORLD_WIDTH } from '../../ui/src/spike/blockout/worldConfig.ts';

test.use({ locale: 'en-US', timezoneId: 'UTC' });

const SHOT_DIR = process.env.BLOCKOUT_SHOT_DIR ?? '';
const BACKGROUND = [0x14, 0x10, 0x1f];

const panel = (page: Page) => page.getByRole('region', { name: 'Three.js blockout (developer only)' });
const stage = (page: Page) => page.getByTestId('blockout-stage');
const button = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true });

// These B2 specs check the procedural blockout (its deck, river and markers), so they open it with `tree=0`: the tree has its own spec, threejs-tree.spec.ts. Software GL in CI is too slow to draw it as well.
async function openBlockout(page: Page, size = { width: 1440, height: 900 }, query = '?spike=1&tree=0') {
  await page.setViewportSize(size);
  await page.goto(`./${query}`);
  await expect(panel(page)).toBeVisible();
  await expect(page.getByTestId('blockout-readout')).toContainText('WebGL2yes');
  await stage(page).scrollIntoViewIfNeeded();
}

async function readState(page: Page): Promise<{ camera: CameraState; viewport: Viewport }> {
  const camera = (await page.getByTestId('blockout-camera').textContent()) ?? '';
  const match = /center (-?[\d.]+), (-?[\d.]+); zoom ([\d.]+)/.exec(camera);
  const size = /(\d+) x (\d+)/.exec((await page.getByTestId('blockout-viewport').textContent()) ?? '');
  expect(match).not.toBeNull();
  expect(size).not.toBeNull();
  return {
    camera: { centerX: Number(match![1]), centerZ: Number(match![2]), zoom: Number(match![3]) },
    viewport: { width: Number(size![1]), height: Number(size![2]) },
  };
}

async function shoot(locator: Locator, name: string, testInfo: { attach: (name: string, options: { body: Buffer; contentType: string }) => Promise<void> }): Promise<Buffer> {
  const png = await locator.screenshot();
  const box = await locator.boundingBox();
  expect(box!.width).toBeLessThan(2000);
  expect(box!.height).toBeLessThan(2000);
  await testInfo.attach(name, { body: png, contentType: 'image/png' });
  if (SHOT_DIR !== '') {
    mkdirSync(SHOT_DIR, { recursive: true });
    writeFileSync(join(SHOT_DIR, name), png);
  }
  return png;
}

/** Decodes a screenshot in the page and reads RGB at each point. */
async function pixelsAt(page: Page, png: Buffer, points: { x: number; y: number }[]): Promise<number[][]> {
  return page.evaluate(
    async ({ base64, list }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      return list.map((point) => Array.from(context.getImageData(Math.round(point.x), Math.round(point.y), 1, 1).data.slice(0, 3)));
    },
    { base64: png.toString('base64'), list: points },
  );
}

const distance = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
const isBackground = (pixel: number[]) => distance(pixel, BACKGROUND) < 6;

const unexpectedErrors = (messages: ConsoleMessage[]) =>
  messages.filter((message) => message.type() === 'error' && !message.location().url.endsWith('/spike/test-fixture.glb')).map((message) => message.text());

test('B1 flag off: no blockout panel and no canvas', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'Specters of the Abyss' })).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByTestId('blockout-canvas')).toHaveCount(0);
});

for (const size of [
  { name: 'wide', width: 1440, height: 900 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'narrow', width: 390, height: 844 },
]) {
  test(`B2 fit and zoom render a lit scene at ${size.name} (${size.width}px)`, async ({ page, baseURL }, testInfo) => {
    const origin = new URL(baseURL ?? 'http://127.0.0.1:4173/').origin;
    const foreign: string[] = [];
    const messages: ConsoleMessage[] = [];
    const pageErrors: string[] = [];
    page.on('request', (request) => {
      if (!request.url().startsWith(origin) && !/^(?:data|blob):/.test(request.url())) foreign.push(request.url());
    });
    page.on('console', (message) => messages.push(message));
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await openBlockout(page, size);

    const fit = await shoot(stage(page), `blockout-${size.name}-fit.png`, testInfo);
    expect(fit.length).toBeGreaterThan(8_000);
    const fitState = await readState(page);
    expect(fitState.camera).toEqual({ centerX: 0, centerZ: 0, zoom: 1 });

    for (let index = 0; index < 4; index += 1) await button(page, 'Zoom in').click();
    const zoomed = await readState(page);
    expect(zoomed.camera.zoom).toBeCloseTo(1.25 ** 4, 2);
    await shoot(stage(page), `blockout-${size.name}-zoom.png`, testInfo);
    for (let index = 0; index < 10; index += 1) await button(page, 'Zoom in').click();
    expect((await readState(page)).camera.zoom).toBe(4);
    await button(page, 'Fit').click();
    expect((await readState(page)).camera).toEqual(fitState.camera);

    expect(foreign).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(unexpectedErrors(messages)).toEqual([]);
  });
}

test('B2 map corners, bridge alignment and stationary markers land on the pixels the projection predicts', async ({ page }, testInfo) => {
  await openBlockout(page);
  const { camera, viewport } = await readState(page);
  const png = await shoot(stage(page), 'blockout-wide-alignment.png', testInfo);
  const project = (x: number, z: number, y = 0) => worldToScreen(camera, viewport, { x, y, z });

  const inset = 1;
  const corners = [
    [-WORLD_WIDTH / 2 + inset, -WORLD_DEPTH / 2 + inset],
    [WORLD_WIDTH / 2 - inset, -WORLD_DEPTH / 2 + inset],
    [WORLD_WIDTH / 2 - inset, WORLD_DEPTH / 2 - inset],
    [-WORLD_WIDTH / 2 + inset, WORLD_DEPTH / 2 - inset],
  ] as const;
  const outside = [
    [-WORLD_WIDTH / 2 - 3, 0],
    [WORLD_WIDTH / 2 + 3, 0],
  ] as const;
  const sampled = await pixelsAt(page, png, [...corners, ...outside].map(([x, z]) => project(x, z)));
  sampled.slice(0, 4).forEach((pixel) => expect(isBackground(pixel), `inside corner ${pixel}`).toBe(false));
  sampled.slice(4).forEach((pixel) => expect(isBackground(pixel), `outside edge ${pixel}`).toBe(true));

  const bridge = project(PILOT.bridgeCenter.x, PILOT.bridgeCenter.z, 0.8);
  const river = project(PILOT.bridgeCenter.x + 8, PILOT.bridgeCenter.z - 0.9 * 8 * 0.6);
  const [deck, bank] = await pixelsAt(page, png, [bridge, river]);
  expect(deck![0]! + deck![1]! + deck![2]!).toBeGreaterThan(bank![0]! + bank![1]! + bank![2]!);

  const markerPixels = await pixelsAt(page, png, MARKERS.map((marker) => project(marker.x, marker.z, 1.2)));
  MARKERS.forEach((marker, index) => {
    const [red, green] = markerPixels[index]!;
    if (marker.kind.includes('ally')) expect(green!, marker.id).toBeGreaterThan(red!);
    else expect(red!, marker.id).toBeGreaterThan(green!);
  });

  const projected = (await page.getByTestId('blockout-markers').textContent()) ?? '';
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await page.getByTestId('blockout-markers').textContent()).toBe(projected);
});

test('B7 the blockout draws the Arena’s real entities from the published frame and the Arena is unchanged', async ({ page }, testInfo) => {
  await openBlockout(page, { width: 1440, height: 900 }, '?spike=1&scenario=arena&tree=0');
  const entities = page.getByTestId('blockout-entities');
  await expect(entities).toHaveText(/^[1-9]\d* Bots and \d+ tasks, live frame, generation 0$/);
  const png = await shoot(stage(page), 'blockout-arena-entities.png', testInfo);
  const warm = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    let count = 0;
    for (let index = 0; index < data.length; index += 4) if (data[index]! > 150 && data[index + 1]! > 110 && data[index + 2]! < 130 && data[index]! - data[index + 2]! > 60) count += 1;
    return count;
  }, png.toString('base64'));
  expect(warm, 'gold Bot markers are on screen').toBeGreaterThan(50);
  await expect(page.getByRole('heading', { level: 1, name: 'Specters of the Abyss' })).toBeVisible();
});

test('B2 the inspector opens and closes without moving the logical camera, and the scene refits the new container', async ({ page }, testInfo) => {
  await openBlockout(page);
  await button(page, 'Zoom in').click();
  await button(page, 'Zoom in').click();
  await button(page, 'Pan left').click();
  const before = await readState(page);
  await shoot(stage(page), 'blockout-wide-inspector-closed.png', testInfo);

  await button(page, 'Inspector').click();
  await expect(page.getByTestId('blockout-inspector')).toBeVisible();
  await expect.poll(async () => (await readState(page)).viewport.width).toBeLessThan(before.viewport.width);
  const open = await readState(page);
  expect(open.camera).toEqual(before.camera);
  await shoot(panel(page), 'blockout-wide-inspector-open.png', testInfo);

  await button(page, 'Inspector').click();
  await expect(page.getByTestId('blockout-inspector')).toHaveCount(0);
  await expect.poll(async () => (await readState(page)).viewport.width).toBe(before.viewport.width);
  expect((await readState(page)).camera).toEqual(before.camera);
});

test('B2 the minimap outline is the camera frustum footprint and tracks pan and zoom', async ({ page }, testInfo) => {
  await openBlockout(page);
  const outline = async () => {
    const points = (await page.getByTestId('blockout-minimap-viewport').getAttribute('points')) ?? '';
    const { camera, viewport } = await readState(page);
    const expected = viewportOutline(camera, viewport);
    const actual = points.split(' ').map((pair) => pair.split(',').map(Number));
    // The camera readout is rounded to two decimals, so the outline can differ from a recomputation by a few hundredths of a unit.
    actual.forEach((pair, index) => {
      expect(Math.abs(pair[0]! - expected[index]!.x)).toBeLessThan(0.25);
      expect(Math.abs(pair[1]! - expected[index]!.z)).toBeLessThan(0.25);
    });
    return points;
  };
  const fit = await outline();
  await button(page, 'Zoom in').click();
  await button(page, 'Zoom in').click();
  const zoomed = await outline();
  expect(zoomed).not.toBe(fit);
  await button(page, 'Pan right').click();
  await button(page, 'Pan up').click();
  const panned = await outline();
  expect(panned).not.toBe(zoomed);
  await shoot(page.getByTestId('blockout-minimap'), 'blockout-minimap-panned.png', testInfo);
  const svg = page.getByTestId('blockout-minimap');
  const box = (await svg.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.5);
  expect((await readState(page)).camera.centerX).toBeLessThan(0);
  await outline();
});

test('B2 dragging the canvas pans and the wheel zooms about the pointer', async ({ page }) => {
  await openBlockout(page);
  const canvas = page.getByTestId('blockout-canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -300);
  await expect.poll(async () => (await readState(page)).camera.zoom).toBeGreaterThan(1.05);
  const zoomed = (await readState(page)).camera;
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 30, { steps: 6 });
  await page.mouse.up();
  const dragged = (await readState(page)).camera;
  expect(dragged.zoom).toBe(zoomed.zoom);
  expect(dragged.centerX !== zoomed.centerX || dragged.centerZ !== zoomed.centerZ).toBe(true);
});

test('B2 frame time is measured and reported', async ({ page }, testInfo) => {
  test.setTimeout(60_000); // 120 frames take several seconds under CI software GL
  await openBlockout(page);
  await button(page, 'Measure frame time').click();
  await expect(page.getByTestId('blockout-frame')).toContainText('120 frames', { timeout: 45_000 });
  const text = (await page.getByTestId('blockout-frame').textContent()) ?? '';
  await testInfo.attach('frame-time.txt', { body: text, contentType: 'text/plain' });
  const renderer = (await page.getByTestId('blockout-readout').textContent()) ?? '';
  await testInfo.attach('readout.txt', { body: renderer, contentType: 'text/plain' });
});

test('B2 the List fallback of the 2D Arena stays reachable with the flag on', async ({ page }) => {
  await openBlockout(page);
  const toggle = page.getByRole('button', { name: /^(List|Hide list)$/ });
  await toggle.scrollIntoViewIfNeeded();
  await expect(toggle).toBeVisible();
  if ((await toggle.textContent()) === 'List') await toggle.click();
  await expect(page.getByRole('button', { name: 'Hide list' })).toBeVisible();
});

test('B3 without WebGL one line shows and the 2D Arena stays usable', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl/.test(type)) return null;
      return (original as (...args: unknown[]) => unknown).call(this, type, ...rest) as never;
    } as typeof original;
  });
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('./?spike=1');
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByRole('status')).toContainText('WebGL unavailable');
  await expect(page.getByRole('button', { name: /^(List|Hide list)$/ })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('B6 reduced motion still renders a lit scene and pan and zoom work', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openBlockout(page);
  const png = await shoot(stage(page), 'blockout-wide-reduced-motion.png', testInfo);
  expect(png.length).toBeGreaterThan(8_000);
  await button(page, 'Zoom in').click();
  expect((await readState(page)).camera.zoom).toBe(1.25);
});

test('B5 axe finds no violation in the blockout panel', async ({ page }) => {
  await openBlockout(page);
  const results = await new AxeBuilder({ page }).include('.specter-arena-blockout-root').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(results.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);
});
