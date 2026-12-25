import {
  formatTraceP,
  numberTraceFromCell,
  provenanceInspectorFromCell,
  publicDrillTraceFromCell,
  significanceTrace,
} from './number-trace';

const book = {
  weight: { column: 'design_weight', label: 'Design weight', weight_aware: true },
  resolved_weight: 'design_weight',
  significance_display: 'column_letters',
  filter_ref: { filters: [] },
  banner_columns: [
    { id: 'total', label: 'Total' },
    { id: 'age=18-34', label: '18–34', letter_slot: 'A' },
    { id: 'age=55+', label: '55+', letter_slot: 'C' },
  ],
  letters: [{ stub_row_id: 'aware', banner_id: 'age=18-34', letter: 'C' }],
  tests: [
    {
      stub_row_id: 'aware',
      left: 'age=18-34',
      right: 'age=55+',
      significant: true,
      p_adjusted: 0.004,
      p_value: 0.003,
    },
  ],
};

const row = { id: 'aware', label: 'Aware', column: 'prompted' };
const column = { id: 'age=18-34', label: '18–34', letter_slot: 'A' };
const cell = {
  banner_id: 'age=18-34',
  percent: 71.2,
  unweighted_n: 286,
  weighted_n: 291.4,
  column_unweighted_n: 402,
  column_weighted_n: 410.2,
  count: 291.4,
};

describe('numberTraceFromCell', () => {
  it('builds the Paper 9f rows from a banner cell', () => {
    const trace = numberTraceFromCell(book, row, column, cell, 'C', { digits: 0 });
    expect(trace).toMatchObject({
      value: '71%',
      context: 'Aware · 18–34',
      respondentCount: 286,
      showRespondentsLabel: 'Show the 286 respondents',
    });
    expect(trace?.rows).toEqual([
      { label: 'Respondents', value: '286 of 402 · 18–34' },
      { label: 'Weighted', value: '291.4 of 410.2 · Design weight' },
      { label: 'Filter', value: 'None' },
      { label: 'Significance', value: 'Higher than 55+ · p = 0.0040' },
    ]);
  });

  it('traces an SD row to the standard deviation, not the mean', () => {
    const trace = numberTraceFromCell(
      book,
      { id: 'fare:sd', label: 'Standard deviation', kind: 'sd' },
      column,
      { ...cell, mean: 42.5, sd: 11.25 },
      '',
      { digits: 1, figure: 'mean' }
    );
    expect(trace?.value).toBe('11.3');
  });

  it('names a filter with the column label, not the variable name', () => {
    const filtered = {
      ...book,
      filter_ref: { filters: [{ column: 'region', value: 'London' }] },
    };
    const trace = numberTraceFromCell(filtered, row, column, cell, '', {
      columnLabels: [{ name: 'region', label: 'Region' }],
    });
    expect(trace?.rows.find(item => item.label === 'Filter')?.value).toBe('Region = London');
  });

  it('hides R check until the book carries one', () => {
    const withR = { ...book, r_check: 'verified', r_statement: 'Matches · 0.00 difference' };
    const trace = numberTraceFromCell(withR, row, column, cell, '');
    expect(trace?.rows.find(item => item.label === 'R check')).toEqual({
      label: 'R check',
      value: 'Matches · 0.00 difference',
      accent: true,
    });
  });

  it('says Unweighted when the table has no weight', () => {
    const plain = {
      ...book,
      weight: { weight_aware: false },
      resolved_weight: 'none',
    };
    const trace = numberTraceFromCell(plain, row, column, cell, '');
    expect(trace?.rows.find(item => item.label === 'Weighted')?.value).toBe('Unweighted');
  });
});

describe('significanceTrace', () => {
  it('formats a letter as Higher than with the adjusted p', () => {
    expect(significanceTrace(book, 'aware', 'age=18-34', 'C')).toBe(
      'Higher than 55+ · p = 0.0040'
    );
  });

  it('returns None when the cell has no letters', () => {
    expect(significanceTrace(book, 'aware', 'age=18-34', '')).toBe('None');
  });

  it('names the statistic, exact p and both bases for a lettered cell', () => {
    const detailed = {
      ...book,
      tests: [
        {
          stub_row_id: 'aware',
          left: 'age=18-34',
          right: 'age=55+',
          significant: true,
          p_adjusted: 0.0042,
          p_value: 0.0042,
          statistic: 2.86,
          left_n: 402,
          right_n: 388,
        },
      ],
    };
    expect(significanceTrace(detailed, 'aware', 'age=18-34', 'C')).toBe(
      'Higher than 55+ · statistic 2.860 · p = 0.0042 · bases 402 and 388'
    );
  });

  it('describes a cell tested against the rest of the row', () => {
    const rest = {
      ...book,
      cell_vs_rest: true,
      tests: [
        {
          stub_row_id: 'aware',
          left: 'age=18-34',
          right: 'total',
          comparison_type: 'cell_vs_row_complement',
          significant: true,
          p_adjusted: 0.0123,
          statistic: 2.5,
          left_n: 402,
          right_n: 900,
        },
      ],
    };
    expect(significanceTrace(rest, 'aware', 'age=18-34', '↑')).toBe(
      'Compared with the rest of the row · statistic 2.500 · p = 0.0123 · bases 402 and 900'
    );
  });
});

