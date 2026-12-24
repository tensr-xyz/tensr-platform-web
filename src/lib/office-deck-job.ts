import { flowJson } from '@/lib/flow-api';
import { downloadJobFile } from '@/lib/dataset-job';

const OFFICE_DECK_POLL_MS = 1500;
/** ~5 minutes for large report-ordered decks on the 180s worker. */
const OFFICE_DECK_POLL_LIMIT = 200;
/** Fail when markets/tables/message have not moved (matches API ~2 min reclaim). */
const OFFICE_DECK_NO_PROGRESS_MS = 120_000;
/** Never call a job stalled while the server wrote within this window. */
const OFFICE_DECK_LIVE_FLOOR_MS = 60_000;

export type OverviewBuiltCopy = {
  value: string;
  label: string;
  filename?: string;
  export_id?: string;
  download_url?: string;
};

export type OverviewFailedMarket = { value: string; label: string; reason?: string };

export type OfficeDeckJobSnapshot = {
  ok?: boolean;
  job_id?: string;
  status?: string;
  stage?: string;
  message?: string;
  tables_done?: number;
  tables_total?: number;
  markets_done?: number;
  markets_total?: number;
  market_value?: string;
  market_label?: string;
  queue_position?: number;
  queue_total?: number;
  blocked_by_label?: string;
  blocked_by_kind?: string;
  /** Markets whose decks are built and saved (one overview build, many worker runs). */
  done_values?: string[];
  done_copies?: OverviewBuiltCopy[];
  /** Markets that did not build; Retry rebuilds just these. */
  failed_markets?: OverviewFailedMarket[];
  export_id?: string;
  filename?: string;
  download_url?: string;
  error?: string;
  created_at?: string;
  updated_at?: string;
  age_seconds?: number;
  result?: Record<string, unknown>;
};

/**
 * The request body for a report deck. `exactDocument` is Slides → Download PPTX: the pages
 * as the author sees and edited them. Without it the deck is rebuilt from saved tables.
 * `reportFilter` (TEN-152) re-runs every table on the respondents the report filter keeps.
 */
export function reportDeckBody(input: {
  specIds: string[];
  outputs: unknown[];
  reportDocument: Record<string, unknown>;
  name: string;
  template?: string;
  templateName?: string;
  exactDocument?: boolean;
  /** Respondent picks already applied on screen; codes only, never labels. */
  reportFilter?: unknown;
}): Record<string, unknown> {
  const filter = reportFilterExportField(input.reportFilter);
  return {
    // Only the tables the pages show are read for an exact export.
    spec_ids: input.exactDocument ? [] : input.specIds,
    outputs: input.outputs,
    report_document: input.reportDocument,
    ...(input.exactDocument ? { exact_document: true } : {}),
    name: input.name,
    ...(input.template ? { template_base64: input.template } : {}),
    ...(input.templateName ? { template_name: input.templateName } : {}),
    ...filter,
  };
}

/** Body field for deck / banner-book export when a report filter is in force. */
export function reportFilterExportField(raw: unknown): { report_filter?: unknown } {
  if (raw == null || raw === '' || raw === false) return {};
  if (Array.isArray(raw)) {
    return raw.length ? { report_filter: raw } : {};
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      return Array.isArray(parsed) && parsed.length ? { report_filter: parsed } : {};
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object') {
    const picks = (raw as { filters?: unknown }).filters;
    if (Array.isArray(picks) && picks.length) return { report_filter: picks };
  }
  return {};
}

export type DeckExportMode =
  | { kind: 'slides' }
  | { kind: 'tables' }
  | { kind: 'empty'; reason: 'no_pages' | 'nothing_saved' };

/**
 * Which deck a Download builds. Slides → Download always exports the pages on screen.
 * Overview → Client deck → Download exports the Slides pages when there are any and
 * otherwise builds the deck from the saved tables, so it is never a dead end.
 */
export function deckExportMode(input: {
  exactDocument: boolean;
  slidesWhenPresent: boolean;
  pageCount: number;
  savedTables: number;
  outputs: number;
}): DeckExportMode {
  if (input.exactDocument) {
    return input.pageCount > 0 ? { kind: 'slides' } : { kind: 'empty', reason: 'no_pages' };
  }
  if (input.slidesWhenPresent && input.pageCount > 0) return { kind: 'slides' };
  if (input.savedTables > 0 || input.outputs > 0) return { kind: 'tables' };
  return { kind: 'empty', reason: 'nothing_saved' };
}

