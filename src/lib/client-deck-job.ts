import { apiClient } from '@/lib/api-client';
import type { AgentLoopResponse, AgentLoopToolResult } from '@/lib/run-agent-loop';

/** Poll every 3s while a deck job is live (acceptance: 3–5s). */
const CLIENT_DECK_POLL_MS = 3000;
/** ~5 minutes: multi-chunk table builds on the 180s worker need room to finish. */
const CLIENT_DECK_POLL_LIMIT = 200;
/** Fail visibly when tables_done / stage message has not moved (matches API ~2 min). */
const CLIENT_DECK_NO_PROGRESS_MS = 120_000;
/** Insights stage: surface failure within 3 minutes if the worker dies silently. */
const CLIENT_DECK_NARRATIVE_NO_PROGRESS_MS = 180_000;
/** Never call a job stalled while the server wrote within this window. */
const CLIENT_DECK_LIVE_FLOOR_MS = 60_000;

export type ClientDeckJobSnapshot = {
  ok?: boolean;
  job_id?: string;
  status?: string;
  stage?: string;
  message?: string;
  tables_done?: number;
  tables_total?: number;
  n_saved_tables?: number;
  question_tables_total?: number;
  insights_done?: number;
  insights_total?: number;
  report_pages?: number;
  created_at?: string;
  updated_at?: string;
  age_seconds?: number;
  live?: boolean;
  resumed?: boolean;
  error?: string;
  result?: Record<string, unknown>;
};

/** Job id on a deck tool result — reopen cards often keep run_id only (TEN-240). */
export function clientDeckJobId(
  payload: Record<string, unknown> | null | undefined,
  entry?: { run_id?: unknown; name?: unknown; result?: Record<string, unknown> | null }
): string {
  if (payload && typeof payload === 'object') {
    const direct = String(payload.job_id || payload.run_id || '').trim();
    if (direct) return direct;
  }
  const nested = entry?.result && typeof entry.result === 'object' ? entry.result : null;
  if (nested) {
    const fromNested = String(nested.job_id || nested.run_id || '').trim();
    if (fromNested) return fromNested;
  }
  return String(entry?.run_id || '').trim();
}

/** A slim pending analysis can be rewritten to procedure build_client_deck. */
function resultIsClientDeck(
  entry:
    | { name?: unknown; analysis_type?: unknown; args?: Record<string, unknown> }
    | null
    | undefined,
  payload: Record<string, unknown> | null | undefined
): boolean {
  const analysisType = String(
    entry?.analysis_type || payload?.analysis_type || entry?.args?.analysis_type || ''
  );
  if (analysisType && analysisType !== 'build_client_deck') return false;
  const procedure = String(entry?.name || payload?.procedure || '');
  return procedure === 'build_client_deck' || payload?.procedure === 'build_client_deck';
}

function asPositiveCount(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

/** Finished deck card missing slide count, exec preview, or a downloadable file. */
export function clientDeckFinishedCardIsThin(
  payload: Record<string, unknown> | null | undefined
): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const status = String(payload.status || '');
  if (payload.pending === true || status === 'pending' || status === 'running') return false;
  if (status === 'failed' || payload.ok === false) return false;
  const exports =
    payload.exports && typeof payload.exports === 'object'
      ? (payload.exports as Record<string, unknown>)
      : null;
  const hasDownload = Boolean(
    String(payload.key || exports?.key || '').trim() ||
    String(payload.export_id || exports?.export_id || '').trim()
  );
  const slides = asPositiveCount(payload.n_slides) || asPositiveCount(payload.report_pages);
  const answer = String(payload.answer_markdown || '');
  const answerHasDone = /Done\s*·\s*\d+\s*slides/i.test(answer);
  // Missing download or slide count means the finished card is still thin.
  // Exec preview is best-effort (some decks have none) — do not loop forever for it.
  return !hasDownload || (slides <= 0 && !answerHasDone);
}

