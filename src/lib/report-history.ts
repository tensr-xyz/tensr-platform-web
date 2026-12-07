/** Report version history rows and copy (TEN-151, Paper 6o). Labels only, never ids. */

export type ReportRevision = {
  id: string;
  created_at?: string;
  reason?: string;
  summary?: string;
  n_pages?: number;
  /** A person's name, resolved by the API. Never a user id. */
  created_by_name?: string | null;
};

export type ReportRevisionList = {
  ok?: boolean;
  revisions?: ReportRevision[];
  n_revisions?: number;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function sameDay(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

/** "Today, 14:32", "Yesterday, 17:48", "28 Nov, 09:12", or "3 Mar 2025, 09:12" for older years. */
export function formatRevisionWhen(createdAt: string | undefined, now: Date = new Date()): string {
  const when = createdAt ? new Date(createdAt) : null;
  if (!when || Number.isNaN(when.getTime())) return 'Earlier';
  const time = `${pad(when.getHours())}:${pad(when.getMinutes())}`;
  if (sameDay(when, now)) return `Today, ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(when, yesterday)) return `Yesterday, ${time}`;
  const day = `${when.getDate()} ${MONTHS[when.getMonth()]}`;
  return when.getFullYear() === now.getFullYear()
    ? `${day}, ${time}`
    : `${day} ${when.getFullYear()}, ${time}`;
}

export function revisionPagesLabel(count: number | undefined): string {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  return `${n} ${n === 1 ? 'page' : 'pages'}`;
}

/** Row title: the plain-English summary the API stored, with a safe fallback. */
export function revisionTitle(revision: ReportRevision): string {
  const text = String(revision.summary || '').trim();
  return text || 'Edited report';
}

/** Second line of a row: "12 pages · Today, 14:32 · Sam Rivera" (name only when known). */
export function revisionMeta(revision: ReportRevision, now: Date = new Date()): string {
  const base = `${revisionPagesLabel(revision.n_pages)} · ${formatRevisionWhen(revision.created_at, now)}`;
  const who = String(revision.created_by_name || '').trim();
  return who ? `${base} · ${who}` : base;
}

export function revisionsEmptyLabel(): string {
  return 'No earlier versions yet. Each change you save to the report is kept here.';
}

function minuteBucket(createdAt: string | undefined): string {
  const when = createdAt ? new Date(createdAt) : null;
  if (!when || Number.isNaN(when.getTime())) return String(createdAt || '');
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}T${pad(when.getHours())}:${pad(when.getMinutes())}`;
}

/** Display twin key: same minute, summary and page count look identical in the dialog. */
export function revisionDisplayKey(revision: ReportRevision): string {
  const summary = String(revision.summary || '').trim() || 'Edited report';
  const pages = Math.max(0, Math.floor(Number(revision.n_pages) || 0));
  return `${minuteBucket(revision.created_at)}|${summary}|${pages}`;
}

/**
 * Newest first; rows without an id are dropped.
 * Consecutive same-minute display twins collapse to the newest (TEN-151 QA).
 * Rows with no usable timestamp are never treated as twins.
 */
export function visibleRevisions(rows: ReportRevision[] | undefined): ReportRevision[] {
  const kept: ReportRevision[] = [];
  for (const row of rows || []) {
    if (!row || !String(row.id || '').trim()) continue;
    const prev = kept[kept.length - 1];
    if (
      prev &&
      minuteBucket(prev.created_at) &&
      minuteBucket(row.created_at) &&
      revisionDisplayKey(prev) === revisionDisplayKey(row)
    ) {
      continue;
    }
    kept.push(row);
  }
  return kept;
}
