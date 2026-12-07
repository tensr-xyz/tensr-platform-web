import {
  figuresFromBannerSeries,
  formatBannerFigure,
  gaugeFromBannerSeries,
  gaugeRangeForFigures,
  inferFigureFormat,
  numberTileFromBannerSeries,
  tileChartFromBannerSeries,
} from '@/lib/chart-banner-tiles';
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

const scoreShapes: { name: string; series: BannerChartSeries[] }[] = [
  {
    name: 'score × region',
    series: make(
      ['Net promoter score'],
      ['London', 'North', 'South'],
      (_r, c) => [42, 18, -6][c]!,
      (_r, c) => [700, 640, 580][c]!
    ),
  },
  {
    name: 'index × wave',
    series: make(
      ['Brand index'],
      ['Wave 1', 'Wave 2', 'Wave 3'],
      (_r, c) => [12, -4, 28][c]!,
      (_r, c) => [400, 420, 390][c]!
    ),
  },
  {
    name: 'single total score',
    series: make(
      ['Customer score'],
      ['Total'],
      () => 55,
      () => 2118
    ),
  },
];

const shareShapes: { name: string; series: BannerChartSeries[] }[] = [
  {
    name: 'frequency totals',
    series: make(
      ['Promoters', 'Passives', 'Detractors'],
      ['Total'],
      r => [48, 22, 30][r]!,
      r => [960, 440, 600][r]!
    ),
  },
  {
    name: 'likert with Total column',
    series: make(
      ['Dissatisfied', 'Neutral', 'Satisfied'],
      ['London', 'Total', 'North'],
      (r, c) =>
        [
          [18, 20, 15],
          [24, 25, 28],
          [58, 55, 57],
        ][r]![c]!,
      (r, c) =>
        [
          [36, 40, 30],
          [48, 50, 56],
          [116, 110, 114],
        ][r]![c]!
    ),
  },
  {
    name: 'yes/no × age',
    series: make(
      ['Yes', 'No'],
      ['Under 35', '35 to 54', '55+'],
      (r, c) =>
        [
          [44, 38, 31],
          [56, 62, 69],
        ][r]![c]!
    ),
  },
];

describe('figuresFromBannerSeries', () => {
  it.each(scoreShapes)('spreads a single stub across every group ($name)', ({ series }) => {
    const figures = figuresFromBannerSeries(series);
    expect(figures.map(item => item.label)).toEqual(series[0]!.values.map(cell => cell.name));
    expect(figures.map(item => item.value)).toEqual(series[0]!.values.map(cell => cell.value));
    expect(figures.every(item => item.metric === series[0]!.label)).toBe(true);
  });

  it.each(shareShapes)('keeps every answer figure on $name', ({ series, name }) => {
    const figures = figuresFromBannerSeries(series);
    expect(figures.map(item => item.label)).toEqual(series.map(row => row.label));
    if (name.includes('Total')) {
      expect(figures.map(item => item.value)).toEqual(
        series.map(row => row.values.find(cell => cell.name === 'Total')!.value)
      );
    } else if (series[0]!.values.length === 1) {
      expect(figures.map(item => item.value)).toEqual(series.map(row => row.values[0]!.value));
    } else {
      expect(figures.map(item => item.value)).toEqual(series.map(row => row.values[0]!.value));
    }
  });
});

describe('inferFigureFormat and gauge range', () => {
  it.each([
    {
      name: 'signed score across groups',
      series: scoreShapes[0]!.series,
      format: 'signed' as const,
      range: { min: -100, max: 100 },
    },
    {
      name: 'percent shares on one column',
      series: shareShapes[0]!.series,
      format: 'percent' as const,
      range: { min: 0, max: 100 },
    },
    {
      name: 'plain values above 100',
      series: make(['Visits'], ['Total'], () => 240),
      format: 'plain' as const,
      range: { min: expect.any(Number), max: expect.any(Number) },
    },
  ])('formats $name', ({ series, format, range }) => {
    const values = figuresFromBannerSeries(series).map(item => item.value);
    expect(inferFigureFormat(series, values)).toBe(format);
    const gauge = gaugeRangeForFigures(values, format);
    if (typeof range.min === 'number') {
      expect(gauge).toEqual(range);
    } else {
      expect(gauge.max).toBeGreaterThan(gauge.min);
      expect(gauge.min).toBeLessThanOrEqual(Math.min(...values));
      expect(gauge.max).toBeGreaterThanOrEqual(Math.max(...values));
    }
  });

  it.each([
    { value: 42, format: 'signed' as const, text: '+42' },
    { value: -6, format: 'signed' as const, text: '-6' },
    { value: 48.2, format: 'percent' as const, decimals: 1 as const, text: '48.2%' },
    { value: 240, format: 'plain' as const, text: '240' },
  ])('prints $text for $format', ({ value, format, text, decimals }) => {
    expect(formatBannerFigure(value, format, decimals ?? 0)).toBe(text);
  });
});

describe('number tile and gauge payloads', () => {
  it.each(scoreShapes)('keeps every group on a number tile ($name)', ({ series }) => {
    const chart = numberTileFromBannerSeries(series, { title: 'Score' });
    expect(chart?.kind).toBe('number_tile');
    if (!chart || chart.kind !== 'number_tile') return;
    expect(chart.format).toBe('signed');
    expect(chart.tiles.map(tile => tile.label)).toEqual(series[0]!.values.map(cell => cell.name));
    expect(chart.tiles.map(tile => tile.value)).toEqual(series[0]!.values.map(cell => cell.value));
    expect(chart.tiles.every(tile => tile.caption === series[0]!.label)).toBe(true);
    expect(chart.tiles.some(tile => typeof tile.n === 'number')).toBe(true);
  });

  it.each(scoreShapes)('maps the same figures onto a gauge ($name)', ({ series }) => {
    const chart = gaugeFromBannerSeries(series, { title: 'Score' });
    expect(chart?.kind).toBe('gauge');
    if (!chart || chart.kind !== 'gauge') return;
    expect(chart.format).toBe('signed');
    expect(chart.min).toBe(-100);
    expect(chart.max).toBe(100);
    expect(chart.tiles.map(tile => tile.value)).toEqual(series[0]!.values.map(cell => cell.value));
  });

  it.each(shareShapes)('builds percent tiles from answer shares ($name)', ({ series }) => {
    const chart = numberTileFromBannerSeries(series);
    expect(chart?.kind).toBe('number_tile');
    if (!chart || chart.kind !== 'number_tile') return;
    expect(chart.format).toBe('percent');
    expect(chart.tiles.map(tile => tile.label)).toEqual(series.map(row => row.label));
  });

  it.each(['number_tile', 'gauge'] as const)('routes %s through chartFromBannerSeries', kind => {
    const series = scoreShapes[0]!.series;
    const direct = tileChartFromBannerSeries(series, kind, { title: 'T' });
    const viaBanner = chartFromBannerSeries(series, kind, { title: 'T' });
    expect(viaBanner).toEqual(direct);
    expect(viaBanner?.kind).toBe(kind);
  });
});
