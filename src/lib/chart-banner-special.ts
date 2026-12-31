/**
 * Banner-table → bubble / radar / density / violin / clustered-pie payloads.
 * Same cells as the table; no respondent-level data required.
 */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { meansAxisTitle, seriesIsMeansMetric } from '@/lib/chart-banner-means';
import { seriesHasPlaceLabels } from '@/lib/chart-banner-map';
import type { BannerChartSeries, BannerChartValue } from '@/lib/flow-survey';

export type BannerSpecialKind = 'bubble' | 'radar' | 'density' | 'violin' | 'clustered_pie';

function finiteN(cell: BannerChartValue | undefined): number | undefined {
  return typeof cell?.n === 'number' && Number.isFinite(cell.n) ? cell.n : undefined;
}

function columnN(series: BannerChartSeries[], column: string): number | undefined {
  const counts = series.map(row => finiteN(cellAt(row, column)));
  if (!counts.some(n => n !== undefined)) return undefined;
  let total = 0;
  for (const n of counts) total += n ?? 0;
  return total;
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

/**
 * Parse a stub/answer label into a scale value when it is numeric (spend, scores,
 * ages). Ordinal text falls back to table order (index + 1).
 */
export function parseScaleValue(label: string, index: number): number {
  const raw = String(label || '').trim();
  if (!raw) return index + 1;
  const cleaned = raw
    .replace(/^[£$€]/, '')
    .replace(/%$/, '')
    .replace(/,/g, '')
    .trim();
  const range = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*[-–—to]+\s*(-?\d+(?:\.\d+)?)$/i);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    if (Number.isFinite(a) && Number.isFinite(b)) return (a + b) / 2;
  }
  const n = Number(cleaned);
  if (Number.isFinite(n)) return n;
  return index + 1;
}

/** True when a stub label is a number, currency amount, or numeric range. */
export function labelLooksNumericScale(label: string): boolean {
  const raw = String(label || '').trim();
  const cleaned = raw
    .replace(/^[£$€]/, '')
    .replace(/%$/, '')
    .replace(/,/g, '')
    .trim();
  if (!cleaned) return false;
  if (/^-?\d+(?:\.\d+)?$/.test(cleaned)) return true;
  if (/^-?\d+(?:\.\d+)?\s*[-–—to]+\s*-?\d+(?:\.\d+)?$/i.test(cleaned)) return true;
  return false;
}

/** True when most stub labels read as a numeric scale (spend, scores, ages). */
export function seriesLooksNumericScale(series: BannerChartSeries[]): boolean {
  if (series.length < 2) return false;
  const numeric = series.filter(row => labelLooksNumericScale(row.label)).length;
  return numeric >= Math.ceil(series.length * 0.6);
}

/** True when most stub labels are numeric and there are too many for a pie. */
export function seriesLooksHighCardinalityNumeric(series: BannerChartSeries[]): boolean {
  if (series.length < 12) return false;
  return seriesLooksNumericScale(series);
}

/** Why pie / donut / clustered pie should be disabled for this table shape. */
export function pieKindsBlockedReason(series: BannerChartSeries[]): string | null {
  if (seriesIsMeansMetric(series)) {
    return 'Pie charts need category shares. This table shows means — use a bar, density or violin instead.';
  }
  if (!seriesLooksHighCardinalityNumeric(series)) return null;
  return 'Pie charts need a few categories. This stub looks numeric with many distinct values — use a bar, density or violin instead.';
}

/**
 * Why density / violin should be disabled for this table shape.
 * Nominal / ordinal wording (region, brand, Likert) is not a continuous scale —
 * drawing a KDE over answer codes 1…n is meaningless. Means tables (numeric stub)
 * are allowed: curves use Normal(mean, sd) per group when SD is present.
 */
export function densityKindsBlockedReason(series: BannerChartSeries[]): string | null {
  if (seriesIsMeansMetric(series)) return null;
  if (seriesLooksNumericScale(series)) return null;
  return 'Density and violin need a numeric scale (spend, score, age). This stub looks categorical — use a bar, pie or radar instead.';
}

/** Funnel / word cloud / 100% stacks need category shares, not a single mean per group. */
export function shareKindsBlockedReason(series: BannerChartSeries[]): string | null {
  if (seriesIsMeansMetric(series)) {
    return 'Funnel, word cloud and 100% charts need category shares. This table shows means — use a bar, density, violin, histogram or box instead.';
  }
  if (seriesLooksHighCardinalityNumeric(series)) {
    return 'Funnel, word cloud and 100% charts need a few categories. This stub looks numeric with many distinct values — use a bar, density, violin, histogram or box instead.';
  }
  return null;
}

