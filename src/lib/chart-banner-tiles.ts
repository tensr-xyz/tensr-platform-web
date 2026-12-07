/**
 * Banner-table → number tile / gauge payloads (TEN-146 C10).
 * One figure per group (single stub) or per answer (frequency / Total column).
 */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import type { BannerChartSeries, BannerChartValue } from '@/lib/flow-survey';

export type BannerTileKind = 'number_tile' | 'gauge';

export type BannerFigure = {
  /** Label the reader sees (group or answer). */
  label: string;
  value: number;
  n?: number;
  letter?: string;
  /** Metric row name when the figure is a group on a single stub. */
  metric?: string;
};

export type BannerFigureFormat = 'percent' | 'signed' | 'plain';

function finiteN(cell: BannerChartValue | undefined): number | undefined {
  return typeof cell?.n === 'number' && Number.isFinite(cell.n) ? cell.n : undefined;
}

function columnNames(series: BannerChartSeries[]): string[] {
  const names: string[] = [];
  for (const row of series) {
    for (const item of row.values) if (!names.includes(item.name)) names.push(item.name);
  }
  return names;
}

function isTotalColumn(name: string): boolean {
  return /^(total|all|overall|base)$/i.test(String(name || '').trim());
}

/**
 * Pull the headline figures a number tile / gauge can show.
 * Single stub → one figure per banner column; one column → one per answer;
 * crosstab → Total/All/Overall/Base when present, else the first column.
 */
export function figuresFromBannerSeries(series: BannerChartSeries[]): BannerFigure[] {
  if (!series.length) return [];
  const columns = columnNames(series);
  if (!columns.length) return [];

  if (series.length === 1) {
    const row = series[0]!;
    return row.values.map(cell => ({
      label: cell.name,
      value: Number.isFinite(cell.value) ? cell.value : 0,
      ...(finiteN(cell) !== undefined ? { n: finiteN(cell) } : {}),
      ...(cell.letter?.trim() ? { letter: cell.letter.trim() } : {}),
      ...(row.label.trim() ? { metric: row.label.trim() } : {}),
    }));
  }

  if (columns.length === 1) {
    const only = columns[0]!;
    return series.map(row => {
      const cell = row.values.find(item => item.name === only) ?? row.values[0];
      return {
        label: row.label,
        value: Number.isFinite(cell?.value) ? (cell?.value ?? 0) : 0,
        ...(finiteN(cell) !== undefined ? { n: finiteN(cell) } : {}),
        ...(cell?.letter?.trim() ? { letter: cell.letter.trim() } : {}),
      };
    });
  }

  const total = columns.find(isTotalColumn) ?? columns[0]!;
  return series.map(row => {
    const cell = row.values.find(item => item.name === total) ?? row.values[0];
    return {
      label: row.label,
      value: Number.isFinite(cell?.value) ? (cell?.value ?? 0) : 0,
      ...(finiteN(cell) !== undefined ? { n: finiteN(cell) } : {}),
      ...(cell?.letter?.trim() ? { letter: cell.letter.trim() } : {}),
      metric: total,
    };
  });
}

/** How to print the figure: percent shares, signed scores, or plain numbers. */
export function inferFigureFormat(
  series: BannerChartSeries[],
  values: number[]
): BannerFigureFormat {
  if (!values.length) return 'plain';
  const min = Math.min(...values);
  const max = Math.max(...values);
  // One stub row is a metric (e.g. a score) across groups — never a % share of answers.
  if (series.length === 1) {
    if (min < 0 || (min >= -100 && max <= 100)) return 'signed';
    return 'plain';
  }
  if (min >= 0 && max <= 100) return 'percent';
  if (min < 0) return 'signed';
  return 'plain';
}

/** Axis range for a classic gauge. */
export function gaugeRangeForFigures(
  values: number[],
  format: BannerFigureFormat
): { min: number; max: number } {
  if (!values.length) return { min: 0, max: 100 };
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (format === 'percent') return { min: 0, max: 100 };
  if (format === 'signed' || min < 0) {
    if (min >= -100 && max <= 100) return { min: -100, max: 100 };
  }
  if (min >= 0 && max <= 100) return { min: 0, max: 100 };
  const span = Math.max(1, max - min);
  const pad = span * 0.1;
  return { min: min - pad, max: max + pad };
}

function tilePayload(
  series: BannerChartSeries[],
  kind: BannerTileKind,
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  const figures = figuresFromBannerSeries(series);
  if (!figures.length) return null;
  const values = figures.map(item => item.value);
  const format = inferFigureFormat(series, values);
  const title = opts?.title || '';
  const significance_note = opts?.significanceNote?.trim() || undefined;
  const tiles = figures.map(item => ({
    label: item.label,
    value: item.value,
    ...(item.n !== undefined ? { n: item.n } : {}),
    ...(item.letter ? { letter: item.letter } : {}),
    ...(item.metric && item.metric !== item.label ? { caption: item.metric } : {}),
  }));

  if (kind === 'number_tile') {
    return {
      kind: 'number_tile',
      title,
      tiles,
      format,
      ...(significance_note ? { significance_note } : {}),
    };
  }

  const range = gaugeRangeForFigures(values, format);
  return {
    kind: 'gauge',
    title,
    tiles,
    format,
    min: range.min,
    max: range.max,
    ...(significance_note ? { significance_note } : {}),
  };
}

export function numberTileFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  return tilePayload(series, 'number_tile', opts);
}

export function gaugeFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  return tilePayload(series, 'gauge', opts);
}

export function tileChartFromBannerSeries(
  series: BannerChartSeries[],
  kind: BannerTileKind,
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  return kind === 'number_tile'
    ? numberTileFromBannerSeries(series, opts)
    : gaugeFromBannerSeries(series, opts);
}

/** Format a tile / gauge figure for the reader (labels, never codes). */
export function formatBannerFigure(
  value: number,
  format: BannerFigureFormat,
  decimals = 0
): string {
  if (!Number.isFinite(value)) return '—';
  const places = Math.max(0, Math.min(2, decimals));
  const body = places === 0 ? String(Math.round(value)) : value.toFixed(places);
  if (format === 'percent') return `${body}%`;
  if (format === 'signed') return value > 0 ? `+${body}` : body;
  return body;
}
