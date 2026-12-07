import {
  builderColumns,
  defaultChartWeight,
  defaultMultivariateColumns,
  looksLikeYesNo,
  metadataLabels,
  orderColumnsForChart,
  weightChoicesFor,
  yesNoColumnsFromMetadata,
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

  it('prefers the question label over the sheet header and the name', () => {
    const labels = new Map([
      ['q1', 'Have you heard of Brand A?'],
      ['q2', 'q2'],
    ]);
    expect(builderColumns(['q1', 'q2', 'q3'], [{ id: 'q2', header: 'Sheet two' }], labels)).toEqual(
      [
        { id: 'q1', header: 'Have you heard of Brand A?' },
        { id: 'q2', header: 'Sheet two' },
        { id: 'q3', header: 'q3' },
      ]
    );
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

  it('offers the yes/no columns in file order for a venn', () => {
    expect(orderColumnsForChart('venn', columns, rows).map(c => c.id)).toEqual([
      'aware_a',
      'aware_b',
    ]);
  });

  it('offers only the yes/no columns once there are two', () => {
    const offered = orderColumnsForChart('venn', columns, rows).map(c => c.id);
    expect(offered).not.toContain('region');
    expect(offered).not.toContain('age');
  });

  it('keeps one lone flag first and the rest after it, so the dialog is never empty', () => {
    const oneFlag = rows.map(row => ({ region: row.region, age: row.age, aware_a: row.aware_a }));
    expect(orderColumnsForChart('venn', columns, oneFlag).map(c => c.id)).toEqual([
      'aware_a',
      'region',
      'age',
      'aware_b',
    ]);
  });

  it('uses the metadata flags when no rows are loaded', () => {
    expect(
      orderColumnsForChart('venn', columns, undefined, new Set(['aware_b', 'aware_a'])).map(
        c => c.id
      )
    ).toEqual(['aware_a', 'aware_b']);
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

  it.each(['palm', 'parallel'] as const)(
    '%s puts non-numeric brand/case first then numeric attributes',
    kind => {
      const demo = [
        { id: 'region', header: 'Region' },
        { id: 'gender', header: 'Gender' },
        { id: 'satisfaction', header: 'Satisfaction' },
        { id: 'trust', header: 'Trust' },
        { id: 'value', header: 'Value for money' },
      ];
      const numeric = new Set(['satisfaction', 'trust', 'value']);
      expect(
        orderColumnsForChart(kind, demo, undefined, undefined, numeric).map(c => c.id)
      ).toEqual(['region', 'gender', 'satisfaction', 'trust', 'value']);
      expect(defaultMultivariateColumns(demo, numeric)).toEqual({
        x: 'region',
        y: 'satisfaction',
      });
    }
  );

  it('palm defaults stay file order when numeric types are unknown', () => {
    const demo = [
      { id: 'region', header: 'Region' },
      { id: 'gender', header: 'Gender' },
      { id: 'satisfaction', header: 'Satisfaction' },
    ];
    expect(orderColumnsForChart('palm', demo, undefined)).toEqual(demo);
    expect(defaultMultivariateColumns(demo)).toEqual({ x: 'region', y: 'gender' });
  });

  it('parallel still finds a numeric first attribute among mixed columns', () => {
    const demo = [
      { id: 'brand', header: 'Brand' },
      { id: 'wave', header: 'Wave' },
      { id: 'price', header: 'Price' },
      { id: 'quality', header: 'Quality' },
    ];
    expect(defaultMultivariateColumns(demo, new Set(['price', 'quality']))).toEqual({
      x: 'brand',
      y: 'price',
    });
  });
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

describe('yesNoColumnsFromMetadata', () => {
  it('flags columns by their answer labels, 0/1 coding, dichotomy flag and select-all sets', () => {
    const flagged = yesNoColumnsFromMetadata({
      columns: [
        { name: 'a', value_labels: { '1': 'Yes', '0': 'No' } },
        { name: 'b', value_labels: { '1': 'Selected', '0': 'Not selected' } },
        { name: 'c', value_labels: { '1': 'Aware of X', '0': 'Not aware' } },
        { name: 'd', value_labels: { '1': 'Heard of it' } },
        { name: 'e', binary_dichotomy: true },
        { name: 'f', value_labels: { '1': 'North', '2': 'South' } },
        { name: 'g', value_labels: { '1': 'Male', '2': 'Female' } },
        { name: 'h', value_labels: { '1': 'Low', '2': 'Mid', '3': 'High' } },
        { name: 'i' },
        { name: 'j', value_labels: { '1': 'Yes', '0': 'No', '9': 'Unsure' } },
      ],
      multiple_response_sets: [
        { type: 'dichotomy', columns: [{ column: 'k' }, 'l'] },
        { type: 'set', columns: [{ column: 'm' }] },
      ],
    });
    expect([...flagged].sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'k', 'l']);
  });

  it('is empty without metadata', () => {
    expect(yesNoColumnsFromMetadata(null).size).toBe(0);
    expect(yesNoColumnsFromMetadata({}).size).toBe(0);
  });
});

describe('metadataLabels', () => {
  it('keeps stored labels and skips blank ones', () => {
    const labels = metadataLabels({
      columns: [
        { name: 'q1', label: ' Heard of Brand A? ' },
        { name: 'q2', label: '' },
        { name: 'q3', label: null },
        { name: 'wt', label: 'Design weight' },
      ],
    });
    expect([...labels.entries()]).toEqual([
      ['q1', 'Heard of Brand A?'],
      ['wt', 'Design weight'],
    ]);
  });
});

describe('weightChoicesFor', () => {
  const columns = [
    { id: 'region', header: 'Region' },
    { id: 'gender', header: 'Gender' },
    { id: 'wt', header: 'wt' },
    { id: 'rake', header: 'rake' },
  ];

  it('offers every column until the metadata has loaded', () => {
    expect(weightChoicesFor(columns, null, null)).toEqual(columns);
  });

  it('offers only weight columns, by label', () => {
    const labels = new Map([['wt', 'Design weight']]);
    expect(weightChoicesFor(columns, { weight_columns: ['wt', 'rake'] }, 'wt', labels)).toEqual([
      { id: 'wt', header: 'Design weight' },
      { id: 'rake', header: 'rake' },
    ]);
  });

  it('includes the active weight even when it is hidden from the columns', () => {
    expect(
      weightChoicesFor(columns, { weight_columns: [] }, '_w', new Map([['_w', 'Design weight']]))
    ).toEqual([{ id: '_w', header: 'Design weight' }]);
  });

  it('offers no weight at all for a file without one', () => {
    expect(weightChoicesFor(columns, { weight_columns: [] }, null)).toEqual([]);
  });
});
