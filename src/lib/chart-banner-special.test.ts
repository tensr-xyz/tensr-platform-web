import {
  bubbleFromBannerSeries,
  clusteredPieFromBannerSeries,
  densityFromBannerSeries,
  densityFromMass,
  densityKindsBlockedReason,
  massQuantile,
  parseScaleValue,
  pieKindsBlockedReason,
  radarFromBannerSeries,
  seriesLooksHighCardinalityNumeric,
  seriesLooksNumericScale,
  specialChartFromBannerSeries,
  violinFromBannerSeries,
} from '@/lib/chart-banner-special';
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

const shapes: { name: string; series: BannerChartSeries[] }[] = [
  {
    name: 'likert × region',
    series: make(
      ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'],
      ['London', 'North', 'South'],
      (r, c) => [8, 12, 18, 32, 30][r]! + c * 2,
      (r, c) => [16, 24, 36, 64, 60][r]! + c * 4
    ),
  },
  {
    name: 'frequency × wave',
    series: make(
      ['Daily', 'Weekly', 'Monthly', 'Rarely'],
      ['Wave 1', 'Wave 2'],
      (r, c) => [40, 28, 20, 12][r]! - c * 3,
      (r, c) => [200, 140, 100, 60][r]! - c * 10
    ),
  },
  {
    name: 'brand consideration set',
    series: make(
      ['Brand A', 'Brand B', 'Brand C', 'Brand D'],
      ['Aware', 'Consider', 'Prefer'],
      (r, c) => [70, 55, 40, 22][r]! - c * 8,
      (r, c) => [350, 275, 200, 110][r]! - c * 25
    ),
  },
];

