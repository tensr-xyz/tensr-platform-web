/** Poll a TEN-303 C8 code-with-frame job until complete (API Gateway 29s escape). */

import { flowJson } from '@/lib/flow-api';

const POLL_MS = 800;
const POLL_LIMIT = 240;

export type InterviewCodeWithFrameJob = {
  job_id?: string;
  project_id?: string;
  status?: string;
  message?: string;
  steps_done?: number;
  steps_total?: number;
  error?: string;
  result?: Record<string, unknown>;
};

export function interviewCodeJobProgressLine(
  job: InterviewCodeWithFrameJob | null | undefined
): string {
  const message = String(job?.message || '').trim();
  if (message) return message;
  const done = Number(job?.steps_done || 0);
  const total = Number(job?.steps_total || 0);
  if (total > 0) return `Coding interviews ${Math.min(done + 1, total)} of ${total}`;
  return 'Coding interviews…';
}

export async function fetchInterviewCodeWithFrameJob(
  projectId: string,
  jobId: string
): Promise<InterviewCodeWithFrameJob | null> {
  try {
    return await flowJson<InterviewCodeWithFrameJob>(
      `/api/projects/${projectId}/interviews/code-with-frame/jobs/${encodeURIComponent(jobId)}`
    );
  } catch {
    return null;
  }
}

export async function waitForInterviewCodeWithFrameJob(
  projectId: string,
  jobId: string,
  opts?: {
    intervalMs?: number;
    attempts?: number;
    onProgress?: (message: string) => void;
  }
): Promise<InterviewCodeWithFrameJob | null> {
  const intervalMs = opts?.intervalMs ?? POLL_MS;
  const attempts = opts?.attempts ?? POLL_LIMIT;
  let last = '';
  for (let i = 0; i < attempts; i += 1) {
    const job = await fetchInterviewCodeWithFrameJob(projectId, jobId);
    const status = String(job?.status || 'pending');
    const line = interviewCodeJobProgressLine(job);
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
 * POST code-with-frame. When the gateway returns a pending job, poll until
 * coding finishes (or failed / timed out with a clear reason).
 */
export async function runCodeWithFrameAndWait(
  projectId: string,
  opts?: {
    onProgress?: (message: string) => void;
    pollIntervalMs?: number;
    pollAttempts?: number;
  }
): Promise<Record<string, unknown>> {
  opts?.onProgress?.('Starting interview coding');
  const created = await flowJson<{
    status?: string;
    job_id?: string;
    message?: string;
    detail?: string;
    ok?: boolean;
    interview_count?: number;
  }>(`/api/projects/${projectId}/interviews/code-with-frame`, {
    method: 'POST',
    body: JSON.stringify({}),
  });

  const jobId = String(created.job_id || '').trim();
  if (created.status === 'pending' || (jobId && created.status !== 'complete' && !created.ok)) {
    if (!jobId) {
      throw new Error(
        String(created.message || created.detail || 'Interview coding did not start.')
      );
    }
    opts?.onProgress?.(String(created.message || 'Coding interviews…'));
    const job = await waitForInterviewCodeWithFrameJob(projectId, jobId, {
      onProgress: message => opts?.onProgress?.(message),
      intervalMs: opts?.pollIntervalMs,
      attempts: opts?.pollAttempts,
    });
    if (!job) {
      throw new Error('Interview coding timed out. Try again.');
    }
    const finalStatus = String(job.status || '');
    if (finalStatus === 'failed') {
      throw new Error(String(job.error || job.message || 'Interview coding failed.'));
    }
    if (finalStatus === 'pending' || finalStatus === 'running') {
      throw new Error('Interview coding timed out. Try again.');
    }
    return (job.result as Record<string, unknown>) || { ok: true, job_id: jobId };
  }
  return created as Record<string, unknown>;
}
