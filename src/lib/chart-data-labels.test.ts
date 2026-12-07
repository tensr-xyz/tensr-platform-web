import {
  formatChartPercent,
  horizontalBarLabelX,
  verticalBarLabelY,
} from '@/lib/chart-data-labels';

describe('formatChartPercent', () => {
  it.each([
    [71.14, 0, '71%'],
    [71.14, 1, '71.1%'],
    [71.14, 2, '71.14%'],
    [58.0, 1, '58.0%'],
    [12.567, 2, '12.57%'],
    [3, undefined, '3%'],
    [3.4, undefined, '3.4%'],
  ])('formats %p with decimals %p as %p', (value, decimals, expected) => {
    expect(formatChartPercent(value, decimals)).toBe(expected);
  });
});

describe('verticalBarLabelY', () => {
  it.each([
    ['outside' as const, 40, 200, 12, 36],
    ['inside' as const, 40, 200, 12, 54],
    ['centre' as const, 40, 200, 12, 120 + 12 * 0.35],
  ])(
    '%s places the label between the bar end and the baseline',
    (position, yVal, yZero, font, y) => {
      expect(verticalBarLabelY(position, yVal, yZero, font)).toBeCloseTo(y, 5);
    }
  );
});

describe('horizontalBarLabelX', () => {
  it.each([
    ['outside' as const, 180, 40, 12, { x: 186, anchor: 'start' as const }],
    ['inside' as const, 180, 40, 12, { x: 180 - Math.max(6, 12 * 0.4), anchor: 'end' as const }],
    ['centre' as const, 180, 40, 12, { x: 110, anchor: 'middle' as const }],
  ])('%s anchors the label relative to the bar', (position, xVal, xZero, font, expected) => {
    expect(horizontalBarLabelX(position, xVal, xZero, font)).toEqual(expected);
  });
});