describe('formatTraceP', () => {
  it('uses Displayr-style thresholds', () => {
    expect(formatTraceP(0.0004)).toBe('p < 0.001');
    expect(formatTraceP(0.004)).toBe('p < 0.01');
    expect(formatTraceP(0.03)).toBe('p < 0.05');
    expect(formatTraceP(0.12)).toBe('p = 0.12');
    expect(formatTraceP(null)).toBe('');
  });
});

describe('provenanceInspectorFromCell', () => {
  it('keeps the table figure and names question/group/people from the same cell', () => {
    const inspector = provenanceInspectorFromCell(book, row, column, cell, 'C', {
      digits: 1,
      columnLabels: [
        { name: 'prompted', label: 'Prompted awareness' },
        { name: 'age', label: 'Age band' },
      ],
    });
    expect(inspector?.value).toBe('71.2%');
    expect(inspector?.question).toBe('Prompted awareness');
    expect(inspector?.countsAs).toBe('Aware');
    expect(inspector?.people).toContain('286 of 402');
    expect(inspector?.people).toContain('weighted');
    expect(inspector?.weight).toBe('Design weight');
    expect(inspector?.test).toContain('Higher than 55+');
    expect(inspector?.filter).toBe('None');
  });

  it('works unweighted, with a filter, and for a mean figure', () => {
    const plain = {
      ...book,
      weight: { weight_aware: false },
      filter_ref: { filters: [{ column: 'region', value: 'North' }] },
      r_check: 'verified',
      r_statement: 'Matches',
    };
    const filtered = provenanceInspectorFromCell(plain, row, column, cell, '', {
      columnLabels: [{ name: 'region', label: 'Region' }],
    });
    expect(filtered?.filter).toBe('Region = North');
    expect(filtered?.weight).toBe('None');
    expect(filtered?.rChecked).toBe(true);

    const meanCell = { ...cell, mean: 4.2, percent: undefined };
    const mean = provenanceInspectorFromCell(book, row, column, meanCell, '', {
      figure: 'mean',
      digits: 1,
    });
    expect(mean?.value).toBe('4.2');

    const count = provenanceInspectorFromCell(book, row, column, cell, '', { figure: 'count' });
    expect(count?.value).toMatch(/291|286/);
  });
});

describe('publicDrillTraceFromCell (TEN-171 C1)', () => {
  const rows = [
    {
      id: 'aware',
      label: 'Aware',
      kind: 'value',
      cells: [
        { ...cell, banner_id: 'age=18-34' },
        {
          banner_id: 'age=55+',
          percent: 55,
          unweighted_n: 200,
          column_unweighted_n: 380,
        },
      ],
    },
    {
      id: 'unaware',
      label: 'Not aware',
      kind: 'value',
      cells: [
        {
          banner_id: 'age=18-34',
          percent: 28.8,
          unweighted_n: 116,
          column_unweighted_n: 402,
        },
      ],
    },
  ];

  it('matches page base, omits None, and includes test + column breakdown', () => {
    const fullBook = { ...book, rows, n_used: 4982 };
    const trace = publicDrillTraceFromCell(fullBook, rows[0], column, cell, 'C', {
      digits: 0,
      pageBaseN: 4982,
    });
    expect(trace?.rows.find(r => r.label === 'Base')?.value).toBe('4,982 respondents');
    expect(trace?.rows.find(r => r.label === 'Test')?.value).toMatch(/Higher than 55\+/);
    expect(trace?.rows.some(r => r.value === 'None')).toBe(false);
    expect(trace?.breakdown?.length).toBeGreaterThanOrEqual(2);
    expect(trace?.breakdown?.[0].label).toBe('Aware');
  });

  it.each([
    { pageBase: 1200, cellN: 90, columnBase: 300 },
    { pageBase: 80, cellN: 20, columnBase: 80 },
    { pageBase: 10000, cellN: 4100, columnBase: 5200 },
  ])('keeps Base in sync with the page line for n=$pageBase', ({ pageBase, cellN, columnBase }) => {
    const localCell = {
      banner_id: 'age=18-34',
      percent: 40,
      unweighted_n: cellN,
      column_unweighted_n: columnBase,
    };
    const localBook = {
      ...book,
      letters: [],
      tests: [],
      filter_ref: { filters: [] },
      n_used: pageBase,
      rows: [
        {
          id: 'yes',
          label: 'Yes',
          kind: 'value',
          cells: [localCell],
        },
      ],
    };
    const trace = publicDrillTraceFromCell(localBook, localBook.rows[0], column, localCell, '', {
      pageBaseN: pageBase,
    });
    expect(trace?.rows.find(r => r.label === 'Base')?.value).toBe(
      `${pageBase.toLocaleString('en-GB')} respondents`
    );
    expect(trace?.rows.some(r => /None/i.test(r.value))).toBe(false);
    expect(trace?.rows.some(r => r.label === 'Test')).toBe(false);
    expect(trace?.breakdown?.length).toBe(1);
  });
});