/** Slide count + exec bullets for the finished chat card (Paper 2c + TEN-240). */
export function clientDeckFinishedSummary(results: AgentLoopToolResult[] | undefined): {
  slideCount: number | null;
  preview: string[];
  canDownload: boolean;
  exportId: string;
  key: string;
  filename: string;
} {
  const empty = {
    slideCount: null as number | null,
    preview: [] as string[],
    canDownload: false,
    exportId: '',
    key: '',
    filename: 'client-deck.pptx',
  };
  if (!results?.length) return empty;
  for (const entry of results) {
    const payload = entry?.result;
    if (!payload || typeof payload !== 'object') continue;
    if (!resultIsClientDeck(entry, payload)) {
      continue;
    }
    const exports =
      payload.exports && typeof payload.exports === 'object'
        ? (payload.exports as Record<string, unknown>)
        : null;
    const key = String(payload.key || exports?.key || '').trim();
    const exportId = String(payload.export_id || exports?.export_id || '').trim();
    const downloadUrl = String(payload.download_url || exports?.download_url || '').trim();
    const filename =
      String(payload.filename || exports?.filename || 'client-deck.pptx').trim() ||
      'client-deck.pptx';
    const slides =
      asPositiveCount(payload.n_slides) || asPositiveCount(payload.report_pages) || null;
    const preview = Array.isArray(payload.exec_summary_preview)
      ? payload.exec_summary_preview
          .map(item =>
            String(item || '')
              .replace(/^[\s•\-*–—]+/, '')
              .trim()
          )
          .filter(Boolean)
          .slice(0, 2)
      : [];
    // Fallback: bullets already written into the answer when the structured field was stripped.
    if (!preview.length) {
      const answer = String(payload.answer_markdown || '');
      for (const line of answer.split('\n')) {
        const trimmed = line.trim();
        if (!/^[•\-*–—]/.test(trimmed)) continue;
        const text = trimmed.replace(/^[\s•\-*–—]+/, '').trim();
        if (text && preview.length < 2) preview.push(text);
      }
    }
    return {
      slideCount: slides,
      preview,
      canDownload: Boolean(key || downloadUrl),
      exportId,
      key,
      filename,
    };
  }
  return empty;
}

/** True when a saved deck turn still needs a live job peek (mid-build or stale copy). */
export function clientDeckNeedsLiveResolve(results: AgentLoopToolResult[] | undefined): boolean {
  if (!results?.length) return false;
  return results.some(entry => {
    const payload = entry?.result;
    if (!payload || typeof payload !== 'object') return false;
    if (!resultIsClientDeck(entry, payload)) {
      return false;
    }
    const status = String(payload.status || '');
    const jobId = clientDeckJobId(payload, entry);
    if (
      payload.pending === true ||
      status === 'pending' ||
      status === 'running' ||
      Boolean(jobId && status !== 'complete' && status !== 'failed')
    ) {
      return true;
    }
    // Saved turns often keep mid-build answer text after the job finished.
    if (!jobId || status === 'failed') return false;
    const answer = String(
      payload.answer_markdown || payload.progress_message || payload.message || ''
    );
    if (
      /computing tables|writing insights|building the (powerpoint|deck)|still being built|report pages:\s*\d+/i.test(
        answer
      )
    ) {
      return true;
    }
    // Finished but thin: re-fetch so the card gets slide count, preview, Download.
    // Reopen cards often drop status/key while keeping run_id — still peek the job.
    return clientDeckFinishedCardIsThin(payload);
  });
}

/** Pending/running build_client_deck result that still needs a background job poll. */
export function pendingClientDeckFromToolResults(
  results: AgentLoopToolResult[] | undefined,
  fallbackDatasetId?: string | null
): { datasetId: string; jobId: string; entryIndex: number } | null {
  if (!results?.length) return null;
  const fallback = String(fallbackDatasetId || '').trim();
  for (let index = 0; index < results.length; index += 1) {
    const entry = results[index];
    const result = entry?.result;
    if (!result || typeof result !== 'object') continue;
    if (!resultIsClientDeck(entry, result)) continue;
    const status = String(result.status || '');
    if (status === 'complete' || status === 'failed') continue;
    const jobId = clientDeckJobId(result, entry);
    const datasetId = String(
      result.dataset_id || entry.args?.dataset_id || entry.args?.input || fallback || ''
    ).trim();
    // Match live cards even when status flipped to "running" without pending=true
    // (saved turns / mid-build reopen) — otherwise the watch exits and never polls.
    // dataset_id may be missing on reopened turns; callers pass the screen dataset.
    const live =
      result.pending === true ||
      status === 'pending' ||
      status === 'running' ||
      Boolean(jobId && status !== 'complete' && status !== 'failed');
    if (live && jobId && datasetId) {
      return { datasetId, jobId, entryIndex: index };
    }
  }
  // Stale finished copy: still return the job so reopen can resolve to Done.
  for (let index = 0; index < results.length; index += 1) {
    const entry = results[index];
    const result = entry?.result;
    if (!result || typeof result !== 'object') continue;
    if (!resultIsClientDeck(entry, result)) continue;
    if (!clientDeckNeedsLiveResolve([entry])) continue;
    const jobId = clientDeckJobId(result, entry);
    const datasetId = String(
      result.dataset_id || entry.args?.dataset_id || entry.args?.input || fallback || ''
    ).trim();
    if (jobId && datasetId) return { datasetId, jobId, entryIndex: index };
  }
  return null;
}

