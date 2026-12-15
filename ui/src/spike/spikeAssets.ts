// SPECTER-SPIKE-ONLY: Three.js compatibility spike (FP-38).
/**
 * Where the spike's files are served from: `ui/spike/` and `ui/summoning/` beside `ui/dist/`. The relative paths are built at run
 * time so the bundler leaves them alone instead of copying or inlining them.
 */
export const SPIKE_BASE_URL = new URL(['..', 'spike', ''].join('/'), import.meta.url).href;
const SUMMONING_URL = new URL(['..', 'summoning', ''].join('/'), import.meta.url).href;

/** The crew host refuses `.glb`, so the test model's bytes ship under the allowed `.json` extension (a workaround, not a supported model path). */
export const MODEL_URL = `${SPIKE_BASE_URL}test-fixture.glb.json`;
export const DIRECT_GLB_URL = `${SPIKE_BASE_URL}test-fixture.glb`;
export const TEXTURE_URL = `${SUMMONING_URL}abyssal-summoning-strip.png`;
/** The strip is 16 frames of 384 x 384 in one row; the spike shows one frame window of it on a plane. */
export const STRIP_FRAMES = 16;

export type FetchFn = (input: string, init?: { signal?: AbortSignal }) => Promise<Response>;

export type ModelFetch =
  | { ok: true; status: number; contentType: string; bytes: ArrayBuffer }
  | { ok: false; status: number | null; contentType: string; error: string };

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function fetchModelBytes(fetchFn: FetchFn, url: string, signal?: AbortSignal): Promise<ModelFetch> {
  let response: Response;
  try {
    response = await fetchFn(url, { signal });
  } catch (error) {
    return { ok: false, status: null, contentType: '', error: message(error) };
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (!response.ok) return { ok: false, status: response.status, contentType, error: `HTTP ${response.status}` };
  try {
    return { ok: true, status: response.status, contentType, bytes: await response.arrayBuffer() };
  } catch (error) {
    return { ok: false, status: response.status, contentType, error: message(error) };
  }
}

/** Status and content type of a URL without reading a model out of it: the expected answer for the `.glb` name on Crew is 403. */
export async function probeStatus(fetchFn: FetchFn, url: string, signal?: AbortSignal): Promise<{ status: number | null; contentType: string; error?: string }> {
  try {
    const response = await fetchFn(url, { signal });
    return { status: response.status, contentType: response.headers.get('content-type') ?? '' };
  } catch (error) {
    return { status: null, contentType: '', error: message(error) };
  }
}
