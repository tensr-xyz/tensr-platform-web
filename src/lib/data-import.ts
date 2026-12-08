import { tensrApiUrl } from '@/lib/tensr-api-url';
import { handleUnauthorizedResponse } from '@/lib/session-expired';
import { PERSONAL_ACCOUNT_KEY } from '@/lib/active-organisation';
import { ApiRequestError, formatApiErrorMessage } from '@/lib/api-error';
import type { PlatformPullResult } from '@/lib/survey-connectors';

/** The places a file can come from besides an upload or a survey platform (Paper 10c / TEN-160). */
export type OtherPlaceId = 'drive' | 'url' | 'database' | 'paste' | 'entered_table';

export type OtherPlace = {
  id: OtherPlaceId;
  label: string;
  /** False for places that need a service Tensr does not have yet. */
  available: boolean;
};

export const OTHER_PLACES: OtherPlace[] = [
  { id: 'drive', label: 'Google Drive / OneDrive / Dropbox / Box', available: true },
  { id: 'url', label: 'From a link (URL)', available: true },
  { id: 'database', label: 'Database / Snowflake', available: false },
  { id: 'paste', label: 'Paste or type data', available: true },
  { id: 'entered_table', label: 'Paste or enter a table', available: true },
];

/** Cloud drives named in a link, so the form can say what it recognised. */
const DRIVE_HOSTS: Array<[RegExp, string]> = [
  [/(^|\.)(drive|docs)\.google\.com$/i, 'Google Drive'],
  [/(^|\.)(1drv\.ms|onedrive\.live\.com|sharepoint\.com)$/i, 'OneDrive'],
  [/(^|\.)(dropbox\.com|dropboxusercontent\.com)$/i, 'Dropbox'],
  [/(^|\.)(box\.com|boxcloud\.com)$/i, 'Box'],
];

function hostOf(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
      .hostname;
  } catch {
    return '';
  }
}

/** The cloud drive a pasted link belongs to, or '' for any other address. */
export function driveProviderFor(link: string): string {
  const host = hostOf(link);
  if (!host) return '';
  return DRIVE_HOSTS.find(([pattern]) => pattern.test(host))?.[1] || '';
}

/** Why a link cannot be sent yet, in words that say what to do. Blank when it looks usable. */
export function linkProblem(link: string): string {
  const text = link.trim();
  if (!text) return 'Paste a link to a data file.';
  if (/\s/.test(text)) return 'A link has no spaces in it. Paste just the address.';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) && !/^https?:\/\//i.test(text)) {
    return 'Only web links (https://) can be imported.';
  }
  if (!hostOf(text).includes('.')) return 'That does not look like a web address.';
  return '';
}

export type PastedShape = {
  rows: number;
  columns: number;
  delimiter: 'tab' | 'comma' | 'semicolon' | 'pipe';
};

/** What a pasted block will become: the first row is the header, blank lines are ignored. */
export function pastedShape(text: string): PastedShape | null {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter(line => line.trim());
  if (!lines.length) return null;
  const header = lines[0];
  const marks: Array<[PastedShape['delimiter'], string]> = [
    ['tab', '\t'],
    ['comma', ','],
    ['semicolon', ';'],
    ['pipe', '|'],
  ];
  let best: PastedShape['delimiter'] = 'comma';
  let most = 0;
  for (const [name, mark] of marks) {
    const count = header.split(mark).length - 1;
    if (count > most) {
      most = count;
      best = name;
    }
  }
  return { rows: Math.max(0, lines.length - 1), columns: most + 1, delimiter: best };
}

/** Why pasted text cannot be sent yet. Blank when it is a header and at least one row. */
export function pasteProblem(text: string): string {
  const shape = pastedShape(text);
  if (!shape) return 'Paste or type some data first. The first row should be the column names.';
  if (shape.rows < 1) return 'Add at least one row under the column names.';
  return '';
}

/** One line under the paste box, e.g. "3 rows · 4 columns". */
export function pastedSummary(text: string): string {
  const shape = pastedShape(text);
  if (!shape || shape.rows < 1) return '';
  const rows = `${shape.rows.toLocaleString('en-GB')} ${shape.rows === 1 ? 'row' : 'rows'}`;
  const columns = `${shape.columns} ${shape.columns === 1 ? 'column' : 'columns'}`;
  return `${rows} · ${columns}`;
}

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

async function send(
  token: string,
  path: string,
  body: Record<string, unknown> | null
): Promise<PlatformPullResult> {
  const response = await fetch(tensrApiUrl(path), {
    method: 'POST',
    headers: headers(token),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (handleUnauthorizedResponse(response)) throw new Error('Sign in again.');
  if (!response.ok) {
    const text = await response.text();
    throw new Error(formatApiErrorMessage(new ApiRequestError(response.status, text)));
  }
  const result = (await response.json()) as PlatformPullResult;
  if (!result.dataset_id) throw new Error('The file did not come back. Try again.');
  return result;
}

export function importFromLink(
  token: string,
  input: { url: string; scope: 'personal' | 'team' }
): Promise<PlatformPullResult> {
  return send(token, '/datasets/import-link', { url: input.url.trim(), scope: input.scope });
}

export function importPastedData(
  token: string,
  input: { text: string; name?: string; scope: 'personal' | 'team' }
): Promise<PlatformPullResult> {
  return send(token, '/datasets/import-paste', {
    text: input.text,
    name: input.name?.trim() || undefined,
    scope: input.scope,
  });
}

export type EnteredTableResult = PlatformPullResult & {
  as_table?: boolean;
  spec_id?: string;
  table_number?: number;
  title?: string;
};

/** Paste or Excel that is already a table of numbers (not respondent rows). */
export function importEnteredTable(
  token: string,
  input: {
    text?: string;
    name?: string;
    filename?: string;
    contentBase64?: string;
    scope: 'personal' | 'team';
  }
): Promise<EnteredTableResult> {
  return send(token, '/datasets/import-entered-table', {
    text: input.text,
    name: input.name?.trim() || undefined,
    filename: input.filename,
    content_base64: input.contentBase64,
    scope: input.scope,
  }) as Promise<EnteredTableResult>;
}

/** Why an entered-table paste cannot be sent yet. Blank when it looks usable. */
export function enteredTableProblem(text: string, hasFile: boolean): string {
  if (hasFile) return '';
  const shape = pastedShape(text);
  if (!shape) {
    return 'Paste a finished table, or choose an Excel file that already holds the numbers.';
  }
  if (shape.rows < 1) return 'Add at least one row under the column names.';
  if (shape.columns < 2) {
    return 'A finished table needs a column of row labels and at least one column of numbers.';
  }
  return '';
}

/** Fetch the link again into a new version. Coding and weights stay on the same rows. */
export function refreshLinkedDataset(
  token: string,
  datasetId: string
): Promise<PlatformPullResult> {
  return send(token, `/datasets/${encodeURIComponent(datasetId)}/link/refresh`, null);
}

/** Team when an organisation is active, otherwise the person's own space. */
export function importScope(): 'personal' | 'team' {
  if (typeof window === 'undefined') return 'personal';
  const orgId = localStorage.getItem('activeOrganizationId');
  return orgId && orgId !== PERSONAL_ACCOUNT_KEY ? 'team' : 'personal';
}