export function clientDeckProgressLine(job: ClientDeckJobSnapshot | null | undefined): string {
  if (!job) return 'Building the deck';
  const stage = String(job.stage || '');
  const done = Number(job.tables_done || 0);
  const total = Number(job.tables_total || 0);
  const saved = Number(job.n_saved_tables || 0);
  const savedNote =
    saved > 0 && total > 0 && saved > total
      ? `; ${saved} saved tables including ${saved - total} insight crosstabs`
      : '';
  // Prefer the API message when it already explains the plan vs saved difference.
  const apiMessage = String(job.message || '').trim();
  // Resumed jobs should say so — not jump straight to "Writing insights 0 of N".
  if (apiMessage && /resuming/i.test(apiMessage)) return apiMessage;
  if (stage === 'tables' && total > 0) {
    if (apiMessage && /computing tables/i.test(apiMessage)) return apiMessage;
    return `Computing tables ${done} of ${total}${savedNote}`;
  }
  if (stage === 'narrative') {
    if (apiMessage && /writing insights/i.test(apiMessage)) return apiMessage;
    const insightsDone = Number(job.insights_done || 0);
    const insightsTotal = Number(job.insights_total || 0);
    if (insightsTotal > 0) {
      return `Writing insights ${insightsDone} of ${insightsTotal}${savedNote}`;
    }
    return `Writing insights${savedNote}`;
  }
  if (stage === 'pptx') return 'Building the PowerPoint file';
  if (String(job.status || '') === 'complete') return 'Deck build complete';
  if (String(job.status || '') === 'failed') {
    return String(job.error || job.message || 'The deck build failed.');
  }
  return String(job.message || 'Building the deck');
}

export async function fetchClientDeckJob(
  datasetId: string,
  jobId: string
): Promise<ClientDeckJobSnapshot | null> {
  try {
    return await apiClient.datasets.clientDeckJob(datasetId, jobId);
  } catch {
    return null;
  }
}

function progressFingerprint(job: ClientDeckJobSnapshot | null | undefined): string {
  if (!job) return '';
  return [
    String(job.status || ''),
    String(job.stage || ''),
    String(job.tables_done || 0),
    String(job.tables_total || 0),
    String(job.insights_done || 0),
    String(job.insights_total || 0),
    String(job.report_pages || 0),
    String(job.message || ''),
    String(job.updated_at || ''),
  ].join('|');
}

function noProgressLimitMs(
  job: ClientDeckJobSnapshot | null | undefined,
  fallback: number
): number {
  if (String(job?.stage || '') === 'narrative') return CLIENT_DECK_NARRATIVE_NO_PROGRESS_MS;
  return fallback;
}

/** True when the job record was written recently enough that stall claims are wrong. */
export function clientDeckJobIsLive(
  job: ClientDeckJobSnapshot | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!job) return false;
  if (job.live === true) return true;
  const updated = String(job.updated_at || job.created_at || '').trim();
  if (!updated) return false;
  const stamp = Date.parse(updated.endsWith('Z') ? updated : `${updated}Z`);
  if (!Number.isFinite(stamp)) return false;
  return nowMs - stamp < CLIENT_DECK_LIVE_FLOOR_MS;
}

