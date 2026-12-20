import { flowJson } from '@/lib/flow-api';
import type { TableCheckReport } from '@/lib/dataset-data-ops';

const TABLE_CHECK_POLL_MS = 1500;
/** The FT check runs past the 29s gateway. The worker has 180s. */
const TABLE_CHECK_POLL_LIMIT = 120;

export type TableCheckJobSnapshot = TableCheckReport & {
  status?: string;
  job_id?: string;
  message?: string;
};

function isPending(payload: TableCheckJobSnapshot | null | undefined): boolean {
  if (!payload) return false;
  if (Array.isArray(payload.tables)) return false;
  const status = String(payload.status || '').toLowerCase();
  return Boolean(payload.job_id) && (status === 'pending' || status === 'running' || status === '');
}

export async function waitForTableCheckJob(
  datasetId: string,
  jobId: string,
  opts?: { intervalMs?: number; attempts?: number }
): Promise<TableCheckReport> {
  const intervalMs = opts?.intervalMs ?? TABLE_CHECK_POLL_MS;
  const attempts = opts?.attempts ?? TABLE_CHECK_POLL_LIMIT;
  for (let i = 0; i < attempts; i += 1) {
    const job = await flowJson<TableCheckJobSnapshot>(
      `/datasets/${datasetId}/table-check/jobs/${encodeURIComponent(jobId)}`
    );
    const status = String(job?.status || '').toLowerCase();
    if (job && Array.isArray(job.tables)) return job;
    if (status === 'failed') {
      throw new Error(String(job?.message || 'Could not check that file.'));
    }
    if (i + 1 >= attempts) break;
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
  throw new Error('The table check is still running. Try again in a moment.');
}

/** POST the tables file. When the gateway returns a job, poll until the report is ready. */
export async function checkUploadedTables(
  datasetId: string,
  payload: {
    filename?: string;
    content_base64?: string;
    tables?: Array<Record<string, unknown>>;
    weight_column?: string;
    stub_column?: string;
    banner_column?: string;
  },
  opts?: { intervalMs?: number; attempts?: number }
): Promise<TableCheckReport> {
  const created = await flowJson<TableCheckJobSnapshot>(`/datasets/${datasetId}/table-check`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (created && Array.isArray(created.tables)) return created;
  if (isPending(created) && created.job_id) {
    return waitForTableCheckJob(datasetId, created.job_id, opts);
  }
  throw new Error(String(created?.message || 'Could not check that file.'));
}
