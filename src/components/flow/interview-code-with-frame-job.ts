import { flowJson } from '@/lib/flow-api';

const POLL_MS = 4000;
const POLL_LIMIT = 150;

export type InterviewCodeWithFrameJob = {
  job_id?: string;
  project_id?: string;
  status?: string;
  message?: string;
  steps_done?: number;
  steps_total?: number;
  error?: string;
  result?: Record<string, unknown>;
  has_result?: boolean;
};

export function interviewCodeJobProgressLine(
  job: InterviewCodeWithFrameJob | null | undefined
): string {
  const done = Number(job?.steps_done || 0);
  const total = Number(job?.steps_total || 0);
  if (total > 0) {
    return `${Math.min(done, total)} of ${total} interviews coded`;
  }
  const message = String(job?.message || '').trim();
  if (message) return message;
  return 'Coding interviews…';
}

export async function fetchInterviewCodeWithFrameJob(
  projectId: string,
  jobId: string,
  opts?: { includeResult?: boolean }
): Promise<InterviewCodeWithFrameJob | null> {
  try {
    const qs = opts?.includeResult ? '?include=result' : '';
    return await flowJson<InterviewCodeWithFrameJob>(
      `/api/projects/${projectId}/interviews/code-with-frame/jobs/${encodeURIComponent(jobId)}${qs}`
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
    const status = String(job?.status || 'pending').toLowerCase();
    const line = interviewCodeJobProgressLine(job);
    if (line && line !== last) {
      opts?.onProgress?.(line);
      last = line;
    }
    if (job && status !== 'pending' && status !== 'running') {
      if (status === 'complete' || job.has_result) {
        const withResult = await fetchInterviewCodeWithFrameJob(projectId, jobId, {
          includeResult: true,
        });
        return withResult || job;
      }
      return job;
    }
    if (i + 1 >= attempts) return job;
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
  return null;
}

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
    steps_done?: number;
    steps_total?: number;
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
    opts?.onProgress?.(
      interviewCodeJobProgressLine({
        message: created.message,
        steps_done: created.steps_done,
        steps_total: created.steps_total,
      })
    );
    const job = await waitForInterviewCodeWithFrameJob(projectId, jobId, {
      onProgress: message => opts?.onProgress?.(message),
      intervalMs: opts?.pollIntervalMs,
      attempts: opts?.pollAttempts,
    });
    if (!job) {
      throw new Error('Interview coding timed out. Try again.');
    }
    const finalStatus = String(job.status || '').toLowerCase();
    if (finalStatus === 'failed') {
      throw new Error(String(job.error || job.message || 'Interview coding failed.'));
    }
    if (finalStatus === 'pending' || finalStatus === 'running') {
      throw new Error('Interview coding timed out. Try again.');
    }
    let result =
      (job.result as Record<string, unknown> | undefined) ||
      ({ ok: true, job_id: jobId } as Record<string, unknown>);
    const vars = result.respondent_variables;
    const hasVars =
      vars &&
      typeof vars === 'object' &&
      String((vars as { dataset_id?: string }).dataset_id || '').trim();
    if (!hasVars) {
      const intervalMs = opts?.pollIntervalMs ?? POLL_MS;
      await new Promise(resolve => setTimeout(resolve, Math.min(intervalMs, 1500)));
      const again = await fetchInterviewCodeWithFrameJob(projectId, jobId, {
        includeResult: true,
      });
      if (again?.result && typeof again.result === 'object') {
        result = again.result as Record<string, unknown>;
      }
    }
    return result;
  }
  return created as Record<string, unknown>;
}

export const INTERVIEW_CODE_POLL_MS = POLL_MS;
