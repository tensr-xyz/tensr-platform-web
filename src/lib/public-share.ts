import { tensrApiUrl } from '@/lib/tensr-api-url';
import { readableApiError } from '@/lib/flow-api';
import type { PublicViewerControl, SavedViewerView } from '@/lib/share-viewer-controls';
import { getStytchBearerForTensrApi } from '@/utils/auth';
import type { AppGraph, AppWidget } from '@/lib/client-apps';

export type PublicShareTextRun = {
  text?: string;
  href?: string | null;
};

export type PublicSharePageObject = {
  id?: string;
  kind?: string;
  text?: string;
  href?: string | null;
  runs?: PublicShareTextRun[];
  run_id?: string | null;
  frame?: { x?: number; y?: number; w?: number; h?: number };
};

export type PublicShareReportPage = {
  id?: string;
  title?: string;
  objects?: PublicSharePageObject[];
};

export type PublicSharePayload = {
  password_required?: boolean;
  sign_in_required?: boolean;
  viewer_mode?: 'signed_in' | 'anonymous';
  share: {
    id: string;
    token: string;
    kind: 'project_link' | 'output' | 'app';
    role?: string;
    access?: 'signed_in' | 'anonymous';
    run_id?: string | null;
    title?: string | null;
    password_required?: boolean;
    viewer_controls?: unknown[];
    explore_mode?: boolean;
    explore_hidden_columns?: string[];
    saved_views?: unknown[];
  };
  project: { id?: string; name?: string; updated_at?: string };
  workspace?: { name?: string };
  report?: {
    pages?: PublicShareReportPage[];
    shared_count?: number;
    total_count?: number;
    runs?: Record<string, Record<string, unknown>>;
    updated_at?: string;
  };
  run?: Record<string, unknown>;
  /** A published client app, already filtered to what this viewer's login groups may see. */
  app?: {
    id: string;
    title: string;
    access: 'public' | 'signed_in';
    css: string;
    js: string;
    widgets: AppWidget[];
    graph?: AppGraph;
  };
  viewer_groups?: { id: string; label: string }[];
  /**
   * Published apps: "open" shows the saved outputs. "groups" means this viewer's login groups
   * limit the respondents, so every output comes from the view route. "blocked" means a group
   * limits the data and this viewer is in none of them.
   */
  data_restricted?: 'open' | 'groups' | 'blocked';
  /** A published report refilter, or the saved outputs a client app draws: outputs by id. */
  runs?: Record<string, Record<string, unknown>>;
  hidden?: Record<string, string>;
  unfiltered?: Record<string, string>;
  viewer?: {
    explore_mode?: boolean;
    min_base?: number;
    controls?: PublicViewerControl[];
    saved_views?: SavedViewerView[];
  };
};

const PASSWORD_HEADER = 'X-Share-Password';

/** `?embed=1` marks an open that came from an iframe, so the owner sees embedded opens. */
function embedQuery(embedded?: boolean): string {
  return embedded ? '?embed=1' : '';
}

/** True when the page was opened inside an embed (`?embed=1`). Browser only. */
export function isEmbeddedOpen(search?: string): boolean {
  const raw = search ?? (typeof window === 'undefined' ? '' : window.location.search);
  const value = new URLSearchParams(raw).get('embed');
  return value === '1' || value === 'true';
}

/** A signed-in viewer sends their session so login-group content can be chosen for them. */
function sessionHeaders(): HeadersInit {
  const token = getStytchBearerForTensrApi();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function passwordHeaders(password?: string): HeadersInit {
  const cleaned = (password || '').trim();
  return cleaned ? { [PASSWORD_HEADER]: cleaned } : {};
}

async function readShareResponse(response: Response): Promise<PublicSharePayload> {
  if (!response.ok) {
    const text = await response.text();
    const error = new Error(readableApiError(text, response.statusText));
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return response.json() as Promise<PublicSharePayload>;
}

/** Read a share without a session. Used by /s/[token]. */
export async function fetchPublicShare(
  token: string,
  password?: string,
  options?: { embedded?: boolean }
): Promise<PublicSharePayload> {
  const response = await fetch(
    tensrApiUrl(`/api/public/shares/${encodeURIComponent(token)}${embedQuery(options?.embedded)}`),
    {
      method: 'GET',
      headers: { Accept: 'application/json', ...sessionHeaders(), ...passwordHeaders(password) },
    }
  );
  return readShareResponse(response);
}

/** Unlock a password-protected published link. */
export async function unlockPublicShare(
  token: string,
  password: string,
  options?: { embedded?: boolean }
): Promise<PublicSharePayload> {
  const response = await fetch(
    tensrApiUrl(
      `/api/public/shares/${encodeURIComponent(token)}/unlock${embedQuery(options?.embedded)}`
    ),
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    }
  );
  return readShareResponse(response);
}

/** Re-filter a shared output under viewer control values. */
export async function fetchPublicShareView(
  token: string,
  values: Record<string, unknown>,
  password?: string
): Promise<PublicSharePayload> {
  const response = await fetch(
    tensrApiUrl(`/api/public/shares/${encodeURIComponent(token)}/view`),
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...passwordHeaders(password),
      },
      body: JSON.stringify({ values }),
    }
  );
  return readShareResponse(response);
}

/**
 * Work out a published app's outputs for this viewer: their login groups (from their session)
 * and the control values they picked. Only the named output widgets are re-run.
 */
