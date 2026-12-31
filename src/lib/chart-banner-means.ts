/**
 * Means-table chart helpers (TEN-146 C15 / C13).
 * Numeric stubs expose Mean / SD rows; charts must plot the mean, never the
 * column base, and share kinds (pie / funnel / word cloud) stay off.
 *
 * Legacy books that exploded a continuous stub into one % row per amount are
 * detected and collapsed to a single mean series (same path Bar and Map use).
 */

import type { BannerChartSeries } from './flow-survey';

export type BannerChartValueKind = 'percent' | 'mean';

export type BannerChartSeriesWithKind = BannerChartSeries & {
  valueKind?: BannerChartValueKind;
};

/** Same cutoff as the tabulation continuous scale (Mean / SD, not one row per float). */
export const CONTINUOUS_VALUE_ROW_MIN = 12;

type BookRow = {
  kind?: string;
  label?: string;
  column?: string;
  cells?: {
    banner_id?: string;
    percent?: number | null;
    unweighted_n?: number | null;
    column_unweighted_n?: number | null;
    mean?: number | null;
  }[];
};

type BookColumn = { id?: string; label?: string };

/** True when the book carries at least one mean summary row. */
export function bookHasMeanRows(book: Record<string, unknown> | null | undefined): boolean {
  if (!book) return false;
  const rows = (book.rows as { kind?: string; label?: string }[]) || [];
  return rows.some(row => row?.kind === 'mean' && String(row.label || '').trim());
}

