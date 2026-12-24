import { apiClient } from '@/lib/api-client';
import type { AnalysisReport, AnalyzeResponse } from '@/lib/analysis-report-types';
import { ANALYSIS_LABELS, type AnalysisKey } from '@/lib/analysis-definitions';
import { getDatasetIdFromTab } from '@/lib/workspace-dataset';
import { isRetiredFromUi, retiredFromUiUserMessage } from '@/lib/retired-from-ui';
import { openAnalysisResultTab } from '@/lib/open-analysis-result-tab';
import { reportWithBannerBookRows } from '@/lib/stored-report-display';
import { useTabsStore, ViewType, type AgentAnalysisHistoryEntry } from '@/stores/tabs-store';

export type ProvenanceTraceState =
  | { kind: 'unknown' }
  | { kind: 'complete' }
  | { kind: 'unavailable'; reason: string };

export const PLUGIN_UNVERIFIED_STATEMENT =
  'Plugin output is unverified. These numbers cannot be traced to the rows they came from.';

export function provenanceTraceState(provenance: unknown): ProvenanceTraceState {
  if (provenance === undefined || provenance === null || typeof provenance !== 'object') {
    return { kind: 'unknown' };
  }
  const p = provenance as Record<string, unknown>;
  const bitsets = p.origin_bitsets;
  if (
    p.provenance_scope === 'per_origin' &&
    bitsets &&
    typeof bitsets === 'object' &&
    Object.keys(bitsets as object).length > 0
  ) {
    return { kind: 'complete' };
  }
  const unavailable = p.provenance_unavailable;
  if (typeof unavailable === 'string' && unavailable.trim()) {
    return { kind: 'unavailable', reason: unavailable.trim() };
  }
  const miss = p.row_uid_bitset_miss_count;
  const bitset = p.row_uid_bitset;
  if (typeof miss === 'number' && miss > 0) {
    return { kind: 'unavailable', reason: 'unknown_row_uids' };
  }
  if (typeof bitset === 'string' && bitset && (miss == null || miss === 0)) {
    return { kind: 'complete' };
  }
  return { kind: 'unknown' };
}

export function provenanceBannerText(state: ProvenanceTraceState): string | null {
  if (state.kind === 'unknown') {
    return (
      'Traceability unknown. This run has no stored provenance. ' +
      'Numbers cannot be traced to the rows they came from.'
    );
  }
  if (state.kind === 'unavailable') {
    if (state.reason === 'multi_origin') {
      return (
        'This table combines more than one file. ' +
        'Some rows are not cited against a source file, so the trace is incomplete.'
      );
    }
    return (
      `Provenance unavailable: ${state.reason}. ` +
      'These numbers should not be trusted as a complete row set.'
    );
  }
  return null;
}

export function canRevealConsumedRows(provenance: unknown): boolean {
  return provenanceTraceState(provenance).kind === 'complete';
}

function traceableProvenance(value: unknown): Record<string, unknown> | null {
  if (Array.isArray(value)) {
    const stamps = value.filter(
      item => item && typeof item === 'object' && provenanceTraceState(item).kind !== 'unknown'
    );
    return stamps.length === 1 ? (stamps[0] as Record<string, unknown>) : null;
  }
  if (value && typeof value === 'object' && provenanceTraceState(value).kind !== 'unknown') {
    return value as Record<string, unknown>;
  }
  return null;
}

/** The stamp the report should show. A stored result stamp wins over an empty wrapper. */
export function displayedProvenance(
  provenance: unknown,
  result?: unknown
): Record<string, unknown> | null {
  const direct = traceableProvenance(provenance);
  if (direct) return direct;
  const nested =
    result && typeof result === 'object'
      ? (result as { provenance?: unknown }).provenance
      : undefined;
  return traceableProvenance(nested);
}

