/** Tidy tables (Paper 9b): prune dull, small-base, or broken saved tables. */

export type TidyMode = 'park' | 'hide' | 'delete';

/** Prune criteria shown in Paper 9b. `needs_rebuild` / `no_comparison` are listed, not acted on. */
export type TidyReason =
  | 'not_significant'
  | 'small_base'
  | 'broken'
  | 'no_comparison'
  | 'needs_rebuild';

export type TidyCriteria = {
  mode: TidyMode;
  alpha: number;
  minBase: number;
  deleteIfBroken: boolean;
  deleteIfNotSignificant: boolean;
  /** When true, small-base tables are hidden (not parked) even if Then is Park. */
  hideSmallBase: boolean;
};

/** Confidence presets for the Tidy level picker (Displayr 99.9 / 99 / 95). */
export const TIDY_LEVEL_PRESETS: { label: string; alpha: number }[] = [
  { label: '99.9%', alpha: 0.001 },
  { label: '99%', alpha: 0.01 },
  { label: '95%', alpha: 0.05 },
];

export type TidyReasonRow = {
  reason: TidyReason;
  count: number;
  label: string;
};

export type TidyDecision = {
  id?: string;
  label?: string;
  reason?: string;
  action?: string;
  detail?: string;
};

/** A table with significant results, offered as worth reading first. */
export type TidyInteresting = {
  id?: string;
  label?: string;
  n_significant?: number;
  detail?: string;
};

export type TidyScanResult = {
  ok?: boolean;
  dry_run?: boolean;
  n_tables?: number;
  n_tables_total?: number;
  n_unchecked?: number;
  /** Where the next request carries on; absent or null when every table was checked. */
  next_offset?: number | null;
  n_pruned?: number;
  n_needs_rebuild?: number;
  reason_counts?: Partial<Record<TidyReason | 'keep', number>>;
  reason_rows?: TidyReasonRow[];
  confirm_label?: string;
  decisions?: TidyDecision[];
  /** Tables with significant results, most differences first. */
  interesting?: TidyInteresting[];
  criteria?: Record<string, unknown>;
};

const PRUNE_REASONS: TidyReason[] = ['not_significant', 'small_base', 'broken', 'no_comparison'];

/** Paper 9b defaults: 95%, base under 50, include broken, hide small bases. */
export const DEFAULT_TIDY_CRITERIA: TidyCriteria = {
  mode: 'park',
  alpha: 0.05,
  minBase: 50,
  deleteIfBroken: true,
  deleteIfNotSignificant: true,
  hideSmallBase: true,
};

export function confidenceFromAlpha(alpha: number): number {
  const pct = Math.round((1 - alpha) * 1000) / 10;
  if (pct >= 99.9) return 99.9;
  if (pct >= 99) return 99;
  if (pct >= 95) return 95;
  if (pct >= 90) return 90;
  return pct;
}

export function reasonRowLabel(
  reason: TidyReason,
  criteria: TidyCriteria = DEFAULT_TIDY_CRITERIA
): string {
  if (reason === 'not_significant') {
    const pct = confidenceFromAlpha(criteria.alpha);
    const label = Number.isInteger(pct) ? `${pct}` : String(pct);
    return `No significant differences at ${label}%`;
  }
  if (reason === 'small_base') {
    return `Every column base under ${criteria.minBase}`;
  }
  if (reason === 'no_comparison') {
    return 'No comparison (no banner)';
  }
  if (reason === 'needs_rebuild') {
    return 'Need a rebuild first';
  }
  return 'Broken (a source question was removed)';
}

export function tidyModeLabel(mode: TidyMode, n: number): string {
  const count = Math.max(0, Math.floor(n));
  const noun = count === 1 ? 'table' : 'tables';
  if (mode === 'delete') return `Delete ${count} ${noun}`;
  if (mode === 'hide') return `Hide ${count} ${noun}`;
  return `Park ${count} ${noun}`;
}

export function tidyCriteriaBody(criteria: TidyCriteria): Record<string, unknown> {
  return {
    mode: criteria.mode,
    alpha: criteria.alpha,
    min_base: criteria.minBase,
    delete_if_broken: criteria.deleteIfBroken,
    delete_if_not_significant: criteria.deleteIfNotSignificant,
    hide_small_base: criteria.hideSmallBase,
  };
}

/** Alpha for a preset label, or a custom percent (e.g. 90 → 0.1). */
export function alphaFromLevelPercent(percent: number): number {
  if (percent >= 99.9) return 0.001;
  if (percent >= 99) return 0.01;
  if (percent >= 95) return 0.05;
  const pct = Math.max(50, Math.min(99.9, percent));
  return Math.round((1 - pct / 100) * 10000) / 10000;
}

export function levelPercentFromAlpha(alpha: number): number {
  return confidenceFromAlpha(alpha);
}

export function isPresetAlpha(alpha: number): boolean {
  return TIDY_LEVEL_PRESETS.some(item => Math.abs(item.alpha - alpha) < 1e-12);
}

export function tidyScanBody(
  criteria: TidyCriteria,
  dryRun: boolean,
  options: { offset?: number; specIds?: string[] } = {}
): string {
  return JSON.stringify({
    scan_saved: true,
    dry_run: dryRun,
    apply_to_report: true,
    criteria: tidyCriteriaBody(criteria),
    ...(options.offset ? { scan_offset: options.offset } : {}),
    ...(options.specIds ? { spec_ids: options.specIds } : {}),
  });
}

/**
 * A big project is checked in several requests, each from where the last stopped. This
 * folds one answer into the running total so the counts grow as tables are checked.
 */
