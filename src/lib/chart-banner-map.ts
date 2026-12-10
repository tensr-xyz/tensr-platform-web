/**
 * Banner-table → geographic map payloads (TEN-146 C11).
 * Place labels shade a built-in UK outline; unmatched labels stay as custom places.
 */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { seriesIsMeansMetric } from '@/lib/chart-banner-means';
import {
  figuresFromBannerSeries,
  inferFigureFormat,
  type BannerFigure,
  type BannerFigureFormat,
} from '@/lib/chart-banner-tiles';
import type { BannerChartSeries } from '@/lib/flow-survey';

export type BannerMapKind = 'map';

/** Built-in UK region geometry keys (stylised NUTS1-style outline). */
export type UkRegionId =
  | 'scotland'
  | 'north_east'
  | 'north_west'
  | 'yorkshire'
  | 'east_midlands'
  | 'west_midlands'
  | 'east'
  | 'london'
  | 'south_east'
  | 'south_west'
  | 'wales'
  | 'northern_ireland';

export type MapRegionPath = {
  id: UkRegionId;
  /** Canonical label the reader sees when no table alias matched. */
  label: string;
  /** SVG path in the shared UK viewBox. */
  d: string;
};

/**
 * Recognisable UK choropleth regions (stylised NUTS1), not a hex / tile cartogram.
 * Coordinates share one GB+NI viewBox so neighbouring edges meet.
 */
export const UK_REGION_PATHS: MapRegionPath[] = [
  {
    id: 'scotland',
    label: 'Scotland',
    d: 'M108 8 L128 6 L148 14 L158 28 L152 48 L138 58 L128 52 L118 62 L102 54 L96 36 L100 18 Z',
  },
  {
    id: 'north_east',
    label: 'North East',
    d: 'M138 58 L152 48 L160 62 L158 86 L146 98 L132 92 L128 74 Z',
  },
  {
    id: 'north_west',
    label: 'North West',
    d: 'M102 54 L118 62 L128 74 L132 92 L118 108 L98 104 L86 88 L88 68 Z',
  },
  {
    id: 'yorkshire',
    label: 'Yorkshire and the Humber',
    d: 'M128 74 L146 98 L152 118 L136 128 L118 120 L118 108 L132 92 Z',
  },
  {
    id: 'east_midlands',
    label: 'East Midlands',
    d: 'M118 120 L136 128 L142 148 L128 162 L112 154 L108 134 Z',
  },
  {
    id: 'west_midlands',
    label: 'West Midlands',
    d: 'M86 112 L108 118 L112 154 L98 168 L78 158 L72 132 Z',
  },
  {
    id: 'east',
    label: 'East of England',
    d: 'M142 128 L162 118 L178 132 L176 158 L158 168 L142 162 L136 142 Z',
  },
  {
    id: 'london',
    label: 'London',
    d: 'M132 168 L148 164 L154 176 L144 186 L130 182 L128 172 Z',
  },
  {
    id: 'south_east',
    label: 'South East',
    d: 'M148 164 L158 168 L176 158 L184 178 L170 202 L148 198 L136 182 L144 186 L154 176 Z',
  },
  {
    id: 'south_west',
    label: 'South West',
    d: 'M72 158 L98 168 L112 154 L128 162 L136 182 L118 204 L88 210 L58 192 L62 168 Z',
  },
  {
    id: 'wales',
    label: 'Wales',
    d: 'M48 108 L72 118 L78 158 L62 168 L42 156 L36 128 Z',
  },
  {
    id: 'northern_ireland',
    label: 'Northern Ireland',
    d: 'M18 52 L42 42 L56 58 L52 86 L30 94 L14 74 Z',
  },
];

const UK_BY_ID = new Map(UK_REGION_PATHS.map(region => [region.id, region]));

/** Aliases → one or more geometry ids. Coarse market labels shade every matching region. */
const UK_ALIASES: Record<string, UkRegionId[]> = {
  scotland: ['scotland'],
  scot: ['scotland'],
  'north east': ['north_east'],
  northeast: ['north_east'],
  ne: ['north_east'],
  'north west': ['north_west'],
  northwest: ['north_west'],
  nw: ['north_west'],
  // Coarse "North" / "South" / "Midlands" market cuts (common in UK trackers).
  north: ['north_east', 'north_west', 'yorkshire'],
  yorkshire: ['yorkshire'],
  'yorkshire and the humber': ['yorkshire'],
  'yorkshire & the humber': ['yorkshire'],
  humber: ['yorkshire'],
  'east midlands': ['east_midlands'],
  eastmidlands: ['east_midlands'],
  'west midlands': ['west_midlands'],
  westmidlands: ['west_midlands'],
  midlands: ['east_midlands', 'west_midlands'],
  east: ['east'],
  'east of england': ['east'],
  'east england': ['east'],
  eoe: ['east'],
  london: ['london'],
  'greater london': ['london'],
  'south east': ['south_east'],
  southeast: ['south_east'],
  se: ['south_east'],
  'south west': ['south_west'],
  southwest: ['south_west'],
  sw: ['south_west'],
  south: ['south_east', 'south_west'],
  wales: ['wales'],
  cymru: ['wales'],
  'northern ireland': ['northern_ireland'],
  ni: ['northern_ireland'],
  ulster: ['northern_ireland'],
  'scotland and wales': ['scotland', 'wales'],
  'scotland wales': ['scotland', 'wales'],
};