/** v2 streams the procedure name, not run_analysis. The stored run still has the stamp. */
export function storedRunIdToHydrate(entry: {
  name?: unknown;
  analysis_type?: unknown;
  procedure?: unknown;
  run_id?: unknown;
  result?: { result?: unknown; run_id?: unknown } | null;
}): string | null {
  const runId = String(entry.run_id || entry.result?.run_id || '').trim();
  if (!runId || entry.result?.result) return null;
  const name = String(entry.name || '');
  const toolOnly =
    name === 'read_data' ||
    name === 'data_edit' ||
    name === 'import_file' ||
    name === 'ask_clarifying_question' ||
    name === 'start_prep_playbook' ||
    name === 'run_data_quality_scan';
  let analysis = String(entry.analysis_type || entry.procedure || '');
  if (!analysis && name && name !== 'run_analysis' && !toolOnly) analysis = name;
  if (name !== 'run_analysis' && !analysis) return null;
  return runId;
}

export function sourceRowsUsedLabel(
  exclusion?: { rows_used?: number; rows_total?: number } | null,
  _datasetRows?: number
): string | null {
  const used = exclusion?.rows_used;
  if (typeof used !== 'number') return null;
  return `Base ${used.toLocaleString()}`;
}

export type RSyntaxVerificationKind =
  | 'verified'
  | 'verified_in_ci'
  | 'not_verified'
  | 'unknown'
  | 'pending';

export type RSyntaxVerification = {
  kind: RSyntaxVerificationKind;
  reason?: string;
  statement?: string;
  build_id?: string;
  delta?: { f?: number; df_between?: number; df_within?: number; n?: number };
};

export function rSyntaxVerificationState(value: unknown): RSyntaxVerification {
  if (!value || typeof value !== 'object') {
    return {
      kind: 'unknown',
      reason: 'missing',
      statement: 'R syntax reproduction unknown.',
    };
  }
  const v = value as Record<string, unknown>;
  if (
    v.kind === 'verified' ||
    v.kind === 'verified_in_ci' ||
    v.kind === 'not_verified' ||
    v.kind === 'unknown' ||
    v.kind === 'pending'
  ) {
    return {
      kind: v.kind,
      reason: typeof v.reason === 'string' ? v.reason : undefined,
      statement: typeof v.statement === 'string' ? v.statement : undefined,
      build_id: typeof v.build_id === 'string' ? v.build_id : undefined,
      delta: v.delta as RSyntaxVerification['delta'],
    };
  }
  return {
    kind: 'unknown',
    reason: 'missing',
    statement: 'R syntax reproduction unknown.',
  };
}

export function rSyntaxBadgeText(value: unknown): { kind: RSyntaxVerificationKind; text: string } {
  const state = rSyntaxVerificationState(value);
  if (state.kind === 'verified') {
    return { kind: 'verified', text: state.statement || 'R syntax reproduced F, df and n.' };
  }
  if (state.kind === 'verified_in_ci') {
    return {
      kind: 'verified_in_ci',
      text: state.statement || 'This syntax reproduced against a reference dataset on this build.',
    };
  }
  if (state.kind === 'not_verified') {
    return {
      kind: 'not_verified',
      text: state.statement || 'Generated R does not reproduce the engine result.',
    };
  }
  if (state.kind === 'pending') {
    return { kind: 'pending', text: state.statement || 'Checking the R syntax.' };
  }
  if (state.reason === 'verify_failed' || state.reason === 'timeout') {
    return { kind: 'unknown', text: 'R check unavailable' };
  }
  return {
    kind: 'unknown',
    text: state.statement || 'R syntax reproduction unknown.',
  };
}

/** Poll interval. The verify function timeout is 180s, so the report waits past a cold start. */
export const R_CHECK_POLL_MS = 2000;

/** After this many polls the badge says still checking instead of giving up. */
export const R_CHECK_STILL_AFTER = 30;

/** How many polls the report waits before the badge says the check is unavailable. */
export const R_CHECK_POLL_LIMIT = 90;

export function rCheckPhase(polls: number): 'checking' | 'still' | 'unavailable' {
  if (polls >= R_CHECK_POLL_LIMIT) return 'unavailable';
  if (polls >= R_CHECK_STILL_AFTER) return 'still';
  return 'checking';
}

export function rCheckFinished(value: unknown): boolean {
  const state = rSyntaxVerificationState(value);
  return state.kind !== 'pending';
}

export type StoredAnalysisRun = {
  id: string;
  dataset_id: string;
  op: string;
  created_at: string;
  report: AnalysisReport;
  result: Record<string, unknown>;
  provenance?: Record<string, unknown> | null;
  body?: Record<string, unknown> | null;
  status?: string;
  /** Why a worker run failed. The run row carries it; the result is empty. */
  error?: string;
};

