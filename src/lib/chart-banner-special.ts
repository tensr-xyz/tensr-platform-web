/**
 * Banner-table → bubble / radar / density / violin / clustered-pie payloads.
 * Same cells as the table; no respondent-level data required.
 */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import type { BannerChartSeries, BannerChartValue } from '@/lib/flow-survey';

export type BannerSpecialKind = 'bubble' | 'radar' | 'density' | 'violin' | 'clustered_pie';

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

function cellAt(row: BannerChartSeries, name: string): BannerChartValue | undefined {
  return row.values.find(item => item.name === name) ?? row.values[0];
}

/** Gaussian KDE over numeric codes weighted by mass (percent or n). */
export function densityFromMass(masses: { x: number; mass: number }[]): { x: number; y: number }[] {
  const points = masses.filter(item => item.mass > 0 && Number.isFinite(item.x));
  if (points.length < 1) return [];
  const total = points.reduce((sum, item) => sum + item.mass, 0);
  if (!(total > 0)) return [];
  // Expand lightly so a single code still draws a curve.
  const samples: number[] = [];
  for (const item of points) {
    const copies = Math.max(1, Math.round((item.mass / total) * 40));
    for (let i = 0; i < copies; i += 1) samples.push(item.x);
  }
  if (samples.length < 2) {
    const only = samples[0] ?? points[0]!.x;
    return [
      { x: only - 1, y: 0 },
      { x: only, y: 1 },
      { x: only + 1, y: 0 },
    ];
  }
  const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  const variance =
    samples.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, samples.length - 1);
  const sd = Math.sqrt(variance) || 1;
  const bandwidth = Math.max(0.35, 1.06 * sd * samples.length ** -0.2);
  const min = Math.min(...samples) - 2 * bandwidth;
  const max = Math.max(...samples) + 2 * bandwidth;
  const steps = 40;
  const curve: { x: number; y: number }[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = min + ((max - min) * i) / steps;
    let density = 0;
    for (const value of samples) {
      const z = (x - value) / bandwidth;
      density += Math.exp(-0.5 * z * z);
    }
    density /= samples.length * bandwidth * Math.sqrt(2 * Math.PI);
    curve.push({ x, y: density });
  }
  return curve;
}

function massForColumn(
  series: BannerChartSeries[],
  column: string
): { x: number; mass: number; label: string }[] {
  return series.map((row, index) => {
    const cell = cellAt(row, column);
    const n = finiteN(cell);
    const mass = n !== undefined ? Math.max(0, n) : Math.max(0, Math.abs(cell?.value ?? 0));
    return { x: index + 1, mass, label: row.label };
  });
}

function violinGroupFromMass(
  label: string,
  masses: { x: number; mass: number }[]
): {
  label: string;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  density: { y: number; width: number }[];
} | null {
  const curve = densityFromMass(masses);
  if (!curve.length) return null;
  const xs = masses.filter(item => item.mass > 0).map(item => item.x);
  if (!xs.length) return null;
  const sorted = [...xs].sort((a, b) => a - b);
  const maxDensity = Math.max(...curve.map(point => point.y), 1);
  const pick = (p: number) => {
    const i = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
    return sorted[i]!;
  };
  return {
    label,
    min: sorted[0]!,
    q1: pick(0.25),
    median: pick(0.5),
    q3: pick(0.75),
    max: sorted[sorted.length - 1]!,
    density: curve.map(point => ({ y: point.x, width: point.y / maxDensity })),
  };
}

/**
 * Bubble: one labelled mark per answer (or per group when there is a single row).
 * Two+ groups → x/y from the first two columns; size from n (else |%|).
 */
export function bubbleFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const title = opts?.title || '';
  const significance_note = opts?.significanceNote?.trim() || undefined;
  const columns = columnNames(series);

  if (series.length === 1 && (series[0]?.values.length ?? 0) > 1) {
    const row = series[0]!;
    const points = row.values.map((item, index) => ({
      x: index + 1,
      y: item.value,
      label: item.name,
      always_label: true as const,
      weight: finiteN(item) ?? Math.max(0.1, Math.abs(item.value)),
    }));
    return {
      kind: 'scatter',
      title,
      x_label: '',
      y_label: 'Percent',
      points,
      point_size: 'weight',
      label_points: true,
      ...(significance_note ? { significance_note } : {}),
    };
  }

  const xName = columns[0] || '';
  const yName = columns[1];
  const points = series.map((row, index) => {
    const xCell = cellAt(row, xName);
    const yCell = yName ? cellAt(row, yName) : undefined;
    const sizeCell =
      columns.map(name => cellAt(row, name)).find(cell => finiteN(cell) !== undefined) ?? xCell;
    return {
      x: yName ? (xCell?.value ?? 0) : index + 1,
      y: yName ? (yCell?.value ?? 0) : (xCell?.value ?? 0),
      label: row.label,
      always_label: true as const,
      weight: finiteN(sizeCell) ?? Math.max(0.1, Math.abs(xCell?.value ?? 0)),
    };
  });
  return {
    kind: 'scatter',
    title,
    x_label: yName ? xName : '',
    y_label: yName ? yName : 'Percent',
    points,
    point_size: 'weight',
    label_points: true,
    ...(significance_note ? { significance_note } : {}),
  };
}

