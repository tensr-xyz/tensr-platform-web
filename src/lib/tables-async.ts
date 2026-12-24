import { waitForAnalysisRun } from '@/lib/analysis-runs';

const PENDING_STATUSES = new Set(['pending', 'queued', 'running', 'accepted']);

/** True when a Tables POST/GET queued the 180s worker (TEN-274). */
export function isPendingTablePayload(
  body: Record<string, unknown> | null | undefined
): body is Record<string, unknown> & { status: string; run_id: string } {
  if (!body || typeof body !== 'object') return false;
  const status = String(body.status || '').toLowerCase();
  const runId = String(body.run_id || body.id || '').trim();
  return PENDING_STATUSES.has(status) && Boolean(runId);
}

/**
 * Normalize a gateway 202 (or thin pending JSON) into a pollable envelope.
 * Some gateways return 202 with only `run_id`; treat that as pending too (TEN-253 C11).
 */
export function asPendingTablePayload(
  body: Record<string, unknown> | null | undefined,
  httpStatus?: number
): (Record<string, unknown> & { status: string; run_id: string }) | null {
  if (isPendingTablePayload(body)) {
    return {
      ...body,
      status: 'pending',
      run_id: String(body.run_id || body.id || '').trim(),
    };
  }
  if (!body || typeof body !== 'object') return null;
  const runId = String(body.run_id || body.id || '').trim();
  if (!runId) return null;
  const status = String(body.status || '').toLowerCase();
  if (httpStatus === 202 || PENDING_STATUSES.has(status) || (!status && httpStatus === 202)) {
    return { ...body, status: 'pending', run_id: runId };
  }
  return null;
}

/**
 * A book the Tables builder can adopt: has a stub and/or banner columns/rows.
 * Pending envelopes, offload stubs, and empty `{}` must not become the open table.
 */
export function isUsableTableBook(body: Record<string, unknown> | null | undefined): boolean {
  if (!body || typeof body !== 'object') return false;
  if (isPendingTablePayload(body) || isExternalTablePayload(body)) return false;
  if (body.result_offloaded === true) return false;
  const spec =
    body.spec && typeof body.spec === 'object'
      ? (body.spec as {
          stubs?: { column?: string; columns?: string[] }[];
          banners?: unknown[];
        })
      : undefined;
  const stub0 = spec?.stubs?.[0];
  if (String(stub0?.column || '').trim()) return true;
  // Multi / coded stubs sometimes list members under columns[] only.
  if (Array.isArray(stub0?.columns) && stub0.columns.some(c => String(c || '').trim())) {
    return true;
  }
  if (Array.isArray(spec?.banners) && spec.banners.length > 0) return true;
  if (Array.isArray(body.banner_columns) && body.banner_columns.length > 0) return true;
  if (Array.isArray(body.rows) && body.rows.length > 0) return true;
  if (Array.isArray(body.cells) && body.cells.length > 0) return true;
  if (Array.isArray(body.stubs) && body.stubs.length > 0) return true;
  return false;
}

/**
 * True when the gateway stored the book outside the Lambda reply (TEN-154 C5).
 * The client fetches ``book_url`` for the full slim JSON.
 */
export function isExternalTablePayload(
  body: Record<string, unknown> | null | undefined
): body is Record<string, unknown> & { status: string; book_url?: string; result_url?: string } {
  if (!body || typeof body !== 'object') return false;
  const status = String(body.status || '').toLowerCase();
  const url = String(body.book_url || body.result_url || '').trim();
  return status === 'external' && Boolean(url);
}

/** Fetch a short-lived book URL (S3 or memory). Merges envelope metadata when useful. */
export async function fetchExternalTableBook(
  body: Record<string, unknown> & { book_url?: string; result_url?: string },
  opts?: { signal?: AbortSignal }
): Promise<Record<string, unknown>> {
  const url = String(body.book_url || body.result_url || '').trim();
  if (!url) {
    const err = new Error('Tensr could not open that saved table. Try again in a moment.');
    (err as Error & { status?: number }).status = 502;
    throw err;
  }
  const response = await fetch(url, {
    method: 'GET',
    signal: opts?.signal,
    cache: 'no-store',
  });
  if (!response.ok) {
    const err = new Error(
      response.status === 403 || response.status === 404
        ? 'That table link expired. Open the table again.'
        : 'Tensr could not open that saved table. Try again in a moment.'
    );
    (err as Error & { status?: number }).status = response.status;
    throw err;
  }
  const book = (await response.json()) as Record<string, unknown>;
  if (!book || typeof book !== 'object' || Array.isArray(book)) {
    const err = new Error('Tensr could not open that saved table. Try again in a moment.');
    (err as Error & { status?: number }).status = 502;
    throw err;
  }
  // Keep the linked spec id from the envelope when the stored book omitted it.
  const envelopeSpecId = String(body.spec_id || '').trim();
  if (envelopeSpecId && !String(book.spec_id || book.table_spec_id || '').trim()) {
    return { ...book, spec_id: envelopeSpecId, table_spec_id: envelopeSpecId };
  }
  return book;
}

