import {
  applyBannerConditionalColour,
  applyBannerEndPointLabels,
  applyBannerSecondaryY,
  chartSupportsConditionalColour,
  chartSupportsEndPointLabels,
  chartSupportsSecondaryY,
  conditionalFills,
} from './chart-banner-axis-settings';
import type { AnalysisReportChart } from './analysis-report-types';
import { CHART_HIGHLIGHT_ACCENT, CHART_HIGHLIGHT_MUTED } from './chart-theme';

function lineChart(
  series: { name: string; values: number[] }[],
  categories?: string[]
): AnalysisReportChart {
  const cats = categories ?? series[0]!.values.map((_, i) => `C${i + 1}`);
  return {
    kind: 'line',
    title: 't',
    x_label: 'Wave',
    y_label: 'Percent',
    categories: cats,
    series,
  };
}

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

describe('conditionalFills', () => {
  it.each([
    {
      name: 'rising shares',
      values: [10, 40, 70],
      mode: 'above_mean' as const,
    },
    {
      name: 'even split',
      values: [20, 20, 20, 20],
      mode: 'above_mean' as const,
    },
    {
      name: 'single mark',
      values: [55],
      mode: 'above_mean' as const,
    },
  ])('above_mean colours high values for $name', ({ values, mode }) => {
    const fills = conditionalFills(values, mode);
    expect(fills).toHaveLength(values.length);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    values.forEach((value, index) => {
      expect(fills[index]).toBe(value >= mean ? CHART_HIGHLIGHT_ACCENT : CHART_HIGHLIGHT_MUTED);
    });
  });

  it.each([
    { name: 'six ranked', values: [5, 15, 25, 35, 45, 55] },
    { name: 'three bands', values: [1, 50, 99] },
    { name: 'ties at edges', values: [10, 10, 50, 90, 90] },
  ])('traffic splits $name into low / mid / high fills', ({ values }) => {
    const fills = conditionalFills(values, 'traffic');
    expect(fills).toHaveLength(values.length);
    expect(new Set(fills).size).toBeGreaterThanOrEqual(2);
    expect(fills.every(fill => typeof fill === 'string' && fill.startsWith('#'))).toBe(true);
  });

  it('uses pooled reference thresholds when colouring one series of many', () => {
    const fills = conditionalFills([10, 90], 'above_mean', [10, 20, 30, 90]);
    expect(fills[0]).toBe(CHART_HIGHLIGHT_MUTED);
    expect(fills[1]).toBe(CHART_HIGHLIGHT_ACCENT);
  });
});

describe('applyBannerSecondaryY', () => {
  it.each([
    {
      name: 'two regions',
      series: [
        { name: 'North', values: [40, 42, 44] },
        { name: 'South', values: [2.1, 2.4, 2.8] },
      ],
    },
    {
      name: 'three brands',
      series: [
        { name: 'A', values: [10, 20] },
        { name: 'B', values: [30, 40] },
        { name: 'C', values: [1, 2] },
      ],
    },
    {
      name: 'aware vs mean',
      series: [
        { name: 'Aware', values: [50, 55, 60, 58] },
        { name: 'Mean', values: [3.0, 3.1, 3.2, 3.1] },
      ],
    },
  ])('puts every series after the first on the secondary axis ($name)', ({ series }) => {
    const chart = applyBannerSecondaryY(lineChart(series), true);
    expect(chartSupportsSecondaryY(lineChart(series))).toBe(true);
    expect(chart && 'secondary_y' in chart ? chart.secondary_y : false).toBe(true);
    expect(chart && 'series' in chart ? chart.series.map(s => s.y_axis) : []).toEqual(
      series.map((_, i) => (i === 0 ? 'primary' : 'secondary'))
    );
    expect(chart && 'y_label' in chart ? chart.y_label : undefined).toBe(series[0]!.name);
    expect(chart && 'y2_label' in chart ? chart.y2_label : undefined).toBe(
      series
        .slice(1)
        .map(item => item.name)
        .join(', ')
    );
  });

  it('clears secondary axis when turned off', () => {
    const on = applyBannerSecondaryY(
      lineChart([
        { name: 'A', values: [1, 2] },
        { name: 'B', values: [3, 4] },
      ]),
      true
    );
    const off = applyBannerSecondaryY(on, false);
    expect(off && 'secondary_y' in off ? off.secondary_y : undefined).toBeUndefined();
    expect(off && 'series' in off ? off.series.every(s => !s.y_axis) : false).toBe(true);
  });

  it('does not dual-scale a single series or a bar chart', () => {
    expect(chartSupportsSecondaryY(lineChart([{ name: 'Only', values: [1, 2, 3] }]))).toBe(false);
    expect(chartSupportsSecondaryY(barChart([10, 20, 30]))).toBe(false);
    const ignored = applyBannerSecondaryY(barChart([10, 20]), true);
    expect(ignored && 'secondary_y' in ignored ? ignored.secondary_y : undefined).toBeUndefined();
  });
});

describe('applyBannerEndPointLabels', () => {
  it.each([
    { name: 'line of four', kind: 'line' as const, values: [10, 20, 30, 40] },
    { name: 'short line', kind: 'line' as const, values: [5, 15] },
    { name: 'area', kind: 'area' as const, values: [12, 18, 22] },
  ])('marks end-point labels on $name', ({ kind, values }) => {
    const chart: AnalysisReportChart = {
      kind,
      title: 't',
      x_label: '',
      y_label: '%',
      categories: values.map((_, i) => `T${i}`),
      series: [{ name: 'Series', values }],
    };
    expect(chartSupportsEndPointLabels(chart)).toBe(true);
    const on = applyBannerEndPointLabels(chart, true);
    expect(on && 'end_point_labels' in on ? on.end_point_labels : false).toBe(true);
    const off = applyBannerEndPointLabels(on, false);
    expect(off && 'end_point_labels' in off ? off.end_point_labels : undefined).toBeUndefined();
  });
});

describe('applyBannerConditionalColour', () => {
  it.each([
    {
      name: 'single bar series',
      chart: barChart([10, 50, 90]),
      mode: 'above_mean' as const,
    },
    {
      name: 'multi-series line',
      chart: lineChart([
        { name: 'East', values: [20, 40, 60] },
        { name: 'West', values: [15, 35, 55] },
      ]),
      mode: 'traffic' as const,
    },
    {
      name: 'horizontal-ready bars',
      chart: {
        kind: 'bar_horizontal' as const,
        title: 't',
        x_label: '%',
        y_label: '',
        categories: ['A', 'B', 'C', 'D'],
        series: [{ name: 'Total', values: [5, 25, 45, 80] }],
      },
      mode: 'above_mean' as const,
    },
  ])('attaches point fills for $name ($mode)', ({ chart, mode }) => {
    expect(chartSupportsConditionalColour(chart)).toBe(true);
    const next = applyBannerConditionalColour(chart, mode);
    expect(next && 'conditional_colour' in next ? next.conditional_colour : undefined).toBe(mode);
    expect(next && 'series' in next ? next.series[0]?.point_fills : undefined).toHaveLength(
      chart.series[0]!.values.length
    );
  });

  it('strips fills when conditional colour is off', () => {
    const coloured = applyBannerConditionalColour(barChart([10, 20, 30]), 'traffic');
    const cleared = applyBannerConditionalColour(coloured, 'none');
    expect(
      cleared && 'conditional_colour' in cleared ? cleared.conditional_colour : undefined
    ).toBeUndefined();
    expect(
      cleared && 'series' in cleared ? cleared.series[0]?.point_fills : undefined
    ).toBeUndefined();
  });
});
