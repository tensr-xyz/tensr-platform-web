/**
 * One job path for table check, data export, report export, and decks.
 * The start request returns a job id. The UI polls until the job is done or
 * failed, shows the job's progress, and downloads from the presigned URL.
 */

import { flowJson } from '@/lib/flow-api';

export type DatasetJob = {
  job_id?: string;
  status?: string;
  stage?: string;
  message?: string;
  poll_url?: string;
  download_url?: string;
  filename?: string;
  error?: string;
  detail?: string;
  export_id?: string;
  result?: unknown;
};

const OPEN = new Set(['', 'pending', 'running', 'queued']);
const DONE = new Set(['done', 'complete', 'completed', 'ready']);

export function jobStatus(job: DatasetJob | null | undefined): string {
  return String(job?.status || '')
    .trim()
    .toLowerCase();
}

export function jobIsOpen(job: DatasetJob | null | undefined): boolean {
  return OPEN.has(jobStatus(job));
}

export function jobIsDone(job: DatasetJob | null | undefined): boolean {
  return DONE.has(jobStatus(job));
}

export function jobIsFailed(job: DatasetJob | null | undefined): boolean {
  return jobStatus(job) === 'failed';
}

export function jobProgress(job: DatasetJob | null | undefined): string {
  return String(job?.message || job?.stage || '').trim();
}

export function jobPollPath(datasetId: string, job: DatasetJob): string {
  const given = String(job.poll_url || '').trim();
  if (given) return given;
  const jobId = String(job.job_id || '').trim();
  if (!datasetId) throw new Error('The job did not say where to poll.');
  return `/datasets/${encodeURIComponent(datasetId)}/jobs/${encodeURIComponent(jobId)}`;
}

/** Dataset id on a job start path, when the path names one. */
export function datasetIdFromJobPath(path: string): string {
  const prefix = '/datasets/';
  if (!path.startsWith(prefix)) return '';
  const rest = path.slice(prefix.length);
  const cut = rest.search(/[/?]/);
  const id = cut < 0 ? rest : rest.slice(0, cut);
  if (!id || id === 'reports' || id === 'intake') return '';
  return decodeURIComponent(id);
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Poll one job until it is done or failed. Stops on either result. */
export async function pollDatasetJob(
  datasetId: string,
  started: DatasetJob,
  opts?: {
    onProgress?: (job: DatasetJob) => void;
    intervalMs?: number;
    attempts?: number;
  }
): Promise<DatasetJob> {
  const jobId = String(started.job_id || '').trim();
  if (jobIsFailed(started)) {
    throw new Error(String(started.error || started.message || 'The job failed.'));
  }
  if (jobIsDone(started) && (started.download_url || started.result)) return started;
  if (!jobId)
    throw new Error(String(started.message || started.detail || 'The job did not start.'));

  const intervalMs = opts?.intervalMs ?? 1500;
  const attempts = opts?.attempts ?? 200;
  const path = jobPollPath(datasetId, started);
  let last: DatasetJob = started;
  for (let i = 0; i < attempts; i += 1) {
    last = await flowJson<DatasetJob>(path);
    opts?.onProgress?.(last);
    if (jobIsFailed(last)) {
      throw new Error(String(last.error || last.message || 'The job failed.'));
    }
    if (!jobIsOpen(last)) return last;
    if (i + 1 < attempts) await sleep(intervalMs);
  }
  throw new Error('The job is still running. Try again.');
}

/** Start a job. The response must be a job id, not the file. */
export async function startDatasetJob(
  datasetId: string,
  path: string,
  body: unknown,
  opts?: {
    onProgress?: (job: DatasetJob) => void;
    intervalMs?: number;
    attempts?: number;
  }
): Promise<DatasetJob> {
  if (!datasetId) throw new Error('Open a file first.');
  const created = await flowJson<DatasetJob>(path, {
    method: 'POST',
    body: JSON.stringify(body ?? {}),
  });
  opts?.onProgress?.(created);
  return pollDatasetJob(datasetId, created, opts);
}

/** Save the file from the job's presigned URL. */
export async function downloadJobFile(job: DatasetJob, filename?: string): Promise<void> {
  const url = String(job.download_url || '').trim();
  if (!url) throw new Error('The job finished without a download.');
  const name = String(filename || job.filename || 'download').trim() || 'download';
  const response = await fetch(url);
  if (!response.ok) throw new Error('The download failed. Try again.');
  const blob = await response.blob();
  if (!blob.size) throw new Error('The download came back empty. Try again.');
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
}

/** Start, poll, and download. Used for every export and deck format. */
export async function runDatasetJobDownload(
  datasetId: string,
  path: string,
  body: unknown,
  filename: string,
  opts?: {
    onProgress?: (message: string) => void;
    intervalMs?: number;
    attempts?: number;
  }
): Promise<DatasetJob> {
  const job = await startDatasetJob(datasetId, path, body, {
    intervalMs: opts?.intervalMs,
    attempts: opts?.attempts,
    onProgress: next => {
      const line = jobProgress(next);
      if (line) opts?.onProgress?.(line);
    },
  });
  await downloadJobFile(job, job.filename || filename);
  return job;
}

function pathWithoutQuery(path: string): string {
  const cut = path.indexOf('?');
  return cut < 0 ? path : path.slice(0, cut);
}

function queryFields(path: string): Record<string, string> {
  const cut = path.indexOf('?');
  if (cut < 0) return {};
  const out: Record<string, string> = {};
  for (const part of path.slice(cut + 1).split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const key = decodeURIComponent(eq < 0 ? part : part.slice(0, eq));
    const value = decodeURIComponent(eq < 0 ? '' : part.slice(eq + 1));
    if (key) out[key] = value;
  }
  return out;
}

function startBody(path: string, init?: RequestInit): string {
  const extra = queryFields(path);
  if (typeof init?.body === 'string' && init.body.trim()) {
    try {
      const parsed = JSON.parse(init.body) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return JSON.stringify({ ...extra, ...parsed });
      }
    } catch {
      return init.body;
    }
    return init.body;
  }
  return JSON.stringify(extra);
}

/**
 * Start any export or deck, poll the one job path, and save the presigned file.
 * The start response is a job, never the file body.
 */
export async function downloadStartedJob(
  path: string,
  filename: string,
  init?: RequestInit,
  opts?: { onProgress?: (message: string) => void; intervalMs?: number; attempts?: number }
): Promise<DatasetJob> {
  const created = await flowJson<DatasetJob>(pathWithoutQuery(path), {
    method: 'POST',
    body: startBody(path, init),
    headers: init?.headers,
  });
  opts?.onProgress?.(jobProgress(created) || 'Preparing the file');
  const job = await pollDatasetJob(datasetIdFromJobPath(path), created, {
    intervalMs: opts?.intervalMs,
    attempts: opts?.attempts,
    onProgress: next => {
      const line = jobProgress(next);
      if (line) opts?.onProgress?.(line);
    },
  });
  await downloadJobFile(job, job.filename || filename);
  return job;
}
