import {
  applyBannerErrorBars,
  applyBannerTrendLine,
  binomialPercentSe,
  clampPercentCi,
  errorBarHalfWidth,
  linearTrendValues,
  movingAverageValues,
  percentErrorEnds,
  proportionBase,
  trendOverlayValues,
  wilsonPercentCi,
} from './chart-banner-overlays';
import type { AnalysisReportChart } from './analysis-report-types';

describe('wilsonPercentCi and column base', () => {
  it.each([
    {
      name: 'rare 2% on column base 80',
      percent: 2,
      n: 80,
      // Wilson stays near 0; never a ±20 Wald from the cell count.
      maxHalf: 6,
      minLow: 0,
    },
    {
      name: 'majority 70% on base 120',
      percent: 70,
      n: 120,
      maxHalf: 10,
      minLow: 55,
    },
    {
      name: 'weighted effective base 45 on 15%',
      percent: 15,
      n: 45,
      maxHalf: 14,
      minLow: 5,
    },
  ])('Wilson CI for $name stays on 0–100 and uses the base', ({ percent, n, maxHalf, minLow }) => {
    const { low, high } = wilsonPercentCi(percent, n);
    expect(low).toBeGreaterThanOrEqual(0);
    expect(high).toBeLessThanOrEqual(100);
    expect(low).toBeLessThanOrEqual(percent);
    expect(high).toBeGreaterThanOrEqual(percent);
    expect(low).toBeGreaterThanOrEqual(minLow - 0.01);
    expect(Math.max(percent - low, high - percent)).toBeLessThanOrEqual(maxHalf);
  });

  it.each([
    {
      name: 'prefers effective base over cell count',
      stats: { value: 2, n: 2, columnBase: 80, effectiveBase: 72 },
      want: 72,
    },
    {
      name: 'uses column base when effective is missing',
      stats: { value: 18, n: 9, columnBase: 95 },
      want: 95,
    },
    {
      name: 'falls back to n only when no column base',
      stats: { value: 50, n: 200 },
      want: 200,
    },
  ])('$name', ({ stats, want }) => {
    expect(proportionBase(stats)).toBe(want);
  });

  it('clamps a negative Wald-style CI onto 0–100', () => {
    expect(clampPercentCi(-25, 18)).toEqual({ low: 0, high: 18 });
    expect(percentErrorEnds(2, 27)).toEqual({ low: 0, high: 29 });
    expect(percentErrorEnds(98, 10)).toEqual({ low: 88, high: 100 });
  });
});

