import {
  builderColumns,
  defaultChartWeight,
  looksLikeYesNo,
  orderColumnsForChart,
} from './chart-builder-columns';

describe('builderColumns', () => {
  it('offers schema names when no sheet is loaded', () => {
    expect(builderColumns(['a', 'b'], undefined)).toEqual([
      { id: 'a', header: 'a' },
      { id: 'b', header: 'b' },
    ]);
  });

  it('labels from the loaded sheet and falls back to the name', () => {
    expect(
      builderColumns(['q1', 'q2', 'q3'], [{ id: 'q1', header: 'Awareness' }, { id: 'q2' }])
    ).toEqual([
      { id: 'q1', header: 'Awareness' },
      { id: 'q2', header: 'q2' },
      { id: 'q3', header: 'q3' },
    ]);
  });

  it('offers nothing for an empty dataset', () => {
    expect(builderColumns([], [])).toEqual([]);
  });
});

describe('looksLikeYesNo', () => {
  it.each([
    [[1, 0, 1, 0]],
    [['Yes', 'No', 'yes', '']],
    [['selected', 'not selected', null]],
    [['TRUE', 'false', 'true']],
    [['1', '0', ' Y ']],
  ])('accepts %j', values => {
    expect(looksLikeYesNo(values)).toBe(true);
  });

  it.each([
    [[1, 2, 3]],
    [['London', 'Leeds']],
    [['yes', 'maybe']],
    [[0, 0, 0]],
    [[]],
    [[null, '', undefined]],
  ])('rejects %j', values => {
    expect(looksLikeYesNo(values)).toBe(false);
  });
});

describe('orderColumnsForChart', () => {
  const columns = [
    { id: 'region', header: 'Region' },
    { id: 'aware_a', header: 'Aware A' },
    { id: 'age', header: 'Age' },
    { id: 'aware_b', header: 'Aware B' },
  ];
  const rows = [
    { region: 'N', aware_a: 1, age: 31, aware_b: 'No' },
    { region: 'S', aware_a: 0, age: 44, aware_b: 'Yes' },
    { region: 'N', aware_a: 1, age: 52, aware_b: 'yes' },
  ];

  it('puts yes/no columns first for a venn', () => {
    expect(orderColumnsForChart('venn', columns, rows).map(c => c.id)).toEqual([
      'aware_a',
      'aware_b',
      'region',
      'age',
    ]);
  });

  it('keeps every column, never hides non-flags', () => {
    expect(orderColumnsForChart('venn', columns, rows)).toHaveLength(4);
  });

  it('keeps the original order when no rows are loaded', () => {
    expect(orderColumnsForChart('venn', columns, undefined)).toEqual(columns);
    expect(orderColumnsForChart('venn', columns, [])).toEqual(columns);
  });

  it('keeps the original order when nothing looks like a flag', () => {
    const plain = rows.map(row => ({ region: row.region, age: row.age }));
    expect(orderColumnsForChart('venn', columns, plain)).toEqual(columns);
  });

  it.each(['bar', 'sankey', 'bump', 'labelled_scatter'] as const)(
    'does not reorder for %s',
    kind => {
      expect(orderColumnsForChart(kind, columns, rows)).toEqual(columns);
    }
  );
});

describe('defaultChartWeight', () => {
  it.each([
    ['wt', 'wt'],
    ['  rake_weight ', 'rake_weight'],
    ['_weight', '_weight'],
    [null, '__none__'],
    [undefined, '__none__'],
    ['', '__none__'],
    ['   ', '__none__'],
  ])('active weight %j starts on %j', (active, expected) => {
    expect(defaultChartWeight(active)).toBe(expected);
  });
});