/** A run the worker is still filling. A run with no status is a finished, older one. */
export function storedRunIsPending(run: { status?: string } | null | undefined): boolean {
  const status = String(run?.status || '').toLowerCase();
  return status === 'pending' || status === 'running';
}

/** A finished run: complete, or an older run with no status. Pending and failed are not. */
export function storedRunIsFinished(run: { status?: string } | null | undefined): boolean {
  const status = String(run?.status || '').toLowerCase();
  return !status || status === 'complete';
}

/** "12 of 28 tables" while a worker run builds, from what the worker wrote on the run. */
export function storedRunProgress(run: { result?: unknown } | null | undefined): string {
  const result =
    run?.result && typeof run.result === 'object' ? (run.result as Record<string, unknown>) : {};
  const message = typeof result.progress_message === 'string' ? result.progress_message.trim() : '';
  if (message) return message;
  const done = Number(result.tables_done);
  const total = Number(result.tables_total);
  if (Number.isFinite(done) && Number.isFinite(total) && total > 0) {
    return `${Math.max(0, Math.min(done, total))} of ${total} tables`;
  }
  return '';
}

/** First poll delay while a run is still pending (TEN-272 backoff). */
export const ANALYSIS_RUN_POLL_MS = 1000;

/** Cap for exponential backoff between pending-run polls. */
export const ANALYSIS_RUN_POLL_MAX_MS = 10_000;

/** Give a cold worker enough room before the UI gives up. */
export const ANALYSIS_RUN_POLL_LIMIT = 90;

/** Delay before the next poll after `attempt` pending responses (0-based). */
export function analysisRunPollDelay(
  attempt: number,
  opts?: { initialMs?: number; maxMs?: number }
): number {
  const initial = opts?.initialMs ?? ANALYSIS_RUN_POLL_MS;
  const max = opts?.maxMs ?? ANALYSIS_RUN_POLL_MAX_MS;
  if (initial <= 0) return 0;
  const exp = Math.max(0, Math.floor(attempt));
  return Math.min(initial * 2 ** exp, max);
}

/** Row from GET /datasets/{id}/runs. The report lives on the full run. */
export type AnalysisRunSummary = {
  id: string;
  dataset_id: string;
  op: string;
  created_at: string;
  title: string;
  status?: string;
  who?: string;
};

const RUNS_TTL_MS = 30_000;
const recentRuns = new Map<string, { at: number; runs: AnalysisRunSummary[] }>();
const inflightRuns = new Map<string, Promise<AnalysisRunSummary[]>>();

export async function listDatasetAnalysisRuns(
  datasetId: string,
  opts?: { fresh?: boolean }
): Promise<AnalysisRunSummary[]> {
  if (!opts?.fresh) {
    const hit = recentRuns.get(datasetId);
    if (hit && Date.now() - hit.at < RUNS_TTL_MS) return hit.runs;
  }
  const pending = inflightRuns.get(datasetId);
  if (pending) return pending;
  const request = (async () => {
    const collected: AnalysisRunSummary[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 20; page += 1) {
      const res = await apiClient.datasets.analyze.listRuns(datasetId, cursor);
      const rows = Array.isArray(res) ? res : ((res as { runs?: unknown[] })?.runs ?? []);
      for (const row of rows) {
        const summary = normalizeAnalysisRunSummary(row);
        if (summary) collected.push(summary);
      }
      const next = Array.isArray(res)
        ? undefined
        : (res as { next_cursor?: string | null }).next_cursor;
      if (!next) break;
      cursor = String(next);
    }
    recentRuns.set(datasetId, { at: Date.now(), runs: collected });
    return collected;
  })().finally(() => {
    if (inflightRuns.get(datasetId) === request) inflightRuns.delete(datasetId);
  });
  inflightRuns.set(datasetId, request);
  return request;
}

export async function recheckAnalysisRun(runId: string): Promise<RSyntaxVerification | null> {
  try {
    const body = await apiClient.datasets.analyze.recheckR(runId);
    return rSyntaxVerificationState(body?.r_syntax_verification);
  } catch {
    return {
      kind: 'unknown',
      reason: 'verify_failed',
      statement: 'R check unavailable.',
    };
  }
}

