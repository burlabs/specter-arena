// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import { parseWarbands } from '../src/arena/warbands.ts';
import { warbandsPath } from '../src/host/paths.ts';
import { createFixtureClient, DECLARED_API, setWarbandScenario } from './app-sdk.ts';
import { activeWarbandScenario, warbandsBody } from './warband-bodies.ts';

const schemasDir = fileURLToPath(new URL('../../contracts/schemas/', import.meta.url));
const ajv = new Ajv({ strict: true });
for (const name of readdirSync(schemasDir).filter((file) => file.endsWith('.schema.json'))) ajv.addSchema(JSON.parse(readFileSync(`${schemasDir}${name}`, 'utf8')) as object);
const client = createFixtureClient(DECLARED_API);
const NOW = 1_800_000_000_000;
const read = async () => (await client.get(warbandsPath())) as Response;

describe('the FIXTURE warbands route', () => {
  it('answers no helper by default', async () => {
    setWarbandScenario(null);
    expect(activeWarbandScenario()).toBe('none');
    expect(parseWarbands(await (await read()).json()).items).toEqual([]);
  });

  it.each(['none', 'one', 'three', 'ended', 'crowd'] as const)('answers %s with a body warbands.v1 accepts and the reader reads', async (name) => {
    setWarbandScenario(name, NOW);
    const body: unknown = await (await read()).json();
    expect(ajv.getSchema('urn:specter-arena:contract:warbands:v1')?.(body)).toBe(true);
    expect(parseWarbands(body)).toEqual(warbandsBody(name, NOW));
  });

  it('answers 404 and 503 for the failure scenarios, and nothing for a POST', async () => {
    setWarbandScenario('unsupported');
    expect((await read()).status).toBe(404);
    setWarbandScenario('failing');
    expect((await read()).status).toBe(503);
    expect(await client.post(warbandsPath(), {})).toEqual(expect.objectContaining({ ok: true }));
  });
});
