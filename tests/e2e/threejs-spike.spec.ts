import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { ConsoleMessage, Page } from '@playwright/test';

test.use({ locale: 'en-US', timezoneId: 'UTC' });

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const readout = (page: Page) => page.getByTestId('spike-readout');
const readoutText = async (page: Page) => (await readout(page).textContent()) ?? '';

/** The `.glb` probe is meant to answer 403, and Chromium logs every failed subresource as a console error. */
const unexpectedErrors = (messages: ConsoleMessage[]) =>
  messages.filter((message) => message.type() === 'error' && !message.location().url.endsWith('/spike/test-fixture.glb')).map((message) => message.text());

/** The first keyboard-select button: a Bot of the Arena's published frame. Its id is the text after "Select ". */
async function firstEntity(page: Page) {
  const button = page.getByRole('button', { name: /^Select / }).first();
  await expect(button).toBeVisible();
  return { button, id: ((await button.textContent()) ?? '').replace(/^Select /, '').trim() };
}

async function openSpike(page: Page, query = '?spike=1&scenario=arena') {
  await page.goto(`./${query}`);
  await expect(page.getByRole('region', { name: 'Three.js spike (developer only)' })).toBeVisible();
}

test('B1 flag off: no spike canvas, no spike panel, no console error', async ({ page }) => {
  const messages: ConsoleMessage[] = [];
  page.on('console', (message) => messages.push(message));
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'Specters of the Abyss' })).toBeVisible();
  await expect(page.getByRole('region', { name: /Three\.js spike/ })).toHaveCount(0);
  await expect(page.locator('.specter-arena-spike-canvas')).toHaveCount(0);
  expect(requests.filter((url) => url.includes('/spike/') || /three|spike/i.test(new URL(url).pathname))).toEqual([]);
  expect(unexpectedErrors(messages)).toEqual([]);
});

test('B2 flag on: a non-blank frame, the texture and model load, selection works, nothing leaves the origin', async ({ page, baseURL }, testInfo) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1:4173/').origin;
  test.setTimeout(30_000);
  const messages: ConsoleMessage[] = [];
  const pageErrors: string[] = [];
  const foreign: string[] = [];
  page.on('console', (message) => messages.push(message));
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (!request.url().startsWith(origin) && !/^(?:data|blob):/.test(request.url())) foreign.push(request.url());
  });
  await openSpike(page);
  await expect(readout(page)).toContainText('WebGL2yes');
  await expect(readout(page)).toContainText('strip: ok, loaded 6144x384, frame 8 of 16');
  await expect(readout(page)).toContainText('test-fixture.glb.json: ok, fetch 200 application/json, parsed 2 node(s)');
  await expect(readout(page)).toContainText('test-fixture.glb (403 expected): ok, status 403 application/json');
  await expect.poll(async () => (await readoutText(page)).match(/(\d+) frames, interval avg/)?.[1] ?? '0', { timeout: 10_000 }).not.toBe('0');

  const canvas = page.locator('.specter-arena-spike-canvas');
  const shot = await canvas.screenshot();
  await testInfo.attach('spike-canvas.png', { body: shot, contentType: 'image/png' });
  // A single-colour frame compresses to a few hundred bytes; a lit scene with a textured card does not.
  expect(shot.length).toBeGreaterThan(5_000);

  const entity = await firstEntity(page);
  expect(entity.id).not.toBe('');
  await entity.button.click();
  await expect(readout(page)).toContainText(`selected${entity.id}`);
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(readout(page)).toContainText('selectednone');

  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const { x, y, width, height } = box ?? { x: 0, y: 0, width: 0, height: 0 };
  // From the middle outwards: the figures stand near it, and each press costs a software-rendered frame or two on a CI runner.
  const points = Array.from({ length: 15 * 23 }, (_, index) => ({ column: (index % 23) + 1, row: Math.floor(index / 23) + 1 }));
  points.sort((a, b) => Math.hypot(a.column - 12, a.row - 8) - Math.hypot(b.column - 12, b.row - 8));
  let picked = false;
  for (const { column, row } of points) {
    await page.mouse.click(x + (width * column) / 24, y + (height * row) / 16);
    picked = !/selectednone/.test(await readoutText(page));
    if (picked) break;
  }
  expect(picked, "a pointer press on the canvas selected an entity of the Arena's frame").toBe(true);

  expect(foreign).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(unexpectedErrors(messages)).toEqual([]);
  await testInfo.attach('readout.txt', { body: await readoutText(page), contentType: 'text/plain' });
});

test('B3 WebGL unavailable: the fallback line shows and the Arena stays usable', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await openSpike(page);
  await expect(readout(page)).toContainText('canvasWebGL unavailable');
  await expect(page.getByRole('heading', { level: 1, name: 'Specters of the Abyss' })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Sections' })).toBeVisible();
  await (await firstEntity(page)).button.click();
  expect(pageErrors).toEqual([]);
});

test('B4 host-rule parity: the harness refuses .glb like Crew and serves the .json name', async ({ request }) => {
  const glb = await request.get('./spike/test-fixture.glb');
  expect(glb.status()).toBe(403);
  expect(await glb.json()).toEqual({ error: "file type '.glb' not allowed" });
  for (const refused of ['test-fixture.gltf', 'test-fixture.bin', 'test-fixture.ktx2']) expect((await request.get(`./spike/${refused}`)).status()).toBe(403);
  const model = await request.get('./spike/test-fixture.glb.json');
  expect(model.status()).toBe(200);
  expect(model.headers()['content-type']).toBe('application/json');
  expect((await model.body()).subarray(0, 4).toString('latin1')).toBe('glTF');
  const strip = await request.get('./summoning/abyssal-summoning-strip.png');
  expect(strip.status()).toBe(200);
  expect(strip.headers()['content-type']).toBe('image/png');
});

test('B5 axe finds no WCAG 2.1 A or AA violation in the spike panel', async ({ page }) => {
  await openSpike(page);
  await expect(readout(page)).toContainText('test-fixture.glb.json: ok');
  const result = await new AxeBuilder({ page }).include('.specter-arena-spike-root').withTags(WCAG_TAGS).analyze();
  expect(result.violations.map((violation) => violation.id)).toEqual([]);
});

test('B6 reduced motion: no loop runs, the frame count stays flat', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSpike(page);
  await expect(readout(page)).toContainText('test-fixture.glb.json: ok');
  await expect(readout(page)).toContainText('strip: ok');
  const frames = async () => Number((await readoutText(page)).match(/(\d+) frames/)?.[1]);
  const first = await frames();
  expect(first).toBeGreaterThan(0);
  await page.waitForTimeout(600);
  expect(await frames()).toBe(first);
});