/** Parse a stub-value label that is really a number (optionally with currency / commas). */
export function parseNumericRowLabel(label: string): number | null {
  const raw = String(label || '').trim();
  if (!raw) return null;
  const cleaned = raw.replace(/^[£$€]\s*/, '').replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function chartableValueRows(rows: BookRow[]): BookRow[] {
  return rows.filter(row => {
    const kind = String(row?.kind || '').toLowerCase();
    if (
      kind === 'net' ||
      kind === 'base' ||
      kind === 'mean' ||
      kind === 'sd' ||
      kind === 'header'
    ) {
      return false;
    }
    return Boolean(String(row?.label || '').trim());
  });
}

/**
 * True when a cached / saved book turned a continuous stub into one percent row
 * per distinct amount (no Mean/SD rows). Charts must not treat those as category %.
 */
export function bookHasExplodedContinuousValues(
  book: Record<string, unknown> | null | undefined
): boolean {
  if (!book || bookHasMeanRows(book)) return false;
  const rows = chartableValueRows((book.rows as BookRow[]) || []);
  if (rows.length < CONTINUOUS_VALUE_ROW_MIN) return false;
  const numeric = rows.filter(row => parseNumericRowLabel(String(row.label)) != null);
  // Almost every row is a numeric amount — Likert text / short codes stay category tables.
  return numeric.length >= CONTINUOUS_VALUE_ROW_MIN && numeric.length / rows.length >= 0.8;
}

function columnWeight(
  cell:
    | {
        percent?: number | null;
        unweighted_n?: number | null;
        column_unweighted_n?: number | null;
      }
    | undefined
): number {
  if (!cell) return 0;
  if (
    typeof cell.unweighted_n === 'number' &&
    Number.isFinite(cell.unweighted_n) &&
    cell.unweighted_n > 0
  ) {
    return cell.unweighted_n;
  }
  if (typeof cell.percent === 'number' && Number.isFinite(cell.percent) && cell.percent > 0) {
    return cell.percent;
  }
  return 0;
}

/**
 * Collapse an exploded continuous value book to one mean series per banner column.
 * Mean ≈ Σ(amount × n) / Σ(n) (falls back to percent weights when n is missing).
 */
export function meansSeriesFromExplodedContinuousBook(
  book: Record<string, unknown> | null | undefined
): BannerChartSeries[] {
  if (!book || !bookHasExplodedContinuousValues(book)) return [];
  const rows = chartableValueRows((book.rows as BookRow[]) || []);
  const amountRows = rows
    .map(row => ({ row, amount: parseNumericRowLabel(String(row.label)) }))
    .filter((item): item is { row: BookRow; amount: number } => item.amount != null);

  // Keep Total so a collapsed means bar still shows the overall mean (TEN-146 C15).
  const hosts = ((book.banner_columns as BookColumn[]) || []).filter(column => column?.id);
  if (!hosts.length) return [];

  const values = hosts.map(column => {
    const id = String(column.id);
    let weighted = 0;
    let weight = 0;
    let nTotal = 0;
    for (const { row, amount } of amountRows) {
      const cell = (row.cells || []).find(item => String(item.banner_id) === id);
      const w = columnWeight(cell);
      if (w <= 0) continue;
      weighted += amount * w;
      weight += w;
      if (typeof cell?.unweighted_n === 'number' && Number.isFinite(cell.unweighted_n)) {
        nTotal += cell.unweighted_n;
      }
    }
    const mean = weight > 0 ? weighted / weight : 0;
    return {
      name: String(column.label || column.id || '').trim() || id,
      value: mean,
      ...(nTotal > 0 ? { n: nTotal } : {}),
    };
  });

  return [
    {
      // Question label lives on the table title; collapsed series stay "Mean"
      // so the axis never says Percent or "standard deviation".
      label: 'Mean',
      valueKind: 'mean' as const,
      values,
    },
  ].filter(series => series.values.some(item => Number.isFinite(item.value)));
}

/** True when chart series came from mean cells (not column %). */
export function seriesIsMeansMetric(series: BannerChartSeries[]): boolean {
  if (!series.length) return false;
  return series.every(row => (row as BannerChartSeriesWithKind).valueKind === 'mean');
}

/** Distributions for the banner columns still on this series. */
export function distributionsForSeries(
  series: BannerChartSeries[]
): NonNullable<BannerChartSeries['distributions']> {
  const names: string[] = [];
  for (const row of series) {
    for (const item of row.values) if (!names.includes(item.name)) names.push(item.name);
  }
  const found = new Map<string, NonNullable<BannerChartSeries['distributions']>[number]>();
  for (const row of series) {
    for (const item of row.distributions || []) {
      if (!found.has(item.name)) found.set(item.name, item);
    }
  }
  return names.flatMap(name => {
    const hit = found.get(name);
    return hit ? [hit] : [];
  });
}

/** Means charts stay off until the book carries the answers. */
export function meansDistributionMissing(series: BannerChartSeries[]): boolean {
  return seriesIsMeansMetric(series) && distributionsForSeries(series).length === 0;
}

/** Stub label for a mean row: drop the ", mean" suffix so the legend stays readable. */
export function meanSeriesLabel(label: string): string {
  const raw = String(label || '').trim();
  if (!raw) return 'Mean';
  const stripped = raw.replace(/,\s*mean$/i, '').trim();
  if (/^mean$/i.test(stripped)) return 'Mean';
  return stripped || 'Mean';
}

/**
 * Currency / unit symbol from a variable label or metadata string.
 * Reads (GBP)/(USD)/(EUR), ISO codes, or a leading £/$/€ — never hard-codes £.
 */
export function currencyUnitFromLabel(label: string | null | undefined): string | null {
  const raw = String(label || '').trim();
  if (!raw) return null;
  const leading = raw.match(/^([£$€])/);
  if (leading) return leading[1]!;
  const paren = raw.match(/\(\s*(GBP|USD|EUR|£|\$|€)\s*\)/i);
  if (paren) {
    const token = paren[1]!.toUpperCase();
    if (token === 'GBP' || token === '£') return '£';
    if (token === 'USD' || token === '$') return '$';
    if (token === 'EUR' || token === '€') return '€';
  }
  const word = raw.match(/(?:^|[^A-Za-z])(GBP|USD|EUR)(?:[^A-Za-z]|$)/i);
  if (word) {
    const token = word[1]!.toUpperCase();
    if (token === 'GBP') return '£';
    if (token === 'USD') return '$';
    if (token === 'EUR') return '€';
  }
  return null;
}

/** Axis title for means charts — never "Percent"; append unit when the stub names one. */
export function meansAxisTitle(
  series: BannerChartSeries[],
  opts?: { unitHint?: string | null }
): string {
  if (!seriesIsMeansMetric(series)) return 'Percent';
  let base = 'Mean';
  if (series.length === 1) {
    const only = series[0]!.label.trim();
    if (only && !/^mean$/i.test(only)) base = only;
  }
  const unit =
    currencyUnitFromLabel(opts?.unitHint) ||
    currencyUnitFromLabel(series.map(row => row.label).join(' '));
  if (!unit) return base;
  if (base.includes(unit)) return base;
  // Prefer a symbol in parentheses when the label already names an ISO code.
  if (/\(\s*(GBP|USD|EUR)\s*\)/i.test(base)) {
    return base.replace(/\(\s*(GBP|USD|EUR)\s*\)/i, `(${unit})`);
  }
  return `${base} (${unit})`;
}

/**
 * Share / pie / funnel / word-cloud kinds do not suit a means table (one metric
 * per group, not parts of a whole).
 */
export function meansShareKindsBlockedReason(series: BannerChartSeries[]): string | null {
  if (!seriesIsMeansMetric(series)) return null;
  return 'Pie, donut, funnel, word cloud and 100% charts need category shares. This table shows means — use a bar, density, violin, histogram or box instead.';
}
