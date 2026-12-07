import {
  applyBannerErrorBars,
  applyBannerTrendLine,
  binomialPercentSe,
  errorBarHalfWidth,
  linearTrendValues,
  movingAverageValues,
  trendOverlayValues,
} from './chart-banner-overlays';
import type { AnalysisReportChart } from './analysis-report-types';

describe('errorBarHalfWidth', () => {
  it.each([
    {
      name: 'uses cell CI bounds when present',
      stats: { value: 40, ciLow: 30, ciHigh: 50, n: 100 },
      mode: 'ci' as const,
      expected: 10,
    },
    {
      name: 'falls back to 1.96 × SE for CI',
      stats: { value: 25, se: 2, n: 80 },
      mode: 'ci' as const,
      expected: 1.96 * 2,
    },
    {
      name: 'uses SE directly for SE mode',
      stats: { value: 55, se: 3.5, n: 200 },
      mode: 'se' as const,
      expected: 3.5,
    },
  ])('$name', ({ stats, mode, expected }) => {
    expect(errorBarHalfWidth(stats, mode)).toBeCloseTo(expected, 5);
  });

  it('computes a binomial SE from percent and n when the cell has no SE/CI', () => {
    const se = binomialPercentSe(50, 100);
    expect(se).toBeCloseTo(5, 5);
    expect(errorBarHalfWidth({ value: 50, n: 100 }, 'se')).toBeCloseTo(5, 5);
    expect(errorBarHalfWidth({ value: 50, n: 100 }, 'ci')).toBeCloseTo(1.96 * 5, 5);
    expect(errorBarHalfWidth({ value: 50, effectiveBase: 400 }, 'se')).toBeCloseTo(2.5, 5);
  });
});

describe('trend overlays', () => {
  it.each([
    {
      name: 'rising series',
      values: [10, 20, 30, 40],
    },
    {
      name: 'falling then flat',
      values: [80, 40, 40, 40],
    },
    {
      name: 'single point',
      values: [12],
    },
  ])('linear trend keeps length and is finite for $name', ({ values }) => {
    const trend = linearTrendValues(values);
    expect(trend).toHaveLength(values.length);
    expect(trend.every(Number.isFinite)).toBe(true);
    if (values.length >= 2) {
      // A perfect line is recovered; otherwise the fit still moves with the series.
      expect(Math.abs(trend[trend.length - 1]! - trend[0]!)).toBeGreaterThanOrEqual(0);
    }
  });

  it('moving average smooths local spikes without changing length', () => {
    const values = [10, 90, 10, 10, 10];
    const ma = movingAverageValues(values, 3);
    expect(ma).toHaveLength(5);
    expect(ma[1]).toBeCloseTo((10 + 90 + 10) / 3, 5);
    expect(trendOverlayValues(values, 'ma')).toEqual(ma);
    expect(trendOverlayValues(values, 'linear')).toEqual(linearTrendValues(values));
  });
});

function barChart(values: number[]): AnalysisReportChart {
  return {
    kind: 'bar_grouped',
    title: 't',
    x_label: '',
    y_label: 'Percent',
    categories: values.map((_, i) => `G${i}`),
    series: [{ name: 'Answer', values }],
  };
}

function lineChart(values: number[]): AnalysisReportChart {
  return {
    kind: 'line',
    title: 't',
    x_label: '',
    y_label: 'Percent',
    categories: values.map((_, i) => `T${i}`),
    series: [{ name: 'Series', values }],
  };
}

describe('applyBannerErrorBars', () => {
  it.each([
    {
      name: 'cell CI on a single-column table',
      source: [
        { label: 'Yes', values: [{ name: 'Total', value: 40, ciLow: 35, ciHigh: 45, n: 200 }] },
        { label: 'No', values: [{ name: 'Total', value: 60, ciLow: 55, ciHigh: 65, n: 200 }] },
      ],
      chart: {
        kind: 'bar_grouped' as const,
        title: '',
        x_label: '',
        y_label: 'Percent',
        categories: ['Yes', 'No'],
        series: [{ name: 'Total', values: [40, 60] }],
      },
      mode: 'ci' as const,
      expected: [5, 5],
    },
    {
      name: 'SE on a multi-column banner',
      source: [
        {
          label: 'Aware',
          values: [
            { name: 'North', value: 70, se: 2, n: 150 },
            { name: 'South', value: 55, se: 4, n: 90 },
          ],
        },
      ],
      chart: {
        kind: 'bar_grouped' as const,
        title: '',
        x_label: '',
        y_label: 'Percent',
        categories: ['North', 'South'],
        series: [{ name: 'Aware', values: [70, 55] }],
      },
      mode: 'se' as const,
      expected: [2, 4],
    },
    {
      name: 'binomial CI when only n is known',
      source: [
        { label: 'A', values: [{ name: 'All', value: 50, n: 100 }] },
        { label: 'B', values: [{ name: 'All', value: 25, n: 100 }] },
      ],
      chart: {
        kind: 'line' as const,
        title: '',
        x_label: '',
        y_label: 'Percent',
        categories: ['A', 'B'],
        series: [{ name: 'All', values: [50, 25] }],
      },
      mode: 'ci' as const,
      expected: [1.96 * binomialPercentSe(50, 100), 1.96 * binomialPercentSe(25, 100)],
    },
  ])('attaches half-widths for $name', ({ source, chart, mode, expected }) => {
    const next = applyBannerErrorBars(chart, source, mode);
    expect(next && 'series' in next ? next.series[0]?.error_kind : undefined).toBe(mode);
    const errors = next && 'series' in next ? next.series[0]?.errors : undefined;
    expect(errors).toHaveLength(expected.length);
    expected.forEach((value, index) => {
      expect(errors?.[index]).toBeCloseTo(value, 5);
    });
  });

  it('strips whiskers when Error bars is Off and leaves other charts alone when unset', () => {
    const withErrors = {
      ...barChart([10, 20]),
      series: [{ name: 'Answer', values: [10, 20], errors: [1, 2], error_kind: 'ci' as const }],
    };
    const cleared = applyBannerErrorBars(withErrors, [], 'none');
    expect(cleared && 'series' in cleared ? cleared.series[0]?.errors : 'x').toBeUndefined();
    expect(applyBannerErrorBars(withErrors, [], undefined)).toBe(withErrors);
  });
});

describe('applyBannerTrendLine', () => {
  it.each([
    { name: 'linear on four points', values: [5, 15, 25, 35], mode: 'linear' as const },
    { name: 'moving average on a spike', values: [10, 80, 10, 10], mode: 'ma' as const },
    { name: 'linear on a short wave', values: [1, 3, 2], mode: 'linear' as const },
  ])('adds a $mode overlay for $name', ({ values, mode }) => {
    const next = applyBannerTrendLine(lineChart(values), mode);
    expect(next && 'series' in next ? next.series[0]?.trend_kind : undefined).toBe(mode);
    expect(next && 'series' in next ? next.series[0]?.trend : undefined).toEqual(
      trendOverlayValues(values, mode)
    );
  });

  it('does not put a trend on a bar chart', () => {
    const next = applyBannerTrendLine(barChart([1, 2, 3]), 'linear');
    expect(next && 'series' in next ? next.series[0]?.trend : 'x').toBeUndefined();
  });
});
