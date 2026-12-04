import { fetchWithColdStartRetry } from '@/lib/cold-start-fetch';
import { noteServerTiming } from '@/lib/dataset-open';
import { tensrApiUrl } from '@/lib/tensr-api-url';
import { getStytchBearerForTensrApi, getTensrApiHeaders } from '@/utils/auth';

const TTL_MS = 15_000;

type CachedSchema = {
  status: number;
  body: string;
  headers: [string, string][];
};

const recent = new Map<string, { at: number; cached: CachedSchema }>();
const inflight = new Map<string, Promise<CachedSchema>>();
const versions = new Map<string, string>();

export function datasetContentVersion(datasetId: string): string | null {
  return versions.get(datasetId) ?? null;
}

function rememberVersion(datasetId: string, body: string): void {
  try {
    const parsed = JSON.parse(body) as { version?: unknown };
    if (typeof parsed.version === 'string' && parsed.version) {
      versions.set(datasetId, parsed.version);
    }
  } catch {
    // A non-JSON body has no dataset version to cache against.
  }
}

function asResponse(cached: CachedSchema): Response {
  return new Response(cached.body, {
    status: cached.status,
    headers: cached.headers,
  });
}

/** One in-flight GET /datasets/{id}/schema, reused by the page-load callers. */
export function fetchDatasetSchema(datasetId: string, init?: RequestInit): Promise<Response> {
  const hit = recent.get(datasetId);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return Promise.resolve(asResponse(hit.cached));
  }
  const pending = inflight.get(datasetId);
  if (pending) return pending.then(asResponse);
  const request = fetchWithColdStartRetry(tensrApiUrl(`/datasets/${datasetId}/schema`), init)
    .then(async response => {
      const readHeader = response.headers?.get;
      noteServerTiming(
        'schema',
        typeof readHeader === 'function' ? readHeader.call(response.headers, 'Server-Timing') : null
      );
      const body = await response.text();
      rememberVersion(datasetId, body);
      const cached: CachedSchema = {
        status: response.status,
        body,
        headers: [...response.headers.entries()],
      };
      if (response.status < 500) {
        recent.set(datasetId, { at: Date.now(), cached });
      }
      return cached;
    })
    .finally(() => {
      inflight.delete(datasetId);
    });
  inflight.set(datasetId, request);
  return request.then(asResponse);
}

export function datasetIdFromSchemaPath(endpoint: string): string | null {
  const match = endpoint.split('?')[0]?.match(/^\/datasets\/([^/]+)\/schema$/);
  return match?.[1] ?? null;
}

/**
 * Row and column counts of a file through the shared schema read: a dialog that opens
 * while a screen already holds the schema costs no request. A failed read counts as zero.
 */
export async function fetchDatasetSchemaCounts(
  datasetId: string
): Promise<{ n_rows: number; n_cols: number }> {
  try {
    const token = getStytchBearerForTensrApi();
    const response = await fetchDatasetSchema(datasetId, {
      headers: { ...getTensrApiHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!response.ok) return { n_rows: 0, n_cols: 0 };
    const body = (await response.json()) as { n_rows?: unknown; n_cols?: unknown };
    return { n_rows: Number(body.n_rows) || 0, n_cols: Number(body.n_cols) || 0 };
  } catch {
    return { n_rows: 0, n_cols: 0 };
  }
}
