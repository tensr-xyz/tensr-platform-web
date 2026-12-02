import { chartExplainInput, fitLabel, linearFit } from './table-chart';

describe('table chart fit', () => {
  it('fits a line through the plotted points', () => {
    const fit = linearFit([
      { x: 0, y: 0 },
      { x: 1, y: 2 },
      { x: 2, y: 4 },
    ]);
    expect(fit?.slope).toBeCloseTo(2);
    expect(fit?.intercept).toBeCloseTo(0);
    expect(fit?.r).toBeCloseTo(1);
    expect(fit ? fitLabel(fit) : '').toBe('y = 2.00x + 0.00, r = 1.00');
  });
});

describe('chartExplainInput', () => {
  const base = {
    title: 'Spend by tenure',
    xLabel: 'Tenure',
    yLabel: 'Spend',
    kind: 'scatter',
    base: 400,
    rows: 400,
    points: 400,
    weighted: false,
    fit: null,
  };

  it.each([
    [{ ...base, fit: { slope: 1, intercept: 0, r: 0.62 } }, 'higher', []],
    [{ ...base, fit: { slope: -1, intercept: 3, r: -0.45 }, weighted: true }, 'lower', []],
    [
      { ...base, base: 12, rows: 12, points: 12, fit: { slope: 0.1, intercept: 0, r: 0.9 } },
      'higher',
      ['Low base'],
    ],
  ])('leads from the fit and flags care lines', (input, word, care) => {
    const out = chartExplainInput(input);
    expect(out.lead).toContain(word);
    expect(out.lead).not.toMatch(/slope|intercept/);
    care.forEach(text => expect(out.checks.join(' ')).toContain(text));
    if (!care.length) expect(out.checks).toEqual([]);
    expect(out.footnote).toContain(input.weighted ? 'weighted data' : 'unweighted data');
  });

  it('warns about a weak fit, an empty chart and heavy filtering', () => {
    const weak = chartExplainInput({ ...base, fit: { slope: 0, intercept: 1, r: 0.03 } });
    expect(weak.checks.join(' ')).toContain('Weak fit');
    expect(weak.lead).toContain('barely moves');
    const empty = chartExplainInput({ ...base, points: 0, base: 0, rows: 400 });
    expect(empty.checks).toContain('No points to plot with these filters.');
    const filtered = chartExplainInput({ ...base, base: 100, rows: 400, points: 100 });
    expect(filtered.checks.join(' ')).toContain('100 of 400 rows');
  });
});
