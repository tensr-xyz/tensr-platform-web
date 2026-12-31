/**
 * Histogram / box payloads from banner series (TEN-146 C13 / C14).
 * Means tables use the book distributions. Categorical numeric scales use
 * answer masses. Never keyed to a customer's column names.
 */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { parseScaleValue } from '@/lib/chart-banner-special';
import {
  currencyUnitFromLabel,
  distributionsForSeries,
  meansDistributionMissing,
  seriesIsMeansMetric,
} from '@/lib/chart-banner-means';
import type { BannerChartSeries } from '@/lib/flow-survey';

export { distributionsForSeries, meansDistributionMissing };

export type BannerDistributionKind = 'histogram' | 'box';

function columnNames(series: BannerChartSeries[]): string[] {
  const names: string[] = [];
  for (const row of series) {
    for (const item of row.values) if (!names.includes(item.name)) names.push(item.name);
  }
  return names;
}

function cellAt(row: BannerChartSeries, name: string) {
  return row.values.find(item => item.name === name) ?? row.values[0];
}

/** Spend axis for a means histogram. Small-multiple panels clip a long stub name. */
function histogramSpendTitle(series: BannerChartSeries[], axisLabel?: string): string {
  const hint = [axisLabel, ...series.map(row => row.label)].filter(Boolean).join(' ');
  const unit = currencyUnitFromLabel(hint);
  return unit ? `Spend (${unit})` : 'Spend';
}

function histogramFromDistributions(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  const columns = distributionsForSeries(series);
  if (!columns.length) return null;
  // One panel, or the whole table: the Total column is the file. A split panel has one column.
  const chosen =
    columns.length === 1
      ? columns[0]!
      : (columns.find(item => item.bannerId === 'total' || item.name === 'Total') ?? columns[0]!);
  if (!chosen.bins.length) return null;
  return {
    kind: 'histogram',
    title: opts?.title || '',
    x_label: histogramSpendTitle(series, opts?.axisLabel),
    bins: chosen.bins.map(bin => ({ start: bin.start, end: bin.end, count: bin.count })),
    value_format: 'plain',
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

function boxFromDistributions(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  const row = series[0];
  const columns = distributionsForSeries(series);
  if (!row || !columns.length) return null;
  return {
    kind: 'boxplot',
    title: opts?.title || '',
    y_label: opts?.axisLabel?.trim() || row.label || 'Mean',
    groups: columns.map(item => ({
      label: item.name,
      min: item.box.min,
      q1: item.box.q1,
      median: item.box.median,
      q3: item.box.q3,
      max: item.box.max,
      outliers: item.box.outliers || [],
      n: item.n,
    })),
    value_format: 'plain',
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

function quantileFromMass(items: { x: number; mass: number }[], quantile: number): number {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const total = sorted.reduce((sum, item) => sum + item.mass, 0);
  const cutoff = total * quantile;
  let seen = 0;
  for (const item of sorted) {
    seen += item.mass;
    if (seen >= cutoff) return item.x;
  }
  return sorted[sorted.length - 1]?.x ?? 0;
}

/** Histogram from discrete answer masses (numeric scale labels). */
function histogramFromMass(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  if (series.length < 2) return null;
  const column = columnNames(series)[0];
  if (!column) return null;
  const points = series
    .map((row, index) => {
      const cell = cellAt(row, column);
      const mass =
        typeof cell?.n === 'number' && Number.isFinite(cell.n)
          ? Math.max(0, cell.n)
          : Math.max(0, Math.abs(cell?.value ?? 0));
      return { start: parseScaleValue(row.label, index), mass };
    })
    .filter(item => item.mass > 0);
  if (points.length < 2) return null;
  const sorted = [...points].sort((a, b) => a.start - b.start);
  const bins = sorted.map((point, index) => {
    const next = sorted[index + 1]?.start;
    const end = next != null ? next : point.start + 1;
    return { start: point.start, end, count: Math.round(point.mass) };
  });
  return {
    kind: 'histogram',
    title: opts?.title || '',
    x_label: opts?.axisLabel?.trim() || 'Answer scale',
    bins,
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function distributionFromBannerSeries(
  series: BannerChartSeries[],
  kind: BannerDistributionKind,
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  if (seriesIsMeansMetric(series)) {
    return kind === 'histogram'
      ? histogramFromDistributions(series, opts)
      : boxFromDistributions(series, opts);
  }
  if (kind === 'histogram') return histogramFromMass(series, opts);
  // Box on a categorical table: treat answer codes as a single pooled sample per column.
  const columns = columnNames(series);
  if (!columns.length) return null;
  const groups = columns
    .map(name => {
      const xs = series
        .map((row, index) => {
          const cell = cellAt(row, name);
          const mass =
            typeof cell?.n === 'number' && Number.isFinite(cell.n)
              ? Math.max(0, cell.n)
              : Math.max(0, Math.abs(cell?.value ?? 0));
          if (!(mass > 0)) return null;
          return { x: parseScaleValue(row.label, index), mass };
        })
        .filter((item): item is { x: number; mass: number } => Boolean(item));
      if (!xs.length) return null;
      const ordered = [...xs].sort((a, b) => a.x - b.x);
      const hasN = series.some(row => {
        const count = cellAt(row, name)?.n;
        return typeof count === 'number' && Number.isFinite(count);
      });
      const n = hasN ? xs.reduce((sum, item) => sum + item.mass, 0) : undefined;
      return {
        label: name,
        min: ordered[0]!.x,
        q1: quantileFromMass(xs, 0.25),
        median: quantileFromMass(xs, 0.5),
        q3: quantileFromMass(xs, 0.75),
        max: ordered[ordered.length - 1]!.x,
        outliers: [] as number[],
        ...(n !== undefined ? { n } : {}),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  if (!groups.length) return null;
  return {
    kind: 'boxplot',
    title: opts?.title || '',
    y_label: opts?.axisLabel?.trim() || 'Answer scale',
    groups,
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

/** Why histogram / box should be disabled (categorical non-numeric stubs). */
export function distributionKindsBlockedReason(series: BannerChartSeries[]): string | null {
  if (seriesIsMeansMetric(series)) {
    return meansDistributionMissing(series)
      ? 'Histogram and box need the answers for each banner column. This table has only the mean.'
      : null;
  }
  const numeric = series.filter(row => {
    const raw = String(row.label || '').trim();
    const cleaned = raw
      .replace(/^[£$€]/, '')
      .replace(/%$/, '')
      .replace(/,/g, '')
      .trim();
    return (
      /^-?\d+(?:\.\d+)?$/.test(cleaned) ||
      /^-?\d+(?:\.\d+)?\s*[-–—to]+\s*-?\d+(?:\.\d+)?$/i.test(cleaned)
    );
  }).length;
  if (series.length >= 2 && numeric >= Math.ceil(series.length * 0.6)) return null;
  return 'Histogram and box need a numeric scale (spend, score, age). This stub looks categorical — use a bar or pie instead.';
}