/** Wait until a pending client-deck job is complete or failed. */
export async function waitForClientDeckJob(
  datasetId: string,
  jobId: string,
  opts?: {
    intervalMs?: number;
    attempts?: number;
    noProgressMs?: number;
    signal?: AbortSignal;
    onProgress?: (message: string) => void;
    onJob?: (job: ClientDeckJobSnapshot) => void;
  }
): Promise<ClientDeckJobSnapshot | null> {
  const intervalMs = opts?.intervalMs ?? CLIENT_DECK_POLL_MS;
  const attempts = opts?.attempts ?? CLIENT_DECK_POLL_LIMIT;
  const noProgressMs = opts?.noProgressMs ?? CLIENT_DECK_NO_PROGRESS_MS;
  let last = '';
  let lastPages = -1;
  let lastFingerprint = '';
  let lastProgressAt = Date.now();
  for (let i = 0; i < attempts; i += 1) {
    if (opts?.signal?.aborted) return null;
    const job = await fetchClientDeckJob(datasetId, jobId);
    if (job) opts?.onJob?.(job);
    const status = String(job?.status || 'pending');
    const line = clientDeckProgressLine(job);
    if (line && line !== last) {
      opts?.onProgress?.(line);
      last = line;
    }
    const pages = Number(job?.report_pages || 0);
    if (pages > lastPages) lastPages = pages;
    const fingerprint = progressFingerprint(job);
    if (fingerprint && fingerprint !== lastFingerprint) {
      lastFingerprint = fingerprint;
      lastProgressAt = Date.now();
    } else if (
      job &&
      (status === 'pending' || status === 'running') &&
      !clientDeckJobIsLive(job) &&
      Date.now() - lastProgressAt >= noProgressLimitMs(job, noProgressMs)
    ) {
      const stage = String(job.stage || '');
      const total = Number(job.tables_total || 0);
      const done = Number(job.tables_done || 0);
      let stuck =
        total > 0
          ? `The deck build made no progress for two minutes (still ${done} of ${total} tables). Ask me to continue to try again.`
          : 'The deck build made no progress for two minutes. Ask me to continue to try again.';
      if (stage === 'narrative') {
        stuck =
          'Writing insights made no progress for three minutes. Ask me to continue to try again.';
      }
      const failed: ClientDeckJobSnapshot = {
        ...job,
        status: 'failed',
        error: stuck,
        message: stuck,
      };
      opts?.onJob?.(failed);
      opts?.onProgress?.(stuck);
      return failed;
    }
    if (job && status !== 'pending' && status !== 'running') return job;
    if (i + 1 >= attempts) {
      // Only hard-fail on the full background watch budget — short peeks
      // (resolvePendingClientDeckInResponse) must return the live snapshot.
      const fullWatch = attempts >= CLIENT_DECK_POLL_LIMIT;
      if (fullWatch && job && (status === 'pending' || status === 'running')) {
        const timedOut =
          'The deck build is still running after five minutes with no finish. Ask me to continue to try again.';
        const failed: ClientDeckJobSnapshot = {
          ...job,
          status: 'failed',
          error: timedOut,
          message: timedOut,
        };
        opts?.onJob?.(failed);
        opts?.onProgress?.(timedOut);
        return failed;
      }
      return job;
    }
    await new Promise<void>(resolve => {
      const timer = setTimeout(resolve, intervalMs);
      opts?.signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
    });
  }
  return null;
}

function answerFromClientDeckResult(result: Record<string, unknown>): string {
  const key = String((result.exports as { key?: string } | undefined)?.key || result.key || '');
  const filename = String(
    (result.exports as { filename?: string } | undefined)?.filename || result.filename || ''
  );
  const slides = asPositiveCount(result.n_slides) || asPositiveCount(result.report_pages) || null;
  const bits: string[] = [];
  if (slides != null) bits.push(`Done · ${slides} slides`);
  if (key) bits.push(`PowerPoint: ${filename || 'client-deck.pptx'}`);
  const preview = Array.isArray(result.exec_summary_preview)
    ? result.exec_summary_preview
        .map(item =>
          String(item || '')
            .replace(/^[\s•\-*–—]+/, '')
            .trim()
        )
        .filter(Boolean)
        .slice(0, 2)
    : [];
  for (const bullet of preview) bits.push(`• ${bullet}`);
  if (typeof result.n_saved_tables === 'number' && result.n_saved_tables > 0) {
    bits.push(`Saved tables: ${result.n_saved_tables}`);
  }
  if (typeof result.n_insights === 'number') bits.push(`Insight slides: ${result.n_insights}`);
  if (typeof result.n_questions === 'number') {
    bits.push(`Appendix questions: ${result.n_questions}`);
  }
  if (bits.length) {
    bits.push('Open in Report to edit the pages.');
    return bits.join('\n');
  }
  return String(result.message || result.error || 'The PowerPoint file could not be built.');
}

/**
 * Live job poll payloads vary: nested ``result``, top-level export fields,
 * or a JSON string. Normalise so the finished card always hydrates.
 */
