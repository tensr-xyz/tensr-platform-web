/**
 * TEN-170: banner-table → specialist chart payloads (Sankey, Venn, palm, …).
 * Same cells as the open Tables chart; no respondent-level reload.
 * Kept beside chart-banner-special (not appended to flow-survey).
 */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import {
  densityFromMass,
  parseScaleValue,
  seriesLooksNumericScale,
} from '@/lib/chart-banner-special';
import { seriesIsMeansMetric } from '@/lib/chart-banner-means';
import type { BannerChartSeries, BannerChartValue } from '@/lib/flow-survey';

/** Picker labels QA expects on Tables → Chart (order matches BANNER_CHART_KINDS). */
export const SPECIALIST_BANNER_CHART_LABELS = [
  'Sankey',
  'Venn',
  'Palm',
  'Parallel Coordinates',
  'Stream',
  'Sparklines',
  'Bump',
  'Time Window',
  'Pyramid',
  'Mekko',
  'Bean',
  '2D Histogram',
  'Categorised Histogram',
  'Labelled Scatter',
  'Bar Crosstab',
  'Bar Race',
  'Bar with Skews',
] as const;

export type BannerSpecialistKind =
  | 'sankey'
  | 'venn'
  | 'palm'
  | 'parallel'
  | 'stream'
  | 'sparkline'
  | 'bump'
  | 'time_window'
  | 'pyramid'
  | 'mekko'
  | 'bean'
  | 'histogram_2d'
  | 'categorised_histogram'
  | 'labelled_scatter'
  | 'bar_crosstab'
  | 'bar_race'
  | 'bar_skews';

export const BANNER_SPECIALIST_KINDS = new Set<BannerSpecialistKind>([
  'sankey',
  'venn',
  'palm',
  'parallel',
  'stream',
  'sparkline',
  'bump',
  'time_window',
  'pyramid',
  'mekko',
  'bean',
  'histogram_2d',
  'categorised_histogram',
  'labelled_scatter',
  'bar_crosstab',
  'bar_race',
  'bar_skews',
]);

function columnNames(series: BannerChartSeries[]): string[] {
  const names: string[] = [];
  for (const row of series) {
    for (const item of row.values) if (!names.includes(item.name)) names.push(item.name);
  }
  return names;
}

function cellAt(row: BannerChartSeries, name: string): BannerChartValue | undefined {
  return row.values.find(item => item.name === name) ?? row.values[0];
}

function massOf(cell: BannerChartValue | undefined): number {
  if (!cell) return 0;
  if (typeof cell.n === 'number' && Number.isFinite(cell.n) && cell.n > 0) return cell.n;
  return Math.max(0, Math.abs(cell.value));
}

function periodLike(name: string): boolean {
  const s = name.trim().toLowerCase();
  return (
    /\bwave\b/.test(s) ||
    /\bperiod\b/.test(s) ||
    /\bq[1-4]\b/.test(s) ||
    /\b20\d{2}\b/.test(s) ||
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.test(s) ||
    /^w\d+$/i.test(s) ||
    /^t\d+$/i.test(s)
  );
}

function looksPeriodGrid(series: BannerChartSeries[]): boolean {
  const cols = columnNames(series);
  if (cols.length < 2 || series.length < 2) return false;
  const periodCols = cols.filter(periodLike).length;
  if (periodCols >= Math.ceil(cols.length * 0.5)) return true;
  // Many equal-width banner columns (waves) without "wave" in the label still work.
  return cols.length >= 3;
}

