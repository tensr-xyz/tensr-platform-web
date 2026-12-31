/**
 * Histogram / box payloads from banner series (TEN-146 C13 / C14).
 * Means tables use Normal(mean, sd) summaries; categorical numeric scales use
 * answer masses. Never keyed to a customer's column names.
 */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { densityFromMeanSd, parseScaleValue } from '@/lib/chart-banner-special';
import { currencyUnitFromLabel, seriesIsMeansMetric } from '@/lib/chart-banner-means';
import type { BannerChartSeries } from '@/lib/flow-survey';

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

/** Histogram bins from Normal(mean, sd) samples for a means table. */
function histogramFromMeans(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  const row = series[0];
  if (!row) return null;
  const columns = columnNames(series);
  if (!columns.length) return null;
  // Pool group means into one shared scale so small-multiples stay comparable.
  const samples: number[] = [];
  for (const name of columns) {
    const cell = cellAt(row, name);
    if (!cell || !Number.isFinite(cell.value)) continue;
    const curve = densityFromMeanSd(cell.value, cell.sd ?? cell.se ?? 0, { trimMin: 0 });
    for (const point of curve) {
      const copies = Math.max(1, Math.round(point.y * 20));
      for (let i = 0; i < copies; i += 1) samples.push(point.x);
    }
  }
  if (samples.length < 2) return null;
  const min = Math.min(...samples);
  const max = Math.max(...samples);
  const binsCount = Math.min(12, Math.max(5, Math.round(Math.sqrt(samples.length))));
  const width = (max - min) / binsCount || 1;
  const bins = Array.from({ length: binsCount }, (_, i) => {
    const start = min + i * width;
    const end = start + width;
    const count = samples.filter(value =>
      i === binsCount - 1 ? value >= start && value <= end : value >= start && value < end
    ).length;
    return { start, end, count };
  });
  return {
    kind: 'histogram',
    title: opts?.title || '',
    // Histogram bins are spend values, not the group mean.
    x_label: histogramSpendTitle(series, opts?.axisLabel),
    bins,
    value_format: 'plain',
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

/** One boxplot group per banner column from mean ± sd. */
function boxFromMeans(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  const row = series[0];
  if (!row) return null;
  const columns = columnNames(series);
  if (!columns.length) return null;
  const groups = columns
    .map(name => {
      const cell = cellAt(row, name);
      if (!cell || !Number.isFinite(cell.value)) return null;
      const mean = cell.value;
      const sd = cell.sd ?? cell.se ?? Math.max(1, Math.abs(mean) * 0.15);
      const lo = Math.max(0, mean - 3 * sd);
      const hi = mean + 3 * sd;
      return {
        label: name,
        min: lo,
        q1: mean - 0.675 * sd,
        median: mean,
        q3: mean + 0.675 * sd,
        max: hi,
        outliers: [] as number[],
        ...(typeof cell.n === 'number' && Number.isFinite(cell.n) ? { n: cell.n } : {}),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  if (!groups.length) return null;
  return {
    kind: 'boxplot',
    title: opts?.title || '',
    y_label: opts?.axisLabel?.trim() || row.label || 'Mean',
    groups,
    value_format: 'plain',
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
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
    return kind === 'histogram' ? histogramFromMeans(series, opts) : boxFromMeans(series, opts);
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
      const samples: number[] = [];
      const total = xs.reduce((sum, item) => sum + item.mass, 0);
      for (const item of xs) {
        const copies = Math.max(1, Math.round((item.mass / total) * 40));
        for (let i = 0; i < copies; i += 1) samples.push(item.x);
      }
      samples.sort((a, b) => a - b);
      const pick = (p: number) => {
        const i = Math.min(samples.length - 1, Math.max(0, Math.round((samples.length - 1) * p)));
        return samples[i]!;
      };
      const hasN = series.some(row => {
        const count = cellAt(row, name)?.n;
        return typeof count === 'number' && Number.isFinite(count);
      });
      const n = hasN ? xs.reduce((sum, item) => sum + item.mass, 0) : undefined;
      return {
        label: name,
        min: samples[0]!,
        q1: pick(0.25),
        median: pick(0.5),
        q3: pick(0.75),
        max: samples[samples.length - 1]!,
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
  if (seriesIsMeansMetric(series)) return null;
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
