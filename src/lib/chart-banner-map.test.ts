import {
  UK_REGION_PATHS,
  collapseNestedRegionPlaces,
  formatMapValue,
  groupMapChartRegions,
  mapFromBannerSeries,
  mapShade,
  mapValueRange,
  matchUkRegionId,
  matchUkRegionIds,
  nestPlaceSegments,
  normalizePlaceLabel,
  placesFromBannerSeries,
  regionRootFromPlaceLabel,
  type UkRegionId,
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
    // Geography on the banner wins over answer rows.
    places: ['East Midlands', 'West Midlands'],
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

  it.each([
    {
      label: 'North',
      ids: ['north_east', 'north_west', 'yorkshire'],
    },
    { label: 'Midlands', ids: ['east_midlands', 'west_midlands'] },
    { label: 'South', ids: ['south_east', 'south_west'] },
    { label: 'Scotland & Wales', ids: ['scotland', 'wales'] },
  ])('maps coarse "$label" onto every matching outline', ({ label, ids }) => {
    expect(matchUkRegionIds(label)).toEqual(ids);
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
      expect(chart.geography).toBe('uk');
      expect(chart.outline.length).toBeGreaterThan(0);
      expect(chart.regions.every(region => region.fill.startsWith('#'))).toBe(true);
      if (name.startsWith('UK') || name.includes('stub')) {
        expect(chart.regions.some(region => region.region_id)).toBe(true);
        expect(chart.outline.every(path => path.matched)).toBe(true);
        // No grey unmatched tiles once geography matched.
        expect(chart.outline.every(path => path.fill !== '#F3F4F2')).toBe(true);
      }
      if (name.includes('Total')) {
        // Crosstab with geography on the banner → regions are places, shaded by first answer.
        expect(chart.regions.every(region => Boolean(region.region_id))).toBe(true);
        expect(chart.focus_label).toBe('Aware');
        expect(chart.outline.filter(path => path.matched).length).toBeGreaterThanOrEqual(2);
      }
    }
  );

  it.each([
    {
      name: 'satisfaction × coarse UK markets',
      series: make(
        ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'],
        ['North', 'Midlands', 'South', 'London', 'Scotland & Wales'],
        (r, c) => 10 + r * 3 + c,
        (r, c) => 20 + r * 4 + c * 2
      ),
      focus: 'Satisfied',
      places: ['North', 'Midlands', 'South', 'London', 'Scotland & Wales'],
    },
    {
      name: 'intent × nation cut',
      series: make(
        ['Yes', 'No'],
        ['London', 'North', 'South'],
        (r, c) => [[55, 48, 42][c]!, [45, 52, 58][c]!][r]!
      ),
      focus: 'Yes',
      places: ['London', 'North', 'South'],
    },
    {
      name: 'score answers × region',
      series: make(
        ['Promoters', 'Passives', 'Detractors'],
        ['Midlands', 'Scotland & Wales', 'South'],
        (r, c) => 20 + r * 5 + c * 2
      ),
      focus: 'Promoters',
      places: ['Midlands', 'Scotland & Wales', 'South'],
    },
  ])('shades banner regions by a focus answer on $name', ({ series, focus, places }) => {
    const chart = mapFromBannerSeries(series, { title: 'Map', focusLabel: focus });
    expect(chart?.kind).toBe('map');
    if (!chart || chart.kind !== 'map') return;
    expect(chart.regions.map(region => region.label)).toEqual(places);
    expect(chart.focus_label).toBe(focus);
    expect(chart.regions.every(region => (region.region_ids?.length || 0) > 0)).toBe(true);
    expect(chart.outline.some(path => path.matched && path.fill !== '#F3F4F2')).toBe(true);
    const focusRow = series.find(row => row.label === focus)!;
    chart.regions.forEach((region, index) => {
      expect(region.value).toBe(focusRow.values[index]!.value);
      expect(region.metric).toBe(focus);
    });
  });

  it.each(mixedShapes)('lists unmatched places as custom regions ($name)', ({ series }) => {
    const chart = mapFromBannerSeries(series);
    expect(chart?.kind).toBe('map');
    if (!chart || chart.kind !== 'map') return;
    const custom = chart.regions.filter(region => !region.region_id);
    const matched = chart.regions.filter(region => region.region_id);
    expect(custom.length + matched.length).toBe(chart.regions.length);
    expect(chart.regions.length).toBeGreaterThanOrEqual(2);
  });

  it('groups two regions into one shaded place and leaves the others', () => {
    const series = regionShapes[0]!.series;
    const chart = mapFromBannerSeries(series);
    expect(chart?.kind).toBe('map');
    if (!chart || chart.kind !== 'map') return;
    const grouped = groupMapChartRegions(chart, ['London', 'South East']);
    expect(grouped.kind).toBe('map');
    if (grouped.kind !== 'map') return;
    expect(grouped.regions.map(region => region.label)).toEqual([
      'North West',
      'Scotland',
      'London + South East',
    ]);
    const london = chart.regions.find(region => region.label === 'London')!;
    const south = chart.regions.find(region => region.label === 'South East')!;
    const joined = grouped.regions.find(region => region.label === 'London + South East')!;
    const londonN = london.n ?? 1;
    const southN = south.n ?? 1;
    expect(joined.value).toBeCloseTo(
      (london.value * londonN + south.value * southN) / (londonN + southN)
    );
    expect(grouped.outline.filter(path => path.label === 'London + South East')).toHaveLength(2);
    expect(chart.regions.map(region => region.label)).toContain('London');
  });

  it('routes map through chartFromBannerSeries', () => {
    const series = regionShapes[0]!.series;
    const direct = mapFromBannerSeries(series, { title: 'T' });
    const viaBanner = chartFromBannerSeries(series, 'map', { title: 'T' });
    expect(viaBanner).toEqual(direct);
    expect(viaBanner?.kind).toBe('map');
  });
});

