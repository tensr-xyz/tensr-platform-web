import { waitForAnalysisRun } from '@/lib/analysis-runs';

/** True when a Tables POST/GET queued the 180s worker (TEN-274). */
export function isPendingTablePayload(
  body: Record<string, unknown> | null | undefined
): body is Record<string, unknown> & { status: string; run_id: string } {
  if (!body || typeof body !== 'object') return false;
  const status = String(body.status || '').toLowerCase();
  const runId = String(body.run_id || '').trim();
  return status === 'pending' && Boolean(runId);
}

/**
 * True when the gateway stored the book outside the Lambda reply (TEN-154 C5).
 * The client fetches ``book_url`` for the full slim JSON.
 */
export function isExternalTablePayload(
  body: Record<string, unknown> | null | undefined
): body is Record<string, unknown> & { status: string; book_url: string } {
  if (!body || typeof body !== 'object') return false;
  const status = String(body.status || '').toLowerCase();
  const url = String(body.book_url || '').trim();
  return status === 'external' && Boolean(url);
}

/** Fetch a short-lived book URL (S3 or memory). Merges envelope metadata when useful. */
export async function fetchExternalTableBook(
  body: Record<string, unknown> & { book_url: string },
  opts?: { signal?: AbortSignal }
): Promise<Record<string, unknown>> {
  const url = String(body.book_url || '').trim();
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
 * When the gateway returns 202 `{ status: pending, run_id }`, poll until the
 * worker writes the slim book onto that analysis run. When it returns
 * `{ status: external, book_url }`, fetch the full book from that URL.
 * Otherwise return the body.
 */
export async function resolveTablePayload(
  body: Record<string, unknown>,
  opts?: { signal?: AbortSignal }
): Promise<Record<string, unknown>> {
  if (isExternalTablePayload(body)) {
    return fetchExternalTableBook(body, opts);
  }
  if (!isPendingTablePayload(body)) return body;
  const run = await waitForAnalysisRun(String(body.run_id), { signal: opts?.signal });
  const status = String(run?.status || '').toLowerCase();
  if (!run || status === 'failed' || status === 'pending') {
    const err = new Error(
      status === 'failed'
        ? 'Tensr could not build that table. Try again in a moment.'
        : 'Tensr is still building that table. Try again in a moment.'
    );
    (err as Error & { status?: number }).status = status === 'failed' ? 500 : 202;
    throw err;
  }
  const result = run.result;
  if (result && typeof result === 'object' && !Array.isArray(result)) {
    const nested = result as Record<string, unknown>;
    if (isExternalTablePayload(nested)) {
      return fetchExternalTableBook(nested, opts);
    }
    return nested;
  }
  return { ok: true, run_id: run.id };
}