export async function fetchPublicAppOutputs(
  token: string,
  values: Record<string, string>,
  widgetIds: string[] | null,
  password?: string
): Promise<{
  runs: Record<string, Record<string, unknown>>;
  hidden: Record<string, string>;
  unfiltered?: Record<string, string>;
}> {
  const response = await fetch(
    tensrApiUrl(`/api/public/shares/${encodeURIComponent(token)}/view`),
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...sessionHeaders(),
        ...passwordHeaders(password),
      },
      body: JSON.stringify({ values, widget_ids: widgetIds }),
    }
  );
  const body = await readShareResponse(response);
  return { runs: body.runs || {}, hidden: body.hidden || {}, unfiltered: body.unfiltered };
}

/** Save a named set of control values on a shared output. */
export async function savePublicShareView(
  token: string,
  name: string,
  values: Record<string, unknown>,
  password?: string
): Promise<PublicSharePayload> {
  const response = await fetch(
    tensrApiUrl(`/api/public/shares/${encodeURIComponent(token)}/views`),
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...passwordHeaders(password),
      },
      body: JSON.stringify({ name, values }),
    }
  );
  return readShareResponse(response);
}

export function publicSharePath(token: string): string {
  return `/s/${token}`;
}

/** Absolute URL for a published share (browser only). */
export function publicShareUrl(token: string): string {
  if (typeof window === 'undefined') return publicSharePath(token);
  return `${window.location.origin}${publicSharePath(token)}`;
}

/** iframe snippet for embedding a published report in another page. */
export function publicShareEmbedSnippet(token: string, title?: string): string {
  const base = typeof window === 'undefined' ? publicSharePath(token) : publicShareUrl(token);
  const src = `${base}?embed=1`;
  const label = (title || 'Published report').replace(/"/g, '&quot;');
  return `<iframe src="${src}" title="${label}" width="100%" height="800" style="border:0;border-radius:8px;" loading="lazy" allowfullscreen></iframe>`;
}

const PASSWORD_STORAGE_PREFIX = 'tensr.share.password.';

export function rememberSharePassword(token: string, password: string): void {
  if (typeof window === 'undefined') return;
  const cleaned = password.trim();
  if (!cleaned) {
    window.sessionStorage.removeItem(`${PASSWORD_STORAGE_PREFIX}${token}`);
    return;
  }
  window.sessionStorage.setItem(`${PASSWORD_STORAGE_PREFIX}${token}`, cleaned);
}

export function recalledSharePassword(token: string): string {
  if (typeof window === 'undefined') return '';
  return window.sessionStorage.getItem(`${PASSWORD_STORAGE_PREFIX}${token}`) || '';
}

/** Short date for the public viewer subtitle, e.g. "21 Nov". */
export function formatShareUpdated(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * Fold a published-report refilter into the report the page is showing.
 * Refiltered outputs replace the originals. An output that was hidden (too few
 * respondents) is removed so its unfiltered numbers never show under a filter.
 */
export function applyReportRefilter(
  report: NonNullable<PublicSharePayload['report']>,
  refilter: Pick<PublicSharePayload, 'runs' | 'hidden'>
): { report: NonNullable<PublicSharePayload['report']>; hidden: Record<string, string> } {
  const hidden = refilter.hidden || {};
  const next: Record<string, Record<string, unknown>> = {};
  for (const [runId, run] of Object.entries(report.runs || {})) {
    if (runId in hidden) continue;
    next[runId] = run;
  }
  for (const [runId, run] of Object.entries(refilter.runs || {})) {
    if (runId in hidden) continue;
    next[runId] = run;
  }
  return { report: { ...report, runs: next }, hidden };
}

export type HiddenRunNotice = { title: string; reason: string };

/** Each hidden output with its title and the plain-English reason a viewer sees. */
export function hiddenRunNotices(
  report: NonNullable<PublicSharePayload['report']> | undefined,
  hidden: Record<string, string> | undefined
): Record<string, HiddenRunNotice> {
  const out: Record<string, HiddenRunNotice> = {};
  for (const [runId, reason] of Object.entries(hidden || {})) {
    const run = report?.runs?.[runId];
    const title = typeof run?.title === 'string' ? run.title.trim() : '';
    out[runId] = { title: title || 'This output', reason: String(reason || '').trim() };
  }
  return out;
}

/** "Base: 412 respondents" for an output that was re-run under a viewer's picks. */
export function viewerBaseLabel(run: Record<string, unknown> | undefined): string {
  const filter = run?.viewer_filter;
  if (!filter || typeof filter !== 'object') return '';
  const base = Number((filter as { base_n?: unknown }).base_n);
  if (!Number.isFinite(base) || base <= 0) return '';
  return `Base: ${Math.round(base).toLocaleString('en-GB')} respondents`;
}

export type ShareUsage = {
  opens?: number;
  embedded_opens?: number;
  last_opened_at?: string | null;
};

/** "2 hours ago", "yesterday", "3 days ago". Empty when the time cannot be read. */
export function relativeTimeLabel(iso?: string | null, now: number = Date.now()): string {
  if (!iso) return '';
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  const seconds = Math.max(0, Math.floor((now - then) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 60) return `${days} days ago`;
  return formatShareUpdated(iso);
}

/** Owner-facing line under the published link: "Opened 46 times · last 2 hours ago". */
export function shareUsageLabel(usage?: ShareUsage | null, now: number = Date.now()): string {
  const opens = Math.max(0, Math.floor(Number(usage?.opens) || 0));
  if (!opens) return 'Not opened yet';
  const embedded = Math.min(opens, Math.max(0, Math.floor(Number(usage?.embedded_opens) || 0)));
  const parts = [`Opened ${opens === 1 ? 'once' : `${opens} times`}`];
  if (embedded) parts.push(`${embedded} embedded`);
  const last = relativeTimeLabel(usage?.last_opened_at, now);
  if (last) parts.push(`last ${last}`);
  return parts.join(' · ');
}