/**
 * Map a failed tables worker run to the client error openSavedSpec already handles.
 * Fingerprint drift must surface as 409 so Tables rebuilds; other failures use 202 so
 * fetchTableBook re-GETs (worker may have filled the table-book cache) (TEN-253 C11).
 */
export function tableOpenErrorFromFailedRun(
  run: {
    error?: string;
    result?: unknown;
  } | null
): Error {
  const book =
    run?.result && typeof run.result === 'object' && !Array.isArray(run.result)
      ? (run.result as Record<string, unknown>)
      : {};
  const detail = String(run?.error || book.error || book.message || book.detail || '').trim();
  const fingerprint =
    /fingerprint|built against|stored spec was not mutated/i.test(detail) ||
    /fingerprint|built against|stored spec was not mutated/i.test(String(book.detail || ''));
  // Missing columns must stop the open loop immediately — never map to 202 re-GET (TEN-287).
  const missingColumns = /columns not in dataset/i.test(detail);
  const err = new Error(detail || 'Tensr could not build that table. Try again in a moment.');
  (err as Error & { status?: number }).status = fingerprint ? 409 : missingColumns ? 400 : 202;
  return err;
}

/**
 * When the gateway returns 202 `{ status: pending, run_id }`, poll until the
 * worker writes the slim book onto that analysis run. When it returns
 * `{ status: external, book_url }`, fetch the full book from that URL.
 * Otherwise return the body.
 */
export async function resolveTablePayload(
  body: Record<string, unknown>,
  opts?: {
    signal?: AbortSignal;
    httpStatus?: number;
    onPending?: (run: { status?: string; result?: unknown } | null) => void;
  }
): Promise<Record<string, unknown>> {
  if (isExternalTablePayload(body)) {
    return fetchExternalTableBook(body, opts);
  }
  const pending = asPendingTablePayload(body, opts?.httpStatus);
  if (!pending) {
    // Finished inline / cached book — caller (fetchTableBook) rejects empty shells.
    return body;
  }
  opts?.onPending?.({ status: 'pending', result: pending });
  // Tables stay on screen while the worker builds. Keep this poll short so a
  // finished book is not held behind the analysis backoff (TEN-253 C11).
  const run = await waitForAnalysisRun(String(pending.run_id), {
    signal: opts?.signal,
    onPending: opts?.onPending,
    intervalMs: 400,
    maxIntervalMs: 1000,
  });
  if (opts?.signal?.aborted) {
    const err = new Error('The table request timed out');
    err.name = 'TimeoutError';
    throw err;
  }
  const status = String(run?.status || '').toLowerCase();
  if (status === 'failed') {
    throw tableOpenErrorFromFailedRun(run);
  }
  if (!run || status === 'pending' || status === 'running') {
    const err = new Error('Tensr is still building that table. Try again in a moment.');
    (err as Error & { status?: number }).status = 202;
    throw err;
  }
  const result = run.result;
  if (result && typeof result === 'object' && !Array.isArray(result)) {
    const nested = result as Record<string, unknown>;
    if (isExternalTablePayload(nested)) {
      return fetchExternalTableBook(nested, opts);
    }
    // Offload stub / title-only shell is not a table the builder can open (TEN-253 C11).
    if (isUsableTableBook(nested)) return nested;
    // Dynamo pointer without hydration: re-GET may hit the warm table-book cache.
    const err = new Error('Tensr could not open that saved table. Try again in a moment.');
    (err as Error & { status?: number }).status = 202;
    throw err;
  }
  const err = new Error('Tensr could not open that saved table. Try again in a moment.');
  (err as Error & { status?: number }).status = 202;
  throw err;
}

/**
 * Preview and save POSTs poll once. A completed run can still be a thin shell
 * while the worker is writing the book, which opening a saved table already
 * retries (TEN-253 C11). Base and option re-runs must retry the same poll
 * instead of leaving the previous table under "could not open" (TEN-163 C7).
 */
export async function resolveTablePayloadRetry(
  body: Record<string, unknown>,
  opts?: { signal?: AbortSignal; httpStatus?: number; attempts?: number; delayMs?: number }
): Promise<Record<string, unknown>> {
  const attempts = Math.max(1, opts?.attempts ?? 4);
  const delayMs = opts?.delayMs ?? 250;
  let lastErr: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await resolveTablePayload(body, opts);
    } catch (err) {
      lastErr = err;
      const status = (err as Error & { status?: number })?.status;
      if (status !== 202 && status !== 500) throw err;
      if (attempt + 1 >= attempts) throw err;
      if (delayMs > 0) {
        await new Promise<void>(resolve => {
          setTimeout(resolve, delayMs * (attempt + 1));
        });
      }
    }
  }
  throw lastErr;
}
