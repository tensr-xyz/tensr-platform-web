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
  'Labelled Bubble',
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
  | 'labelled_bubble'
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
  'labelled_bubble',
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

/** First nesting span from a crossed leaf label ("North × Male × 18-34" → "North"). */
function firstBannerLabel(name: string): string {
  const sep = ' × ';
  const idx = name.indexOf(sep);
  return idx >= 0 ? name.slice(0, idx).trim() : name.trim();
}

/**
 * Nested banners (Region × Gender × Age) explode into dozens of leaf columns.
 * Specialist charts use the first banner span so axes, legends and beans stay readable
 * (TEN-170 C3–C8 shared root cause).
 */
export function collapseNestedBannerSeries(series: BannerChartSeries[]): BannerChartSeries[] {
  if (!series.length) return series;
  const cols = columnNames(series);
  const nested = cols.filter(name => name.includes(' × '));
  if (nested.length < 2) return series;
  // Only collapse when most columns are crossed leaves (sibling spans stay as-is).
  if (nested.length < Math.ceil(cols.length * 0.5)) return series;

  const groups = new Map<string, string[]>();
  for (const col of cols) {
    const key = firstBannerLabel(col) || col;
    const list = groups.get(key) || [];
    list.push(col);
    groups.set(key, list);
  }
  if (groups.size >= cols.length) return series;
  if (groups.size < 2) return series;

  return series.map(row => ({
    ...row,
    values: [...groups.entries()].map(([label, members]) => {
      let weightSum = 0;
      let valueSum = 0;
      let nSum = 0;
      let seSum = 0;
      let seN = 0;
      for (const name of members) {
        const cell = row.values.find(item => item.name === name);
        if (!cell) continue;
        const weight =
          typeof cell.n === 'number' && Number.isFinite(cell.n) && cell.n > 0
            ? cell.n
            : typeof cell.columnBase === 'number' && cell.columnBase > 0
              ? cell.columnBase
              : 1;
        weightSum += weight;
        valueSum += (Number.isFinite(cell.value) ? cell.value : 0) * weight;
        if (typeof cell.n === 'number' && Number.isFinite(cell.n)) nSum += cell.n;
        if (typeof cell.sd === 'number' && Number.isFinite(cell.sd)) {
          seSum += cell.sd * weight;
          seN += weight;
        }
      }
      const value = weightSum > 0 ? valueSum / weightSum : 0;
      return {
        name: label,
        value,
        ...(nSum > 0 ? { n: nSum } : {}),
        ...(seN > 0 ? { sd: seSum / seN } : {}),
      };
    }),
  }));
}

/** Date or wave labels. Region, gender and other banners are not periods. */
export function labelLooksPeriod(name: string): boolean {
  const s = name.trim().toLowerCase();
  return (
    /\bwave\b/.test(s) ||
    /\bperiod\b/.test(s) ||
    /\bq[1-4]\b/.test(s) ||
    /\b(19|20)\d{2}\b/.test(s) ||
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/.test(s) ||
    /^\d{4}[-/]\d{1,2}([-/]\d{1,2})?$/.test(s) ||
    /^\d{1,2}[-/]\d{1,2}[-/](19|20)\d{2}$/.test(s) ||
    /^w\d+$/i.test(s)
  );
}

function axisIsPeriod(labels: string[]): boolean {
  if (labels.length < 2) return false;
  const hits = labels.filter(labelLooksPeriod).length;
  return hits >= Math.ceil(labels.length * 0.5);
}

/** Banner columns, or the stub rows, are a date or wave. */
export function periodAxis(series: BannerChartSeries[]): 'columns' | 'rows' | null {
  if (series.length < 2) return null;
  const cols = columnNames(series);
  if (axisIsPeriod(cols)) return 'columns';
  if (axisIsPeriod(series.map(row => row.label))) return 'rows';
  return null;
}

