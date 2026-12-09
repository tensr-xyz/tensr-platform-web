/** SQL, cloud-drive OAuth and Team files (TEN-160 C5–C7). */

import { tensrApiUrl } from '@/lib/tensr-api-url';
import { handleUnauthorizedResponse } from '@/lib/session-expired';
import { PERSONAL_ACCOUNT_KEY } from '@/lib/active-organisation';
import { ApiRequestError, formatApiErrorMessage } from '@/lib/api-error';
import type { PlatformPullResult } from '@/lib/survey-connectors';
import { importScope } from '@/lib/data-import';

export type SqlDialectId = 'postgres' | 'mysql' | 'sqlserver' | 'snowflake';

export type TeamFileRow = {
  dataset_id: string;
  original_filename: string;
  n_rows?: number | null;
  n_cols?: number | null;
  shared_in_projects?: string[];
};

function headers(token: string): Record<string, string> {
  const out: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
  if (typeof window !== 'undefined') {
    const orgId = localStorage.getItem('activeOrganizationId');
    if (orgId && orgId !== PERSONAL_ACCOUNT_KEY) out['X-Organization-Id'] = orgId;
  }
  return out;
}

async function readJson<T>(response: Response): Promise<T> {
  if (handleUnauthorizedResponse(response)) throw new Error('Sign in again.');
  if (!response.ok) {
    throw new Error(
      formatApiErrorMessage(new ApiRequestError(response.status, await response.text()))
    );
  }
  return (await response.json()) as T;
}

export function sqlProblem(input: {
  dialect: string;
  host?: string;
  account?: string;
  user: string;
  password: string;
  database: string;
  query: string;
  table: string;
}): string {
  if (!input.dialect) return 'Choose a database type.';
  if (input.dialect === 'snowflake') {
    if (!input.account?.trim()) return 'Enter the Snowflake account.';
  } else if (!input.host?.trim()) {
    return 'Enter the host.';
  }
  if (!input.user.trim()) return 'Enter the user name.';
  if (!input.password) return 'Enter the password.';
  if (!input.database.trim()) return 'Enter the database name.';
  if (!input.query.trim() && !input.table.trim()) {
    return 'Enter a SQL query, or the name of a table.';
  }
  return '';
}

export async function importSqlSource(
  token: string,
  input: {
    dialect: SqlDialectId;
    credentials: Record<string, string>;
    query?: string;
    table?: string;
    name?: string;
    refreshHours?: number;
  }
): Promise<PlatformPullResult> {
  const response = await fetch(tensrApiUrl('/datasets/data-sources/sql/import'), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({
      dialect: input.dialect,
      credentials: input.credentials,
      query: input.query?.trim() || undefined,
      table: input.table?.trim() || undefined,
      name: input.name?.trim() || undefined,
      refresh_hours: input.refreshHours || 0,
      scope: importScope(),
    }),
  });
  const result = await readJson<PlatformPullResult>(response);
  if (!result.dataset_id) throw new Error('The query did not come back as a data set.');
  return result;
}

export async function listTeamFiles(token: string): Promise<TeamFileRow[]> {
  const response = await fetch(tensrApiUrl('/datasets/team-files'), {
    headers: headers(token),
  });
  const body = await readJson<{ files?: TeamFileRow[] }>(response);
  return body.files || [];
}

export async function useTeamFile(
  token: string,
  datasetId: string,
  projectId: string
): Promise<TeamFileRow> {
  const response = await fetch(
    tensrApiUrl(`/datasets/team-files/${encodeURIComponent(datasetId)}/use`),
    {
      method: 'POST',
      headers: headers(token),
      body: JSON.stringify({ project_id: projectId }),
    }
  );
  const body = await readJson<{ file: TeamFileRow }>(response);
  return body.file;
}

export async function markTeamFile(token: string, datasetId: string): Promise<TeamFileRow> {
  const response = await fetch(tensrApiUrl('/datasets/team-files/mark'), {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({ dataset_id: datasetId }),
  });
  const body = await readJson<{ file: TeamFileRow }>(response);
  return body.file;
}

/** Free plan = 100 MB, paid = 2 GB. Used before any byte is sent. */
export const FREE_UPLOAD_BYTES = 100 * 1024 * 1024;
export const PAID_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024;

export function uploadCapFromEntitlements(
  entitlements: { max_upload_bytes?: number; plan_code?: string } | null | undefined
): number {
  const cap = Number(entitlements?.max_upload_bytes || 0);
  if (cap > 0) return cap;
  const code = entitlements?.plan_code || 'none';
  return code === 'pro' || code === 'pro_plus' || code === 'teams'
    ? PAID_UPLOAD_BYTES
    : FREE_UPLOAD_BYTES;
}

/** Same words the server uses when a file is over the plan limit. */
export function clientFileTooLargeMessage(input: {
  filename: string;
  nbytes: number;
  cap: number;
  planCode?: string | null;
}): string {
  const code = input.planCode || 'trial';
  const paid = code === 'pro' || code === 'pro_plus' || code === 'teams';
  let planWord = paid ? 'your plan' : 'the free plan';
  if (code === 'trial') planWord = 'your trial';
  const size = formatBytesLocal(input.nbytes);
  const limit = formatBytesLocal(input.cap);
  let message = `This file is ${size}. ${planWord[0].toUpperCase()}${planWord.slice(1)} allows files up to ${limit}.`;
  const lower = input.filename.toLowerCase();
  if (!lower.endsWith('.zsav') && !lower.endsWith('.zip')) {
    message += ' Save SPSS data as .zsav, or zip the file, and upload that.';
  } else {
    message += ' Remove columns you do not need and upload it again.';
  }
  if (!paid) message += ' Paid plans allow files up to 2 GB. [Upgrade](/settings/billing)';
  return message;
}

function formatBytesLocal(nbytes: number): string {
  const value = Math.max(0, Number(nbytes) || 0);
  if (value >= 1024 ** 3) {
    const gigabytes = value / 1024 ** 3;
    return `${gigabytes.toFixed(1).replace(/\.0$/, '')} GB`;
  }
  const megabytes = value / 1024 ** 2;
  if (megabytes >= 10 || megabytes === Math.floor(megabytes)) return `${Math.round(megabytes)} MB`;
  return `${megabytes.toFixed(1)} MB`;
}
