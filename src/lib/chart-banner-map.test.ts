import {
  formatMapValue,
  mapFromBannerSeries,
  mapShade,
  mapValueRange,
  matchUkRegionId,
  normalizePlaceLabel,
  placesFromBannerSeries,
} from '@/lib/chart-banner-map';
import type { BannerChartSeries } from '@/lib/flow-survey';
import { chartFromBannerSeries } from '@/lib/flow-survey';

function make(
  rows: string[],
  columns: string[],
  valueAt: (row: number, col: number) => number,
  nAt?: (row: number, col: number) => number
): BannerChartSeries[] {
  return rows.map((label, ri) => ({
    label,
    values: columns.map((name, ci) => ({
      name,
      value: valueAt(ri, ci),
      ...(nAt ? { n: nAt(ri, ci) } : {}),
    })),
  }));
}

const regionShapes: { name: string; series: BannerChartSeries[]; places: string[] }[] = [
  {
    name: 'UK region frequency',
    series: make(
      ['London', 'South East', 'North West', 'Scotland'],
      ['Total'],
      r => [28, 22, 16, 11][r]!,
      r => [560, 440, 320, 220][r]!
    ),
    places: ['London', 'South East', 'North West', 'Scotland'],
  },
  {
    name: 'score × region stub',
    series: make(
      ['Brand score'],
      ['Yorkshire', 'Wales', 'Northern Ireland'],
      (_r, c) => [12, -4, 8][c]!,
      (_r, c) => [210, 180, 95][c]!
    ),
    places: ['Yorkshire', 'Wales', 'Northern Ireland'],
  },
  {
    name: 'awareness × market with Total',
    series: make(
      ['Aware', 'Not aware'],
      ['East Midlands', 'Total', 'West Midlands'],
      (r, c) =>
        [
          [41, 44, 38],
          [59, 56, 62],
        ][r]![c]!
    ),
    places: ['Aware', 'Not aware'],
  },
];

const mixedShapes: { name: string; series: BannerChartSeries[] }[] = [
  {
    name: 'UK plus custom metro',
    series: make(['London', 'Bay Area', 'South West'], ['Total'], r => [31, 18, 14][r]!),
  },
  {
    name: 'US states only',
    series: make(['California', 'Texas', 'New York'], ['Total'], r => [24, 19, 17][r]!),
  },
  {
    name: 'aliases and punctuation',
    series: make(
      ['Greater London', 'SE', 'Yorkshire & the Humber'],
      ['Total'],
      r => [20, 15, 12][r]!
    ),
  },
];

describe('UK region matching', () => {
  it.each([
    { label: 'London', id: 'london' },
    { label: 'South-East', id: 'south_east' },
    { label: 'Yorkshire and the Humber', id: 'yorkshire' },
    { label: 'NI', id: 'northern_ireland' },
    { label: 'Cymru', id: 'wales' },
    { label: 'Bay Area', id: null },
  ])('maps "$label" → $id', ({ label, id }) => {
    expect(matchUkRegionId(label)).toBe(id);
    expect(normalizePlaceLabel(label).length).toBeGreaterThan(0);
  });
});

describe('placesFromBannerSeries', () => {
  it.each(regionShapes)('keeps every place label on $name', ({ series, places }) => {
    const found = placesFromBannerSeries(series);
    expect(found.map(place => place.label)).toEqual(places);
    expect(found.map(place => place.value).every(Number.isFinite)).toBe(true);
  });

  it.each(mixedShapes)('marks only UK matches with a regionId ($name)', ({ series, name }) => {
    const found = placesFromBannerSeries(series);
    if (name.includes('US')) {
      expect(found.every(place => !place.regionId)).toBe(true);
    } else if (name.includes('aliases')) {
      expect(found.every(place => Boolean(place.regionId))).toBe(true);
    } else {
      expect(found.some(place => place.regionId === 'london')).toBe(true);
      expect(found.some(place => place.label === 'Bay Area' && !place.regionId)).toBe(true);
    }
  });
});

describe('map shade and range', () => {
  it.each([
    { values: [10, 20, 30], min: 10, max: 30 },
    { values: [0, 0, 0], min: -1, max: 1 },
    { values: [-8, 4, 12], min: -8, max: 12 },
  ])('spans $values', ({ values, min, max }) => {
    expect(mapValueRange(values)).toEqual({ min, max });
    const lo = mapShade(min, min, max);
    const hi = mapShade(max, min, max);
    expect(lo).toMatch(/^#[0-9a-f]{6}$/i);
    expect(hi).toMatch(/^#[0-9a-f]{6}$/i);
    expect(lo.toLowerCase()).not.toBe(hi.toLowerCase());
  });

  it.each([
    { value: 42, format: 'percent' as const, text: '42%' },
    { value: -6, format: 'signed' as const, text: '-6' },
    { value: 240, format: 'plain' as const, text: '240' },
  ])('prints $text', ({ value, format, text }) => {
    expect(formatMapValue(value, format)).toBe(text);
  });
});

describe('map payloads', () => {
  it.each(regionShapes)(
    'keeps every place on a map payload ($name)',
    ({ series, places, name }) => {
      const chart = mapFromBannerSeries(series, { title: 'Region' });
      expect(chart?.kind).toBe('map');
      if (!chart || chart.kind !== 'map') return;
      expect(chart.regions.map(region => region.label)).toEqual(places);
      expect(chart.outline.length).toBeGreaterThanOrEqual(12);
      expect(chart.regions.every(region => region.fill.startsWith('#'))).toBe(true);
      if (name.startsWith('UK') || name.includes('stub')) {
        expect(chart.regions.some(region => region.region_id)).toBe(true);
        expect(chart.outline.some(path => path.matched)).toBe(true);
      }
      if (name.includes('Total')) {
        // Crosstab with Total → answers are places (not geography).
        expect(chart.regions.every(region => !region.region_id)).toBe(true);
      }
    }
  );

  it.each(mixedShapes)('lists unmatched places as custom regions ($name)', ({ series }) => {
    const chart = mapFromBannerSeries(series);
    expect(chart?.kind).toBe('map');
    if (!chart || chart.kind !== 'map') return;
    const custom = chart.regions.filter(region => !region.region_id);
    const matched = chart.regions.filter(region => region.region_id);
    expect(custom.length + matched.length).toBe(chart.regions.length);
    expect(chart.regions.length).toBeGreaterThanOrEqual(2);
  });

  it('routes map through chartFromBannerSeries', () => {
    const series = regionShapes[0]!.series;
    const direct = mapFromBannerSeries(series, { title: 'T' });
    const viaBanner = chartFromBannerSeries(series, 'map', { title: 'T' });
    expect(viaBanner).toEqual(direct);
    expect(viaBanner?.kind).toBe('map');
  });
});
