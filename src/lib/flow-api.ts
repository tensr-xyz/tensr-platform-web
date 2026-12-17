import { getStytchBearerForTensrApi, getTensrApiHeaders } from '@/utils/auth';
import { tensrApiUrl } from '@/lib/tensr-api-url';

export type FlowProject = {
  id: string;
  name: string;
  folder?: string | null;
  status?: string;
  created_by?: string;
  updated_at?: string;
  active_dataset_id?: string | null;
  ai_enabled?: boolean;
  ai_settings?: Record<string, unknown>;
  /** TEN-206: the answer every chart and deck shows in the accent colour. */
  highlight?: { answer?: string; comparator?: string };
  /** TEN-196 C1: house testing, decimals, styles, label text and rules for Tables. */
  table_settings?: Record<string, unknown>;
  output_style?: string;
  /** TEN-307 C94: interviews attached to the project (Projects home). */
  interview_count?: number;
  /** TEN-306 C25: values keyed by field id. */
  field_values?: Record<string, string | string[]>;
  /** TEN-306 C25: labels keyed by field name for the Projects table. */
  fields?: Record<string, string | string[]>;
};

function externalResultUrl(body: unknown): string {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return '';
  const record = body as { status?: unknown; result_url?: unknown };
  if (String(record.status || '').toLowerCase() !== 'external') return '';
  return String(record.result_url || '').trim();
}

/** Follow a presigned result URL when the Lambda stored an oversized JSON reply. */
async function followExternalResult(response: Response): Promise<Response> {
  const headers = response.headers;
  const type =
    headers && typeof headers.get === 'function' ? headers.get('content-type') || '' : '';
  // Incomplete test doubles have no headers. Leave those responses unread.
  if (!response.ok || !type.includes('application/json')) return response;
  if (typeof response.text !== 'function') return response;
  const text = await response.text();
  // A double that only implements json() returns an empty text(). Keep the original.
  if (!text.trim()) return response;
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    return replayJsonResponse(response, text);
  }
  const url = externalResultUrl(parsed);
  if (!url) {
    return replayJsonResponse(response, text);
  }
  const stored = await fetch(url, { method: 'GET', cache: 'no-store' });
  if (!stored.ok) {
    const err = new Error('That result could not be loaded. Try again.');
    (err as Error & { status?: number }).status = stored.status || 502;
    throw err;
  }
  const storedText = await stored.text();
  return replayJsonResponse(
    { ok: true, status: 200, statusText: 'OK', headers: response.headers } as Response,
    storedText
  );
}

function replayJsonResponse(response: Response, text: string): Response {
  return {
    ok: response.ok,
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
    text: async () => text,
    json: async () => (text.trim() ? JSON.parse(text) : null),
  } as Response;
}

export async function flowFetch(path: string, init?: RequestInit): Promise<Response> {
  const token = getStytchBearerForTensrApi();
  const headers = {
    ...getTensrApiHeaders(),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(init?.body && !(init.body instanceof FormData)
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...(init?.headers || {}),
  };
  const response = await fetch(tensrApiUrl(path), { ...init, headers });
  return followExternalResult(response);
}

/** Map opaque server failures to a sentence a person can act on. */
export function plainServerFailure(status: number, detail: string, statusText = ''): string {
  const text = detail.trim() || statusText.trim();
  // Model-backed features surface the real reason + Retry (QA 13 Dec).
  if (text.toLowerCase().startsWith('model call failed:')) {
    return text;
  }
  if (status >= 500 || /^internal server error$/i.test(text)) {
    return 'Tensr could not load this right now. Try again in a moment.';
  }
  return text || 'The request failed.';
}

/**
 * The sentence for a failed save. A server failure says nothing about what went wrong, so the
 * caller's own sentence (what was and was not saved) replaces the generic "could not load".
 */
export function saveFailureMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const status = (err as Error & { status?: number }).status ?? 0;
  if (status >= 500 || err.message === plainServerFailure(500, '')) return fallback;
  return err.message.trim() || fallback;
}

/** A sentence from a FastAPI error body. Raw JSON is never shown in the product. */
export function readableApiError(text: string, statusText = '', status = 0): string {
  const raw = text.trim();
  if (!raw) return plainServerFailure(status, '', statusText);
  try {
    const body = JSON.parse(raw) as { detail?: unknown; message?: unknown };
    const detail = body.detail ?? body.message;
    if (typeof detail === 'string' && detail.trim()) {
      return plainServerFailure(status, detail.trim(), statusText);
    }
    if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
      const packed = detail as { message?: unknown; model_call?: unknown };
      const message = typeof packed.message === 'string' ? packed.message.trim() : '';
      if (message) return plainServerFailure(status, message, statusText);
    }
    if (Array.isArray(detail)) {
      const parts = detail
        .map(item => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object' && 'msg' in item)
            return String((item as { msg: unknown }).msg || '');
          return '';
        })
        .filter(Boolean);
      if (parts.length) return plainServerFailure(status, parts.join(' '), statusText);
    }
  } catch {
    // The body is plain text.
  }
  if (raw.startsWith('{') || raw.startsWith('[')) {
    return plainServerFailure(status, '', statusText || 'The request failed.');
  }
  const clipped = raw.length < 240 ? raw : statusText || 'The request failed.';
  return plainServerFailure(status, clipped, statusText);
}

export async function flowJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await flowFetch(path, init);
  if (!response.ok) {
    const text = await response.text();
    const error = new Error(readableApiError(text, response.statusText, response.status));
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return response.json() as Promise<T>;
}
