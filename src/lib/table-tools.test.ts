import {
  calcColumnLetters,
  calcDisplay,
  calcProblems,
  calcRef,
  calcText,
  fillRequests,
  gridToCsv,
  gridToText,
  normalizeSelection,
  pickPrompt,
  pickedPosition,
  selectableLabels,
  ticked,
  togglePicked,
  toolReady,
  toolRequestBody,
} from '@/lib/table-tools';

describe('picking tables', () => {
  it.each([
    [[], 'a', false, ['a']],
    [['a'], 'b', false, ['a', 'b']],
    [['a', 'b', 'c'], 'b', false, ['a', 'c']],
    [['a'], 'b', true, ['b']],
    [['a'], 'a', true, []],
  ])('togglePicked(%j, %s, single=%s)', (picked, id, single, expected) => {
    expect(togglePicked(picked as string[], id as string, single as boolean)).toEqual(expected);
  });

  it('numbers tables in the order picked', () => {
    expect(pickedPosition(['x', 'y'], 'y')).toBe('2');
    expect(pickedPosition(['x'], 'z')).toBe('');
  });

  it.each([
    ['combine', 1, false, 'Pick one more table.'],
    ['merge', 0, false, 'Pick at least 2 tables.'],
    ['select', 0, false, 'Pick a table.'],
    ['stack_by_year', 1, true, ''],
    ['combine', 4, true, ''],
  ] as const)('%s with %i picked', (operation, count, ready, prompt) => {
    expect(toolReady(operation, count)).toBe(ready);
    expect(pickPrompt(operation, count)).toBe(prompt);
  });
});

describe('toolRequestBody', () => {
  it('sends only what each job reads', () => {
    expect(JSON.parse(toolRequestBody('combine', ['a', 'b'], { rowLabels: ['x'] }))).toEqual({
      operation: 'combine',
      spec_ids: ['a', 'b'],
    });
    expect(
      JSON.parse(toolRequestBody('select', ['a'], { rowLabels: ['Yes'], columnLabels: ['North'] }))
    ).toEqual({
      operation: 'select',
      spec_ids: ['a'],
      row_labels: ['Yes'],
      column_labels: ['North'],
    });
    expect(JSON.parse(toolRequestBody('stack_by_year', ['a'], { columnLabel: 'North' }))).toEqual({
      operation: 'stack_by_year',
      spec_ids: ['a'],
      column_label: 'North',
    });
  });
});

describe('grid text', () => {
  const grid = {
    ok: true,
    title: 'Combined, table',
    columns: ['Total', 'North "N"'],
    rows: [
      { label: 'Yes', kind: 'category', values: ['60%', '70%'] },
      { label: 'Note, with comma', kind: 'header', values: ['', ''] },
    ],
  };

  it('copies as tab-separated text', () => {
    expect(gridToText(grid).split('\n')[1]).toBe('Yes\t60%\t70%');
  });

  it('quotes csv cells that need it', () => {
    const lines = gridToCsv(grid).split('\r\n');
    expect(lines[0]).toBe('"Combined, table",Total,"North ""N"""');
    expect(lines[2]).toBe('"Note, with comma",,');
  });

  it('lists selectable labels without headings and ticks only what is off', () => {
    const labels = selectableLabels(grid);
    expect(labels).toEqual({ rows: ['Yes'], columns: ['Total', 'North "N"'] });
    expect(selectableLabels(null)).toEqual({ rows: [], columns: [] });
    expect(ticked(['a', 'b', 'c'], [])).toBeUndefined();
    expect(ticked(['a', 'b', 'c'], ['b'])).toEqual(['a', 'c']);
    expect(ticked(['a'], ['a'])).toEqual([]);
  });
});

describe('calculation grid helpers', () => {
  it.each([
    [0, 'A'],
    [7, 'H'],
    [25, 'Z'],
    [26, 'AA'],
    [27, 'AB'],
  ])('column %i is %s', (index, letters) => {
    expect(calcColumnLetters(index)).toBe(letters);
  });

  it('builds references from row and column positions', () => {
    expect(calcRef(0, 0)).toBe('A1');
    expect(calcRef(11, 4)).toBe('E12');
  });

  it.each([
    [{ row: 1, column: 1 }, { row: 4, column: 1 }, 'down', [{ source: 'B2', target: 'B3:B5' }]],
    [
      { row: 1, column: 1 },
      { row: 2, column: 2 },
      'down',
      [
        { source: 'B2', target: 'B3:B3' },
        { source: 'C2', target: 'C3:C3' },
      ],
    ],
    [
      { row: 2, column: 3 },
      { row: 3, column: 0 },
      'right',
      [
        { source: 'A3', target: 'B3:D3' },
        { source: 'A4', target: 'B4:D4' },
      ],
    ],
    [{ row: 1, column: 1 }, { row: 1, column: 1 }, 'down', []],
    [{ row: 1, column: 1 }, { row: 5, column: 1 }, 'right', []],
  ] as const)('fill %j to %j %s', (a, b, direction, expected) => {
    expect(fillRequests(normalizeSelection(a, b), direction)).toEqual(expected);
  });

  it('shows rounded numbers and plain words for a bad formula', () => {
    expect(calcDisplay({ value: 28.3333 }, '=Average(B2:D2)')).toBe('28.33');
    expect(calcDisplay({ value: 'North' }, 'North')).toBe('North');
    expect(calcDisplay({ value: null, error: 'x' }, '=A1/0')).toBe('Not a number');
    expect(calcDisplay({ value: null }, '')).toBe('');
    expect(calcDisplay(undefined, '12')).toBe('12');
  });

  it('lists only formula problems', () => {
    const problems = calcProblems(
      { A1: { error: 'Divide by zero.' }, B1: { error: 'text' }, C1: { value: 1 } },
      { A1: '=1/0', B1: 'words', C1: '=1' }
    );
    expect(problems).toEqual(['A1: Divide by zero.']);
  });

  it('copies the used part of the grid with computed values', () => {
    const inputs = { A1: 'Total', B1: 4, B2: '=B1*2', A2: 'Double' };
    const results = {
      B2: { value: 8 },
      B1: { value: 4 },
      A1: { value: 'Total' },
      A2: { value: 'Double' },
    };
    expect(calcText(inputs, results)).toBe('Total\t4\nDouble\t8');
    expect(calcText({}, {})).toBe('');
  });
});
