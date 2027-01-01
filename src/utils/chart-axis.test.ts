import {
  CHART_TEXT_SCALES,
  computeLayout,
  formatDateTick,
  formatNumberTick,
  inferDateResolution,
  maxCharsForWidth,
  niceTicks,
  parseAxisDate,
  planCategoryLabels,
  ticksInDomain,
  withExtraPadB,
  truncateLabel,
  valuesLookLikeDatetime,
} from './chart-axis';

describe('ticksInDomain', () => {
  it('drops nice ticks that fall outside a padded domain', () => {
    expect(ticksInDomain(-0.06, 1.06, 5)).toEqual([0, 0.5, 1]);
    expect(ticksInDomain(0, 7.3, 5)).toEqual([0, 2, 4, 6]);
  });

  it('asks for finer ticks before settling for one label', () => {
    expect(ticksInDomain(-12, 48, 2).length).toBeGreaterThanOrEqual(2);
  });

  it('keeps the domain ends when no nice tick fits inside', () => {
    expect(ticksInDomain(0.31, 0.32, 2)).toEqual([0.31, 0.32]);
  });
});

describe('niceTicks', () => {
  it('returns readable intervals covering the range', () => {
    const ticks = niceTicks(0, 100, 5);
    expect(ticks[0]).toBeLessThanOrEqual(0);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(100);
    expect(ticks.length).toBeGreaterThanOrEqual(3);
    expect(ticks.length).toBeLessThanOrEqual(8);
  });

  it('handles a degenerate min===max range', () => {
    const ticks = niceTicks(5, 5, 4);
    expect(ticks.length).toBeGreaterThanOrEqual(2);
  });
});

describe('formatNumberTick', () => {
  it('avoids trailing decimals for integer-valued data', () => {
    expect(formatNumberTick(20, [0, 10, 20])).toBe('20');
    expect(formatNumberTick(1000, [0, 500, 1000])).toBe('1,000');
  });

  it('keeps decimals when the range is fractional', () => {
    const label = formatNumberTick(0.25, [0.1, 0.25, 0.5]);
    expect(label).toMatch(/0\.25|0\.3/);
  });
});

describe('truncateLabel / planCategoryLabels', () => {
  it('does not truncate when space allows', () => {
    const plan = planCategoryLabels(['North', 'South'], 80, 12, 'comfortable', 56);
    expect(plan.rotate).toBe(false);
    expect(truncateLabel('North', plan.maxChars)).toBe('North');
  });

  it('rotates long labels instead of hard-capping at 8 chars', () => {
    const labels = [
      'Queen Elizabeth Olympic Park East Gate',
      'Victoria Park West Pavilion Entrance',
      'Hackney Wick Canal Towpath Access',
    ];
    const plan = planCategoryLabels(labels, 40, 9, 'inline', 44);
    expect(plan.rotate).toBe(true);
    expect(plan.maxChars).toBeGreaterThan(8);
    expect(maxCharsForWidth(200, 12)).toBeGreaterThan(10);
  });

  it('grows the chart when long labels would collapse the plot', () => {
    const layout = computeLayout('inline', 320);
    const labels = [
      'How satisfied are you with the weekday morning drink you usually choose',
      'How likely are you to recommend this brand to a friend or colleague',
    ];
    const plan = planCategoryLabels(labels, 28, layout.fontSize, 'inline', layout.padB);
    const grown = withExtraPadB(layout, plan.padB);
    expect(plan.padB).toBeGreaterThan(layout.height - layout.padT);
    expect(grown.plotH).toBeGreaterThanOrEqual(96);
    expect(grown.height).toBeGreaterThan(layout.height);
  });
});

describe('datetime axis helpers', () => {
  it('detects ISO date categories', () => {
    expect(valuesLookLikeDatetime(['2024-01-01', '2024-02-01', '2024-03-01', '2024-04-01'])).toBe(
      true
    );
    expect(valuesLookLikeDatetime(['Team A', 'Team B', 'Team C'])).toBe(false);
  });

  it('formats by inferred resolution', () => {
    const months = [
      new Date('2024-01-15T00:00:00Z'),
      new Date('2024-06-15T00:00:00Z'),
      new Date('2024-12-15T00:00:00Z'),
    ];
    expect(inferDateResolution(months)).toBe('month');
    expect(formatDateTick(months[0]!, 'month')).toMatch(/Jan.*2024/);
  });

  it('parses epoch milliseconds', () => {
    const d = parseAxisDate(Date.UTC(2024, 0, 15));
    expect(d).not.toBeNull();
    expect(d!.getUTCFullYear()).toBe(2024);
  });
});

describe('computeLayout text scale', () => {
  it.each([
    ['inline', 320],
    ['inline', 600],
    ['comfortable', 700],
    ['comfortable', 1100],
  ] as const)('scales type with the text size (%s, %i px)', (density, width) => {
    const base = computeLayout(density, width);
    const small = computeLayout(density, width, CHART_TEXT_SCALES.small);
    const large = computeLayout(density, width, CHART_TEXT_SCALES.large);
    expect(small.fontSize).toBeLessThan(base.fontSize);
    expect(large.fontSize).toBeGreaterThan(base.fontSize);
    expect(small.titleSize).toBeLessThan(base.titleSize);
    expect(large.titleSize).toBeGreaterThan(base.titleSize);
    // Bigger text gets more room; smaller text never takes room away.
    expect(large.padL).toBeGreaterThan(base.padL);
    expect(large.padB).toBeGreaterThan(base.padB);
    expect(small.padL).toBe(base.padL);
    expect(large.plotW).toBe(large.width - large.padL - large.padR);
    expect(large.plotH).toBe(large.height - large.padT - large.padB);
  });

  it('treats a missing or odd scale as the default', () => {
    const base = computeLayout('inline', 400);
    for (const scale of [undefined, 0, -1, Number.NaN]) {
      expect(computeLayout('inline', 400, scale)).toEqual(base);
    }
  });
});
