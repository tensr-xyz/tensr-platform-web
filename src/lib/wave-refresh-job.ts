/** TEN-296 C3: Sources → Update with a new wave polls a background refresh job. */

import { flowJson } from '@/lib/flow-api';
import {
  fetchOfficeDeckJob,
  waitForOfficeDeckJob,
  type OfficeDeckJobSnapshot,
} from '@/lib/office-deck-job';

export type WaveRefreshResult = {
  dataset_id?: string;
  parent_dataset_id?: string | null;
  wave_adopted?: boolean;
  movers?: unknown[];
  unmatched?: string[];
  export_id?: string;
  deck_spec_id?: string;
  n_tables?: number;
  filename?: string;
  movers_summary?: string;
  weight?: { efficiency?: number | null } | null;
  job_id?: string;
  status?: string;
  message?: string;
  result?: Record<string, unknown>;
};

function resultFromJob(job: OfficeDeckJobSnapshot | null | undefined): WaveRefreshResult | null {
  if (!job) return null;
  const nested =
    job.result && typeof job.result === 'object' ? (job.result as Record<string, unknown>) : null;
  if (nested) {
    return {
      ...nested,
      dataset_id: String(nested.dataset_id || ''),
      job_id: job.job_id,
      status: job.status,
      message: job.message,
      result: nested,
    } as WaveRefreshResult;
  }
  return {
    export_id: job.export_id,
    filename: job.filename,
    job_id: job.job_id,
    status: job.status,
    message: job.message,
  };
}

/**
 * POST /export/deck/refresh. When the gateway returns 202/pending, poll until
 * the wave tip is adopted and the dialog can show Review what moved.
 *
 * Pass ``resumeJobId`` on retry so a finished job is not started a second time
 * (TEN-150 C1: dialog timeout while the worker still completed).
 */
export async function runWaveDeckRefresh(
  parentId: string,
  body: Record<string, unknown>,
  opts?: { onProgress?: (message: string) => void; resumeJobId?: string }
): Promise<WaveRefreshResult> {
  const resumeJobId = String(opts?.resumeJobId || '').trim();
  const payload = resumeJobId ? { ...body, job_id: resumeJobId } : body;
  const created = await flowJson<WaveRefreshResult>(`/datasets/${parentId}/export/deck/refresh`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const jobId = String(created.job_id || resumeJobId || '').trim();
  const pending = String(created.status || '') === 'pending' || (!created.dataset_id && !!jobId);
  if (!pending) {
    return { ...created, job_id: created.job_id || jobId || undefined };
  }
  if (!jobId) {
    throw new Error(String(created.message || 'The wave update did not start.'));
  }
  opts?.onProgress?.(String(created.message || 'Updating with the new wave'));
  const job = await waitForOfficeDeckJob(parentId, jobId, {
    onProgress: message => opts?.onProgress?.(message),
  });
  const live = job || (await fetchOfficeDeckJob(parentId, jobId));
  if (!live) {
    const err = new Error('The wave update timed out. Try again.');
    (err as Error & { jobId?: string }).jobId = jobId;
    throw err;
  }
  if (String(live.status || '') === 'failed') {
    const err = new Error(String(live.error || live.message || 'The wave update failed.'));
    (err as Error & { jobId?: string }).jobId = jobId;
    throw err;
  }
  const resolved = resultFromJob(live);
  if (!resolved || !String(resolved.dataset_id || '').trim()) {
    const err = new Error(String(live.message || 'The wave update did not finish.'));
    (err as Error & { jobId?: string }).jobId = jobId;
    throw err;
  }
  return { ...resolved, job_id: jobId };
}
