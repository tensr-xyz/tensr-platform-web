/**
 * Secondary Y-axis, line end-point labels, and conditional colour for Tables
 * charts (TEN-146 C12). Rules apply to any banner table — never one ask's shape.
 */

import type {
  AnalysisReportCategorySeries,
  AnalysisReportChart,
} from '@/lib/analysis-report-types';
import { CHART_HIGHLIGHT_ACCENT, CHART_HIGHLIGHT_MUTED } from '@/lib/chart-theme';

export type BannerConditionalColour = 'none' | 'above_mean' | 'traffic';

export const BANNER_CHART_CONDITIONAL: {
  value: BannerConditionalColour;
  label: string;
}[] = [
  { value: 'none', label: 'Off' },
  { value: 'above_mean', label: 'Above mean' },
  { value: 'traffic', label: 'Traffic' },
];

/** Accent / muted / warn from the product theme (not a named customer's palette). */
const FILL_HIGH = CHART_HIGHLIGHT_ACCENT;
const FILL_MID = '#A15C12';
const FILL_LOW = CHART_HIGHLIGHT_MUTED;

type CategoryChart = Extract<
  AnalysisReportChart,
  {
    kind:
      | 'bar_grouped'
      | 'bar'
      | 'bar_stacked'
      | 'bar_stacked_100'
      | 'bar_horizontal'
      | 'bar_diverging'
      | 'line'
      | 'area'
      | 'area_stacked'
      | 'area_stacked_100';
    categories: string[];
    series: AnalysisReportCategorySeries[];
  }
>;

const CATEGORY_KINDS = new Set([
  'bar_grouped',
  'bar',
  'bar_stacked',
  'bar_stacked_100',
  'bar_horizontal',
  'bar_diverging',
  'line',
  'area',
  'area_stacked',
  'area_stacked_100',
]);

function isCategoryChart(chart: AnalysisReportChart): chart is CategoryChart {
  return (
    CATEGORY_KINDS.has(chart.kind) &&
    'categories' in chart &&
    Array.isArray(chart.categories) &&
    'series' in chart &&
    Array.isArray(chart.series)
  );
}

export function chartSupportsSecondaryY(chart: AnalysisReportChart | null | undefined): boolean {
  return Boolean(chart && chart.kind === 'line' && chart.series.length >= 2);
}

export function chartSupportsEndPointLabels(
  chart: AnalysisReportChart | null | undefined
): boolean {
  return Boolean(chart && (chart.kind === 'line' || chart.kind === 'area'));
}

/** Bars, lines and areas — not pies, heatmaps, tiles or distributions. */
export function chartSupportsConditionalColour(
  chart: AnalysisReportChart | null | undefined
): boolean {
  if (!chart) return false;
  return (
    chart.kind === 'bar_grouped' ||
    chart.kind === 'bar' ||
    chart.kind === 'bar_horizontal' ||
    chart.kind === 'line' ||
    chart.kind === 'area'
  );
}

function meanOf(values: number[]): number {
  const finite = values.filter(v => Number.isFinite(v));
  if (!finite.length) return 0;
  return finite.reduce((sum, v) => sum + v, 0) / finite.length;
}

/** Traffic thirds of the reference values. Same cuts as the marker fills. */
export function trafficCuts(values: number[]): { lo: number; hi: number } | null {
  const sorted = values
    .filter(Number.isFinite)
    .slice()
    .sort((a, b) => a - b);
  if (!sorted.length) return null;
  return {
    lo: sorted[Math.floor((sorted.length - 1) / 3)]!,
    hi: sorted[Math.ceil(((sorted.length - 1) * 2) / 3)]!,
  };
}

/**
 * One fill per value. Above-mean uses accent vs muted; traffic splits into
 * low / mid / high thirds of the reference set (defaults to `values`).
 */
