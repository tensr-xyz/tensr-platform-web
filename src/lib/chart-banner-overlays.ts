/**
 * Error-bar half-widths and trend / moving-average overlays for Tables charts
 * (TEN-146 C8). Works from any banner cell stats — never a single ask's numbers.
 */

import type {
  AnalysisReportCategorySeries,
  AnalysisReportChart,
} from '@/lib/analysis-report-types';

export type BannerErrorBarMode = 'none' | 'se' | 'ci';
export type BannerTrendMode = 'none' | 'linear' | 'ma' | 'loess' | 'spline';

/** Per-cell stats carried on a chart value so overlays can be applied later. */
export type BannerErrorStats = {
  value: number;
  /** Cell count for hover tips — not the proportion base. */
  n?: number;
  /** Column unweighted (or weighted) base for proportion SE / CI. */
  columnBase?: number;
  /** Kish effective base when weighted; preferred over columnBase. */
  effectiveBase?: number;
  se?: number;
  ciLow?: number;
  ciHigh?: number;
};

/** Sample size for a proportion: effective base, else column base — never the cell count alone when a column base exists. */
export function proportionBase(stats: BannerErrorStats): number {
  if (
    typeof stats.effectiveBase === 'number' &&
    Number.isFinite(stats.effectiveBase) &&
    stats.effectiveBase > 0
  ) {
    return stats.effectiveBase;
  }
  if (
    typeof stats.columnBase === 'number' &&
    Number.isFinite(stats.columnBase) &&
    stats.columnBase > 0
  ) {
    return stats.columnBase;
  }
  // Last resort for payloads that only carried a base on `n`.
  if (typeof stats.n === 'number' && Number.isFinite(stats.n) && stats.n > 0) return stats.n;
  return 0;
}

/** Percentages are on a 0–100 scale (same as the table). */
export function binomialPercentSe(percent: number, n: number): number {
  if (!(n > 0) || !Number.isFinite(percent)) return 0;
  const p = Math.min(1, Math.max(0, percent / 100));
  return Math.sqrt((p * (1 - p)) / n) * 100;
}

/**
 * Wilson score interval for a percentage, clamped to 0–100.
 * Uses the column / effective base — not the cell count.
 */
export function wilsonPercentCi(
  percent: number,
  n: number,
  z = 1.96
): { low: number; high: number } {
  if (!(n > 0) || !Number.isFinite(percent)) return { low: 0, high: 0 };
  const p = Math.min(1, Math.max(0, percent / 100));
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = p + z2 / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  const low = Math.max(0, ((centre - margin) / denom) * 100);
  const high = Math.min(100, ((centre + margin) / denom) * 100);
  return { low, high };
}

/** Clamp a percent CI so whiskers never leave 0–100. */
export function clampPercentCi(low: number, high: number): { low: number; high: number } {
  const a = Number.isFinite(low) ? low : 0;
  const b = Number.isFinite(high) ? high : 100;
  return {
    low: Math.max(0, Math.min(100, Math.min(a, b))),
    high: Math.max(0, Math.min(100, Math.max(a, b))),
  };
}