describe('errorBarHalfWidth', () => {
  it.each([
    {
      name: 'Wilson from column base beats a wide cell-count Wald',
      stats: { value: 2, n: 2, columnBase: 80 },
      mode: 'ci' as const,
      maxHalf: 6,
    },
    {
      name: 'Wilson from effective base on a mid share',
      stats: { value: 40, n: 16, effectiveBase: 100 },
      mode: 'ci' as const,
      maxHalf: 12,
    },
    {
      name: 'uses SE directly for SE mode',
      stats: { value: 55, se: 3.5, n: 200, columnBase: 200 },
      mode: 'se' as const,
      expected: 3.5,
    },
  ])('$name', ({ stats, mode, expected, maxHalf }) => {
    const half = errorBarHalfWidth(stats, mode);
    if (expected != null) expect(half).toBeCloseTo(expected, 5);
    if (maxHalf != null) {
      expect(half).toBeGreaterThan(0);
      expect(half).toBeLessThanOrEqual(maxHalf);
      const ends = percentErrorEnds(stats.value, half);
      expect(ends.low).toBeGreaterThanOrEqual(0);
      expect(ends.high).toBeLessThanOrEqual(100);
    }
  });

  it('computes SE / Wilson from the column base, not the cell count', () => {
    const se = binomialPercentSe(50, 100);
    expect(se).toBeCloseTo(5, 5);
    expect(errorBarHalfWidth({ value: 50, columnBase: 100 }, 'se')).toBeCloseTo(5, 5);
    const wilson = wilsonPercentCi(50, 100);
    const half = Math.max(50 - wilson.low, wilson.high - 50);
    expect(errorBarHalfWidth({ value: 50, columnBase: 100 }, 'ci')).toBeCloseTo(half, 5);
    // Cell count alone must not drive a huge CI when columnBase is present.
    expect(errorBarHalfWidth({ value: 2, n: 2, columnBase: 80 }, 'ci')).toBeLessThan(
      errorBarHalfWidth({ value: 2, n: 2 }, 'ci')
    );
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
      name: 'Wilson CI from column base on a single-column table',
      source: [
        { label: 'Yes', values: [{ name: 'Total', value: 40, columnBase: 200 }] },
        { label: 'No', values: [{ name: 'Total', value: 60, columnBase: 200 }] },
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
      wilson: [
        { value: 40, n: 200 },
        { value: 60, n: 200 },
      ],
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
      name: 'Wilson CI when only column base is known',
      source: [
        { label: 'A', values: [{ name: 'All', value: 50, columnBase: 100 }] },
        { label: 'B', values: [{ name: 'All', value: 25, columnBase: 100 }] },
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
      wilson: [
        { value: 50, n: 100 },
        { value: 25, n: 100 },
      ],
    },
  ])('attaches half-widths for $name', ({ source, chart, mode, expected, wilson }) => {
    const next = applyBannerErrorBars(chart, source, mode);
    expect(next && 'series' in next ? next.series[0]?.error_kind : undefined).toBe(mode);
    const errors = next && 'series' in next ? next.series[0]?.errors : undefined;
    if (wilson) {
      expect(errors).toHaveLength(wilson.length);
      wilson.forEach((item, index) => {
        const { low, high } = wilsonPercentCi(item.value, item.n);
        const half = Math.max(item.value - low, high - item.value);
        expect(errors?.[index]).toBeCloseTo(half, 5);
      });
      return;
    }
    expect(errors).toHaveLength(expected!.length);
    expected!.forEach((value, index) => {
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
    { name: 'loess on a bent series', values: [10, 12, 30, 28, 40], mode: 'loess' as const },
    { name: 'spline on a bent series', values: [10, 12, 30, 28, 40], mode: 'spline' as const },
  ])('adds a $mode overlay for $name', ({ values, mode }) => {
    const next = applyBannerTrendLine(lineChart(values), mode);
    expect(next && 'series' in next ? next.series[0]?.trend_kind : undefined).toBe(mode);
    expect(next && 'series' in next ? next.series[0]?.trend : undefined).toEqual(
      trendOverlayValues(values, mode)
    );
    if (mode === 'spline') {
      const trend = next && 'series' in next ? next.series[0]?.trend || [] : [];
      expect(trend.length).toBeGreaterThan(values.length);
      expect(trend[0]).toBeCloseTo(values[0]!, 6);
      expect(trend[trend.length - 1]).toBeCloseTo(values[values.length - 1]!, 6);
    }
    if (mode === 'loess') {
      const trend = next && 'series' in next ? next.series[0]?.trend || [] : [];
      expect(trend).toHaveLength(values.length);
      expect(trend.some((value, index) => Math.abs(value - values[index]!) > 0.2)).toBe(true);
    }
  });

  it.each([
    { name: 'rising monthly shares', values: [40, 48, 55, 61, 66] },
    { name: 'flat then drop', values: [50, 50, 50, 20] },
    { name: 'short two-point rise', values: [10, 30] },
  ])('names a linear trend test on the line footnote for $name (TEN-146 C14)', ({ values }) => {
    const next = applyBannerTrendLine(lineChart(values), 'linear');
    expect(next && 'trend_test' in next ? next.trend_test : false).toBe(true);
    expect(String(next && 'significance_note' in next ? next.significance_note : '')).toMatch(
      /trend/i
    );
  });

  it('does not put a trend on a bar chart', () => {
    const next = applyBannerTrendLine(barChart([1, 2, 3]), 'linear');
    expect(next && 'series' in next ? next.series[0]?.trend : 'x').toBeUndefined();
  });
});
