import {
  chartFromBannerSeries,
  chartSeriesFromBook,
  smallMultipleSeries,
  type BannerChartSeries,
} from './flow-survey';
import { distributionFromBannerSeries } from './chart-banner-distribution';
import { densityFromBannerSeries, violinFromBannerSeries } from './chart-banner-special';
import { beanFromBannerSeries } from './chart-banner-specialists';

const bins = [
  { start: 1.7, end: 14.2, count: 88 },
  { start: 14.2, end: 26.7, count: 196 },
  { start: 26.7, end: 151.42, count: 516 },
];

const book = {
  banner_columns: [
    { id: 'total', label: 'Total' },
    { id: 'north', label: 'North' },
  ],
  rows: [
    {
      id: 'spend:mean',
      label: 'Mean',
      kind: 'mean',
      column: 'spend_month',
      cells: [
        { banner_id: 'total', mean: 37.6, unweighted_n: 800 },
        { banner_id: 'north', mean: 33.7, unweighted_n: 154 },
      ],
    },
  ],
  column_distributions: [
    {
      column: 'spend_month',
      banners: [
        {
          banner_id: 'total',
          label: 'Total',
          n: 800,
          bins,
          box: { min: 1.7, q1: 22.4, median: 33.8, q3: 46.1, max: 151.42, outliers: [] },
          density: [
            { x: 1.7, y: 0.01 },
            { x: 30, y: 0.04 },
            { x: 151.42, y: 0.001 },
          ],
          values: [1.7, 22.4, 33.8, 46.1, 151.42],
        },
        {
          banner_id: 'north',
          label: 'North',
          n: 154,
          bins: [
            { start: 1.7, end: 14.2, count: 20 },
            { start: 14.2, end: 26.7, count: 40 },
            { start: 26.7, end: 151.42, count: 94 },
          ],
          box: { min: 2.1, q1: 18, median: 28.4, q3: 41, max: 151.42, outliers: [] },
          density: [
            { x: 2.1, y: 0.02 },
            { x: 28, y: 0.05 },
            { x: 151.42, y: 0.001 },
          ],
          values: [2.1, 18, 28.4, 41, 151.42],
        },
      ],
    },
  ],
};

describe('means distribution charts use the book answers', () => {
  it('draws histogram, box, density, violin and bean from the recorded bins and quartiles', () => {
    const series = chartSeriesFromBook(book);
    const histogram = distributionFromBannerSeries(series, 'histogram');
    expect(histogram?.kind).toBe('histogram');
    if (histogram?.kind === 'histogram') {
      expect(histogram.bins.map(bin => bin.count)).toEqual([88, 196, 516]);
      expect(histogram.bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(800);
    }
    const box = distributionFromBannerSeries(series, 'box');
    expect(box?.kind).toBe('boxplot');
    if (box?.kind === 'boxplot') {
      const total = box.groups.find(group => group.label === 'Total');
      expect(total?.median).toBe(33.8);
      expect(total?.max).toBe(151.42);
    }
    const density = densityFromBannerSeries(series);
    expect(density?.kind).toBe('density');
    if (density?.kind === 'density') {
      expect(density.series.find(item => item.name === 'Total')?.points[1]?.y).toBe(0.04);
      expect(density.series.every(item => item.points.every(point => point.y >= 0))).toBe(true);
    }
    const violin = violinFromBannerSeries(series);
    expect(violin?.kind).toBe('violin');
    if (violin?.kind === 'violin') {
      expect(violin.groups.find(group => group.label === 'Total')?.median).toBe(33.8);
    }
    const bean = beanFromBannerSeries(series);
    expect(bean?.kind).toBe('bean');
    if (bean?.kind === 'bean') {
      expect(bean.groups.find(group => group.label === 'Total')?.median).toBe(33.8);
      expect(bean.groups.find(group => group.label === 'Total')?.points).toContain(151.42);
    }
  });

  it('keeps those chart types off when the book has only means', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'Mean',
        valueKind: 'mean',
        values: [
          { name: 'Total', value: 37.6, sd: 18, n: 800 },
          { name: 'North', value: 33.7, sd: 16, n: 154 },
        ],
      },
    ];
    expect(chartFromBannerSeries(series, 'histogram')).toBeNull();
    expect(chartFromBannerSeries(series, 'box')).toBeNull();
    expect(chartFromBannerSeries(series, 'density')).toBeNull();
    expect(chartFromBannerSeries(series, 'violin')).toBeNull();
    expect(chartFromBannerSeries(series, 'bean')).toBeNull();
    expect(chartFromBannerSeries(series, 'histogram_2d')).toBeNull();
  });

  it('draws area small multiples from the recorded bins, not one mean', () => {
    const series = chartSeriesFromBook(book);
    const panels = smallMultipleSeries(series);
    expect(panels.length).toBeGreaterThan(1);
    for (const panel of panels) {
      const area = chartFromBannerSeries(panel.series, 'area');
      expect(area?.kind).toBe('area');
      expect(area && 'series' in area ? area.series[0]?.values.length : 0).toBeGreaterThan(1);
    }
  });
});
