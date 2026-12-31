/**
 * Pictograph / dot / snake chart payloads from banner series (TEN-146 C14).
 * Icons and dots carry the same cell values and column letters as the table.
 */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import type { BannerChartSeries } from '@/lib/flow-survey';

export type BannerPictographKind = 'pictograph' | 'dot' | 'snake';
export type PictographStyle = 'single' | 'repeated' | 'bar';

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

/** Pictograph: single icon, repeated icons, or pictograph bar (TEN-146 C14). */
export function pictographFromBannerSeries(
  series: BannerChartSeries[],
  opts?: {
    title?: string;
    significanceNote?: string;
    pictographStyle?: PictographStyle;
    /** Rows below the mean use a cup; the rest keep the person icon. */
    conditionalIcons?: boolean;
  }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const columns = columnNames(series);
  const banner = columns.filter(name => !/^total$/i.test(name));
  const shown = banner.length ? banner : columns;
  if (!shown.length && series.length !== 1) return null;
  const rows =
    series.length === 1
      ? series[0]!.values.map(cell => ({
          label: cell.name,
          value: cell.value,
          letter: cell.letter,
          n: cell.n,
        }))
      : series.flatMap(row =>
          shown.map(name => {
            const cell = cellAt(row, name);
            return {
              label: shown.length === 1 ? row.label : `${row.label} · ${name}`,
              value: cell?.value ?? 0,
              letter: cell?.letter,
              n: cell?.n,
            };
          })
        );

  if (!rows.length) return null;
  const max = Math.max(...rows.map(row => Math.abs(row.value)), 1);
  const mean = rows.reduce((sum, row) => sum + row.value, 0) / rows.length;
  const style: PictographStyle = opts?.pictographStyle || 'bar';
  const total = style === 'single' ? 1 : 10;
  return {
    kind: 'pictograph',
    title: opts?.title || '',
    icon: 'person',
    pictograph_style: style,
    icon_value: style === 'single' ? max : max / 10,
    rows: rows.map(row => {
      const share = Math.abs(row.value) / max;
      const filled =
        style === 'single'
          ? share >= 0.05
            ? 1
            : 0
          : Math.max(0, Math.min(total, Math.round(share * total)));
      return {
        label: row.label,
        value: row.value,
        filled,
        total,
        ...(row.letter?.trim() ? { letter: row.letter.trim() } : {}),
        ...(typeof row.n === 'number' ? { n: row.n } : {}),
        ...(opts?.conditionalIcons ? { icon: row.value < mean ? 'cup' : 'person' } : {}),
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
  // Keep Total. A means chart of age bands plots Total beside each group (TEN-146 C14).
  const groups = columnNames(series);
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
      ...(series.some(row => typeof cellAt(row, name)?.n === 'number')
        ? {
            counts: series.map(row => {
              const n = cellAt(row, name)?.n;
              return typeof n === 'number' && Number.isFinite(n) ? n : 0;
            }),
          }
        : {}),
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
  opts?: {
    title?: string;
    significanceNote?: string;
    pictographStyle?: PictographStyle;
    conditionalIcons?: boolean;
  }
): AnalysisReportChart | null {
  if (kind === 'pictograph') return pictographFromBannerSeries(series, opts);
  if (kind === 'dot') return dotFromBannerSeries(series, opts);
  return snakeFromBannerSeries(series, opts);
}
