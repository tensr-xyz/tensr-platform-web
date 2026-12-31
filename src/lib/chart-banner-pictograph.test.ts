import { beanFromBannerSeries } from './chart-banner-specialists';
import { chartFromBannerSeries, type BannerChartSeries } from './flow-survey';
import {
  dotFromBannerSeries,
  pictographFromBannerSeries,
  snakeFromBannerSeries,
} from './chart-banner-pictograph';
import { distributionFromBannerSeries } from './chart-banner-distribution';
import { withRecordedDistributions } from './recorded-distribution.test';

const CASES: { name: string; series: BannerChartSeries[] }[] = [
  {
    name: 'awareness attributes',
    series: [
      {
        label: 'Coffee quality',
        values: [
          { name: 'Women', value: 62, letter: 'A' },
          { name: 'Men', value: 48 },
        ],
      },
      {
        label: 'Friendly staff',
        values: [
          { name: 'Women', value: 55 },
          { name: 'Men', value: 51 },
        ],
      },
      {
        label: 'Value for money',
        values: [
          { name: 'Women', value: 41, letter: 'A' },
          { name: 'Men', value: 33 },
        ],
      },
    ],
  },
  {
    name: 'single-column shares',
    series: [
      { label: 'London', values: [{ name: 'Total', value: 62, n: 90 }] },
      { label: 'North', values: [{ name: 'Total', value: 41, n: 70 }] },
      { label: 'South', values: [{ name: 'Total', value: 38, n: 65 }] },
    ],
  },
  {
    name: 'means spend',
    series: [
      {
        label: 'Spend',
        valueKind: 'mean',
        values: [
          { name: 'North', value: 33.7, sd: 12, n: 154 },
          { name: 'London', value: 40.2, sd: 14, n: 249 },
          { name: 'Midlands', value: 31.6, sd: 11, n: 131 },
        ],
      },
    ],
  },
];

describe('TEN-146 C14 pictograph / dot / snake', () => {
  it.each(CASES)('builds a pictograph for $name', ({ series }) => {
    const chart = pictographFromBannerSeries(series, { title: 'Icons' });
    expect(chart?.kind).toBe('pictograph');
    expect(chart && 'rows' in chart ? chart.rows.length : 0).toBeGreaterThanOrEqual(2);
    expect(chart && 'rows' in chart ? chart.rows.every(row => row.total === 10) : false).toBe(true);
    expect(chart && 'pictograph_style' in chart ? chart.pictograph_style : '').toBe('bar');
  });

  it('uses a cup below the mean and a person at or above it', () => {
    const series = CASES[0]!.series;
    const chart = pictographFromBannerSeries(series, { title: 'Icons', conditionalIcons: true });
    expect(chart?.kind).toBe('pictograph');
    if (!chart || chart.kind !== 'pictograph') return;
    const mean = chart.rows.reduce((sum, row) => sum + row.value, 0) / chart.rows.length;
    expect(chart.rows.some(row => row.value < mean)).toBe(true);
    expect(chart.rows.some(row => row.value >= mean)).toBe(true);
    for (const row of chart.rows) {
      expect(row.icon).toBe(row.value < mean ? 'cup' : 'person');
    }
  });

  it.each([
    { style: 'single' as const, total: 1 },
    { style: 'repeated' as const, total: 10 },
    { style: 'bar' as const, total: 10 },
  ])('builds pictograph style $style with total $total', ({ style, total }) => {
    const series = CASES[0]!.series;
    const chart = pictographFromBannerSeries(series, {
      title: 'Icons',
      pictographStyle: style,
    });
    expect(chart?.kind).toBe('pictograph');
    expect(chart && 'pictograph_style' in chart ? chart.pictograph_style : '').toBe(style);
    expect(chart && 'rows' in chart ? chart.rows.every(row => row.total === total) : false).toBe(
      true
    );
    expect(chart && 'rows' in chart ? chart.rows.some(row => row.filled > 0) : false).toBe(true);
  });

  it.each(CASES.filter(item => item.series.some(row => row.values.length >= 2)))(
    'builds dot and snake with letters for $name',
    ({ series }) => {
      const dot = dotFromBannerSeries(series, { title: 'Dots' });
      const snake = snakeFromBannerSeries(series, { title: 'Snake' });
      expect(dot?.kind).toBe('dot');
      expect(snake?.kind).toBe('snake');
      expect(dot && 'series' in dot ? dot.series.length : 0).toBeGreaterThanOrEqual(2);
      expect(chartFromBannerSeries(series, 'dot')?.kind).toBe('dot');
      expect(chartFromBannerSeries(series, 'snake')?.kind).toBe('snake');
      expect(chartFromBannerSeries(series, 'pictograph')?.kind).toBe('pictograph');
    }
  );
});