/** Half-width around the plotted percent for SE or 95% CI whiskers (Wilson when from n). */
export function errorBarHalfWidth(stats: BannerErrorStats, mode: 'se' | 'ci'): number {
  const nEff = proportionBase(stats);

  if (mode === 'ci') {
    // Prefer Wilson from the column / effective base so a 2% cell on n≈80
    // does not inherit a Wald interval built from the cell count.
    if (nEff > 0) {
      const { low, high } = wilsonPercentCi(stats.value, nEff);
      const half = Math.max(stats.value - low, high - stats.value);
      return half > 0 && Number.isFinite(half) ? half : 0;
    }
    if (
      typeof stats.ciLow === 'number' &&
      typeof stats.ciHigh === 'number' &&
      Number.isFinite(stats.ciLow) &&
      Number.isFinite(stats.ciHigh)
    ) {
      const { low, high } = clampPercentCi(stats.ciLow, stats.ciHigh);
      const half = Math.max(
        Math.abs(stats.value - low),
        Math.abs(high - stats.value),
        (high - low) / 2
      );
      return half > 0 && Number.isFinite(half) ? half : 0;
    }
    if (typeof stats.se === 'number' && Number.isFinite(stats.se) && stats.se > 0) {
      return 1.96 * stats.se;
    }
    return 0;
  }

  if (typeof stats.se === 'number' && Number.isFinite(stats.se) && stats.se > 0) {
    return stats.se;
  }
  if (nEff > 0) return binomialPercentSe(stats.value, nEff);
  if (
    typeof stats.ciLow === 'number' &&
    typeof stats.ciHigh === 'number' &&
    Number.isFinite(stats.ciLow) &&
    Number.isFinite(stats.ciHigh)
  ) {
    const { low, high } = clampPercentCi(stats.ciLow, stats.ciHigh);
    const half = Math.max(
      Math.abs(stats.value - low),
      Math.abs(high - stats.value),
      (high - low) / 2
    );
    return half > 0 ? half / 1.96 : 0;
  }
  return 0;
}

/** Whisker ends for a percent mark: always stay inside 0–100. */
export function percentErrorEnds(value: number, halfWidth: number): { low: number; high: number } {
  if (!(halfWidth > 0) || !Number.isFinite(value)) {
    return { low: value, high: value };
  }
  return {
    low: Math.max(0, value - halfWidth),
    high: Math.min(100, value + halfWidth),
  };
}

/** Ordinary least-squares line through equally spaced category indices. */
export function linearTrendValues(values: number[]): number[] {
  const n = values.length;
  if (n === 0) return [];
  if (n === 1) return [values[0]!];
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    const y = values[i] ?? 0;
    sumX += i;
    sumY += y;
    sumXY += i * y;
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return values.map((_, i) => intercept + slope * i);
}

/** Centred moving average; window shrinks at the ends. */
export function movingAverageValues(values: number[], window = 3): number[] {
  const size = Math.max(1, Math.floor(window));
  const half = Math.floor(size / 2);
  return values.map((_, i) => {
    let sum = 0;
    let count = 0;
    const from = Math.max(0, i - half);
    const to = Math.min(values.length - 1, i + half);
    for (let j = from; j <= to; j++) {
      sum += values[j] ?? 0;
      count += 1;
    }
    return count ? sum / count : 0;
  });
}

/** Local linear fit. Each point uses nearby categories, closer ones counting more. */
export function loessTrendValues(values: number[], span = 0.6): number[] {
  const n = values.length;
  if (n <= 2) return linearTrendValues(values);
  const window = Math.max(2, Math.min(n - 1, Math.round(span * (n - 1))));
  return values.map((_, i) => {
    const from = Math.max(0, Math.min(i - Math.floor(window / 2), n - 1 - window));
    const to = Math.min(n - 1, from + window);
    let sumW = 0;
    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumXX = 0;
    const reach = Math.max(1, to - from);
    for (let j = from; j <= to; j++) {
      const dist = Math.abs(j - i) / reach;
      const weight = dist >= 1 ? 0 : (1 - dist ** 3) ** 3;
      const y = values[j] ?? 0;
      sumW += weight;
      sumX += weight * j;
      sumY += weight * y;
      sumXY += weight * j * y;
      sumXX += weight * j * j;
    }
    if (sumW === 0) return values[i] ?? 0;
    const denom = sumW * sumXX - sumX * sumX;
    const slope = denom === 0 ? 0 : (sumW * sumXY - sumX * sumY) / denom;
    const intercept = (sumY - slope * sumX) / sumW;
    return intercept + slope * i;
  });
}