/** True when the job is waiting behind another export on the shared worker. */
export function officeDeckJobIsQueued(job: OfficeDeckJobSnapshot | null | undefined): boolean {
  if (!job) return false;
  if (String(job.stage || '').toLowerCase() === 'queued') return true;
  return Number(job.queue_position || 0) > 1;
}

/** Progress fingerprint so silent "Building…" lines still count as stuck. */
export function officeDeckProgressFingerprint(
  job: OfficeDeckJobSnapshot | null | undefined
): string {
  if (!job) return '';
  return [
    String(job.status || ''),
    String(job.stage || ''),
    String(job.tables_done || 0),
    String(job.tables_total || 0),
    String(job.markets_done || 0),
    String(job.markets_total || 0),
    String(job.market_value || ''),
    String(job.done_values?.length || 0),
    String(job.failed_markets?.length || 0),
    String(job.queue_position || 0),
    String(job.message || ''),
    String(job.updated_at || ''),
  ].join('|');
}

/** True when the job record was written recently enough that stall claims are wrong. */
export function officeDeckJobIsLive(
  job: OfficeDeckJobSnapshot | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!job) return false;
  const updated = String(job.updated_at || job.created_at || '').trim();
  if (!updated) return false;
  const stamp = Date.parse(updated.endsWith('Z') ? updated : `${updated}Z`);
  if (!Number.isFinite(stamp)) return false;
  return nowMs - stamp < OFFICE_DECK_LIVE_FLOOR_MS;
}

export function officeDeckStuckMessage(job: OfficeDeckJobSnapshot | null | undefined): string {
  if (officeDeckJobIsQueued(job)) {
    const place = Number(job?.queue_position || 0);
    const label = String(job?.blocked_by_label || 'export').trim() || 'export';
    if (place > 1) return `Queued behind ${label} · place ${place}`;
    return String(job?.message || 'Queued behind another export');
  }
  const marketsTotal = Number(job?.markets_total || 0);
  const marketsDone = Number(job?.markets_done || 0);
  if (marketsTotal > 0) {
    return (
      `The PowerPoint export made no progress for two minutes ` +
      `(still ${marketsDone} of ${marketsTotal} markets). Try again.`
    );
  }
  const tablesTotal = Number(job?.tables_total || 0);
  const tablesDone = Number(job?.tables_done || 0);
  if (tablesTotal > 0) {
    return (
      `The PowerPoint export made no progress for two minutes ` +
      `(still ${tablesDone} of ${tablesTotal} tables). Try again.`
    );
  }
  return (
    'The PowerPoint export made no progress for two minutes ' +
    '(the worker may have timed out, or another export was still running). Try again.'
  );
}

export type OverviewDeckProgress = {
  message: string;
  marketsDone?: number;
  marketsTotal?: number;
  marketValue?: string;
  marketLabel?: string;
  stage?: string;
  queuePosition?: number;
  queueTotal?: number;
  blockedByLabel?: string;
  /** Markets already built (kept even if a later one fails). */
  doneValues?: string[];
  doneCopies?: OverviewBuiltCopy[];
  failedMarkets?: OverviewFailedMarket[];
};

/** What a finished overview build leaves in the dialog. */
export type OverviewBuildOutcome = {
  jobId?: string;
  /** Some markets built and some did not. Built decks are kept. */
  partial: boolean;
  /** Download of every built deck (one pptx, or one zip). */
  exportId?: string;
  filename?: string;
  downloadUrl?: string;
  built: OverviewBuiltCopy[];
  failed: OverviewFailedMarket[];
};

/** The dialog's view of one poll of an overview job. */
export function overviewProgressFromJob(job: OfficeDeckJobSnapshot): OverviewDeckProgress {
  return {
    message: String(job.message || 'Building the PowerPoint file'),
    marketsDone: job.markets_done,
    marketsTotal: job.markets_total,
    marketValue: job.market_value,
    marketLabel: job.market_label,
    stage: job.stage,
    queuePosition: job.queue_position,
    queueTotal: job.queue_total,
    blockedByLabel: job.blocked_by_label,
    doneValues: job.done_values,
    doneCopies: job.done_copies,
    failedMarkets: job.failed_markets,
  };
}

/** Poll for a long many-market build: stalls are caught by the no-progress rule, not a clock. */
const OVERVIEW_POLL_LIMIT = 1200;

export type ReportExportPage = {
  id: string;
  title: string;
  section: string;
  tableSpecId?: string;
  /** Run-linked pages have no saved table id. Excel sections group them by this. */
  runId?: string;
};

