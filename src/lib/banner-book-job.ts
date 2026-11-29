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

/**
 * POST banner-book export.xlsx. When the gateway returns a pending job, poll
 * until the file is ready (or failed / timed out with a clear reason).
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
  }
): Promise<void> {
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
  }>(`/datasets/${datasetId}/banner-books/${bookId}/export.xlsx`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  let exportId = String(created.export_id || '').trim();
  let filename = String(created.filename || `${stem}-banner-book.xlsx`).trim();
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
    filename = String(job.filename || filename || `${stem}-banner-book.xlsx`);
  }

  if (!exportId) {
    throw new Error(
      String(created.message || created.detail || 'The banner book did not build. Try again.')
    );
  }
  await downloadExport(`/exports/${exportId}`, filename || `${stem}-banner-book.xlsx`);
}