/**
 * Map needs place labels (regions), not one tile per spend/score amount.
 * Means × region stays allowed (TEN-146 C11); high-cardinality numeric % rows do not.
 */
export function mapKindsBlockedReason(series: BannerChartSeries[]): string | null {
  if (!seriesHasPlaceLabels(series)) {
    return 'Map needs a geography on the banner or the stub. Age groups and other categories are not places.';
  }
  if (seriesIsMeansMetric(series)) return null;
  if (!seriesLooksHighCardinalityNumeric(series)) return null;
  return 'Map needs places or a means table by region. This stub looks numeric with many distinct values — use a bar, density or box instead.';
}

/**
 * Gaussian KDE over numeric codes weighted by mass (percent or n).
 * Curves are trimmed to the data min/max (R density trim=TRUE) so a spend
 * scale that starts at 0 never draws below £0.
 */
export function densityFromMass(
  masses: { x: number; mass: number }[],
  opts?: { trim?: boolean }
): { x: number; y: number }[] {
  const trim = opts?.trim !== false;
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
  const dataMin = Math.min(...samples);
  const dataMax = Math.max(...samples);
  if (samples.length < 2) {
    const only = samples[0] ?? points[0]!.x;
    if (trim) {
      return [
        { x: only, y: 0 },
        { x: only, y: 1 },
      ];
    }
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
  const padMin = dataMin - 2 * bandwidth;
  const padMax = dataMax + 2 * bandwidth;
  const min = trim ? dataMin : padMin;
  const max = trim ? dataMax : padMax;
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
    return { x: parseScaleValue(row.label, index), mass, label: row.label };
  });
}

/**
 * Normal density for a means-table cell (mean ± sd). Trimmed to max(0, mean−3sd)…
 * mean+3sd so a £0+ spend scale never draws below 0.
 */
export function densityFromMeanSd(
  mean: number,
  sd: number,
  opts?: { trimMin?: number }
): { x: number; y: number }[] {
  if (!Number.isFinite(mean)) return [];
  const sigma = Number.isFinite(sd) && sd > 0 ? sd : Math.max(1, Math.abs(mean) * 0.15);
  const trimMin = opts?.trimMin ?? 0;
  const lo = Math.max(trimMin, mean - 3 * sigma);
  const hi = mean + 3 * sigma;
  if (!(hi > lo)) return [{ x: mean, y: 1 }];
  const steps = 40;
  const curve: { x: number; y: number }[] = [];
  const norm = sigma * Math.sqrt(2 * Math.PI);
  for (let i = 0; i <= steps; i += 1) {
    const x = lo + ((hi - lo) * i) / steps;
    const z = (x - mean) / sigma;
    curve.push({ x, y: Math.exp(-0.5 * z * z) / norm });
  }
  return curve;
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
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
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
      ...(finiteN(item) !== undefined ? { n: finiteN(item) } : {}),
    }));
    return {
      kind: 'scatter',
      title,
      x_label: '',
      y_label: seriesIsMeansMetric(series)
        ? meansAxisTitle(series, { unitHint: opts?.axisLabel })
        : 'Percent',
      points,
      point_size: 'weight',
      label_points: true,
      value_format: seriesIsMeansMetric(series) ? 'plain' : 'percent',
      ...(significance_note ? { significance_note } : {}),
    };
  }

  const xName = columns[0] || '';
  const yName = columns[1];
  if (columns.length > 2) {
    const points = series.flatMap(row =>
      columns.map((name, columnIndex) => {
        const cell = cellAt(row, name);
        return {
          x: columnIndex + 1,
          y: cell?.value ?? 0,
          label: row.label,
          group: name,
          always_label: true as const,
          weight: finiteN(cell) ?? Math.max(0.1, Math.abs(cell?.value ?? 0)),
          ...(finiteN(cell) !== undefined ? { n: finiteN(cell) } : {}),
        };
      })
    );
    return {
      kind: 'scatter',
      title,
      x_label: '',
      y_label: seriesIsMeansMetric(series)
        ? meansAxisTitle(series, { unitHint: opts?.axisLabel })
        : 'Percent',
      points,
      point_size: 'weight',
      label_points: true,
      value_format: seriesIsMeansMetric(series) ? 'plain' : 'percent',
      ...(significance_note ? { significance_note } : {}),
    };
  }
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
      ...(finiteN(sizeCell) !== undefined ? { n: finiteN(sizeCell) } : {}),
    };
  });
  return {
    kind: 'scatter',
    title,
    x_label: yName ? xName : '',
    y_label: yName
      ? yName
      : seriesIsMeansMetric(series)
        ? meansAxisTitle(series, { unitHint: opts?.axisLabel })
        : 'Percent',
    points,
    point_size: 'weight',
    label_points: true,
    value_format: seriesIsMeansMetric(series) ? 'plain' : 'percent',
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
      series: [
        {
          name: row.label,
          values: row.values.map(item => item.value),
          ...(row.values.some(item => typeof item.n === 'number' && Number.isFinite(item.n))
            ? { counts: row.values.map(item => (typeof item.n === 'number' ? item.n : 0)) }
            : {}),
        },
      ],
      value_format: seriesIsMeansMetric(series) ? 'plain' : 'percent',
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
    series: columns.map(name => {
      const cells = series.map(row => cellAt(row, name));
      const counts = cells.some(cell => finiteN(cell) !== undefined)
        ? cells.map(cell => finiteN(cell) ?? 0)
        : undefined;
      return {
        name,
        values: cells.map(cell => cell?.value ?? 0),
        ...(counts ? { counts } : {}),
      };
    }),
    value_format: seriesIsMeansMetric(series) ? 'plain' : 'percent',
    ...(significance_note ? { significance_note } : {}),
  };
}