/** Put wave or date labels on the columns so bump, stream and bar race read left to right. */
export function seriesWithPeriodColumns(series: BannerChartSeries[]): BannerChartSeries[] {
  if (periodAxis(series) !== 'rows') return series;
  const cols = columnNames(series);
  return cols.map(name => ({
    label: name,
    values: series.map(row => {
      const cell = cellAt(row, name);
      return {
        name: row.label,
        value: cell?.value ?? 0,
        ...(typeof cell?.n === 'number' ? { n: cell.n } : {}),
        ...(typeof cell?.columnBase === 'number' ? { columnBase: cell.columnBase } : {}),
      };
    }),
  }));
}

/** Multi-select sets can overlap, so a column's answers sum past the base. */
export function stubLooksMultiSelect(series: BannerChartSeries[]): boolean {
  // Each brand-awareness row is its own yes/no column. Single-choice rows share one column.
  const stubColumns = series.map(row => String(row.column || '').trim()).filter(Boolean);
  if (
    series.length >= 2 &&
    series.length <= 3 &&
    stubColumns.length === series.length &&
    new Set(stubColumns).size === series.length
  ) {
    return true;
  }
  const cols = columnNames(series);
  return cols.some(col => {
    const cells = series.map(row => cellAt(row, col));
    const percentSum = cells.reduce((sum, cell) => sum + (cell?.value ?? 0), 0);
    if (percentSum > 105) return true;
    const nSum = cells.reduce((sum, cell) => sum + (typeof cell?.n === 'number' ? cell.n : 0), 0);
    const base = Math.max(0, ...cells.map(cell => cell?.columnBase ?? 0));
    return base > 0 && nSum > base * 1.05;
  });
}

