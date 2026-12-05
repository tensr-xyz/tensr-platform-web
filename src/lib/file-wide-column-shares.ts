/** Whole-file category shares for Variable / Evidence / code-frame rails (Paper 4d). */

export type FileWideColumnPage = {
  counts?: Record<string, number>;
  value_labels?: Record<string, string>;
  missing?: number;
  n?: number;
  /** True when the client gave up and must not treat preview rows as the file base. */
  fallback?: boolean;
};

export type FileWideShareRows = { label: string; count: number }[];

/** A `/columns/.../values` body is usable when it carries whole-file `n` and a counts map. */
export function isFileWideColumnPage(
  page: FileWideColumnPage | null | undefined
): page is FileWideColumnPage & { n: number; counts: Record<string, number> } {
  if (!page || page.fallback) return false;
  if (page.counts == null || typeof page.counts !== 'object' || Array.isArray(page.counts)) {
    return false;
  }
  const n = Number(page.n);
  return Number.isFinite(n) && n >= 0;
}

/** Accept an API page even when every cell is missing (empty counts, positive n). */
export function shouldAcceptColumnValuesPage(page: {
  counts?: Record<string, number> | null;
  n?: number | null;
}): boolean {
  if (page.counts == null || typeof page.counts !== 'object' || Array.isArray(page.counts)) {
    return false;
  }
  const n = Number(page.n);
  return Number.isFinite(n) && n >= 0;
}

/** Caption next to code % — never "% of loaded rows" as a settled file base. */
export function variableShareCaption(
  page: FileWideColumnPage | null | undefined,
  settled: boolean
): string {
  if (isFileWideColumnPage(page)) {
    return `% of all ${Number(page.n).toLocaleString('en-GB')} rows`;
  }
  if (!settled) return '% of all rows';
  return '% of all rows';
}

export function fileWideBaseN(
  page: FileWideColumnPage | null | undefined,
  previewLength: number
): number {
  if (isFileWideColumnPage(page)) return Number(page.n) || 1;
  return previewLength || 1;
}

export function fileWideMissingCount(
  page: FileWideColumnPage | null | undefined,
  previewBlanks: number
): number {
  if (isFileWideColumnPage(page)) return Number(page.missing) || 0;
  return previewBlanks;
}

export function missingRowsCaption(missing: number, baseN: number): string {
  if (!missing) return 'None';
  const base = baseN || 1;
  return `${Math.round((missing / base) * 100)}% · ${missing.toLocaleString('en-GB')} rows`;
}

export function percentOfBase(count: number, baseN: number): number {
  const base = baseN || 1;
  return Math.round((count / base) * 100);
}

/** Merge code → label keys the way Variable / Evidence rails show them. */
export function rowsFromFileWideCounts(
  page: Pick<FileWideColumnPage, 'counts' | 'value_labels'> | null | undefined,
  limit = 8
): FileWideShareRows {
  if (!page?.counts) return [];
  const labels = page.value_labels || {};
  const merged = new Map<string, number>();
  for (const [code, count] of Object.entries(page.counts)) {
    const label = labels[code] || code;
    if (!label || label === '—') continue;
    merged.set(label, (merged.get(label) || 0) + Number(count || 0));
  }
  return [...merged.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/**
 * How many distinct codes a variable has across the whole file. The share rows
 * are capped for display, so their length is never the code count.
 */
export function fileWideCodeCount(
  page: Pick<FileWideColumnPage, 'counts' | 'value_labels'> | null | undefined,
  fallback = 0
): number {
  if (!page?.counts) return fallback;
  const labels = page.value_labels || {};
  const seen = new Set<string>();
  for (const code of Object.keys(page.counts)) {
    const label = labels[code] || code;
    if (!label || label === '—') continue;
    seen.add(label);
  }
  const labelled = new Set(Object.values(labels).filter(label => label && label !== '—'));
  return Math.max(seen.size, labelled.size);
}

/** The extra fields a coded open end carries on its `/columns/.../values` page. */
export type CodedColumnPage = FileWideColumnPage & {
  /** People who wrote something in the open end (the base for theme shares). */
  answered_n?: number;
  locked_counts?: Record<string, number>;
};

/** Shown until the whole-file page arrives: no base is claimed and no share is printed. */
export const CODE_FRAME_LOADING_CAPTION = 'Loading shares for everyone who answered…';
export const CODE_FRAME_FAILED_CAPTION = 'Shares did not load';

/** A share, or a dash while the base is unknown (never a share of the preview window). */
export function codeFrameShare(count: number, base: number, settled: boolean): string {
  if (!settled || !(base > 0)) return '–';
  return `${Math.round((count / base) * 100)}%`;
}

/**
 * Base, caption and uncoded count for a code-frame rail.
 * A coded open end is read over the people who answered it, never the whole file
 * and never the preview window; the caption says which base the percentages use.
 */
export function codeFrameBase(
  page: Pick<CodedColumnPage, 'n' | 'missing' | 'answered_n'> | null | undefined,
  settled: boolean
): { base: number; caption: string; uncoded: number | null } {
  const n = Number(page?.n);
  const answered = Number(page?.answered_n);
  const missing = Number(page?.missing) || 0;
  if (settled && Number.isFinite(answered) && page?.answered_n != null && answered >= 0) {
    const coded = Number.isFinite(n) ? Math.max(0, n - missing) : 0;
    return {
      base: answered || 1,
      caption: `% of ${answered.toLocaleString('en-GB')} who answered`,
      uncoded: Math.max(0, answered - coded),
    };
  }
  if (settled && Number.isFinite(n) && n >= 0) {
    return {
      base: n || 1,
      caption: `% of all ${n.toLocaleString('en-GB')} rows`,
      uncoded: null,
    };
  }
  return { base: 0, caption: CODE_FRAME_LOADING_CAPTION, uncoded: null };
}

/** Locked answers per theme from a column's stored locks (code lists keyed by respondent or row). */
export function lockedThemeCounts(
  locked: Record<string, string[]> | null | undefined
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const codes of Object.values(locked || {})) {
    if (!Array.isArray(codes)) continue;
    for (const code of new Set(codes.map(item => String(item).trim()).filter(Boolean))) {
      counts[code] = (counts[code] || 0) + 1;
    }
  }
  return counts;
}