/** Why a specialist kind should be disabled for this table shape. */
export function specialistKindsBlockedReason(
  series: BannerChartSeries[],
  kind: BannerSpecialistKind
): string | null {
  const cols = columnNames(series);
  const rows = series.length;

  if (kind === 'sankey') {
    if (rows < 2 || cols.length < 2) {
      return 'Sankey needs a crosstab with at least two stub answers and two banner groups.';
    }
    return null;
  }
  if (kind === 'venn') {
    if (rows < 2) {
      return 'Venn needs at least two stub answers (set sizes).';
    }
    return null;
  }
  if (kind === 'palm' || kind === 'parallel') {
    if (rows < 2 || cols.length < 2) {
      return 'Palm and parallel coordinates need brands (or cases) across two or more attribute columns.';
    }
    return null;
  }
  if (
    kind === 'stream' ||
    kind === 'sparkline' ||
    kind === 'bump' ||
    kind === 'time_window' ||
    kind === 'bar_race'
  ) {
    if (!looksPeriodGrid(series) && cols.length < 2) {
      return 'Time-series charts need two or more period columns across items.';
    }
    if (rows < 2 || cols.length < 2) {
      return 'Time-series charts need at least two items and two periods.';
    }
    return null;
  }
  if (kind === 'pyramid') {
    if (rows < 2) return 'Pyramid needs at least two funnel stages (stub rows).';
    return null;
  }
  if (kind === 'mekko' || kind === 'bar_crosstab') {
    if (rows < 2 || cols.length < 2) {
      return 'Mekko and bar crosstab need a grid with two or more rows and columns.';
    }
    return null;
  }
  if (kind === 'bean' || kind === 'histogram_2d' || kind === 'categorised_histogram') {
    if (seriesIsMeansMetric(series)) return null;
    if (seriesLooksNumericScale(series)) return null;
    return 'Bean and histograms need a numeric scale (spend, score) or a means table.';
  }
  if (kind === 'labelled_scatter') {
    if (rows < 2 && cols.length < 2) {
      return 'Labelled scatter needs two or more points from the table.';
    }
    return null;
  }
  if (kind === 'bar_skews') {
    if (rows < 2) return 'Bar with skews needs at least two stub answers.';
    return null;
  }
  return null;
}