export type ReportPageGroupKey = 'summary' | 'insights' | 'appendix' | 'other';

export type ReportPageGroup = {
  key: ReportPageGroupKey;
  label: string;
  pages: ReportExportPage[];
  /** Insights open by default; appendix collapsed. */
  defaultExpanded: boolean;
};

/** Map a stored Report page section onto the export picker groups. */
export function reportPageGroupKey(section: string, title: string): ReportPageGroupKey {
  const hay = `${section} ${title}`.toLowerCase();
  if (/exec|summary|study brief|study intro|context/.test(hay)) return 'summary';
  if (/insight|finding/.test(hay)) return 'insights';
  // Client decks store one slide per question under section Evidence (TEN-154).
  if (/appendix|question|evidence/.test(hay)) return 'appendix';
  return 'other';
}

/**
 * Section divider pages (title equals the section name, no live table) must not
 * appear in the export picker — they were counted as "Q1 · Appendix".
 * Executive summary is a real text slide (title often equals its section), so keep it.
 */
export function isExportableReportPage(page: {
  title: string;
  section: string;
  tableSpecId?: string;
  /** The page carries a table, chart, picture or a body of text, not just its heading. */
  hasContent?: boolean;
}): boolean {
  if (page.tableSpecId || page.hasContent) return true;
  const title = page.title.trim().toLowerCase();
  const section = page.section.trim().toLowerCase();
  if (!title) return false;
  // Text-only exec summary pages are slides, not section dividers.
  if (title === 'executive summary' || /exec(utive)?\s+summary/.test(title)) return true;
  if (section && title === section) return false;
  if (title === 'appendix' || title === 'insights' || title === 'summary') return false;
  return true;
}

/** True when a picker page belongs in the Summary group. */
export function isSummaryExportPage(page: { title: string; section: string }): boolean {
  return reportPageGroupKey(page.section, page.title) === 'summary';
}

/** True when a picker page belongs in the Appendix group. */
export function isAppendixExportPage(page: { title: string; section: string }): boolean {
  return reportPageGroupKey(page.section, page.title) === 'appendix';
}

/**
 * True for an object that makes a page a real slide: anything linked to a table,
 * run or pin, a chart, picture or table, or a body of text longer than a heading.
 * A section divider only carries its own title (and perhaps a short subtitle).
 */
function pageObjectHasContent(row: Record<string, unknown>, pageTitle: string): boolean {
  const linked = ['table_spec_id', 'tableSpecId', 'run_id', 'runId', 'pin_id', 'pinId'].some(key =>
    String(row[key] || '').trim()
  );
  if (linked) return true;
  const kind = String(row.kind || '').toLowerCase();
  if (kind === 'table' || kind === 'chart' || kind === 'image') return true;
  if (kind !== 'text') return false;
  const text = String(row.text || '').trim();
  return text.length >= 60 && text.toLowerCase() !== pageTitle.trim().toLowerCase();
}

export function pagesFromReportDocument(
  document: { pages?: unknown } | null | undefined
): ReportExportPage[] {
  const pages = Array.isArray(document?.pages) ? document.pages : [];
  const out: ReportExportPage[] = [];
  pages.forEach((page, index) => {
    if (!page || typeof page !== 'object') return;
    const record = page as Record<string, unknown>;
    // Hidden-from-export pages must not appear (or default-tick) in Export → Pages
    // to include (TEN-138 C3).
    if (record.hide_from_export === true || record.hideFromExport === true) return;
    const id = String(record.id || `page-${index + 1}`).trim() || `page-${index + 1}`;
    const title = String(record.title || '').trim() || `Page ${index + 1}`;
    const section = String(record.section || '').trim();
    let tableSpecId = '';
    let runId = '';
    let hasContent = false;
    const objects = Array.isArray(record.objects) ? record.objects : [];
    for (const obj of objects) {
      if (!obj || typeof obj !== 'object') continue;
      const row = obj as Record<string, unknown>;
      if (row.hidden === true) continue;
      const specId = String(row.table_spec_id || row.tableSpecId || '').trim();
      if (specId && !tableSpecId) tableSpecId = specId;
      const linkedRun = String(row.run_id || row.runId || '').trim();
      if (linkedRun && !runId) runId = linkedRun;
      if (pageObjectHasContent(row, title)) hasContent = true;
    }
    const next: ReportExportPage = {
      id,
      title,
      section,
      ...(tableSpecId ? { tableSpecId } : {}),
      ...(runId ? { runId } : {}),
    };
    if (!isExportableReportPage({ ...next, hasContent })) return;
    out.push(next);
  });
  return out;
}