/** Density curves: answer order as the scale, mass from n or %. Means tables use Normal(mean, sd). */
export function densityFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const title = opts?.title || '';
  const significance_note = opts?.significanceNote?.trim() || undefined;
  const columns = columnNames(series);
  if (!columns.length) return null;

  if (seriesIsMeansMetric(series)) {
    const row = series[0]!;
    const curves = columns
      .map(name => {
        const cell = cellAt(row, name);
        if (!cell || !Number.isFinite(cell.value)) return null;
        const points = densityFromMeanSd(cell.value, cell.sd ?? cell.se ?? 0, { trimMin: 0 });
        const n = finiteN(cell ?? undefined);
        return points.length ? { name, points, ...(n !== undefined ? { n } : {}) } : null;
      })
      .filter((item): item is { name: string; points: { x: number; y: number }[]; n?: number } =>
        Boolean(item)
      );
    if (!curves.length) return null;
    return {
      kind: 'density',
      title,
      x_label: opts?.axisLabel?.trim() || row.label || 'Mean',
      y_label: 'Density',
      series: curves,
      show_legend: curves.length > 1,
      value_format: 'plain',
      ...(significance_note ? { significance_note } : {}),
    };
  }

  const curves = columns
    .map(name => {
      const masses = massForColumn(series, name);
      const points = densityFromMass(masses);
      const n = columnN(series, name);
      return points.length ? { name, points, ...(n !== undefined ? { n } : {}) } : null;
    })
    .filter((item): item is { name: string; points: { x: number; y: number }[]; n?: number } =>
      Boolean(item)
    );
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

/** Violin: one group per banner column from the same discrete mass (or Normal for means). */
export function violinFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; axisLabel?: string }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const title = opts?.title || '';
  const significance_note = opts?.significanceNote?.trim() || undefined;
  const columns = columnNames(series);
  if (!columns.length) return null;

  if (seriesIsMeansMetric(series)) {
    const row = series[0]!;
    const groups = columns
      .map(name => {
        const cell = cellAt(row, name);
        if (!cell || !Number.isFinite(cell.value)) return null;
        const mean = cell.value;
        const sd = cell.sd ?? cell.se ?? Math.max(1, Math.abs(mean) * 0.15);
        const points = densityFromMeanSd(mean, sd, { trimMin: 0 });
        if (!points.length) return null;
        const maxDensity = Math.max(...points.map(point => point.y), 1);
        const lo = Math.max(0, mean - 3 * sd);
        const hi = mean + 3 * sd;
        const n = finiteN(cell);
        return {
          label: name,
          min: lo,
          q1: mean - 0.675 * sd,
          median: mean,
          q3: mean + 0.675 * sd,
          max: hi,
          density: points.map(point => ({ y: point.x, width: point.y / maxDensity })),
          ...(n !== undefined ? { n } : {}),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
    if (!groups.length) return null;
    return {
      kind: 'violin',
      title,
      y_label: opts?.axisLabel?.trim() || row.label || 'Mean',
      groups,
      value_format: 'plain',
      ...(significance_note ? { significance_note } : {}),
    };
  }

  const groups = columns
    .map(name => {
      const group = violinGroupFromMass(name, massForColumn(series, name));
      if (!group) return null;
      const n = columnN(series, name);
      return n !== undefined ? { ...group, n } : group;
    })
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