/** Failures that must stop Tables polling instead of looking like "still building" (TEN-273 C7). */
export function isHardAnalysisRunFetchError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const status = Number((error as { status?: number }).status || 0);
  if (status === 413 || status === 401 || status === 403) return true;
  const message = String((error as { message?: string }).message || '').toLowerCase();
  return (
    message.includes('response_too_large') ||
    message.includes('too large to send in one piece') ||
    message.includes('request entity too large')
  );
}

/**
 * Lambda replies over the guard limit come back as HTTP 200
 * `{ status: "external", result_url }`. The analysis-run poll uses apiClient,
 * which does not follow that envelope. Leaving it unread keeps Tables on the
 * opening loader (TEN-156).
 */
async function followExternalAnalysisRun(row: unknown): Promise<unknown> {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  const record = row as { status?: unknown; result_url?: unknown; book_url?: unknown };
  if (String(record.status || '').toLowerCase() !== 'external') return row;
  const url = String(record.result_url || record.book_url || '').trim();
  if (!url) return row;
  const response = await fetch(url, { method: 'GET', cache: 'no-store' });
  if (!response.ok) {
    const err = new Error('That table result could not be loaded. Try again.');
    (err as Error & { status?: number }).status = response.status || 502;
    throw err;
  }
  const text = await response.text();
  if (!text.trim()) return null;
  return JSON.parse(text) as unknown;
}

export async function fetchAnalysisRun(
  runId: string,
  options?: { reportFilter?: string | null; signal?: AbortSignal }
): Promise<StoredAnalysisRun | null> {
  try {
    const filter = String(options?.reportFilter || '').trim();
    const init = options?.signal ? { signal: options.signal } : undefined;
    let row: unknown;
    if (filter) {
      // flowJson keeps the report-filter query on the same path the canvas already uses.
      const { flowJson } = await import('@/lib/flow-api');
      const path = `/datasets/analysis-runs/${encodeURIComponent(runId)}?report_filter=${encodeURIComponent(filter)}`;
      row = init ? await flowJson<unknown>(path, init) : await flowJson<unknown>(path);
    } else {
      row = init
        ? await apiClient.datasets.analyze.get(runId, init)
        : await apiClient.datasets.analyze.get(runId);
    }
    row = await followExternalAnalysisRun(row);
    return hydrateStoredAnalysisRun(row, init);
  } catch (error) {
    if (options?.signal?.aborted) throw error;
    // A 413 / auth failure must surface so the preview stops spinning (TEN-273 C7).
    if (isHardAnalysisRunFetchError(error)) {
      const { formatApiErrorMessage } = await import('@/lib/api-error');
      const err = new Error(
        formatApiErrorMessage(error) ||
          'That result is too large to open. Narrow the banner or try again.'
      );
      (err as Error & { status?: number }).status = Number(
        (error as { status?: number }).status || 413
      );
      throw err;
    }
    return null;
  }
}

