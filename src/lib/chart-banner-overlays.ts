/**
 * Error-bar half-widths and trend / moving-average overlays for Tables charts
 * (TEN-146 C8). Works from any banner cell stats — never a single ask's numbers.
 */

import type {
  AnalysisReportCategorySeries,
  AnalysisReportChart,
} from '@/lib/analysis-report-types';

export type BannerErrorBarMode = 'none' | 'se' | 'ci';
export type BannerTrendMode = 'none' | 'linear' | 'ma';

/** Per-cell stats carried on a chart value so overlays can be applied later. */
export type BannerErrorStats = {
  value: number;
  n?: number;
  effectiveBase?: number;
  se?: number;
  ciLow?: number;
  ciHigh?: number;
};

/** Percentages are on a 0–100 scale (same as the table). */
export function binomialPercentSe(percent: number, n: number): number {
  if (!(n > 0) || !Number.isFinite(percent)) return 0;
  const p = Math.min(1, Math.max(0, percent / 100));
  return Math.sqrt((p * (1 - p)) / n) * 100;
}

/** Half-width around the plotted percent for SE or approximate 95% CI whiskers. */
export function errorBarHalfWidth(stats: BannerErrorStats, mode: 'se' | 'ci'): number {
  const nEff =
    typeof stats.effectiveBase === 'number' &&
    Number.isFinite(stats.effectiveBase) &&
    stats.effectiveBase > 0
      ? stats.effectiveBase
      : typeof stats.n === 'number' && Number.isFinite(stats.n) && stats.n > 0
        ? stats.n
        : 0;

  if (mode === 'ci') {
    if (
      typeof stats.ciLow === 'number' &&
      typeof stats.ciHigh === 'number' &&
      Number.isFinite(stats.ciLow) &&
      Number.isFinite(stats.ciHigh)
    ) {
      const half = Math.max(
        Math.abs(stats.value - stats.ciLow),
        Math.abs(stats.ciHigh - stats.value),
        (stats.ciHigh - stats.ciLow) / 2
      );
      return half > 0 && Number.isFinite(half) ? half : 0;
    }
    if (typeof stats.se === 'number' && Number.isFinite(stats.se) && stats.se > 0) {
      return 1.96 * stats.se;
    }
    const se = binomialPercentSe(stats.value, nEff);
    return se > 0 ? 1.96 * se : 0;
  }

  if (typeof stats.se === 'number' && Number.isFinite(stats.se) && stats.se > 0) {
    return stats.se;
  }
  if (
    typeof stats.ciLow === 'number' &&
    typeof stats.ciHigh === 'number' &&
    Number.isFinite(stats.ciLow) &&
    Number.isFinite(stats.ciHigh)
  ) {
    const half = Math.max(
      Math.abs(stats.value - stats.ciLow),
      Math.abs(stats.ciHigh - stats.value),
      (stats.ciHigh - stats.ciLow) / 2
    );
    return half > 0 ? half / 1.96 : 0;
  }
  return binomialPercentSe(stats.value, nEff);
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

export function trendOverlayValues(values: number[], mode: 'linear' | 'ma'): number[] {
  return mode === 'ma' ? movingAverageValues(values) : linearTrendValues(values);
}

type CategoryChart = Extract<
  AnalysisReportChart,
  { categories: string[]; series: AnalysisReportCategorySeries[] }
>;

function isCategoryChart(chart: AnalysisReportChart): chart is CategoryChart {
  return (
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
  return {
    ...chart,
    series: chart.series.map(ser => ({
      ...ser,
      trend: trendOverlayValues(ser.values, mode),
      trend_kind: mode,
    })),
  } as AnalysisReportChart;
}
