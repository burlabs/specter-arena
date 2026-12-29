import { describe, expect, it, vi } from 'vitest';
import { DIRECT_GLB_URL, fetchModelBytes, MODEL_URL, probeStatus, SPIKE_BASE_URL, STRIP_FRAMES, TEXTURE_URL } from './spikeAssets.ts';
import type { FetchFn } from './spikeAssets.ts';

const respond = (response: Response | Error) => vi.fn(async () => (response instanceof Error ? Promise.reject(response) : response)) as unknown as FetchFn;

describe('urls', () => {
  it('sit beside ui/dist and name the allowed-extension model', () => {
    expect(SPIKE_BASE_URL).toMatch(/\/spike\/$/);
    expect(MODEL_URL).toBe(`${SPIKE_BASE_URL}test-fixture.glb.json`);
    expect(DIRECT_GLB_URL).toBe(`${SPIKE_BASE_URL}test-fixture.glb`);
    expect(TEXTURE_URL).toMatch(/\/summoning\/abyssal-summoning-strip\.png$/);
    expect(STRIP_FRAMES).toBe(16);
  });
});

describe('fetchModelBytes', () => {
  it('returns the bytes, status and content type', async () => {
    const result = await fetchModelBytes(respond(new Response(new ArrayBuffer(4), { headers: { 'content-type': 'application/json' } })), 'u');
    expect(result).toMatchObject({ ok: true, status: 200, contentType: 'application/json' });
    expect(result.ok && result.bytes.byteLength).toBe(4);
  });

  it('reports a refused status', async () => {
    expect(await fetchModelBytes(respond(new Response('', { status: 403 })), 'u')).toEqual({ ok: false, status: 403, contentType: 'text/plain;charset=UTF-8', error: 'HTTP 403' });
  });

  it('reports a network error, Error or not', async () => {
    expect(await fetchModelBytes(respond(new TypeError('Failed to fetch')), 'u')).toEqual({ ok: false, status: null, contentType: '', error: 'Failed to fetch' });
    const odd = vi.fn(() => Promise.reject('boom')) as unknown as FetchFn;
    expect(await fetchModelBytes(odd, 'u')).toMatchObject({ error: 'boom' });
  });

  it('reports a body that fails to read', async () => {
    const response = new Response('x');
    vi.spyOn(response, 'arrayBuffer').mockRejectedValue(new Error('aborted'));
    expect(await fetchModelBytes(respond(response), 'u')).toMatchObject({ ok: false, status: 200, error: 'aborted' });
  });
});

describe('probeStatus', () => {
  it('returns the status and content type without reading a body', async () => {
    expect(await probeStatus(respond(new Response('', { status: 403, headers: { 'content-type': 'application/json' } })), 'u')).toEqual({ status: 403, contentType: 'application/json' });
    expect(await probeStatus(respond(new Response('')), 'u')).toEqual({ status: 200, contentType: 'text/plain;charset=UTF-8' });
  });

  it('reports a network error', async () => {
    expect(await probeStatus(respond(new TypeError('offline')), 'u')).toEqual({ status: null, contentType: '', error: 'offline' });
  });
});