/** Wait until a pending analysis run is complete or failed. */
export async function waitForAnalysisRun(
  runId: string,
  opts?: {
    intervalMs?: number;
    maxIntervalMs?: number;
    attempts?: number;
    signal?: AbortSignal;
    /** Called with each poll that finds the run still building (for "12 of 28 tables"). */
    onPending?: (run: StoredAnalysisRun) => void;
  }
): Promise<StoredAnalysisRun | null> {
  const initialMs = opts?.intervalMs ?? ANALYSIS_RUN_POLL_MS;
  const maxMs = opts?.maxIntervalMs ?? ANALYSIS_RUN_POLL_MAX_MS;
  const attempts = opts?.attempts ?? ANALYSIS_RUN_POLL_LIMIT;
  for (let i = 0; i < attempts; i += 1) {
    if (opts?.signal?.aborted) return null;
    const run = await fetchAnalysisRun(runId, { signal: opts?.signal });
    // Stop as soon as the run leaves pending — no further GETs (TEN-272).
    if (run && !storedRunIsPending(run)) return run;
    if (run) opts?.onPending?.(run);
    if (i + 1 >= attempts) return run;
    const delayMs = analysisRunPollDelay(i, { initialMs, maxMs });
    await new Promise<void>(resolve => {
      const timer = setTimeout(resolve, delayMs);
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

export async function openStoredAnalysisRun(run: StoredAnalysisRun): Promise<void> {
  const envelope: AnalyzeResponse = {
    result: run.result,
    report: run.report,
    run_id: run.id,
    provenance: run.provenance ?? undefined,
  };
  openAnalysisResultTab({
    op: run.op,
    envelope,
    parameters: { ...(run.body ?? {}), run_id: run.id },
    sourceDatasetId: run.dataset_id,
  });
}

export async function openAnalysisRunById(runId: string): Promise<boolean> {
  const run = await fetchAnalysisRun(runId);
  if (!run) return false;
  await openStoredAnalysisRun(run);
  return true;
}

/** Label for Saved analyses. A banner keeps the stub × banner title, not the procedure name. */
export function savedRunDisplayTitle(
  op: string,
  report?: { meta?: { title?: string; subtitle?: string } } | null
): string {
  const raw = op.replace(/_/g, ' ').toLowerCase();
  const catalog = ANALYSIS_LABELS[op as AnalysisKey] || '';
  const title = (report?.meta?.title || '').trim();
  const folded = title.replace(/_/g, ' ').toLowerCase();
  const generic =
    !title ||
    folded === raw ||
    folded === op.toLowerCase() ||
    title === catalog ||
    (Boolean(catalog) && (title.startsWith(`${catalog} (`) || title.startsWith(`${catalog} —`)));
  if (!generic) return title;
  const subtitle = (report?.meta?.subtitle || '').trim();
  const subtitleFolded = subtitle.replace(/_/g, ' ').toLowerCase();
  if (subtitle && subtitleFolded !== raw && subtitle !== catalog) return subtitle;
  return catalog || op.replace(/_/g, ' ');
}

function catalogRunTitle(op: string, stored?: string): string {
  const raw = op.replace(/_/g, ' ');
  const title = (stored || '').trim();
  const folded = title.toLowerCase();
  if (title && folded !== raw.toLowerCase() && folded !== op.toLowerCase()) return title;
  return ANALYSIS_LABELS[op as AnalysisKey] || raw;
}

/** Link a completed run to the source dataset spreadsheet tab (in-session list). */
export function appendAnalysisRunToDatasetTab(params: {
  sourceDatasetId: string;
  op: string;
  runId?: string;
  report: AnalysisReport;
}): void {
  recentRuns.delete(params.sourceDatasetId);
  const { tabs, updateTab } = useTabsStore.getState();
  const sheetTab = tabs.find(
    t => t.type === ViewType.SPREADSHEET && getDatasetIdFromTab(t) === params.sourceDatasetId
  );
  if (!sheetTab?.data) return;

  const entry: AgentAnalysisHistoryEntry = {
    id: params.runId ?? `local-${Date.now()}`,
    createdAt: params.report.meta.generated_at || new Date().toISOString(),
    analysisType: params.op,
    content: params.report.summary || params.report.meta.title,
    title: savedRunDisplayTitle(params.op, params.report),
    subtitle: params.report.meta.subtitle,
    runId: params.runId,
  };

  const prev = sheetTab.data.analysisHistory ?? [];
  if (params.runId && prev.some(e => e.runId === params.runId)) return;

  updateTab(sheetTab.id, {
    data: {
      ...sheetTab.data,
      analysisHistory: [entry, ...prev].slice(0, 30),
    },
  });
}

function stubReportForOp(op: string, createdAt: string): AnalysisReport {
  const title = catalogRunTitle(op);
  const summary = isRetiredFromUi(op)
    ? retiredFromUiUserMessage(op)
    : 'This saved run has no stored report. The original output cannot be reconstructed from the list entry.';
  return {
    meta: {
      analysis_key: op,
      title,
      subtitle: '',
      generated_at: createdAt || new Date().toISOString(),
      rows_dataset: 0,
    },
    summary,
    metrics: [],
    tables: [],
    trust: { notes: [], warnings: [] },
  };
}

export function normalizeAnalysisRunSummary(row: unknown): AnalysisRunSummary | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const id = String(r.id ?? '');
  const dataset_id = String(r.dataset_id ?? '');
  const op = String(r.op ?? '');
  if (!id || !dataset_id || !op) return null;
  const storedTitle = String(r.title ?? '').trim();
  return {
    id,
    dataset_id,
    op,
    created_at: String(r.created_at ?? ''),
    title: catalogRunTitle(op, storedTitle),
    status: r.status == null || r.status === '' ? undefined : String(r.status),
    who: String(r.who ?? '').trim() || undefined,
  };
}

export function normalizeStoredAnalysisRun(row: unknown): StoredAnalysisRun | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const id = String(r.id ?? '');
  const dataset_id = String(r.dataset_id ?? '');
  const op = String(r.op ?? '');
  if (!id || !dataset_id || !op) return null;
  const created_at = String(r.created_at ?? '');
  const report = r.report as AnalysisReport | undefined;
  const result = (r.result as Record<string, unknown>) ?? {};
  const storedReport = report?.meta ? report : stubReportForOp(op, created_at);
  return {
    id,
    dataset_id,
    op,
    created_at,
    report: reportWithBannerBookRows(storedReport, result),
    result,
    provenance: displayedProvenance(r.provenance, r.result),
    body:
      r.body && typeof r.body === 'object'
        ? (r.body as Record<string, unknown>)
        : r.request_body && typeof r.request_body === 'object'
          ? (r.request_body as Record<string, unknown>)
          : null,
    status: r.status == null || r.status === '' ? undefined : String(r.status),
    ...(typeof r.error === 'string' && r.error.trim() ? { error: r.error.trim() } : {}),
  };
}

/** Follow an offloaded book, then refill table rows the wire slim removed. */
export async function hydrateStoredAnalysisRun(
  row: unknown,
  options?: { signal?: AbortSignal }
): Promise<StoredAnalysisRun | null> {
  const run = normalizeStoredAnalysisRun(row);
  if (!run) return null;
  const result = run.result;
  const status = String(result.status || '').toLowerCase();
  const bookUrl = String(result.book_url || result.result_url || '').trim();
  if (status !== 'external' || !bookUrl) return run;
  const { fetchExternalTableBook } = await import('@/lib/tables-async');
  const book = await fetchExternalTableBook({ ...result, book_url: bookUrl }, options);
  if (!row || typeof row !== 'object') return run;
  return normalizeStoredAnalysisRun({ ...(row as Record<string, unknown>), result: book });
}

/** The stream keeps the summary and the run id. The stored run still has every table. */
export function attachStoredRuns(results: unknown, runs: StoredAnalysisRun[]): unknown {
  if (!Array.isArray(results) || !runs.length) return results;
  const byId = new Map(runs.map(run => [run.id, run]));
  return results.map(item => {
    if (!item || typeof item !== 'object') return item;
    const record = item as Record<string, unknown>;
    const nested = record.result as { run_id?: unknown } | undefined;
    const id = String(record.run_id || nested?.run_id || '');
    const stored = byId.get(id);
    if (!stored) return item;
    const status = String(stored.status || '').toLowerCase();
    const priorSummary =
      record.summary && typeof record.summary === 'object'
        ? (record.summary as Record<string, unknown>)
        : {};
    // TEN-269: surface the worker failure with the real reason for Retry.
    if (status === 'failed') {
      const book =
        stored.result && typeof stored.result === 'object'
          ? (stored.result as Record<string, unknown>)
          : {};
      const detail = String(
        stored.error || book.error || book.message || 'The analysis did not finish.'
      ).trim();
      return {
        ...record,
        ok: false,
        error: detail,
        analysis_type: stored.op || record.analysis_type,
        procedure: stored.op || record.procedure,
        summary: { ...priorSummary, pending: false, line: detail, error: detail },
        result: {
          ok: false,
          pending: false,
          status: 'failed',
          run_id: stored.id,
          error: detail,
          answer_markdown: detail,
          analysis_type: stored.op || record.analysis_type,
          procedure: stored.op || record.procedure,
        },
      };
    }
    // A run the worker is still filling has no tables yet. Keep the card building, with how far
    // the worker is, rather than a saved output with nothing in it.
    if (storedRunIsPending(stored)) {
      const progress = storedRunProgress(stored);
      return {
        ...record,
        summary: {
          ...priorSummary,
          pending: true,
          ...(progress ? { progress_message: progress } : {}),
        },
      };
    }
    const envelope = analysisEnvelopeFromStoredRun(
      stored,
      nested && typeof nested === 'object' ? nested : null
    );
    const finished = status === 'complete';
    const rebuilt = finished ? summaryFromStoredRun(stored, priorSummary) : priorSummary;
    return {
      ...record,
      ok: true,
      analysis_type: stored.op || record.analysis_type,
      procedure: stored.op || record.procedure,
      ...(Object.keys(rebuilt).length ? { summary: rebuilt } : {}),
      result: envelope,
    };
  });
}

/** Prefer the finished report/book lead over a stale pending summary (TEN-192). */
function summaryFromStoredRun(
  stored: StoredAnalysisRun,
  prior: Record<string, unknown>
): Record<string, unknown> {
  const report =
    stored.report && typeof stored.report === 'object'
      ? (stored.report as Record<string, unknown>)
      : {};
  const book =
    stored.result && typeof stored.result === 'object'
      ? (stored.result as Record<string, unknown>)
      : {};
  const answer =
    (typeof report.answer === 'string' && report.answer_from_result === true
      ? report.answer
      : '') ||
    (typeof report.answer === 'string' ? report.answer : '') ||
    '';
  const letter =
    (typeof book.letter_test === 'string' && book.letter_test.trim()) ||
    (typeof prior.letter_test === 'string' && prior.letter_test.trim()) ||
    '';
  const catalogTitle =
    typeof (report.meta as { title?: unknown } | undefined)?.title === 'string'
      ? String((report.meta as { title?: string }).title).trim()
      : '';
  const priorTitle = typeof prior.title === 'string' ? prior.title.trim() : '';
  const bookTitle = typeof book.title === 'string' ? book.title.trim() : '';
  // A stored report title that is only the analysis name must not replace the
  // finding already on the chat card (TEN-292 C3/C6).
  const catalogOnly =
    Boolean(catalogTitle) && !/\d/.test(catalogTitle) && catalogTitle.split(/\s+/).length <= 6;
  const title =
    bookTitle ||
    (catalogOnly && priorTitle && /\d/.test(priorTitle) ? priorTitle : '') ||
    catalogTitle ||
    priorTitle;
  const line =
    answer.trim() ||
    (typeof book.lead === 'string' && book.lead.trim()) ||
    (typeof prior.line === 'string' && !/pending|building the table|banner_table/i.test(prior.line)
      ? prior.line
      : '');
  const themes = Array.isArray(book.themes) ? book.themes : prior.themes;
  return {
    ...prior,
    pending: false,
    ...(line ? { line } : { line: '' }),
    ...(title ? { title } : {}),
    ...(letter ? { letter_test: letter } : {}),
    ...(Array.isArray(themes) && themes.length ? { themes } : {}),
    ...(typeof book.audience_label === 'string' ? { audience_label: book.audience_label } : {}),
    ...(typeof book.audience_n === 'number' ? { audience_n: book.audience_n } : {}),
    ...(typeof book.weight_phrase === 'string' ? { weight_phrase: book.weight_phrase } : {}),
  };
}

export function analysisEnvelopeFromStoredRun(
  stored: StoredAnalysisRun,
  prior?: Record<string, unknown> | null
): Record<string, unknown> {
  const previous = prior ?? {};
  return {
    ...previous,
    ok: true,
    pending: false,
    status: 'complete',
    analysis_type: stored.op || previous.analysis_type,
    request_body: stored.body || previous.request_body,
    result: stored.result,
    report: stored.report,
    run_id: stored.id,
    provenance: stored.provenance ?? previous.provenance,
  };
}

export function formatRunLabel(run: {
  op: string;
  title?: string;
  report?: { meta?: { title?: string; subtitle?: string } };
}): string {
  const title = catalogRunTitle(run.op, run.title || run.report?.meta?.title);
  const sub = run.report?.meta?.subtitle;
  if (!sub || sub === title) return title;
  return `${title} · ${sub}`;
}

export function formatRunTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