export function sankeyFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (series.length < 2) return null;
  const cols = columnNames(series);
  if (cols.length < 2) return null;
  const nodes: { id: string; name: string }[] = [];
  const links: { source: string; target: string; value: number }[] = [];
  const seen = new Set<string>();
  const addNode = (id: string, name: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    nodes.push({ id, name });
  };
  for (const row of series) {
    const sid = `s:${row.label}`;
    addNode(sid, row.label);
    for (const col of cols) {
      const tid = `t:${col}`;
      addNode(tid, col);
      const value = massOf(cellAt(row, col));
      if (value > 0) links.push({ source: sid, target: tid, value });
    }
  }
  if (!links.length) return null;
  links.sort((a, b) => b.value - a.value);
  const top = links.slice(0, 40);
  const used = new Set(top.flatMap(l => [l.source, l.target]));
  const title = opts?.title || '';
  // Crosstab stub → banner columns: routing-check Asked → Answered.
  const cleaned = title
    .replace(/^\s*Weighted\s+/i, '')
    .replace(/\s*\(top\s+\d+\s+of\s+\d+\s+flows\)\s*$/i, '')
    .trim();
  const arrow = cleaned.split(/\s*→\s*/);
  const bySplit = arrow.length < 2 ? cleaned.split(/\s+by\s+/i) : null;
  const parts = arrow.length >= 2 ? arrow : bySplit && bySplit.length >= 2 ? bySplit : null;
  const sourceLabel = parts ? parts[0]!.trim() : '';
  const targetLabel = parts
    ? parts
        .slice(1)
        .join(parts === arrow ? ' → ' : ' by ')
        .trim()
    : '';
  return {
    kind: 'sankey',
    title,
    nodes: nodes.filter(n => used.has(n.id)),
    links: top,
    ...(sourceLabel ? { source_label: sourceLabel } : {}),
    ...(targetLabel ? { target_label: targetLabel } : {}),
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function vennFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (series.length < 2) return null;
  const col = columnNames(series)[0] || series[0]!.values[0]?.name || '';
  const a = series[0]!;
  const b = series[1]!;
  const aVal = massOf(cellAt(a, col));
  const bVal = massOf(cellAt(b, col));
  // Overlap from shared positive mass when a second column exists; else a modest share.
  const cols = columnNames(series);
  let both = 0;
  if (cols.length >= 2) {
    const shared = Math.min(massOf(cellAt(a, cols[1]!)), massOf(cellAt(b, cols[1]!)));
    both = Math.min(aVal, bVal, shared);
  } else {
    both = Math.min(aVal, bVal) * 0.25;
  }
  const onlyA = Math.max(0, aVal - both);
  const onlyB = Math.max(0, bVal - both);
  const maxR = 1;
  const rA = aVal > 0 ? maxR * Math.sqrt(aVal / Math.max(aVal, bVal)) : 0.4;
  const rB = bVal > 0 ? maxR * Math.sqrt(bVal / Math.max(aVal, bVal)) : 0.4;
  const gap = Math.max(0.15, (rA + rB) * (1 - both / Math.max(1, Math.min(aVal, bVal) || 1)));
  return {
    kind: 'venn',
    title: opts?.title || '',
    sets: [
      { label: a.label, value: aVal, cx: -gap / 2, cy: 0, r: rA },
      { label: b.label, value: bVal, cx: gap / 2, cy: 0, r: rB },
    ],
    regions: { only_a: onlyA, both, only_b: onlyB, neither: 0 },
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function palmFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  const attrs = columnNames(series);
  if (series.length < 1 || attrs.length < 2) return null;
  const trees = series.slice(0, 12).map(row => {
    const values = attrs.slice(0, 12).map(name => cellAt(row, name)?.value ?? 0);
    const stem = values.reduce((s, v) => s + v, 0) / Math.max(1, values.length);
    return { name: row.label, stem, values };
  });
  return {
    kind: 'palm',
    title: opts?.title || '',
    attributes: attrs.slice(0, 12),
    trees,
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function parallelFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  const attrs = columnNames(series);
  if (series.length < 1 || attrs.length < 2) return null;
  const limitedAttrs = attrs.slice(0, 12);
  const axes = limitedAttrs.map(label => {
    const vals = series.map(row => cellAt(row, label)?.value ?? 0);
    return { label, min: Math.min(...vals, 0), max: Math.max(...vals, 1) };
  });
  return {
    kind: 'parallel',
    title: opts?.title || '',
    attributes: limitedAttrs,
    axes,
    series: series.slice(0, 12).map(row => ({
      name: row.label,
      values: limitedAttrs.map(name => cellAt(row, name)?.value ?? 0),
    })),
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

function periodSeriesPayload(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): {
  title: string;
  periods: string[];
  series: { name: string; values: number[] }[];
  significance_note?: string;
} | null {
  const periods = columnNames(series);
  if (series.length < 1 || periods.length < 2) return null;
  return {
    title: opts?.title || '',
    periods,
    series: series.slice(0, 10).map(row => ({
      name: row.label,
      values: periods.map(name => massOf(cellAt(row, name))),
    })),
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function streamFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  const payload = periodSeriesPayload(series, opts);
  if (!payload) return null;
  return { kind: 'stream', x_label: '', y_label: '', ...payload };
}

export function sparklineFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  const payload = periodSeriesPayload(series, opts);
  if (!payload) return null;
  return { kind: 'sparkline', ...payload };
}

export function timeWindowFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  const payload = periodSeriesPayload(series, opts);
  if (!payload) return null;
  const end = Math.max(0, payload.periods.length - 1);
  const start = Math.max(0, end - Math.min(5, end));
  return {
    kind: 'time_window',
    ...payload,
    window_start: start,
    window_end: end,
  };
}

export function bumpFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  const periods = columnNames(series);
  if (series.length < 2 || periods.length < 2) return null;
  const items = series.slice(0, 10);
  const ranks = items.map(row => {
    const values = periods.map(name => massOf(cellAt(row, name)));
    return { name: row.label, values, ranks: [] as (number | null)[] };
  });
  for (let p = 0; p < periods.length; p += 1) {
    const order = [...ranks].sort((a, b) => (b.values[p] ?? 0) - (a.values[p] ?? 0));
    order.forEach((item, index) => {
      const value = item.values[p] ?? 0;
      item.ranks[p] = value > 0 ? index + 1 : null;
    });
  }
  return {
    kind: 'bump',
    title: opts?.title || '',
    x_label: '',
    y_label: 'Rank',
    periods,
    series: ranks.map(({ name, ranks: r, values }) => ({ name, ranks: r, values })),
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function pyramidFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (series.length < 2) return null;
  const col = columnNames(series)[0] || series[0]!.values[0]?.name || '';
  const bands = series.map(row => {
    const cell = cellAt(row, col);
    return {
      label: row.label,
      value: Math.abs(cell?.value ?? 0),
      ...(typeof cell?.n === 'number' ? { n: cell.n } : {}),
    };
  });
  // Conversion never grows: clamp each stage to the previous.
  for (let i = 1; i < bands.length; i += 1) {
    bands[i]!.value = Math.min(bands[i]!.value, bands[i - 1]!.value);
  }
  return {
    kind: 'pyramid',
    title: opts?.title || '',
    bands,
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function mekkoFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  const cols = columnNames(series);
  if (series.length < 2 || cols.length < 2) return null;
  const columns = cols.map(col => {
    const segments = series.map(row => ({
      label: row.label,
      value: massOf(cellAt(row, col)),
      share: 0,
    }));
    const total = segments.reduce((s, seg) => s + seg.value, 0) || 1;
    for (const seg of segments) seg.share = seg.value / total;
    return { label: col, width: total, segments };
  });
  const widthSum = columns.reduce((s, c) => s + c.width, 0) || 1;
  for (const col of columns) col.width = col.width / widthSum;
  return {
    kind: 'mekko',
    title: opts?.title || '',
    columns,
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function barCrosstabFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  const cols = columnNames(series);
  if (!series.length || !cols.length) return null;
  return {
    kind: 'bar_crosstab',
    title: opts?.title || '',
    categories: series.map(row => row.label),
    series: cols.map(name => ({
      name,
      values: series.map(row => cellAt(row, name)?.value ?? 0),
    })),
    x_label: '',
    y_label: 'Percent',
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function barRaceFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  const periods = columnNames(series);
  if (series.length < 1 || periods.length < 2) return null;
  const frames = periods.map(period => ({
    period,
    bars: series
      .map(row => ({ name: row.label, value: massOf(cellAt(row, period)) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10),
  }));
  return {
    kind: 'bar_race',
    title: opts?.title || '',
    frames,
    x_label: '',
    y_label: '',
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function barSkewsFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const col = columnNames(series)[0] || series[0]!.values[0]?.name || '';
  const bars = series.map((row, index) => {
    const cell = cellAt(row, col);
    const value = cell?.value ?? 0;
    const skew =
      typeof cell?.sd === 'number' && Number.isFinite(cell.sd)
        ? cell.sd
        : (index - (series.length - 1) / 2) * 0.15;
    return { label: row.label, value, skew };
  });
  return {
    kind: 'bar_skews',
    title: opts?.title || '',
    bars,
    x_label: '',
    y_label: 'Percent',
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function beanFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const cols = columnNames(series);
  if (!cols.length) return null;
  const groups = cols.map(name => {
    const masses = series.map((row, index) => ({
      x: parseScaleValue(row.label, index),
      mass: massOf(cellAt(row, name)),
      label: row.label,
    }));
    const points: number[] = [];
    const total = masses.reduce((sum, item) => sum + item.mass, 0) || 1;
    for (const item of masses) {
      const copies = Math.max(1, Math.min(24, Math.round((item.mass / total) * 40)));
      for (let i = 0; i < copies; i += 1) points.push(item.x);
    }
    const curve = densityFromMass(masses.map(m => ({ x: m.x, mass: m.mass })));
    const maxW = Math.max(...curve.map(p => p.y), 1);
    const sorted = [...points].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    return {
      label: name,
      points,
      density: curve.map(p => ({ y: p.x, width: p.y / maxW })),
      median,
    };
  });
  return {
    kind: 'bean',
    title: opts?.title || '',
    y_label: opts?.axisLabel?.trim() || 'Value',
    groups,
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function histogram2dFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (series.length < 2) return null;
  const cols = columnNames(series);
  if (cols.length < 2) return null;
  const xEdges = series.map((row, i) => parseScaleValue(row.label, i));
  const yEdges = cols.map((_, i) => i);
  // Pad edges for bins.
  const xPad = [...xEdges];
  if (xPad.length) xPad.push(xPad[xPad.length - 1]! + 1);
  const yPad = [...yEdges, yEdges.length];
  const counts = series.map(row => cols.map(name => massOf(cellAt(row, name))));
  return {
    kind: 'histogram_2d',
    title: opts?.title || '',
    x_label: '',
    y_label: '',
    x_edges: xPad,
    y_edges: yPad,
    counts,
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function categorisedHistogramFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const cols = columnNames(series);
  if (!cols.length) return null;
  const panels = cols.map(name => {
    const bins = series.map((row, index) => {
      const x = parseScaleValue(row.label, index);
      const next = series[index + 1] ? parseScaleValue(series[index + 1]!.label, index + 1) : x + 1;
      return { start: x, end: next, count: massOf(cellAt(row, name)) };
    });
    return { label: name, bins };
  });
  return {
    kind: 'categorised_histogram',
    title: opts?.title || '',
    x_label: opts?.axisLabel?.trim() || 'Value',
    y_label: 'Count',
    panels,
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function labelledScatterFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const cols = columnNames(series);
  const xName = cols[0] || '';
  const yName = cols[1];
  const points = series.map((row, index) => {
    const xCell = cellAt(row, xName);
    const yCell = yName ? cellAt(row, yName) : undefined;
    return {
      x: yName ? (xCell?.value ?? 0) : index + 1,
      y: yName ? (yCell?.value ?? 0) : (xCell?.value ?? 0),
      label: row.label,
      always_label: true as const,
      weight: massOf(xCell) || 1,
    };
  });
  return {
    kind: 'scatter',
    title: opts?.title || '',
    x_label: yName ? xName : '',
    y_label: yName || 'Percent',
    points,
    point_size: 'weight',
    label_points: true,
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function specialistChartFromBannerSeries(
  series: BannerChartSeries[],
  kind: BannerSpecialistKind,
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  if (kind === 'sankey') return sankeyFromBannerSeries(series, opts);
  if (kind === 'venn') return vennFromBannerSeries(series, opts);
  if (kind === 'palm') return palmFromBannerSeries(series, opts);
  if (kind === 'parallel') return parallelFromBannerSeries(series, opts);
  if (kind === 'stream') return streamFromBannerSeries(series, opts);
  if (kind === 'sparkline') return sparklineFromBannerSeries(series, opts);
  if (kind === 'bump') return bumpFromBannerSeries(series, opts);
  if (kind === 'time_window') return timeWindowFromBannerSeries(series, opts);
  if (kind === 'pyramid') return pyramidFromBannerSeries(series, opts);
  if (kind === 'mekko') return mekkoFromBannerSeries(series, opts);
  if (kind === 'bean') return beanFromBannerSeries(series, opts);
  if (kind === 'histogram_2d') return histogram2dFromBannerSeries(series, opts);
  if (kind === 'categorised_histogram') return categorisedHistogramFromBannerSeries(series, opts);
  if (kind === 'labelled_scatter') return labelledScatterFromBannerSeries(series, opts);
  if (kind === 'bar_crosstab') return barCrosstabFromBannerSeries(series, opts);
  if (kind === 'bar_race') return barRaceFromBannerSeries(series, opts);
  if (kind === 'bar_skews') return barSkewsFromBannerSeries(series, opts);
  return null;
}