export function mergeTidyScan(
  previous: TidyScanResult | null | undefined,
  next: TidyScanResult
): TidyScanResult {
  if (!previous) return next;
  const counts: Partial<Record<TidyReason | 'keep', number>> = {
    ...(previous.reason_counts || {}),
  };
  for (const [key, value] of Object.entries(next.reason_counts || {})) {
    const reason = key as TidyReason | 'keep';
    counts[reason] = (counts[reason] ?? 0) + (value ?? 0);
  }
  const seen = new Set<string>();
  const decisions = [...(previous.decisions || []), ...(next.decisions || [])].filter(item => {
    const key = String(item.id || item.label || '');
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    ...next,
    n_tables: (previous.n_tables ?? 0) + (next.n_tables ?? 0),
    n_pruned: (previous.n_pruned ?? 0) + (next.n_pruned ?? 0),
    n_needs_rebuild: (previous.n_needs_rebuild ?? 0) + (next.n_needs_rebuild ?? 0),
    reason_counts: counts,
    reason_rows: undefined,
    confirm_label: undefined,
    decisions,
    interesting: mergeInteresting(previous.interesting, next.interesting),
  };
}

/** Every request lists its own tables; together they read most-differences first, once each. */
function mergeInteresting(
  previous: TidyInteresting[] | undefined,
  next: TidyInteresting[] | undefined
): TidyInteresting[] {
  const seen = new Set<string>();
  const all = [...(previous || []), ...(next || [])].filter(item => {
    const key = String(item.id || item.label || '');
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return all
    .map((item, order) => ({ item, order }))
    .sort((a, b) => (b.item.n_significant ?? 0) - (a.item.n_significant ?? 0) || a.order - b.order)
    .map(entry => entry.item);
}

/** The tables worth a look, most significant differences first. Labels only. */
export function tidyInterestingTables(
  result: TidyScanResult | null | undefined
): TidyInteresting[] {
  return mergeInteresting(undefined, result?.interesting).filter(item =>
    Boolean(item.label || item.id)
  );
}

/** The summary row beside the prune reasons: how many tables are worth a look, and at what confidence. */
export function tidyInterestingRowLabel(criteria: TidyCriteria = DEFAULT_TIDY_CRITERIA): string {
  const pct = confidenceFromAlpha(criteria.alpha);
  return `Worth a look: significant differences at ${Number.isInteger(pct) ? pct : String(pct)}%`;
}

/** The tables a scan proposes to act on, so applying never has to re-read the project. */
export function tidyActionIds(result: TidyScanResult | null | undefined): string[] {
  const ids: string[] = [];
  for (const item of result?.decisions || []) {
    const id = String(item?.id || '');
    if (id && item.action && item.action !== 'keep' && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** One line while a scan is still going: how far it has got. */
export function tidyProgressNote(total: number, checked: number): string {
  const all = Math.max(0, Math.floor(total));
  if (all < 1) return '';
  const done = Math.min(all, Math.max(0, Math.floor(checked)));
  return `Checking saved tables… ${done} of ${all}`;
}

/** Prefer API reason_rows; fall back to counts + local labels. Paper 9b prune rows only. */
export function tidyReasonRows(
  result: TidyScanResult | null | undefined,
  criteria: TidyCriteria = DEFAULT_TIDY_CRITERIA
): TidyReasonRow[] {
  const fromApi = (result?.reason_rows || []).filter(
    (row): row is TidyReasonRow => Boolean(row) && PRUNE_REASONS.includes(row.reason as TidyReason)
  );
  if (fromApi.length) {
    return PRUNE_REASONS.map(reason => {
      const hit = fromApi.find(row => row.reason === reason);
      return {
        reason,
        count: hit?.count ?? result?.reason_counts?.[reason] ?? 0,
        label: hit?.label || reasonRowLabel(reason, criteria),
      };
    });
  }
  return PRUNE_REASONS.map(reason => ({
    reason,
    count: result?.reason_counts?.[reason] ?? 0,
    label: reasonRowLabel(reason, criteria),
  }));
}

/** Stale / unbuilt tables counted separately; not included in park/hide/delete. */
export function tidyNeedsRebuildCount(result: TidyScanResult | null | undefined): number {
  if (typeof result?.n_needs_rebuild === 'number') {
    return Math.max(0, Math.floor(result.n_needs_rebuild));
  }
  const fromRows = (result?.reason_rows || []).find(row => row.reason === 'needs_rebuild');
  if (fromRows && typeof fromRows.count === 'number') {
    return Math.max(0, Math.floor(fromRows.count));
  }
  return Math.max(0, Math.floor(result?.reason_counts?.needs_rebuild ?? 0));
}

export function tidyNeedsRebuildNote(count: number): string {
  const n = Math.max(0, Math.floor(count));
  if (n < 1) return '';
  const noun = n === 1 ? 'table needs' : 'tables need';
  return `${n} ${noun} a rebuild first — left alone.`;
}

/** What the scan covered: every saved table on the project, or how many it ran out of time for. */
export function tidyScopeNote(result: TidyScanResult | null | undefined): string {
  if (!result) return '';
  const total = Math.max(0, Math.floor(result.n_tables_total ?? result.n_tables ?? 0));
  const unchecked = Math.max(0, Math.floor(result.n_unchecked ?? 0));
  if (total < 1) return '';
  if (unchecked > 0) {
    const noun = unchecked === 1 ? 'table was' : 'tables were';
    return `Checked ${total - unchecked} of ${total} saved tables. ${unchecked} ${noun} not checked and left alone.`;
  }
  return `Checked every saved table on this project (${total}).`;
}

export function tidyConfirmLabel(
  result: TidyScanResult | null | undefined,
  mode: TidyMode
): string {
  if (result?.confirm_label && result.criteria && String(result.criteria.mode || '') === mode) {
    return result.confirm_label;
  }
  return tidyModeLabel(mode, result?.n_pruned ?? 0);
}