/** Radar: axes = answers; one polygon per banner column (or one polygon of groups). */
export function radarFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const title = opts?.title || '';
  const significance_note = opts?.significanceNote?.trim() || undefined;

  if (series.length === 1 && (series[0]?.values.length ?? 0) >= 3) {
    const row = series[0]!;
    return {
      kind: 'radar',
      title,
      axes: row.values.map(item => item.name),
      series: [{ name: row.label, values: row.values.map(item => item.value) }],
      ...(significance_note ? { significance_note } : {}),
    };
  }

  if (series.length < 3) return null;
  const columns = columnNames(series);
  if (!columns.length) return null;
  const axes = series.map(row => row.label);
  return {
    kind: 'radar',
    title,
    axes,
    series: columns.map(name => ({
      name,
      values: series.map(row => cellAt(row, name)?.value ?? 0),
    })),
    ...(significance_note ? { significance_note } : {}),
  };
}

/** Density curves: answer order as the scale, mass from n or %. */
export function densityFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const title = opts?.title || '';
  const significance_note = opts?.significanceNote?.trim() || undefined;
  const columns = columnNames(series);
  if (!columns.length) return null;
  const curves = columns
    .map(name => {
      const masses = massForColumn(series, name);
      const points = densityFromMass(masses);
      return points.length ? { name, points } : null;
    })
    .filter((item): item is { name: string; points: { x: number; y: number }[] } => Boolean(item));
  if (!curves.length) return null;
  return {
    kind: 'density',
    title,
    x_label: opts?.axisLabel?.trim() || 'Answer scale',
    y_label: 'Density',
    series: curves,
    ...(significance_note ? { significance_note } : {}),
  };
}

/** Violin: one group per banner column from the same discrete mass. */
export function violinFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const title = opts?.title || '';
  const significance_note = opts?.significanceNote?.trim() || undefined;
  const columns = columnNames(series);
  if (!columns.length) return null;
  const groups = columns
    .map(name => violinGroupFromMass(name, massForColumn(series, name)))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  if (!groups.length) return null;
  return {
    kind: 'violin',
    title,
    y_label: opts?.axisLabel?.trim() || 'Answer scale',
    groups,
    ...(significance_note ? { significance_note } : {}),
  };
}

/** Clustered pie: one pie per banner column; slices = stub answers. */
export function clusteredPieFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string }
): AnalysisReportChart | null {
  if (series.length < 2) return null;
  const columns = columnNames(series);
  if (columns.length < 2) return null;
  const title = opts?.title || '';
  const significance_note = opts?.significanceNote?.trim() || undefined;
  const categories = series.map(row => row.label);
  const pies = columns.map(name => {
    const cells = series.map(row => cellAt(row, name));
    const letters = cells.map(cell => cell?.letter?.trim() || '');
    const counts = cells.some(cell => finiteN(cell) !== undefined)
      ? cells.map(cell => finiteN(cell) ?? 0)
      : undefined;
    return {
      label: name,
      categories,
      values: cells.map(cell => cell?.value ?? 0),
      ...(letters.some(Boolean) ? { letters } : {}),
      ...(counts ? { counts } : {}),
    };
  });
  return {
    kind: 'pie_clustered',
    title,
    pies,
    ...(significance_note ? { significance_note } : {}),
  };
}

export function specialChartFromBannerSeries(
  series: BannerChartSeries[],
  kind: BannerSpecialKind,
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  if (kind === 'bubble') return bubbleFromBannerSeries(series, opts);
  if (kind === 'radar') return radarFromBannerSeries(series, opts);
  if (kind === 'density') return densityFromBannerSeries(series, opts);
  if (kind === 'violin') return violinFromBannerSeries(series, opts);
  return clusteredPieFromBannerSeries(series, opts);
}