export function normalizePlaceLabel(label: string): string {
  return String(label || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Resolve a place label to every matching built-in UK region. */
export function matchUkRegionIds(label: string): UkRegionId[] {
  const key = normalizePlaceLabel(label);
  if (!key) return [];
  if (UK_ALIASES[key]) return [...UK_ALIASES[key]!];
  // Partial containment for longer survey wording ("London region", "SE England").
  for (const [alias, ids] of Object.entries(UK_ALIASES)) {
    if (alias.length < 3) continue;
    if (key.includes(alias) || alias.includes(key)) return [...ids];
  }
  return [];
}

/** First matching region id (back-compat for callers that need one). */
export function matchUkRegionId(label: string): UkRegionId | null {
  return matchUkRegionIds(label)[0] ?? null;
}

function isTotalColumn(name: string): boolean {
  return /^(total|all|overall|base)$/i.test(String(name || '').trim());
}

function columnNames(series: BannerChartSeries[]): string[] {
  const names: string[] = [];
  for (const row of series) {
    for (const item of row.values) if (!names.includes(item.name)) names.push(item.name);
  }
  return names;
}

function placeMatchScore(labels: string[]): number {
  return labels.reduce((sum, label) => sum + (matchUkRegionIds(label).length > 0 ? 1 : 0), 0);
}

function toMapPlace(figure: BannerFigure): MapPlace {
  const regionIds = matchUkRegionIds(figure.label);
  return {
    label: figure.label,
    value: figure.value,
    ...(figure.n !== undefined ? { n: figure.n } : {}),
    ...(figure.letter ? { letter: figure.letter } : {}),
    ...(regionIds[0] ? { regionId: regionIds[0] } : {}),
    ...(regionIds.length ? { regionIds } : {}),
  };
}

export type MapPlace = {
  label: string;
  value: number;
  n?: number;
  letter?: string;
  /** Built-in geometry when the label matches a UK region. */
  regionId?: UkRegionId;
  /** Every outline id this place shades (coarse North / Midlands / …). */
  regionIds?: UkRegionId[];
  /** Stub answer used when places are banner columns of a crosstab. */
  metric?: string;
};

/**
 * One place per geography (or figure) from the banner table.
 * Prefer place-like banner columns on a crosstab (satisfaction × region) and
 * colour by one focus answer; frequency / single-stub tables keep answers /
 * groups as places.
 */
export function placesFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { focusLabel?: string }
): MapPlace[] {
  if (!series.length) return [];
  const columns = columnNames(series).filter(name => !isTotalColumn(name));
  const rowLabels = series.map(row => row.label);
  const colScore = placeMatchScore(columns);
  const rowScore = placeMatchScore(rowLabels);

  // Crosstab with geography on the banner: shade regions by one answer row.
  if (series.length > 1 && columns.length > 0 && colScore > 0 && colScore >= rowScore) {
    const focus =
      series.find(row => row.label === opts?.focusLabel) ||
      series.find(row => !/^(net|total|base|all|overall)$/i.test(row.label.trim())) ||
      series[0]!;
    return columns.map(name => {
      const cell = focus.values.find(item => item.name === name) ?? focus.values[0];
      const regionIds = matchUkRegionIds(name);
      return {
        label: name,
        value: Number.isFinite(cell?.value) ? (cell?.value ?? 0) : 0,
        ...(typeof cell?.n === 'number' && Number.isFinite(cell.n) ? { n: cell.n } : {}),
        ...(cell?.letter?.trim() ? { letter: cell.letter.trim() } : {}),
        ...(regionIds[0] ? { regionId: regionIds[0] } : {}),
        ...(regionIds.length ? { regionIds } : {}),
        metric: focus.label,
      };
    });
  }

  return figuresFromBannerSeries(series).map(toMapPlace);
}

/** Choropleth fill from low→high using the Tensr accent ramp. */
export function mapShade(value: number, min: number, max: number): string {
  if (!Number.isFinite(value)) return '#E8F1ED';
  const span = max - min;
  const t = span <= 1e-9 ? 0.55 : Math.max(0, Math.min(1, (value - min) / span));
  // Soft accent → strong accent (matches Paper TEN-146 map artboard).
  const soft = { r: 0xe8, g: 0xf1, b: 0xed };
  const strong = { r: 0x1e, g: 0x6b, b: 0x58 };
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
  const r = mix(soft.r, strong.r);
  const g = mix(soft.g, strong.g);
  const b = mix(soft.b, strong.b);
  return `#${[r, g, b].map(n => n.toString(16).padStart(2, '0')).join('')}`;
}

export function mapValueRange(values: number[]): { min: number; max: number } {
  if (!values.length) return { min: 0, max: 1 };
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return { min: min - 1, max: max + 1 };
  return { min, max };
}

export function mapFromBannerSeries(
  series: BannerChartSeries[],
  opts?: { title?: string; significanceNote?: string; focusLabel?: string }
): AnalysisReportChart | null {
  const places = placesFromBannerSeries(series, { focusLabel: opts?.focusLabel });
  if (!places.length) return null;
  const values = places.map(place => place.value);
  // Means tables plot the mean (plain), never bases-as-percent (TEN-146 C15/C11).
  const format: BannerFigureFormat = seriesIsMeansMetric(series)
    ? 'plain'
    : places.some(place => place.metric) && values.every(v => v >= 0 && v <= 100)
      ? 'percent'
      : inferFigureFormat(series, values);
  const range = mapValueRange(values);
  const metric = places.find(place => place.metric)?.metric;
  const baseTitle = opts?.title || '';
  const title =
    metric && baseTitle && !baseTitle.toLowerCase().includes(metric.toLowerCase())
      ? `${baseTitle} · ${metric}`
      : metric && !baseTitle
        ? metric
        : baseTitle;
  const significance_note = opts?.significanceNote?.trim() || undefined;

  const regions = places.map(place => {
    const fill = mapShade(place.value, range.min, range.max);
    const ids = place.regionIds?.length ? place.regionIds : place.regionId ? [place.regionId] : [];
    return {
      label: place.label,
      value: place.value,
      fill,
      ...(place.n !== undefined ? { n: place.n } : {}),
      ...(place.letter ? { letter: place.letter } : {}),
      ...(ids[0] ? { region_id: ids[0] } : {}),
      ...(ids.length ? { region_ids: ids } : {}),
      ...(place.metric ? { metric: place.metric } : {}),
    };
  });

  const anyMatched = regions.some(
    region => (region.region_ids?.length || 0) > 0 || Boolean(region.region_id)
  );
  // Outline every built-in path. When at least one place matched geography, drop
  // unmatched grey tiles so the map reads as UK regions (not an empty tile grid).
  const outline = UK_REGION_PATHS.map(path => {
    const hit = regions.find(region => {
      const ids = region.region_ids?.length
        ? region.region_ids
        : region.region_id
          ? [region.region_id]
          : [];
      return ids.includes(path.id);
    });
    return {
      id: path.id,
      label: hit?.label || path.label,
      d: path.d,
      fill: hit?.fill || '#F3F4F2',
      value: hit?.value,
      n: hit?.n,
      letter: hit?.letter,
      matched: Boolean(hit),
    };
  }).filter(path => !anyMatched || path.matched);

  return {
    kind: 'map',
    title,
    regions,
    outline,
    format,
    geography: 'uk',
    min: range.min,
    max: range.max,
    ...(metric ? { focus_label: metric } : {}),
    ...(significance_note ? { significance_note } : {}),
  };
}

export function mapChartFromBannerSeries(
  series: BannerChartSeries[],
  kind: BannerMapKind,
  opts?: { title?: string; significanceNote?: string; focusLabel?: string }
): AnalysisReportChart | null {
  if (kind !== 'map') return null;
  return mapFromBannerSeries(series, opts);
}

/** Reader-facing value text (labels, never codes). */
export function formatMapValue(value: number, format: BannerFigureFormat, decimals = 0): string {
  if (!Number.isFinite(value)) return '—';
  const places = Math.max(0, Math.min(2, decimals));
  const body = places === 0 ? String(Math.round(value)) : value.toFixed(places);
  if (format === 'percent') return `${body}%`;
  if (format === 'signed') return value > 0 ? `+${body}` : body;
  return body;
}

export function ukRegionPath(id: UkRegionId): MapRegionPath | undefined {
  return UK_BY_ID.get(id);
}