/** Natural cubic spline through the category values. */
export function splineTrendValues(values: number[]): number[] {
  const n = values.length;
  if (n <= 2) return values.slice();
  const y = values.map(value => value ?? 0);
  const h = Array.from({ length: n - 1 }, () => 1);
  const alpha = Array.from({ length: n }, () => 0);
  for (let i = 1; i < n - 1; i++) {
    alpha[i] = 3 * (y[i + 1]! - y[i]!) - 3 * (y[i]! - y[i - 1]!);
  }
  const l = Array.from({ length: n }, () => 1);
  const mu = Array.from({ length: n }, () => 0);
  const z = Array.from({ length: n }, () => 0);
  for (let i = 1; i < n - 1; i++) {
    l[i] = 2 * (h[i]! + h[i - 1]!) - h[i - 1]! * mu[i - 1]!;
    mu[i] = h[i]! / l[i]!;
    z[i] = (alpha[i]! - h[i - 1]! * z[i - 1]!) / l[i]!;
  }
  const c = Array.from({ length: n }, () => 0);
  const b = Array.from({ length: n - 1 }, () => 0);
  const d = Array.from({ length: n - 1 }, () => 0);
  for (let j = n - 2; j >= 0; j--) {
    c[j] = z[j]! - mu[j]! * c[j + 1]!;
    b[j] = y[j + 1]! - y[j]! - (c[j + 1]! + 2 * c[j]!) / 3;
    d[j] = (c[j + 1]! - c[j]!) / 3;
  }
  const steps = 8;
  const sampled: number[] = [];
  for (let j = 0; j < n - 1; j++) {
    for (let step = 0; step < steps; step++) {
      const t = step / steps;
      sampled.push(y[j]! + b[j]! * t + c[j]! * t * t + d[j]! * t * t * t);
    }
  }
  sampled.push(y[n - 1]!);
  return sampled;
}

export function trendOverlayValues(
  values: number[],
  mode: 'linear' | 'ma' | 'loess' | 'spline'
): number[] {
  if (mode === 'ma') return movingAverageValues(values);
  if (mode === 'loess') return loessTrendValues(values);
  if (mode === 'spline') return splineTrendValues(values);
  return linearTrendValues(values);
}

type CategoryChart = Extract<
  AnalysisReportChart,
  {
    kind:
      | 'bar_grouped'
      | 'bar'
      | 'bar_horizontal'
      | 'line'
      | 'area'
      | 'area_stacked'
      | 'area_stacked_100'
      | 'bar_stacked'
      | 'bar_stacked_100';
    categories: string[];
    series: AnalysisReportCategorySeries[];
  }
>;

const OVERLAY_CATEGORY_KINDS = new Set([
  'bar_grouped',
  'bar',
  'bar_horizontal',
  'line',
  'area',
  'area_stacked',
  'area_stacked_100',
  'bar_stacked',
  'bar_stacked_100',
]);

function isCategoryChart(chart: AnalysisReportChart): chart is CategoryChart {
  return (
    OVERLAY_CATEGORY_KINDS.has(chart.kind) &&
    'categories' in chart &&
    Array.isArray(chart.categories) &&
    'series' in chart &&
    Array.isArray(chart.series)
  );
}

/** Kinds that can show whiskers (not stacked / pie / heatmap). */
export function chartSupportsErrorBars(chart: AnalysisReportChart | null | undefined): boolean {
  if (!chart) return false;
  return (
    chart.kind === 'bar_grouped' ||
    chart.kind === 'bar' ||
    chart.kind === 'bar_horizontal' ||
    chart.kind === 'line' ||
    chart.kind === 'area'
  );
}

export function chartSupportsTrendLine(chart: AnalysisReportChart | null | undefined): boolean {
  return Boolean(chart && chart.kind === 'line');
}

/**
 * Look up the source cell for series[si] at category[gi]. Handles both
 * "answers on axis" (one column) and "groups on axis" (one series per stub).
 */
export function lookupBannerErrorStats(
  source: { label: string; values: (BannerErrorStats & { name: string })[] }[],
  seriesName: string,
  categoryName: string
): BannerErrorStats | null {
  const byRow = source.find(row => row.label === seriesName);
  if (byRow) {
    const cell = byRow.values.find(item => item.name === categoryName);
    if (cell) return cell;
  }
  // Answers on the axis: one series named for the column, categories are stub labels.
  const byAnswer = source.find(row => row.label === categoryName);
  if (byAnswer) {
    const cell =
      byAnswer.values.find(item => item.name === seriesName) ||
      (byAnswer.values.length === 1 ? byAnswer.values[0] : undefined);
    if (cell) return cell;
  }
  return null;
}