export function conditionalFills(
  values: number[],
  mode: Exclude<BannerConditionalColour, 'none'>,
  referenceValues?: number[]
): string[] {
  if (!values.length) return [];
  const reference = referenceValues?.length ? referenceValues : values;
  if (mode === 'above_mean') {
    const mean = meanOf(reference);
    return values.map(v => (Number.isFinite(v) && v >= mean ? FILL_HIGH : FILL_LOW));
  }
  const cuts = trafficCuts(reference);
  if (!cuts) return values.map(() => FILL_MID);
  const { lo, hi } = cuts;
  return values.map(v => {
    if (!Number.isFinite(v)) return FILL_MID;
    if (v <= lo) return FILL_LOW;
    if (v >= hi) return FILL_HIGH;
    return FILL_MID;
  });
}

function stripSeriesAxis(ser: AnalysisReportCategorySeries): AnalysisReportCategorySeries {
  const { y_axis: _axis, ...rest } = ser;
  return rest;
}

/**
 * Put every series after the first on a right-hand Y scale when enabled.
 * Cleared when off or the chart cannot dual-scale.
 */
export function applyBannerSecondaryY(
  chart: AnalysisReportChart | null,
  enabled: boolean | undefined
): AnalysisReportChart | null {
  if (!chart || !isCategoryChart(chart) || enabled === undefined) return chart;
  if (!chartSupportsSecondaryY(chart) || !enabled) {
    const cleared = {
      ...chart,
      series: chart.series.map(stripSeriesAxis),
    } as AnalysisReportChart;
    if ('secondary_y' in cleared) {
      const {
        secondary_y: _s,
        y2_label: _y2,
        ...rest
      } = cleared as AnalysisReportChart & {
        secondary_y?: boolean;
        y2_label?: string;
      };
      return rest as AnalysisReportChart;
    }
    return cleared;
  }
  const primary = chart.series[0];
  const secondaryNames = chart.series.slice(1).map(ser => ser.name);
  // Name each axis by the series on it so dual "Percent" labels aren't ambiguous.
  const y_label = primary?.name || chart.y_label || '';
  const y2_label = secondaryNames.join(', ') || chart.y_label || '';
  return {
    ...chart,
    secondary_y: true,
    y_label,
    y2_label,
    series: chart.series.map((ser, index) => ({
      ...ser,
      y_axis: index === 0 ? 'primary' : 'secondary',
    })),
  } as AnalysisReportChart;
}

/** Labels drawn at the last category of each line/area series. */
export function applyBannerEndPointLabels(
  chart: AnalysisReportChart | null,
  enabled: boolean | undefined
): AnalysisReportChart | null {
  if (!chart || enabled === undefined) return chart;
  if (!chartSupportsEndPointLabels(chart) || !enabled) {
    if ('end_point_labels' in chart) {
      const { end_point_labels: _e, ...rest } = chart as AnalysisReportChart & {
        end_point_labels?: boolean;
      };
      return rest as AnalysisReportChart;
    }
    return chart;
  }
  return { ...chart, end_point_labels: true } as AnalysisReportChart;
}

/**
 * Recolour each mark from its value (above mean or traffic thirds). Cleared when off.
 */
export function applyBannerConditionalColour(
  chart: AnalysisReportChart | null,
  mode: BannerConditionalColour | undefined
): AnalysisReportChart | null {
  if (!chart || !isCategoryChart(chart) || mode === undefined) return chart;
  if (!chartSupportsConditionalColour(chart) || mode === 'none') {
    const cleared = {
      ...chart,
      series: chart.series.map(ser => {
        const { point_fills: _f, ...rest } = ser;
        return rest;
      }),
    } as AnalysisReportChart;
    if ('conditional_colour' in cleared) {
      const { conditional_colour: _c, ...rest } = cleared as AnalysisReportChart & {
        conditional_colour?: BannerConditionalColour;
      };
      return rest as AnalysisReportChart;
    }
    return cleared;
  }

  // Multi-series: thresholds from every mark on the chart so groups stay
  // comparable; single series uses its own values.
  const pooled =
    chart.series.length > 1
      ? chart.series.flatMap(ser => ser.values.filter(Number.isFinite))
      : undefined;

  return {
    ...chart,
    conditional_colour: mode,
    series: chart.series.map(ser => ({
      ...ser,
      point_fills: conditionalFills(ser.values, mode, pooled),
    })),
  } as AnalysisReportChart;
}