describe('TEN-146 C13/C14 histogram and box', () => {
  it.each(CASES.filter(item => item.series[0]?.valueKind === 'mean'))(
    'builds histogram and box from the answers for $name',
    ({ series }) => {
      expect(distributionFromBannerSeries(series, 'histogram', { title: 'Hist' })).toBeNull();
      const ready = withRecordedDistributions(series);
      const hist = distributionFromBannerSeries(ready, 'histogram', { title: 'Hist' });
      const box = distributionFromBannerSeries(ready, 'box', { title: 'Box' });
      expect(hist?.kind).toBe('histogram');
      expect(box?.kind).toBe('boxplot');
      expect(chartFromBannerSeries(ready, 'histogram')?.kind).toBe('histogram');
      expect(chartFromBannerSeries(ready, 'box')?.kind).toBe('boxplot');
    }
  );
});

describe('TEN-146 C14/C15 means units and histogram panels', () => {
  const spendByShift: BannerChartSeries[] = [
    {
      label: 'Hours',
      valueKind: 'mean',
      values: [
        { name: 'Total', value: 7.4, sd: 1.2, n: 90 },
        { name: 'Early', value: 6.8, sd: 1.1, n: 30 },
        { name: 'Late', value: 8.1, sd: 1.4, n: 28 },
        { name: 'Night', value: 7.2, sd: 1.0, n: 32 },
      ],
    },
  ];

  it('keeps every banner column on a pictograph', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'Satisfied',
        values: [
          { name: 'Total', value: 45 },
          { name: 'North', value: 45 },
          { name: 'London', value: 52 },
        ],
      },
      {
        label: 'Neither',
        values: [
          { name: 'Total', value: 22 },
          { name: 'North', value: 18 },
          { name: 'London', value: 20 },
        ],
      },
    ];
    const chart = pictographFromBannerSeries(series, { title: 'Icons' });
    const labels = chart && 'rows' in chart ? chart.rows.map(row => row.label) : [];
    expect(labels).toEqual([
      'Satisfied · North',
      'Satisfied · London',
      'Neither · North',
      'Neither · London',
    ]);
  });

  it('keeps plain units on pictograph and dot, and keeps Total on the dot', () => {
    const icons = chartFromBannerSeries(spendByShift, 'pictograph');
    const dots = chartFromBannerSeries(spendByShift, 'dot');
    expect(icons).toMatchObject({ kind: 'pictograph', value_format: 'plain' });
    expect(dots).toMatchObject({ kind: 'dot', value_format: 'plain' });
    expect(dots && 'series' in dots ? dots.series.map(item => item.name) : []).toEqual([
      'Total',
      'Early',
      'Late',
      'Night',
    ]);
    expect(dots && dots.kind === 'dot' ? dots.series[0]?.counts : []).toEqual([90]);
  });

  it('draws a bean wide enough to see on a means table', () => {
    expect(beanFromBannerSeries(spendByShift, { title: 'Beans' })).toBeNull();
    const chart = beanFromBannerSeries(withRecordedDistributions(spendByShift), { title: 'Beans' });
    expect(chart?.kind).toBe('bean');
    const widths =
      chart && chart.kind === 'bean'
        ? chart.groups.flatMap(group => group.density.map(point => point.width))
        : [];
    expect(Math.max(...widths)).toBeGreaterThan(0.9);
  });

  it('builds one histogram per group when the series is split', () => {
    const ready = withRecordedDistributions(spendByShift);
    const panels = ['Early', 'Late', 'Night'].map(name => {
      const panel = ready.map(row => ({
        ...row,
        values: row.values.filter(item => item.name === name),
        distributions: (row.distributions || []).filter(item => item.name === name),
      }));
      return chartFromBannerSeries(panel, 'histogram', { title: name });
    });
    expect(panels.every(chart => chart?.kind === 'histogram')).toBe(true);
    const starts = panels.map(chart =>
      chart && 'bins' in chart ? chart.bins.map(bin => bin.start).join(',') : ''
    );
    expect(new Set(starts).size).toBe(3);
  });
});