export function groupReportExportPages(pages: ReportExportPage[]): ReportPageGroup[] {
  const buckets: Record<ReportPageGroupKey, ReportExportPage[]> = {
    summary: [],
    insights: [],
    appendix: [],
    other: [],
  };
  for (const page of pages) {
    buckets[reportPageGroupKey(page.section, page.title)].push(page);
  }
  const groups: ReportPageGroup[] = [];
  if (buckets.summary.length) {
    groups.push({
      key: 'summary',
      label: 'Summary',
      pages: buckets.summary,
      defaultExpanded: false,
    });
  }
  if (buckets.insights.length) {
    groups.push({
      key: 'insights',
      label: 'Insights',
      pages: buckets.insights,
      defaultExpanded: true,
    });
  }
  if (buckets.appendix.length) {
    groups.push({
      key: 'appendix',
      label: 'Appendix, one per question',
      pages: buckets.appendix,
      defaultExpanded: false,
    });
  }
  if (buckets.other.length) {
    groups.push({
      key: 'other',
      label: 'Other pages',
      pages: buckets.other,
      defaultExpanded: true,
    });
  }
  return groups;
}

/** Rough export time copy for the dialog footer (general, not file-specific). */
export function estimateOfficeDeckSeconds(pageCount: number): number {
  const n = Math.max(0, Math.floor(pageCount));
  if (n <= 0) return 15;
  return Math.max(20, Math.min(180, Math.round(12 + n * 0.7)));
}

export async function fetchOfficeDeckJob(
  datasetId: string,
  jobId: string
): Promise<OfficeDeckJobSnapshot | null> {
  try {
    return await flowJson<OfficeDeckJobSnapshot>(
      `/datasets/${encodeURIComponent(datasetId)}/jobs/${encodeURIComponent(jobId)}`
    );
  } catch {
    return null;
  }
}