function decodeBitset(encoded: string): Uint8Array | null {
  const text = String(encoded || '').trim();
  if (!text) return null;
  try {
    const binary =
      typeof atob === 'function' ? atob(text) : Buffer.from(text, 'base64').toString('binary');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function bitOn(bytes: Uint8Array, index: number): boolean {
  const byte = bytes[index >> 3] ?? 0;
  return (byte & (1 << (index & 7))) !== 0;
}

function bitLength(bytes: Uint8Array): number {
  return bytes.length * 8;
}

function setBitset(row: BannerChartSeries): Uint8Array | null {
  for (const cell of row.values) {
    if (cell.bitset) {
      const decoded = decodeBitset(cell.bitset);
      if (decoded) return decoded;
    }
  }
  return null;
}

/** Real exclusive regions from respondent bitsets. Null when the table has no membership bits. */
export function vennRegionsFromBitsets(series: BannerChartSeries[]): {
  sizes: number[];
  base: number;
  regions: {
    only_a: number;
    both: number;
    only_b: number;
    neither: number;
    only_c?: number;
    only_ab?: number;
    only_ac?: number;
    only_bc?: number;
    abc?: number;
  };
} | null {
  const sets = series.slice(0, 3);
  if (sets.length < 2) return null;
  const bits = sets.map(setBitset);
  if (bits.some(item => !item)) return null;
  const decoded = bits as Uint8Array[];
  // Bitsets pad to a whole byte. Count the published base, not the padding bits.
  const published = Math.max(
    0,
    ...sets.flatMap(row => row.values.map(cell => cell.columnBase ?? 0))
  );
  const encoded = Math.min(...decoded.map(bitLength));
  const base = published > 0 ? published : Math.max(encoded, 1);
  const member = (index: number, respondent: number) => bitOn(decoded[index]!, respondent);
  let only_a = 0;
  let only_b = 0;
  let only_c = 0;
  let only_ab = 0;
  let only_ac = 0;
  let only_bc = 0;
  let abc = 0;
  let neither = 0;
  const sizes = sets.map(() => 0);
  for (let respondent = 0; respondent < base; respondent += 1) {
    const a = member(0, respondent);
    const b = member(1, respondent);
    const c = sets.length >= 3 ? member(2, respondent) : false;
    if (a) sizes[0] += 1;
    if (b) sizes[1] += 1;
    if (c) sizes[2] += 1;
    if (sets.length < 3) {
      if (a && b) only_ab += 1;
      else if (a) only_a += 1;
      else if (b) only_b += 1;
      else neither += 1;
      continue;
    }
    if (a && b && c) abc += 1;
    else if (a && b) only_ab += 1;
    else if (a && c) only_ac += 1;
    else if (b && c) only_bc += 1;
    else if (a) only_a += 1;
    else if (b) only_b += 1;
    else if (c) only_c += 1;
    else neither += 1;
  }
  if (sets.length < 3) {
    return {
      sizes,
      base,
      regions: { only_a, both: only_ab, only_b, neither },
    };
  }
  return {
    sizes,
    base,
    regions: {
      only_a,
      only_b,
      only_c,
      only_ab,
      only_ac,
      only_bc,
      abc,
      both: only_ab + abc,
      neither,
    },
  };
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
    if (rows < 2 || rows > 3) {
      return 'Venn is offered for 2 or 3 multi-select sets.';
    }
    if (!stubLooksMultiSelect(series)) {
      return 'Venn needs 2 or 3 multi-select sets whose answers can overlap.';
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
    if (!periodAxis(series)) {
      return 'Time charts need a date or wave on the banner or the stub.';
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
  if (kind === 'labelled_scatter' || kind === 'labelled_bubble') {
    if (rows < 2 && cols.length < 2) {
      return 'Labelled scatter and labelled bubble need two or more points from the table.';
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
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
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
  const sourceLabel = parts ? parts[0]!.trim() : String(opts?.axisLabel || '').trim();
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

function vennCircleLayout(sizes: number[]): { cx: number; cy: number; r: number }[] {
  const maxSize = Math.max(...sizes, 1);
  const radii = sizes.map(size => (size > 0 ? Math.sqrt(size / maxSize) : 0.35));
  if (sizes.length >= 3) {
    const dist = 0.95;
    return [
      { cx: -dist * 0.55, cy: -dist * 0.35, r: radii[0]! },
      { cx: dist * 0.55, cy: -dist * 0.35, r: radii[1]! },
      { cx: 0, cy: dist * 0.55, r: radii[2]! },
    ];
  }
  const [rA, rB] = radii;
  const gap = Math.max(0.2, ((rA || 0.4) + (rB || 0.4)) * 0.65);
  return [
    { cx: -gap / 2, cy: 0, r: rA || 0.4 },
    { cx: gap / 2, cy: 0, r: rB || 0.4 },
  ];
}

export function vennFromBannerSeries(
  series: BannerChartSeries[],
  opts?: {
    title?: string;
    significanceNote?: string;
    regions?: {
      only_a: number;
      both: number;
      only_b: number;
      neither: number;
      only_c?: number;
      only_ab?: number;
      only_ac?: number;
      only_bc?: number;
      abc?: number;
    };
    sizes?: number[];
  }
): AnalysisReportChart | null {
  if (series.length < 2 || series.length > 3) return null;
  if (!stubLooksMultiSelect(series) && !opts?.regions) return null;
  const sets = series.slice(0, 3);
  const fromBits = opts?.regions ? null : vennRegionsFromBitsets(sets);
  const regions = opts?.regions || fromBits?.regions;
  // Margins alone do not say who chose both sets. Do not invent an overlap.
  if (!regions) return null;
  const sizes =
    opts?.sizes ||
    fromBits?.sizes ||
    sets.map(row => massOf(cellAt(row, columnNames(sets)[0] || '')));
  if (sizes.every(size => size <= 0)) return null;
  const layout = vennCircleLayout(sizes);
  return {
    kind: 'venn',
    title: opts?.title || '',
    sets: sets.map((row, index) => ({
      label: row.label,
      value: sizes[index] || 0,
      ...layout[index]!,
    })),
    regions,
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
  const cols = columnNames(series);
  // Prefer the column with the most mass so an empty first leaf does not zero the funnel.
  let col = cols[0] || series[0]!.values[0]?.name || '';
  let bestMass = -1;
  for (const name of cols) {
    const mass = series.reduce((sum, row) => sum + massOf(cellAt(row, name)), 0);
    if (mass > bestMass) {
      bestMass = mass;
      col = name;
    }
  }
  const bands = series.map(row => {
    const cell = cellAt(row, col);
    const value = massOf(cell);
    return {
      label: row.label,
      value,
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

function synthesizeBeanPoints(mean: number, sd: number | undefined, mass: number): number[] {
  const spread =
    typeof sd === 'number' && Number.isFinite(sd) && sd > 0
      ? sd
      : Math.max(0.5, Math.abs(mean) * 0.15);
  const copies = Math.max(8, Math.min(32, Math.round(Math.max(1, mass) / 5) + 8));
  const points: number[] = [];
  for (let i = 0; i < copies; i += 1) {
    const t = copies <= 1 ? 0 : (i / (copies - 1)) * 2 - 1;
    points.push(mean + t * spread * 1.5);
  }
  return points;
}

export function beanFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const cols = columnNames(series);
  if (!cols.length) return null;
  const meansOnly =
    seriesIsMeansMetric(series) ||
    (series.length === 1 &&
      (series[0]?.valueKind === 'mean' ||
        series[0]!.values.some(cell => typeof cell.sd === 'number' && Number.isFinite(cell.sd))));

  const groups = cols.map(name => {
    if (meansOnly) {
      // One mean (±sd) per banner group → synthesise a small density so the bean is not a dash.
      const cell = cellAt(series[0]!, name);
      const mean = Number(cell?.value) || 0;
      const points = synthesizeBeanPoints(
        mean,
        typeof cell?.sd === 'number' ? cell.sd : undefined,
        // Prefer column base / a modest mass — never the mean itself via massOf's |value| fallback alone.
        typeof cell?.n === 'number' && cell.n > 0 ? cell.n : 20
      );
      const masses = points.map(x => ({ x, mass: 1 }));
      const curve = densityFromMass(masses);
      const peak = Math.max(...curve.map(p => p.y), 0);
      const maxW = peak > 0 ? peak : 1;
      const sorted = [...points].sort((a, b) => a - b);
      return {
        label: name,
        points,
        density: curve.map(p => ({ y: p.x, width: p.y / maxW })),
        median: sorted[Math.floor(sorted.length / 2)] ?? mean,
        ...(typeof cell?.n === 'number' && Number.isFinite(cell.n) ? { n: cell.n } : {}),
      };
    }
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
    const peak = Math.max(...curve.map(p => p.y), 0);
    const maxW = peak > 0 ? peak : 1;
    const sorted = [...points].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const hasN = series.some(row => {
      const n = cellAt(row, name)?.n;
      return typeof n === 'number' && Number.isFinite(n);
    });
    const n = hasN
      ? series.reduce((sum, row) => {
          const count = cellAt(row, name)?.n;
          return sum + (typeof count === 'number' && Number.isFinite(count) ? count : 0);
        }, 0)
      : undefined;
    return {
      label: name,
      points,
      density: curve.map(p => ({ y: p.x, width: p.y / maxW })),
      median,
      ...(n !== undefined ? { n } : {}),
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
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  const cols = columnNames(series);
  if (!cols.length) return null;

  // Means / single-metric row: treat banner groups as the Y bins and synthesise an X from mean±sd.
  if (series.length < 2) {
    const row = series[0]!;
    const isMeans =
      seriesIsMeansMetric(series) ||
      row?.valueKind === 'mean' ||
      row.values.some(cell => typeof cell.sd === 'number' && Number.isFinite(cell.sd));
    if (!isMeans) return null;
    // Relative bins around each group's mean (held-out NPS / spend means tables).
    const xEdges = [0, 1, 2, 3];
    const yEdges = cols.map((_, i) => i);
    const yPad = [...yEdges, yEdges.length];
    const counts = [0, 1, 2].map(xi =>
      cols.map(name => {
        const cell = cellAt(row, name);
        const mean = Number(cell?.value) || 0;
        const sd =
          typeof cell?.sd === 'number' && Number.isFinite(cell.sd) && cell.sd > 0
            ? cell.sd
            : Math.max(0.5, Math.abs(mean) * 0.15 || 0.5);
        const weight = typeof cell?.n === 'number' && cell.n > 0 ? cell.n : Math.abs(mean) || 1;
        // Bin 0 = below mean, 1 = near mean, 2 = above mean.
        const centres = [mean - sd, mean, mean + sd];
        const centre = centres[xi] ?? mean;
        const dist = Math.abs(centre - mean) / (sd || 1);
        return weight * Math.exp(-dist * dist);
      })
    );
    return {
      kind: 'histogram_2d',
      title: opts?.title || '',
      x_label: opts?.axisLabel?.trim() || 'Value',
      y_label: '',
      x_edges: xEdges,
      y_edges: yPad,
      counts,
      ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
    };
  }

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
  opts?: { title?: string; significanceNote?: string; bubble?: boolean }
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
    ...(opts?.bubble ? { point_size: 'weight' as const } : {}),
    label_points: true,
    ...(opts?.significanceNote ? { significance_note: opts.significanceNote } : {}),
  };
}

export function specialistChartFromBannerSeries(
  series: BannerChartSeries[],
  kind: BannerSpecialistKind,
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  // Shared fix for C3–C8: never plot Region × Gender × Age as 30 leaf columns.
  const collapsed = kind === 'venn' ? series : collapseNestedBannerSeries(series);
  const timeKind =
    kind === 'stream' ||
    kind === 'sparkline' ||
    kind === 'bump' ||
    kind === 'time_window' ||
    kind === 'bar_race';
  if (timeKind && !periodAxis(collapsed)) return null;
  const grid = timeKind ? seriesWithPeriodColumns(collapsed) : collapsed;
  if (kind === 'sankey') return sankeyFromBannerSeries(grid, opts);
  if (kind === 'venn') return vennFromBannerSeries(grid, opts);
  if (kind === 'palm') return palmFromBannerSeries(grid, opts);
  if (kind === 'parallel') return parallelFromBannerSeries(grid, opts);
  if (kind === 'stream') return streamFromBannerSeries(grid, opts);
  if (kind === 'sparkline') return sparklineFromBannerSeries(grid, opts);
  if (kind === 'bump') return bumpFromBannerSeries(grid, opts);
  if (kind === 'time_window') return timeWindowFromBannerSeries(grid, opts);
  if (kind === 'pyramid') return pyramidFromBannerSeries(grid, opts);
  if (kind === 'mekko') return mekkoFromBannerSeries(grid, opts);
  if (kind === 'bean') return beanFromBannerSeries(grid, opts);
  if (kind === 'histogram_2d') return histogram2dFromBannerSeries(grid, opts);
  if (kind === 'categorised_histogram') return categorisedHistogramFromBannerSeries(grid, opts);
  if (kind === 'labelled_scatter' || kind === 'labelled_bubble') {
    return labelledScatterFromBannerSeries(grid, { ...opts, bubble: kind === 'labelled_bubble' });
  }
  if (kind === 'bar_crosstab') return barCrosstabFromBannerSeries(grid, opts);
  if (kind === 'bar_race') return barRaceFromBannerSeries(grid, opts);
  if (kind === 'bar_skews') return barSkewsFromBannerSeries(grid, opts);
  return null;
}