describe('TEN-146 C11 nested banners use region-level stats', () => {
  it.each([
    { label: 'North × Male × 18-34', root: 'North', segments: 3 },
    { label: 'London × Female × 55+', root: 'London', segments: 3 },
    { label: 'Scotland & Wales × Male', root: 'Scotland & Wales', segments: 2 },
    { label: 'Midlands', root: 'Midlands', segments: 1 },
  ])('reads region root from "$label"', ({ label, root, segments }) => {
    expect(nestPlaceSegments(label)).toHaveLength(segments);
    expect(regionRootFromPlaceLabel(label)).toBe(root);
  });

  it.each([
    {
      name: 'means spend nested leaves',
      series: [
        {
          label: 'Mean',
          valueKind: 'mean' as const,
          values: [
            { name: 'North × Male × 18-34', value: 38.5, n: 20 },
            { name: 'North × Male × 35-54', value: 30.0, n: 30 },
            { name: 'North × Female × 18-34', value: 28.0, n: 50 },
            { name: 'London × Male × 18-34', value: 51.2, n: 40 },
            { name: 'London × Female × 35-54', value: 40.0, n: 60 },
          ],
        },
      ],
      // Weighted means: North (38.5*20+30*30+28*50)/100 = 30.7; London (51.2*40+40*60)/100 = 44.48
      expectByRegion: { North: 30.7, London: 44.48 },
      firstLeaf: { North: 38.5, London: 51.2 },
    },
    {
      name: 'percent nested with exact region preferred',
      series: [
        {
          label: 'Satisfied',
          values: [
            { name: 'North', value: 42, n: 154 },
            { name: 'North × Male × 18-34', value: 55, n: 20 },
            { name: 'Midlands', value: 38, n: 131 },
            { name: 'Midlands × Female × 55+', value: 22, n: 15 },
          ],
        },
        {
          label: 'Dissatisfied',
          values: [
            { name: 'North', value: 10, n: 154 },
            { name: 'North × Male × 18-34', value: 8, n: 20 },
            { name: 'Midlands', value: 12, n: 131 },
            { name: 'Midlands × Female × 55+', value: 18, n: 15 },
          ],
        },
      ],
      expectByRegion: { North: 42, Midlands: 38 },
      // Nested leaves differ — map must keep the exact region column, not 55 / 22.
      firstLeaf: { North: 55, Midlands: 22 },
      focus: 'Satisfied',
    },
    {
      name: 'equal-weight nested when n missing',
      series: [
        {
          label: 'Score',
          valueKind: 'mean' as const,
          values: [
            { name: 'South × Young', value: 10 },
            { name: 'South × Older', value: 20 },
            { name: 'Wales × Young', value: 6 },
            { name: 'Wales × Older', value: 12 },
          ],
        },
      ],
      expectByRegion: { South: 15, Wales: 9 },
      firstLeaf: { South: 10, Wales: 6 },
    },
  ])(
    'maps region-level values for $name (not the first nested cell)',
    ({ series, expectByRegion, firstLeaf, focus }) => {
      const places = placesFromBannerSeries(series, focus ? { focusLabel: focus } : undefined);
      const byLabel = Object.fromEntries(places.map(place => [place.label, place.value]));
      for (const [region, want] of Object.entries(expectByRegion)) {
        expect(byLabel[region]).toBeCloseTo(want, 5);
        expect(byLabel[region]).not.toBe(firstLeaf[region as keyof typeof firstLeaf]);
      }
      // Nested leaf labels must not remain as separate places once collapsed.
      expect(places.every(place => nestPlaceSegments(place.label).length === 1)).toBe(true);

      const chart = mapFromBannerSeries(series, {
        title: 'By place',
        ...(focus ? { focusLabel: focus } : {}),
      });
      expect(chart?.kind).toBe('map');
      if (!chart || chart.kind !== 'map') return;
      for (const [region, want] of Object.entries(expectByRegion)) {
        const hit = chart.regions.find(item => item.label === region);
        expect(hit?.value).toBeCloseTo(want, 5);
        expect(hit?.value).not.toBe(firstLeaf[region as keyof typeof firstLeaf]);
      }
    }
  );

  it('drops Total from a means map and keeps one decimal on the region mean', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'Mean',
        valueKind: 'mean',
        values: [
          { name: 'Total', value: 36.5, n: 800 },
          { name: 'North', value: 33.7, n: 154 },
          { name: 'Midlands', value: 31.6, n: 131 },
          { name: 'London', value: 40.2, n: 249 },
        ],
      },
    ];
    const places = placesFromBannerSeries(series);
    expect(places.map(place => place.label)).toEqual(['North', 'Midlands', 'London']);
    expect(places.map(place => place.value)).toEqual([33.7, 31.6, 40.2]);
    const chart = mapFromBannerSeries(series, {
      title: 'Monthly spend by Region',
      axisLabel: 'Monthly spend on coffee out of home (GBP)',
    });
    expect(chart?.kind).toBe('map');
    if (!chart || chart.kind !== 'map') return;
    expect(chart.regions.map(region => region.label)).toEqual(['North', 'Midlands', 'London']);
    expect(chart.title).toMatch(/Mean \(£\)/);
    expect(chart.title).not.toMatch(/standard deviation|percent/i);
  });

  it('collapseNestedRegionPlaces prefers exact region over nested leaves', () => {
    const collapsed = collapseNestedRegionPlaces([
      { label: 'North', value: 33.7, n: 154, regionIds: matchUkRegionIds('North') },
      {
        label: 'North × Male × 18-34',
        value: 38.5,
        n: 20,
        regionIds: matchUkRegionIds('North'),
      },
      { label: 'London × Female', value: 51.2, n: 40, regionIds: matchUkRegionIds('London') },
    ]);
    expect(collapsed.find(place => place.label === 'North')?.value).toBe(33.7);
    expect(collapsed.find(place => place.label === 'London')?.value).toBe(51.2);
    expect(collapsed.some(place => place.label.includes('×'))).toBe(false);
  });
});

