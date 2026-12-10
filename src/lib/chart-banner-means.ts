/**
 * Means-table chart helpers (TEN-146 C15 / C13).
 * Numeric stubs expose Mean / SD rows; charts must plot the mean, never the
 * column base, and share kinds (pie / funnel / word cloud) stay off.
 */

import type { BannerChartSeries } from './flow-survey';

export type BannerChartValueKind = 'percent' | 'mean';

export type BannerChartSeriesWithKind = BannerChartSeries & {
  valueKind?: BannerChartValueKind;
};

/** True when the book carries at least one mean summary row. */
export function bookHasMeanRows(book: Record<string, unknown> | null | undefined): boolean {
  if (!book) return false;
  const rows = (book.rows as { kind?: string; label?: string }[]) || [];
  return rows.some(row => row?.kind === 'mean' && String(row.label || '').trim());
}

/** True when chart series came from mean cells (not column %). */
export function seriesIsMeansMetric(series: BannerChartSeries[]): boolean {
  if (!series.length) return false;
  return series.every(row => (row as BannerChartSeriesWithKind).valueKind === 'mean');
}

/** Stub label for a mean row: drop the ", mean" suffix so the legend stays readable. */
export function meanSeriesLabel(label: string): string {
  const raw = String(label || '').trim();
  if (!raw) return 'Mean';
  const stripped = raw.replace(/,\s*mean$/i, '').trim();
  if (/^mean$/i.test(stripped)) return 'Mean';
  return stripped || 'Mean';
}

/** Axis title for means charts — never "Percent". */
export function meansAxisTitle(series: BannerChartSeries[]): string {
  if (!seriesIsMeansMetric(series)) return 'Percent';
  if (series.length === 1) {
    const only = series[0]!.label.trim();
    if (only && !/^mean$/i.test(only)) return only;
  }
  return 'Mean';
}

/**
 * Share / pie / funnel / word-cloud kinds do not suit a means table (one metric
 * per group, not parts of a whole).
 */
export function meansShareKindsBlockedReason(series: BannerChartSeries[]): string | null {
  if (!seriesIsMeansMetric(series)) return null;
  return 'Pie, donut, funnel and word cloud need category shares. This table shows means — use a bar, density, violin, histogram or box instead.';
}
