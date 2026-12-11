import { flowJson } from '@/lib/flow-api';
import { downloadExport } from '@/components/flow/survey-screens';

const BANNER_BOOK_POLL_MS = 1500;
/** ~5 minutes for multi-table weighted books on the 180s worker. */
const BANNER_BOOK_POLL_LIMIT = 200;

export type BannerBookJobSnapshot = {
  ok?: boolean;
  job_id?: string;
  status?: string;
  stage?: string;
  message?: string;
  tables_done?: number;
  tables_total?: number;
  export_id?: string;
  filename?: string;
  error?: string;
  result?: Record<string, unknown>;
};

export function bannerBookProgressLine(job: BannerBookJobSnapshot | null | undefined): string {
  const message = String(job?.message || '').trim();
  if (message) return message;
  const done = Number(job?.tables_done || 0);
  const total = Number(job?.tables_total || 0);
  if (total > 0) return `Building tables ${Math.min(done + 1, total)} of ${total}`;
  return 'Preparing the banner book';
}

export async function fetchBannerBookJob(
  datasetId: string,
  bookId: string,
  jobId: string
): Promise<BannerBookJobSnapshot | null> {
  try {
    return await flowJson<BannerBookJobSnapshot>(
      `/datasets/${datasetId}/banner-books/${encodeURIComponent(bookId)}/export/jobs/${encodeURIComponent(jobId)}`
    );
  } catch {
    return null;
  }
}

export async function waitForBannerBookJob(
  datasetId: string,
  bookId: string,
  jobId: string,
  opts?: {
    intervalMs?: number;
    attempts?: number;
    onProgress?: (message: string) => void;
  }
): Promise<BannerBookJobSnapshot | null> {
  const intervalMs = opts?.intervalMs ?? BANNER_BOOK_POLL_MS;
  const attempts = opts?.attempts ?? BANNER_BOOK_POLL_LIMIT;
  let last = '';
  for (let i = 0; i < attempts; i += 1) {
    const job = await fetchBannerBookJob(datasetId, bookId, jobId);
    const status = String(job?.status || 'pending');
    const line = bannerBookProgressLine(job);
    if (line && line !== last) {
      opts?.onProgress?.(line);
      last = line;
    }
    if (job && status !== 'pending' && status !== 'running') return job;
    if (i + 1 >= attempts) return job;
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
  return null;
}

export type BannerBookExportReady = {
  exportId: string;
  filename: string;
};

/** Card / dialog copy after a finished job — file is ready even if the click-download was blocked. */
export function bannerBookReadyLine(filename?: string | null): string {
  const name = String(filename || '').trim();
  return name ? `Ready · ${name}` : 'Ready · Download';
}

export type BannerBookExportFormat = 'xlsx' | 'docx' | 'pptx';

/**
 * POST banner-book export.{xlsx|docx|pptx}. When the gateway returns a pending
 * job, poll until the file is ready (or failed / timed out with a clear reason).
 * Returns the ready export so the card can keep a Ready · Download state when
 * a long poll means the browser blocks the automatic download.
 */
export async function exportBannerBookAndDownload(
  datasetId: string,
  bookId: string,
  stem: string,
  body: Record<string, unknown>,
  opts?: {
    onProgress?: (message: string) => void;
    /** Test-only: shrink the poll window. */
    pollIntervalMs?: number;
    pollAttempts?: number;
    /** When false, leave the file ready without starting a browser download. */
    download?: boolean;
    /** Office format — default Excel (TEN-156 C6 also uses Word and PowerPoint). */
    format?: BannerBookExportFormat;
  }
): Promise<BannerBookExportReady> {
  const format: BannerBookExportFormat = opts?.format || 'xlsx';
  opts?.onProgress?.('Preparing the banner book');
  const created = await flowJson<{
    export_id?: string;
    filename?: string;
    status?: string;
    job_id?: string;
    message?: string;
    detail?: string;
    tables_done?: number;
    tables_total?: number;
  }>(`/datasets/${datasetId}/banner-books/${bookId}/export.${format}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  let exportId = String(created.export_id || '').trim();
  let filename = String(created.filename || `${stem}-banner-book.${format}`).trim();
  const jobId = String(created.job_id || '').trim();

  if (!exportId && (created.status === 'pending' || jobId)) {
    if (!jobId) {
      throw new Error(
        String(created.message || created.detail || 'The banner book did not start.')
      );
    }
    opts?.onProgress?.(String(created.message || 'Preparing the banner book'));
    const job = await waitForBannerBookJob(datasetId, bookId, jobId, {
      onProgress: message => opts?.onProgress?.(message),
      intervalMs: opts?.pollIntervalMs,
      attempts: opts?.pollAttempts,
    });
    if (!job) {
      throw new Error('The banner book timed out. Try again.');
    }
    const finalStatus = String(job.status || '');
    if (finalStatus === 'failed') {
      throw new Error(String(job.error || job.message || 'Building the banner book failed.'));
    }
    if (finalStatus === 'pending' || finalStatus === 'running') {
      throw new Error('The banner book timed out. Try again.');
    }
    const fromResult =
      job.result && typeof job.result === 'object'
        ? String((job.result as { export_id?: string }).export_id || '').trim()
        : '';
    exportId = String(job.export_id || fromResult || '').trim();
    filename = String(job.filename || filename || `${stem}-banner-book.${format}`);
  }

  if (!exportId) {
    throw new Error(
      String(created.message || created.detail || 'The banner book did not build. Try again.')
    );
  }
  const ready: BannerBookExportReady = {
    exportId,
    filename: filename || `${stem}-banner-book.${format}`,
  };
  opts?.onProgress?.(bannerBookReadyLine(ready.filename));
  if (opts?.download !== false) {
    try {
      await downloadExport(`/exports/${ready.exportId}`, ready.filename);
    } catch {
      // Long polls lose the user-gesture; browsers often block the automatic
      // save. The file is still ready — Overview keeps Ready · Download so a
      // second click can fetch the same export_id.
    }
  }
  return ready;
}