export async function waitForOfficeDeckJob(
  datasetId: string,
  jobId: string,
  opts?: {
    intervalMs?: number;
    attempts?: number;
    noProgressMs?: number;
    onProgress?: (message: string) => void;
    onJob?: (job: OfficeDeckJobSnapshot) => void;
  }
): Promise<OfficeDeckJobSnapshot | null> {
  const intervalMs = opts?.intervalMs ?? OFFICE_DECK_POLL_MS;
  const attempts = opts?.attempts ?? OFFICE_DECK_POLL_LIMIT;
  const noProgressMs = opts?.noProgressMs ?? OFFICE_DECK_NO_PROGRESS_MS;
  let last = '';
  let lastFingerprint = '';
  let lastProgressAt = Date.now();
  for (let i = 0; i < attempts; i += 1) {
    const job = await fetchOfficeDeckJob(datasetId, jobId);
    if (job) opts?.onJob?.(job);
    const status = String(job?.status || 'pending');
    const line = String(job?.message || 'Building the PowerPoint file');
    if (line && line !== last) {
      opts?.onProgress?.(line);
      last = line;
    }
    const fingerprint = officeDeckProgressFingerprint(job);
    if (fingerprint && fingerprint !== lastFingerprint) {
      lastFingerprint = fingerprint;
      lastProgressAt = Date.now();
    } else if (
      job &&
      (status === 'pending' || status === 'running') &&
      !officeDeckJobIsQueued(job) &&
      !officeDeckJobIsLive(job) &&
      Date.now() - lastProgressAt >= noProgressMs
    ) {
      const stuck = officeDeckStuckMessage(job);
      const failed: OfficeDeckJobSnapshot = {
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
      if (job && (status === 'pending' || status === 'running')) {
        const timedOut =
          'The PowerPoint export is still running after five minutes with no finish. Try again.';
        const failed: OfficeDeckJobSnapshot = {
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
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
  return null;
}

async function resolveOfficeDeckExport(
  datasetId: string,
  stem: string,
  created: {
    export_id?: string;
    filename?: string;
    status?: string;
    job_id?: string;
    message?: string;
    detail?: string;
    markets_done?: number;
    markets_total?: number;
    market_value?: string;
    market_label?: string;
    n_copies?: number;
    note?: string;
    low_bases?: unknown;
    slides_built?: unknown;
    slides_status?: unknown;
    download_url?: string;
    result?: Record<string, unknown>;
  },
  opts?: {
    onProgress?: (message: string) => void;
    onOverviewProgress?: (progress: OverviewDeckProgress) => void;
  }
): Promise<{
  exportId: string;
  filename: string;
  result: Record<string, unknown>;
}> {
  let exportId = String(created.export_id || '').trim();
  let filename = created.filename || `${stem}.pptx`;
  let result: Record<string, unknown> = { ...created };
  const jobId = String(created.job_id || '').trim();

  const emitProgress = (job?: OfficeDeckJobSnapshot | null, fallback = '') => {
    const message = String(job?.message || fallback || 'Building the PowerPoint file');
    opts?.onProgress?.(message);
    opts?.onOverviewProgress?.({
      message,
      marketsDone: job?.markets_done,
      marketsTotal: job?.markets_total,
      marketValue: job?.market_value,
      marketLabel: job?.market_label,
      stage: job?.stage,
      queuePosition: job?.queue_position,
      queueTotal: job?.queue_total,
      blockedByLabel: job?.blocked_by_label,
    });
  };

  if (!exportId && (created.status === 'pending' || jobId)) {
    if (!jobId) {
      throw new Error(String(created.message || created.detail || 'The deck did not start.'));
    }
    emitProgress(created, String(created.message || 'Building the PowerPoint file'));
    const job = await waitForOfficeDeckJob(datasetId, jobId, {
      onProgress: message => {
        opts?.onProgress?.(message);
      },
      // Poll loop below also emits market fields via a custom wait.
    });
    // Re-fetch once more so market fields from the final snapshot are available.
    const live = job || (await fetchOfficeDeckJob(datasetId, jobId));
    if (live) {
      emitProgress(live, String(live.message || ''));
    }
    if (!live) {
      throw new Error('The PowerPoint export timed out. Try again.');
    }
    if (String(live.status || '') === 'failed') {
      throw new Error(String(live.error || live.message || 'Building the PowerPoint file failed.'));
    }
    const fromResult =
      live.result && typeof live.result === 'object'
        ? String((live.result as { export_id?: string }).export_id || '').trim()
        : '';
    exportId = String(live.export_id || fromResult || '').trim();
    filename =
      String(live.filename || (live.result as { filename?: string } | undefined)?.filename || '') ||
      filename;
    if (live.result && typeof live.result === 'object') {
      result = { ...result, ...(live.result as Record<string, unknown>) };
    }
    result = {
      ...result,
      export_id: exportId,
      filename,
      download_url:
        live.download_url ||
        (live.result as { download_url?: string } | undefined)?.download_url ||
        result.download_url,
      job_id: jobId,
      n_copies: (live.result as { n_copies?: number } | undefined)?.n_copies ?? result.n_copies,
      note: (live.result as { note?: string } | undefined)?.note ?? result.note,
      slides_status:
        (live.result as { slides_status?: unknown } | undefined)?.slides_status ??
        result.slides_status,
      low_bases:
        (live.result as { low_bases?: unknown } | undefined)?.low_bases ?? result.low_bases,
    };
  }

  if (!exportId && !String(result.download_url || created.download_url || '').trim()) {
    throw new Error(
      String(created.message || created.detail || 'The deck did not build. Try again.')
    );
  }
  return { exportId, filename, result };
}

/**
 * POST /export/deck and, when the gateway returns a pending job, poll until the
 * file is ready (or failed with a reason). Returns the stored export without downloading it.
 */
export async function createOfficeDeck(
  datasetId: string,
  stem: string,
  body: Record<string, unknown>,
  opts?: { onProgress?: (message: string) => void }
): Promise<{ exportId: string; filename: string; result: Record<string, unknown> }> {
  const created = await flowJson<{
    export_id?: string;
    filename?: string;
    status?: string;
    job_id?: string;
    message?: string;
    detail?: string;
    download_url?: string;
  }>(`/datasets/${datasetId}/export/deck`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return resolveOfficeDeckExport(datasetId, stem, created, opts);
}

/**
 * POST /export/deck and, when the gateway returns a pending job, poll until the
 * file is ready (or failed with a reason).
 */
export async function exportOfficeDeckAndDownload(
  datasetId: string,
  stem: string,
  body: Record<string, unknown>,
  opts?: { onProgress?: (message: string) => void }
): Promise<Record<string, unknown>> {
  const resolved = await createOfficeDeck(datasetId, stem, body, opts);
  await downloadJobFile(
    {
      download_url: String((resolved.result as { download_url?: string }).download_url || ''),
      filename: resolved.filename,
    },
    resolved.filename
  );
  return resolved.result;
}

/**
 * POST /export/deck/overview. Queues on the 180s worker when the gateway would
 * otherwise hit the 29s limit; polls until the zip/pptx is ready.
 */
export async function exportOverviewDeckAndDownload(
  datasetId: string,
  stem: string,
  body: Record<string, unknown>,
  opts?: {
    onProgress?: (message: string) => void;
    onOverviewProgress?: (progress: OverviewDeckProgress) => void;
  }
): Promise<Record<string, unknown>> {
  const created = await flowJson<{
    export_id?: string;
    filename?: string;
    status?: string;
    job_id?: string;
    message?: string;
    detail?: string;
    n_copies?: number;
    note?: string;
    low_bases?: unknown;
    slides_built?: unknown;
    slides_status?: unknown;
    markets_done?: number;
    markets_total?: number;
    market_value?: string;
    market_label?: string;
  }>(`/datasets/${datasetId}/export/deck/overview`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  // Richer polling so market Status rows update while the batch runs.
  let exportId = String(created.export_id || '').trim();
  let filename = created.filename || `${stem}.pptx`;
  let result: Record<string, unknown> = { ...created };
  const jobId = String(created.job_id || '').trim();

  if (!exportId && (created.status === 'pending' || jobId)) {
    if (!jobId) {
      throw new Error(
        String(created.message || created.detail || 'The overview deck did not start.')
      );
    }
    opts?.onOverviewProgress?.({
      message: String(created.message || 'Building overview tables'),
      marketsDone: created.markets_done,
      marketsTotal: created.markets_total,
      marketValue: created.market_value,
      marketLabel: created.market_label,
    });
    opts?.onProgress?.(String(created.message || 'Building overview tables'));

    const live = await waitForOfficeDeckJob(datasetId, jobId, {
      attempts: OVERVIEW_POLL_LIMIT,
      onProgress: message => opts?.onProgress?.(message),
      onJob: job => opts?.onOverviewProgress?.(overviewProgressFromJob(job)),
    });
    if (!live) {
      throw new Error('The overview deck timed out. Try again.');
    }
    if (String(live.status || '') === 'failed') {
      throw new Error(String(live.error || live.message || 'Building the overview deck failed.'));
    }
    if (String(live.status || '') === 'partial') {
      // Some markets built, some did not. Nothing is thrown away: the built decks
      // stay downloadable and Retry rebuilds only the failed markets.
      const partialResult =
        live.result && typeof live.result === 'object'
          ? (live.result as Record<string, unknown>)
          : {};
      const outcome: OverviewBuildOutcome = {
        jobId,
        partial: true,
        exportId: String(live.export_id || partialResult.export_id || '').trim() || undefined,
        filename: String(live.filename || partialResult.filename || '').trim() || undefined,
        downloadUrl:
          String(live.download_url || partialResult.download_url || '').trim() || undefined,
        built: live.done_copies || [],
        failed: live.failed_markets || [],
      };
      opts?.onOverviewProgress?.(overviewProgressFromJob(live));
      return { ...result, ...partialResult, partial: true, outcome };
    }
    if (String(live.status || '') === 'pending' || String(live.status || '') === 'running') {
      throw new Error(officeDeckStuckMessage(live));
    }
    const fromResult =
      live.result && typeof live.result === 'object'
        ? String((live.result as { export_id?: string }).export_id || '').trim()
        : '';
    exportId = String(live.export_id || fromResult || '').trim();
    filename =
      String(live.filename || (live.result as { filename?: string } | undefined)?.filename || '') ||
      filename;
    if (live.result && typeof live.result === 'object') {
      result = { ...result, ...(live.result as Record<string, unknown>) };
    }
  }

  if (!exportId && !String((result as { download_url?: string }).download_url || '').trim()) {
    throw new Error(
      String(created.message || created.detail || 'The overview deck did not build. Try again.')
    );
  }
  await downloadJobFile(
    {
      download_url: String(
        (result as { download_url?: string }).download_url ||
          (created as { download_url?: string }).download_url ||
          ''
      ),
      filename,
    },
    filename
  );
  return {
    ...result,
    export_id: exportId,
    filename,
    outcome: {
      jobId: jobId || undefined,
      partial: false,
      exportId,
      filename,
      downloadUrl: String(
        (result as { download_url?: string }).download_url ||
          (created as { download_url?: string }).download_url ||
          ''
      ),
      built: [],
      failed: [],
    } satisfies OverviewBuildOutcome,
  };
}
