import { flowJson } from '@/lib/flow-api';
import { downloadJobFile, jobProgress, pollDatasetJob, type DatasetJob } from '@/lib/dataset-job';

const BANNER_BOOK_POLL_MS = 1500;
/** ~5 minutes for multi-table weighted books on the 180s worker. */
const BANNER_BOOK_POLL_LIMIT = 200;

export type BannerBookJobSnapshot = DatasetJob & {
  ok?: boolean;
  tables_done?: number;
  tables_total?: number;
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
  void bookId;
  try {
    return await flowJson<BannerBookJobSnapshot>(
      `/datasets/${encodeURIComponent(datasetId)}/jobs/${encodeURIComponent(jobId)}`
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
  void bookId;
  try {
    return (await pollDatasetJob(
      datasetId,
      { job_id: jobId, status: 'pending' },
      {
        intervalMs: opts?.intervalMs ?? BANNER_BOOK_POLL_MS,
        attempts: opts?.attempts ?? BANNER_BOOK_POLL_LIMIT,
        onProgress: next => {
          const line = bannerBookProgressLine(next as BannerBookJobSnapshot) || jobProgress(next);
          if (line) opts?.onProgress?.(line);
        },
      }
    )) as BannerBookJobSnapshot;
  } catch {
    return null;
  }
}

export type BannerBookExportReady = {
  exportId: string;
  filename: string;
  downloadUrl: string;
};

/** Card / dialog copy after a finished job — file is ready even if the click-download was blocked. */
export function bannerBookReadyLine(filename?: string | null): string {
  const name = String(filename || '').trim();
  return name ? `Ready · ${name}` : 'Ready · Download';
}

export type BannerBookExportFormat = 'xlsx' | 'docx' | 'pptx';

/**
 * POST banner-book export.{xlsx|docx|pptx}. The start returns a job id.
 * The one job path polls until done or failed, then downloads the presigned file.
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
  const created = await flowJson<BannerBookJobSnapshot>(
    `/datasets/${datasetId}/banner-books/${bookId}/export.${format}`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );

  let exportId = String(created.export_id || '').trim();
  let filename = String(created.filename || `${stem}-banner-book.${format}`).trim();
  let downloadUrl = String(created.download_url || '').trim();
  const jobId = String(created.job_id || '').trim();

  if (!downloadUrl && (created.status === 'pending' || jobId)) {
    if (!jobId) {
      throw new Error(
        String(created.message || created.detail || 'The banner book did not start.')
      );
    }
    opts?.onProgress?.(String(created.message || 'Preparing the banner book'));
    try {
      const job = (await pollDatasetJob(datasetId, created, {
        onProgress: next => {
          const line = bannerBookProgressLine(next as BannerBookJobSnapshot);
          if (line) opts?.onProgress?.(line);
        },
        intervalMs: opts?.pollIntervalMs,
        attempts: opts?.pollAttempts,
      })) as BannerBookJobSnapshot;
      const fromResult =
        job.result && typeof job.result === 'object'
          ? String((job.result as { export_id?: string }).export_id || '').trim()
          : '';
      exportId = String(job.export_id || fromResult || '').trim();
      filename = String(job.filename || filename || `${stem}-banner-book.${format}`);
      downloadUrl = String(
        job.download_url ||
          (job.result && typeof job.result === 'object'
            ? (job.result as { download_url?: string }).download_url
            : '') ||
          ''
      ).trim();
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('still running')) {
        throw new Error('The banner book timed out. Try again.');
      }
      throw err instanceof Error ? err : new Error('Building the banner book failed.');
    }
  }

  if (!downloadUrl) {
    // The start reply says "Preparing the banner book". That is progress, not a failure.
    throw new Error('The banner book finished without a download. Try again.');
  }
  const ready: BannerBookExportReady = {
    exportId,
    filename: filename || `${stem}-banner-book.${format}`,
    downloadUrl,
  };
  opts?.onProgress?.(bannerBookReadyLine(ready.filename));
  if (opts?.download !== false) {
    try {
      await downloadJobFile(
        {
          download_url: downloadUrl,
          filename: ready.filename,
        },
        ready.filename
      );
    } catch {
      // Long polls lose the user-gesture; browsers often block the automatic
      // save. The file is still ready — Overview keeps Ready · Download so a
      // second click can fetch the same export_id.
    }
  }
  return ready;
}
