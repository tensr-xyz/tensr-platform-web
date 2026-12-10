/**
 * Pictograph / dot / snake chart payloads from banner series (TEN-146 C14).
 * Icons and dots carry the same cell values and column letters as the table.
 */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import type { BannerChartSeries } from '@/lib/flow-survey';

export type BannerPictographKind = 'pictograph' | 'dot' | 'snake';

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

/** Pictograph bar: one row of icons per answer / group, filled by share of 10. */
export function pictographFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const columns = columnNames(series);
  const column = columns.length === 1 ? columns[0]! : columns.find(name => !/^total$/i.test(name));
  if (!column && series.length !== 1) return null;

  const rows =
    series.length === 1
      ? series[0]!.values.map(cell => ({
          label: cell.name,
          value: cell.value,
          letter: cell.letter,
          n: cell.n,
        }))
      : series.map(row => {
          const cell = column ? cellAt(row, column) : row.values[0];
          return {
            label: row.label,
            value: cell?.value ?? 0,
            letter: cell?.letter,
            n: cell?.n,
          };
        });

  if (!rows.length) return null;
  const max = Math.max(...rows.map(row => Math.abs(row.value)), 1);
  return {
    kind: 'pictograph',
    title: opts?.title || '',
    icon: 'person',
    icon_value: max / 10,
    rows: rows.map(row => {
      const filled = Math.max(0, Math.min(10, Math.round((Math.abs(row.value) / max) * 10)));
      return {
        label: row.label,
        value: row.value,
        filled,
        total: 10,
        ...(row.letter?.trim() ? { letter: row.letter.trim() } : {}),
        ...(typeof row.n === 'number' ? { n: row.n } : {}),
      };
    }),
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

/** Dot plot with tests: one horizontal lane per answer, one mark per group. */
export function dotFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (series.length < 1) return null;
  const columns = columnNames(series).filter(name => !/^total$/i.test(name));
  const groups = columns.length ? columns : columnNames(series);
  if (!groups.length) return null;
  const categories = series.map(row => row.label);
  return {
    kind: 'dot',
    title: opts?.title || '',
    categories,
    series: groups.map(name => ({
      name,
      values: series.map(row => cellAt(row, name)?.value ?? 0),
      letters: series.map(row => cellAt(row, name)?.letter?.trim() || ''),
    })),
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

/** Snake: same as dot but connected within each series (dumbbell / snake). */
export function snakeFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  const chart = dotFromBannerSeries(series, opts);
  if (!chart || chart.kind !== 'dot') return null;
  return { ...chart, kind: 'snake' };
}

export function pictographChartFromBannerSeries(
  series: BannerChartSeries[],
  kind: BannerPictographKind,
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (kind === 'pictograph') return pictographFromBannerSeries(series, opts);
  if (kind === 'dot') return dotFromBannerSeries(series, opts);
  return snakeFromBannerSeries(series, opts);
}