describe('densityFromMass', () => {
  it.each([
    {
      name: 'three ordinal codes',
      masses: [
        { x: 1, mass: 10 },
        { x: 2, mass: 40 },
        { x: 3, mass: 20 },
      ],
    },
    {
      name: 'skewed high end',
      masses: [
        { x: 1, mass: 2 },
        { x: 2, mass: 5 },
        { x: 3, mass: 8 },
        { x: 4, mass: 50 },
      ],
    },
    {
      name: 'single code still curves',
      masses: [{ x: 2, mass: 100 }],
    },
  ])('builds a smooth curve for $name', ({ masses }) => {
    const curve = densityFromMass(masses);
    expect(curve.length).toBeGreaterThan(1);
    expect(curve.every(point => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
    expect(Math.max(...curve.map(point => point.y))).toBeGreaterThan(0);
  });

  it.each([
    {
      name: 'spend from zero',
      masses: [
        { x: 0, mass: 10 },
        { x: 12, mass: 40 },
        { x: 40, mass: 20 },
      ],
    },
    {
      name: 'ages 18+',
      masses: [
        { x: 18, mass: 30 },
        { x: 35, mass: 40 },
        { x: 55, mass: 20 },
      ],
    },
    {
      name: 'scores 1–10',
      masses: [
        { x: 1, mass: 5 },
        { x: 5, mass: 50 },
        { x: 10, mass: 15 },
      ],
    },
  ])('trims the curve to the data min/max for $name', ({ masses }) => {
    const dataMin = Math.min(...masses.map(item => item.x));
    const dataMax = Math.max(...masses.map(item => item.x));
    const curve = densityFromMass(masses);
    expect(curve.length).toBeGreaterThan(2);
    expect(Math.min(...curve.map(point => point.x))).toBeGreaterThanOrEqual(dataMin - 1e-9);
    expect(Math.max(...curve.map(point => point.x))).toBeLessThanOrEqual(dataMax + 1e-9);
    // Without trim the padded bandwidth would spill below the floor.
    const padded = densityFromMass(masses, { trim: false });
    expect(Math.min(...padded.map(point => point.x))).toBeLessThan(dataMin);
  });
});

describe('numeric stub scale and pie blocking', () => {
  it.each([
    { label: '£12.50', index: 0, want: 12.5 },
    { label: '18-34', index: 2, want: 26 },
    { label: 'Satisfied', index: 3, want: 4 },
  ])('parseScaleValue("$label") → $want', ({ label, index, want }) => {
    expect(parseScaleValue(label, index)).toBe(want);
  });

  it.each([
    {
      name: 'monthly spend values',
      labels: Array.from({ length: 20 }, (_, i) => String(i * 5)),
    },
    {
      name: 'currency amounts',
      labels: Array.from({ length: 15 }, (_, i) => `£${(i + 1) * 3}.00`),
    },
    {
      name: 'decimal scores',
      labels: Array.from({ length: 16 }, (_, i) => (1 + i * 0.5).toFixed(1)),
    },
  ])('blocks pie kinds for high-cardinality numeric $name', ({ labels }) => {
    const series: BannerChartSeries[] = labels.map(label => ({
      label,
      values: [
        { name: '18-34', value: 2 },
        { name: '35-54', value: 3 },
      ],
    }));
    expect(seriesLooksHighCardinalityNumeric(series)).toBe(true);
    expect(pieKindsBlockedReason(series)).toMatch(/numeric/i);
  });

  it.each([
    {
      name: 'likert five',
      labels: ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'],
    },
    {
      name: 'brands',
      labels: ['Brew & Co', 'Bean Street', 'Daily Grind', 'Other'],
    },
    {
      name: 'yes/no',
      labels: ['Yes', 'No'],
    },
  ])('keeps pie kinds for categorical $name', ({ labels }) => {
    const series: BannerChartSeries[] = labels.map(label => ({
      label,
      values: [{ name: 'Total', value: 20 }],
    }));
    expect(seriesLooksHighCardinalityNumeric(series)).toBe(false);
    expect(pieKindsBlockedReason(series)).toBeNull();
  });
});

describe('density / violin suitability (numeric scale only)', () => {
  it.each([
    {
      name: 'UK region frequency',
      labels: ['North', 'Midlands', 'South', 'London', 'Scotland & Wales'],
    },
    {
      name: 'Likert answers',
      labels: ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'],
    },
    {
      name: 'brand names',
      labels: ['Brew & Co', 'Bean Street', 'Daily Grind', 'Corner Cup'],
    },
  ])('blocks density kinds for categorical $name', ({ labels }) => {
    const series: BannerChartSeries[] = labels.map(label => ({
      label,
      values: [
        { name: 'Male', value: 20 },
        { name: 'Female', value: 22 },
      ],
    }));
    expect(seriesLooksNumericScale(series)).toBe(false);
    expect(densityKindsBlockedReason(series)).toMatch(/numeric|categorical/i);
  });

  it.each([
    {
      name: 'monthly spend pounds',
      labels: ['0', '5', '12', '20', '40', '80'],
    },
    {
      name: 'currency amounts',
      labels: ['£0', '£8.50', '£15', '£30', '£60'],
    },
    {
      name: 'age bands',
      // Ranges parse as numeric midpoints; open-ended "55+" is the minority.
      labels: ['18-24', '25-34', '35-44', '45-54', '55-64'],
    },
  ])('keeps density kinds for numeric $name', ({ labels }) => {
    const series: BannerChartSeries[] = labels.map(label => ({
      label,
      values: [
        { name: 'Wave 1', value: 10 },
        { name: 'Wave 2', value: 12 },
      ],
    }));
    expect(seriesLooksNumericScale(series)).toBe(true);
    expect(densityKindsBlockedReason(series)).toBeNull();
  });
});

describe('banner special chart payloads', () => {
  it.each(shapes)('keeps every answer on a bubble chart ($name)', ({ series }) => {
    const chart = bubbleFromBannerSeries(series, { title: 'Bubble' });
    expect(chart?.kind).toBe('scatter');
    if (!chart || chart.kind !== 'scatter') return;
    expect(chart.point_size).toBe('weight');
    expect(chart.label_points).toBe(true);
    expect([...new Set(chart.points.map(point => point.label))]).toEqual(
      series.map(row => row.label)
    );
    expect(chart.points.every(point => (point.weight ?? 0) > 0)).toBe(true);
    // Three or more columns keep every group. Two columns stay an x/y pair.
    if (series[0]!.values.length > 2) {
      const groups = new Set(chart.points.map(point => point.group));
      expect([...groups]).toEqual(series[0]!.values.map(item => item.name));
      expect(chart.points).toHaveLength(series.length * series[0]!.values.length);
    } else if (series[0]!.values.length === 2) {
      series.forEach((row, index) => {
        expect(chart.points[index]!.x).toBe(row.values[0]!.value);
        expect(chart.points[index]!.y).toBe(row.values[1]!.value);
      });
    } else {
      series.forEach((row, index) => {
        expect(chart.points[index]!.y).toBe(row.values[0]!.value);
      });
    }
  });

  it.each(shapes)('keeps every answer and group on a radar chart ($name)', ({ series }) => {
    const chart = radarFromBannerSeries(series, { title: 'Radar' });
    expect(chart?.kind).toBe('radar');
    if (!chart || chart.kind !== 'radar') return;
    expect(chart.axes).toEqual(series.map(row => row.label));
    expect(chart.series.map(item => item.name)).toEqual(series[0]!.values.map(item => item.name));
    chart.series.forEach((item, columnIndex) => {
      expect(item.values).toEqual(series.map(row => row.values[columnIndex]!.value));
      if (series.some(row => typeof row.values[columnIndex]?.n === 'number')) {
        expect(item.counts).toEqual(series.map(row => row.values[columnIndex]!.n ?? 0));
      }
    });
  });

  it.each(shapes)('builds a density curve per banner column ($name)', ({ series }) => {
    const chart = densityFromBannerSeries(series, { title: 'Density' });
    expect(chart?.kind).toBe('density');
    if (!chart || chart.kind !== 'density') return;
    expect(chart.series.map(item => item.name)).toEqual(series[0]!.values.map(item => item.name));
    chart.series.forEach((item, columnIndex) => {
      expect(item.points.length).toBeGreaterThan(2);
      expect(item.points.every(point => point.y >= 0)).toBe(true);
      const expected = series.reduce((sum, row) => sum + (row.values[columnIndex]?.n ?? 0), 0);
      if (series.some(row => typeof row.values[columnIndex]?.n === 'number')) {
        expect(item.n).toBe(expected);
      }
    });
  });

  it.each(shapes)('builds a violin group per banner column ($name)', ({ series }) => {
    const chart = violinFromBannerSeries(series, { title: 'Violin' });
    expect(chart?.kind).toBe('violin');
    if (!chart || chart.kind !== 'violin') return;
    expect(chart.groups.map(group => group.label)).toEqual(
      series[0]!.values.map(item => item.name)
    );
    chart.groups.forEach((group, columnIndex) => {
      expect(group.density.length).toBeGreaterThan(2);
      expect(group.min).toBeLessThanOrEqual(group.median);
      expect(group.median).toBeLessThanOrEqual(group.max);
      const expected = series.reduce((sum, row) => sum + (row.values[columnIndex]?.n ?? 0), 0);
      if (series.some(row => typeof row.values[columnIndex]?.n === 'number')) {
        expect(group.n).toBe(expected);
      }
    });
  });

  it.each(shapes)('builds one pie per banner column for clustered pie ($name)', ({ series }) => {
    const chart = clusteredPieFromBannerSeries(series, { title: 'Clustered' });
    expect(chart?.kind).toBe('pie_clustered');
    if (!chart || chart.kind !== 'pie_clustered') return;
    expect(chart.pies.map(pie => pie.label)).toEqual(series[0]!.values.map(item => item.name));
    chart.pies.forEach((pie, columnIndex) => {
      expect(pie.categories).toEqual(series.map(row => row.label));
      expect(pie.values).toEqual(series.map(row => row.values[columnIndex]!.value));
      expect(pie.counts).toEqual(series.map(row => row.values[columnIndex]!.n));
    });
  });

  it('charts a single stub row as labelled bubbles along the groups', () => {
    const series = make(
      ['Total'],
      ['East', 'West', 'South'],
      (_r, c) => [40, 35, 25][c]!,
      (_r, c) => [400, 350, 250][c]!
    );
    const chart = bubbleFromBannerSeries(series);
    expect(chart?.kind).toBe('scatter');
    if (!chart || chart.kind !== 'scatter') return;
    expect(chart.points.map(point => point.label)).toEqual(['East', 'West', 'South']);
    expect(chart.points.map(point => point.y)).toEqual([40, 35, 25]);
  });

  it('charts a single stub row as a radar when there are three or more groups', () => {
    const series = make(
      ['Profile'],
      ['Price', 'Quality', 'Service', 'Availability'],
      (_r, c) => [60, 75, 55, 40][c]!
    );
    const chart = radarFromBannerSeries(series);
    expect(chart).toMatchObject({
      kind: 'radar',
      axes: ['Price', 'Quality', 'Service', 'Availability'],
      series: [{ name: 'Profile', values: [60, 75, 55, 40] }],
    });
  });

  it('refuses clustered pie and radar when the table is too small to plot', () => {
    const thin = make(['Only'], ['A', 'B'], () => 50);
    expect(clusteredPieFromBannerSeries(thin)).toBeNull();
    expect(radarFromBannerSeries(make(['A', 'B'], ['G1', 'G2'], () => 10))).toBeNull();
  });

  it('takes the middle of the two middle answers when the count is even', () => {
    const masses = [
      { x: 10, mass: 1 },
      { x: 20, mass: 1 },
      { x: 30, mass: 1 },
      { x: 40, mass: 1 },
    ];
    expect(massQuantile(masses, 0.5)).toBe(25);
  });

  it.each(['bubble', 'radar', 'density', 'violin', 'clustered_pie'] as const)(
    'routes %s through chartFromBannerSeries',
    kind => {
      const series = shapes[0]!.series;
      const viaHelper = specialChartFromBannerSeries(series, kind, { title: 'T' });
      const viaBanner = chartFromBannerSeries(series, kind, { title: 'T' });
      expect(viaBanner).toEqual(viaHelper);
      expect(viaBanner).not.toBeNull();
    }
  );
});