export function finishedPayloadFromClientDeckJob(
  job: ClientDeckJobSnapshot
): Record<string, unknown> | null {
  if (String(job.status || '') !== 'complete') return null;
  const raw: unknown = job.result;
  let payload: Record<string, unknown> | null = null;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    payload = raw as Record<string, unknown>;
    // Some gateways nest the job record once more.
    const inner = payload.result;
    if (
      inner &&
      typeof inner === 'object' &&
      !Array.isArray(inner) &&
      (inner as Record<string, unknown>).key &&
      !payload.key
    ) {
      payload = { ...payload, ...(inner as Record<string, unknown>) };
    }
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        payload = parsed as Record<string, unknown>;
      }
    } catch {
      payload = null;
    }
  }
  if (!payload) {
    // Flattened poll shape: finished fields sit on the job itself.
    const topKey = String((job as { key?: unknown }).key || '').trim();
    const topSlides = asPositiveCount((job as { n_slides?: unknown }).n_slides);
    const topExport = String((job as { export_id?: unknown }).export_id || '').trim();
    if (!topKey && !topSlides && !topExport) return null;
    payload = {
      key: topKey || undefined,
      export_id: topExport || undefined,
      n_slides: topSlides || undefined,
      filename: String((job as { filename?: unknown }).filename || 'client-deck.pptx'),
      exec_summary_preview: (job as { exec_summary_preview?: unknown }).exec_summary_preview,
      report_pages: job.report_pages,
    };
  }
  return payload;
}

