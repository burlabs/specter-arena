// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import { parseWaits } from '../src/arena/waits.ts';
import { waitsPath } from '../src/host/paths.ts';
import { createFixtureClient, DECLARED_API, setWaitScenario } from './app-sdk.ts';
import { WAIT_SCENARIO_NAMES, activeWaitScenario, waitsBody } from './wait-bodies.ts';

const schemasDir = fileURLToPath(new URL('../../contracts/schemas/', import.meta.url));
const ajv = new Ajv({ strict: true });
for (const name of readdirSync(schemasDir).filter((file) => file.endsWith('.schema.json'))) ajv.addSchema(JSON.parse(readFileSync(`${schemasDir}${name}`, 'utf8')) as object);
const client = createFixtureClient(DECLARED_API);
const NOW = 1_800_000_000_000;

describe('the FIXTURE waits route', () => {
  it('answers no waits by default, so every other Arena test sees a valid empty body', async () => {
    setWaitScenario(null);
    expect(activeWaitScenario()).toBe('none');
    const body: unknown = await ((await client.get(waitsPath())) as Response).json();
    expect(ajv.getSchema('urn:specter-arena:contract:waits:v1')?.(body)).toBe(true);
    expect(parseWaits(body).items).toEqual([]);
  });

  it.each(['none', 'own', 'helper', 'twelve'] as const)('answers %s with a body waits.v1 accepts and the reader reads', async (name) => {
    setWaitScenario(name, NOW);
    const body: unknown = await ((await client.get(waitsPath())) as Response).json();
    expect(ajv.getSchema('urn:specter-arena:contract:waits:v1')?.(body)).toBe(true);
    expect(parseWaits(body).asOfMs).toBe(NOW);
    setWaitScenario(null);
  });

  it('has one own-chat wait, one helper wait, and twelve waits', () => {
    expect(waitsBody('own', NOW).items.map((w) => w.source)).toEqual(['bot']);
    expect(waitsBody('helper', NOW).items.map((w) => w.source)).toEqual(['helper']);
    expect(waitsBody('twelve', NOW).items).toHaveLength(12);
    expect(WAIT_SCENARIO_NAMES).toContain('unsupported');
  });

  it('answers 404 and 503 for the failure scenarios, and nothing for another path or a POST', async () => {
    setWaitScenario('unsupported');
    expect(((await client.get(waitsPath())) as Response).status).toBe(404);
    setWaitScenario('failing');
    expect(((await client.get(waitsPath())) as Response).status).toBe(503);
    setWaitScenario(null);
    expect(await client.post(waitsPath(), {})).toEqual(expect.objectContaining({ ok: true }));
  });

  it('builds a period path with both ends', () => {
    expect(waitsPath({ fromMs: 1, toMs: 2 })).toBe('/apps/specter-arena/api/waits?fromMs=1&toMs=2');
  });
});