/** Live Coffee round 19 Region frequency, development 706c3d54. */
const liveRegionFrequency: BannerChartSeries[] = [
  { label: 'North', values: [{ name: 'Total', value: 24.9, n: 154 }] },
  { label: 'Midlands', values: [{ name: 'Total', value: 25.6, n: 131 }] },
  { label: 'South', values: [{ name: 'Total', value: 22.7, n: 163 }] },
  { label: 'London', values: [{ name: 'Total', value: 14.3, n: 249 }] },
  { label: 'Scotland & Wales', values: [{ name: 'Total', value: 12.5, n: 103 }] },
];

const GB_NEIGHBOURS: [UkRegionId, UkRegionId][] = [
  ['scotland', 'north_east'],
  ['scotland', 'north_west'],
  ['north_east', 'north_west'],
  ['north_east', 'yorkshire'],
  ['north_west', 'yorkshire'],
  ['north_west', 'wales'],
  ['yorkshire', 'east_midlands'],
  ['yorkshire', 'west_midlands'],
  ['east_midlands', 'west_midlands'],
  ['east_midlands', 'east'],
  ['west_midlands', 'wales'],
  ['west_midlands', 'south_west'],
  ['east', 'london'],
  ['east', 'south_east'],
  ['london', 'south_east'],
  ['south_east', 'south_west'],
  ['south_west', 'wales'],
];