/** Patch a pending build_client_deck tool result from a job snapshot. */
export function applyClientDeckJobSnapshot(
  response: AgentLoopResponse,
  job: ClientDeckJobSnapshot,
  fallbackDatasetId?: string | null
): AgentLoopResponse {
  const found = pendingClientDeckFromToolResults(response.tool_results, fallbackDatasetId);
  if (!found) return response;
  const results = [...(response.tool_results || [])];
  const entry = { ...(results[found.entryIndex] || { name: 'build_client_deck' }) };
  const prior = { ...(entry.result || {}) };

  if (String(job.status || '') === 'failed') {
    let message = String(job.error || job.message || 'The deck build failed.');
    const tablesDone = Number(job.tables_done || 0);
    if (tablesDone > 0 && !/continue/i.test(message)) {
      message = `${message.replace(/\.\s*$/, '')}. Ask me to continue to resume from the saved tables.`;
    } else if (!/continue/i.test(message)) {
      message = `${message.replace(/\.\s*$/, '')}. Ask me to continue to try again.`;
    }
    entry.result = {
      ...prior,
      ok: false,
      pending: false,
      status: 'failed',
      message,
      answer_markdown: message,
      report_pages: job.report_pages ?? prior.report_pages,
      tables_done: job.tables_done ?? prior.tables_done,
      tables_total: job.tables_total ?? prior.tables_total,
    };
    results[found.entryIndex] = entry;
    return { ...response, answer_markdown: message, tool_results: results };
  }

  const finished = finishedPayloadFromClientDeckJob(job);
  if (!finished) {
    const line = clientDeckProgressLine(job);
    const pages = job.report_pages;
    const status = String(job.status || 'pending');
    const running = status === 'running' || status === 'pending';
    // Mid-run copy is stage progress only (tables → insights → PowerPoint).
    // Draft "Report pages: N" counts look finished while the job is still live;
    // Report pages land atomically after narrative (TEN-240 / TEN-244).
    // "Ask me to continue" is for stalled/failed polls, not live progress.
    const answer = [line, running ? '' : 'Ask me to continue when you want the PowerPoint file.']
      .filter(Boolean)
      .join('\n');
    entry.result = {
      ...prior,
      ok: true,
      pending: true,
      // Keep the live job status/stage/counters so status tooling and the card agree.
      status: status === 'running' ? 'running' : 'pending',
      stage: job.stage ?? prior.stage,
      message: line,
      progress_message: line,
      answer_markdown: answer,
      report_pages: pages ?? prior.report_pages,
      tables_done: job.tables_done ?? prior.tables_done,
      tables_total: job.tables_total ?? prior.tables_total,
      n_saved_tables: job.n_saved_tables ?? prior.n_saved_tables,
      insights_done: job.insights_done ?? prior.insights_done,
      insights_total: job.insights_total ?? prior.insights_total,
      updated_at: job.updated_at ?? prior.updated_at,
      created_at: job.created_at ?? prior.created_at,
      live: clientDeckJobIsLive(job),
      run_id: found.jobId,
      job_id: found.jobId,
      procedure: 'build_client_deck',
      deliver_exports: false,
    };
    delete (entry.result as { exports?: unknown }).exports;
    results[found.entryIndex] = entry;
    return { ...response, answer_markdown: answer, tool_results: results };
  }

  const payload = finished;
  const exports =
    payload.exports && typeof payload.exports === 'object'
      ? (payload.exports as Record<string, unknown>)
      : null;
  const key = String(payload.key || exports?.key || '').trim();
  const exportId = String(payload.export_id || exports?.export_id || '').trim();
  const filename =
    String(payload.filename || exports?.filename || 'client-deck.pptx').trim() ||
    'client-deck.pptx';
  const merged: Record<string, unknown> = {
    ...prior,
    ...payload,
    ok: true,
    pending: false,
    status: 'complete',
    procedure: 'build_client_deck',
    deliver_exports: Boolean(key || exportId),
    job_id: found.jobId,
    run_id: found.jobId,
    filename,
  };
  if (exportId) merged.export_id = exportId;
  if (key) {
    merged.key = key;
    merged.exports = {
      filename,
      key,
      expires_in: Number(payload.expires_in || exports?.expires_in || 900),
      media_type: String(
        payload.media_type ||
          exports?.media_type ||
          'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      ),
      ...(exportId ? { export_id: exportId } : {}),
    };
  } else if (exportId) {
    merged.exports = { filename, export_id: exportId };
  } else {
    delete merged.exports;
  }
  // Coerce string counts from some poll gateways.
  const slides = asPositiveCount(merged.n_slides);
  if (slides) merged.n_slides = slides;
  const pages = asPositiveCount(merged.report_pages);
  if (pages) merged.report_pages = pages;
  merged.answer_markdown = answerFromClientDeckResult(merged);
  entry.result = merged;
  const patched: AgentLoopToolResult & {
    downloads?: Array<{ filename: string; key: string; expires: number }>;
  } = { ...entry };
  if (key) {
    patched.downloads = [{ filename, key, expires: Number(payload.expires_in || 900) }];
  }
  results[found.entryIndex] = patched;
  return {
    ...response,
    // Finished job must open the output card (continuing/ok from the turn).
    status: response.status === 'continuing' ? 'ok' : response.status,
    answer_markdown: String(merged.answer_markdown),
    tool_results: results,
  };
}

/**
 * Keep polling a pending deck job in the background so chat and Report can
 * refresh themselves without blocking the turn for follow-up questions.
 */
export async function watchClientDeckJobInBackground(
  response: AgentLoopResponse,
  opts?: {
    datasetId?: string | null;
    signal?: AbortSignal;
    onProgress?: (step: string, message: string) => void;
    onUpdate?: (next: AgentLoopResponse) => void;
    onReportPages?: (pages: number) => void;
  }
): Promise<AgentLoopResponse> {
  const found = pendingClientDeckFromToolResults(response.tool_results, opts?.datasetId);
  if (!found) return response;
  const datasetId = found.datasetId || String(opts?.datasetId || '').trim();
  if (!datasetId) return response;

  let latest = response;
  let lastPages = Number(
    (response.tool_results?.[found.entryIndex]?.result as { report_pages?: number } | undefined)
      ?.report_pages || 0
  );
  if (lastPages > 0) opts?.onReportPages?.(lastPages);

  let lastProgressKey = '';
  const job = await waitForClientDeckJob(datasetId, found.jobId, {
    signal: opts?.signal,
    onProgress: message => {
      opts?.onProgress?.('build_client_deck', message);
    },
    onJob: snapshot => {
      const pages = Number(snapshot.report_pages || 0);
      const progressKey = [
        String(snapshot.status || ''),
        String(snapshot.stage || ''),
        String(snapshot.tables_done || 0),
        String(snapshot.tables_total || 0),
        String(pages),
        String(snapshot.message || ''),
      ].join('|');
      const pagesGrew = pages > lastPages;
      if (pagesGrew) {
        lastPages = pages;
        opts?.onReportPages?.(pages);
      }
      // Refresh chat whenever progress moves — not only when Report pages grow.
      // Otherwise a silent 0/0 start never updates the turn until the poll ends.
      if (pagesGrew || progressKey !== lastProgressKey) {
        lastProgressKey = progressKey;
        latest = applyClientDeckJobSnapshot(response, snapshot, datasetId);
        opts?.onUpdate?.(latest);
      }
    },
  });
  if (!job) return latest;

  latest = applyClientDeckJobSnapshot(response, job, datasetId);
  opts?.onUpdate?.(latest);
  const finalPages = Number(
    (latest.tool_results?.[found.entryIndex]?.result as { report_pages?: number } | undefined)
      ?.report_pages ||
      job.report_pages ||
      0
  );
  if (finalPages > 0) opts?.onReportPages?.(finalPages);
  return latest;
}

/**
 * If the loop returned a pending client-deck job, check once (or briefly) and
 * return. Do not hold the chat turn for minutes — a stuck job must not block
 * follow-up questions. Ask the user to continue when the file is ready.
 * Use ``watchClientDeckJobInBackground`` to refresh chat/Report afterward.
 */
export async function resolvePendingClientDeckInResponse(
  response: AgentLoopResponse,
  opts?: {
    datasetId?: string | null;
    signal?: AbortSignal;
    onProgress?: (step: string, message: string) => void;
    /** When true, poll until complete (Report tab / resume). Chat turns stay quick. */
    waitForComplete?: boolean;
  }
): Promise<AgentLoopResponse> {
  const found = pendingClientDeckFromToolResults(response.tool_results, opts?.datasetId);
  if (!found) return response;
  const datasetId = found.datasetId || String(opts?.datasetId || '').trim();
  if (!datasetId) return response;

  const job = opts?.waitForComplete
    ? await waitForClientDeckJob(datasetId, found.jobId, {
        signal: opts?.signal,
        onProgress: message => opts?.onProgress?.('build_client_deck', message),
      })
    : await waitForClientDeckJob(datasetId, found.jobId, {
        signal: opts?.signal,
        // One quick look so a finished job still resolves; otherwise return pending.
        attempts: 2,
        intervalMs: 400,
        onProgress: message => opts?.onProgress?.('build_client_deck', message),
      });
  if (!job) return response;
  return applyClientDeckJobSnapshot(response, job, datasetId);
}

/** export_id / signed key from a finished build_client_deck tool result. */
export function clientDeckExportRef(
  results: AgentLoopToolResult[] | undefined
): { exportId: string; key: string; filename: string; downloadUrl: string } | null {
  if (!results?.length) return null;
  for (const entry of results) {
    const payload =
      entry?.result && typeof entry.result === 'object'
        ? (entry.result as Record<string, unknown>)
        : null;
    if (!payload) continue;
    if (!resultIsClientDeck(entry, payload)) {
      continue;
    }
    const exports =
      payload.exports && typeof payload.exports === 'object'
        ? (payload.exports as Record<string, unknown>)
        : null;
    const exportId = String(payload.export_id || exports?.export_id || '').trim();
    const key = String(payload.key || exports?.key || '').trim();
    const filename =
      String(payload.filename || exports?.filename || 'client-deck.pptx').trim() ||
      'client-deck.pptx';
    const downloadUrl = String(payload.download_url || exports?.download_url || '').trim();
    if (downloadUrl || key) return { exportId, key, filename, downloadUrl };
  }
  return null;
}

/**
 * Download the finished client deck again. Prefer the stored export_id (stable),
 * then the signed chat key, then rebuild from the Report via /export/deck.
 */
export async function exportClientDeckAgain(
  datasetId: string,
  results: AgentLoopToolResult[] | undefined,
  opts?: { onProgress?: (message: string) => void }
): Promise<void> {
  const ref = clientDeckExportRef(results);
  if (ref?.downloadUrl) {
    opts?.onProgress?.('Downloading PowerPoint…');
    const { downloadJobFile } = await import('@/lib/dataset-job');
    await downloadJobFile({ download_url: ref.downloadUrl, filename: ref.filename }, ref.filename);
    return;
  }
  if (ref?.key) {
    opts?.onProgress?.('Downloading PowerPoint…');
    const { openSignedDownload } = await import('@/lib/excel-download');
    await openSignedDownload({ filename: ref.filename, key: ref.key });
    return;
  }
  opts?.onProgress?.('Building the PowerPoint file…');
  const { exportOfficeDeckAndDownload } = await import('@/lib/office-deck-job');
  await exportOfficeDeckAndDownload(datasetId, 'client-deck', { fill_report: false }, opts);
}