function stripSeriesErrors(ser: AnalysisReportCategorySeries): AnalysisReportCategorySeries {
  const { errors: _errors, error_kind: _kind, ...rest } = ser;
  return rest;
}

function stripSeriesTrend(ser: AnalysisReportCategorySeries): AnalysisReportCategorySeries {
  const { trend: _trend, trend_kind: _kind, ...rest } = ser;
  return rest;
}

/**
 * Attach ± half-width `errors` from the banner source, or strip them when off.
 * Category names drive the lookup so sort order does not matter.
 * Undefined mode leaves the chart untouched (other chart builders may already set errors).
 */
export function applyBannerErrorBars(
  chart: AnalysisReportChart | null,
  source: { label: string; values: (BannerErrorStats & { name: string })[] }[] | undefined,
  mode: BannerErrorBarMode | undefined
): AnalysisReportChart | null {
  if (!chart || !isCategoryChart(chart) || mode === undefined) return chart;
  if (!chartSupportsErrorBars(chart) || mode === 'none' || !source?.length) {
    return {
      ...chart,
      series: chart.series.map(stripSeriesErrors),
    } as AnalysisReportChart;
  }
  return {
    ...chart,
    series: chart.series.map(ser => {
      const errors = chart.categories.map(category => {
        const stats = lookupBannerErrorStats(source, ser.name, category);
        if (!stats) return 0;
        return errorBarHalfWidth(stats, mode);
      });
      return {
        ...ser,
        errors,
        error_kind: mode,
      };
    }),
  } as AnalysisReportChart;
}

/**
 * Attach a trend / moving-average polyline per series on line charts.
 * Undefined mode leaves the chart untouched.
 */
export function applyBannerTrendLine(
  chart: AnalysisReportChart | null,
  mode: BannerTrendMode | undefined
): AnalysisReportChart | null {
  if (!chart || !isCategoryChart(chart) || mode === undefined) return chart;
  if (!chartSupportsTrendLine(chart) || mode === 'none') {
    return {
      ...chart,
      series: chart.series.map(stripSeriesTrend),
    } as AnalysisReportChart;
  }
  const withTrend = {
    ...chart,
    series: chart.series.map(ser => ({
      ...ser,
      trend: trendOverlayValues(ser.values, mode),
      trend_kind: mode,
    })),
  } as AnalysisReportChart;
  // TEN-146 C14: when a linear trend is drawn, name the test in the footnote so
  // readers see the same slope language Displayr puts under time-series charts.
  if (mode === 'linear' && chart.kind === 'line') {
    const primary = chart.series[0]?.values || [];
    const slope = linearSlope(primary);
    const note =
      slope == null
        ? 'Linear trend test on the series values.'
        : `Linear trend · ${slope >= 0 ? '+' : ''}${slope.toFixed(1)} pts per step · linear trend on the series.`;
    const existing =
      'significance_note' in withTrend && typeof withTrend.significance_note === 'string'
        ? withTrend.significance_note.trim()
        : '';
    return {
      ...withTrend,
      significance_note: existing ? `${existing} · ${note}` : note,
      trend_test: true,
    } as AnalysisReportChart;
  }
  return withTrend;
}

/** Ordinary least-squares slope for equally spaced categories (pts per step). */
function linearSlope(values: number[]): number | null {
  const pts = values
    .map((value, index) => ({ x: index, y: value }))
    .filter(item => Number.isFinite(item.y));
  if (pts.length < 2) return null;
  const n = pts.length;
  const meanX = pts.reduce((sum, item) => sum + item.x, 0) / n;
  const meanY = pts.reduce((sum, item) => sum + item.y, 0) / n;
  let num = 0;
  let den = 0;
  for (const item of pts) {
    num += (item.x - meanX) * (item.y - meanY);
    den += (item.x - meanX) ** 2;
  }
  if (!(den > 0)) return null;
  return num / den;
}