function pathPoints(d: string): [number, number][] {
  const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) || [];
  const points: [number, number][] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) points.push([nums[i]!, nums[i + 1]!]);
  return points;
}

function sharedVertices(a: string, b: string): number {
  const left = pathPoints(a);
  const right = pathPoints(b);
  let shared = 0;
  for (const [x, y] of left) {
    if (right.some(([u, v]) => Math.hypot(x - u, y - v) < 0.6)) shared += 1;
  }
  return shared;
}

describe('TEN-146 C11 live Region map on development 706c3d54', () => {
  it('names Column % on a Region frequency map whose title is only Region', () => {
    const chart = mapFromBannerSeries(liveRegionFrequency, { title: 'Region' });
    expect(chart?.kind).toBe('map');
    if (!chart || chart.kind !== 'map') return;
    expect(chart.format).toBe('percent');
    expect(chart.title).not.toBe('Region');
    expect(chart.title).toMatch(/Region/);
    expect(chart.title).toMatch(/Column %/);
    expect(chart.regions.map(region => region.label)).toEqual([
      'North',
      'Midlands',
      'South',
      'London',
      'Scotland & Wales',
    ]);
  });

  it('draws neighbouring UK regions on a shared border, not gapped tiles', () => {
    const byId = new Map(UK_REGION_PATHS.map(path => [path.id, path.d]));
    for (const [left, right] of GB_NEIGHBOURS) {
      expect(sharedVertices(byId.get(left) || '', byId.get(right) || '')).toBeGreaterThanOrEqual(2);
    }
    const chart = mapFromBannerSeries(liveRegionFrequency, { title: 'Region' });
    expect(chart?.kind).toBe('map');
    if (!chart || chart.kind !== 'map') return;
    // Coarse markets shade the UK outline pieces, and unmatched tiles stay off.
    expect(chart.outline.map(path => path.id).sort()).toEqual(
      [
        'east_midlands',
        'london',
        'north_east',
        'north_west',
        'scotland',
        'south_east',
        'south_west',
        'wales',
        'west_midlands',
        'yorkshire',
      ].sort()
    );
    expect(chart.outline.every(path => path.matched)).toBe(true);
  });

  it.each([['London'], ['North West'], ['Scotland'], ['South East']])(
    'keeps the whole UK outline when a map panel shows %s',
    place => {
      const series = make(
        ['Satisfied', 'Dissatisfied'],
        [place],
        (r, c) => 40 - r * 8 + c,
        () => 80
      );
      const chart = mapFromBannerSeries(series, { title: place, keepOutline: true });
      expect(chart?.kind).toBe('map');
      if (!chart || chart.kind !== 'map') return;
      expect(chart.regions.map(region => region.label)).toEqual([place]);
      expect(chart.outline.length).toBe(UK_REGION_PATHS.length);
      expect(chart.outline.some(path => !path.matched)).toBe(true);
      expect(chart.outline.some(path => path.matched && path.label === place)).toBe(true);
    }
  );
});
