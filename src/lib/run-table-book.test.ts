import { analysisRunLiveBook, bookFromRunTable } from '@/lib/run-table-book';
import { canvasGridForTableObject } from '@/lib/table-canvas-grid';
import {
  DEFAULT_TABLE_STYLE,
  normalizeTableEdits,
  withColumnSort,
  type TableEdits,
  type TableRule,
} from '@/lib/table-presentation';

type Shown = string[][];

function obj(rules: TableRule[] = [], edits: Partial<TableEdits> = {}) {
  return {
    tableStyle: { ...DEFAULT_TABLE_STYLE },
    tableRules: rules,
    tableEdits: normalizeTableEdits(edits),
  };
}

function shown(grid: ReturnType<typeof canvasGridForTableObject>): Shown {
  return grid.rows.map(row => row.cells.map(cell => cell.text));
}

const SHARES: Shown = [
  ['', 'North', 'South'],
  ['Satisfied', '55.0%', '20.5%'],
  ['Neutral', '25.0%', '30.0%'],
  ['Dissatisfied', '20.0%', '49.5%'],
];

const MEANS: Shown = [
  ['Measure', 'Wave 1', 'Wave 2', 'Wave 3'],
  ['Value for money', '6.1', '7.4', '5.0'],
  ['Quality', '8.2', '1,204', '7.7'],
];

const SINGLE: Shown = [
  ['Region', 'Share'],
  ['Alpha', '10%'],
  ['Alpha', '30%'],
  ['Net positive', '40%'],
  ['Base', '300'],
];

describe('bookFromRunTable', () => {
  it.each([
    { name: 'shares', grid: SHARES, rows: 3, cols: 2 },
    { name: 'means', grid: MEANS, rows: 2, cols: 3 },
    { name: 'one column with repeated labels', grid: SINGLE, rows: 4, cols: 1 },
  ])('gives every row and column its own id ($name)', ({ grid, rows, cols }) => {
    const book = bookFromRunTable(grid)!;
    const rowIds = (book.rows as Array<{ id: string }>).map(row => row.id);
    const colIds = (book.banner_columns as Array<{ id: string }>).map(col => col.id);
    expect(rowIds).toHaveLength(rows);
    expect(new Set(rowIds).size).toBe(rows);
    expect(colIds).toHaveLength(cols);
    expect(new Set(colIds).size).toBe(cols);
  });

  it.each([
    { text: '69.2% BCDEFGHIJKL', percent: 69.2 },
    { text: '45.7%\u00a0b', percent: 45.7 },
    { text: '51.75% B', percent: 51.75 },
  ])('parses percent from lettered cell text ($text)', ({ text, percent }) => {
    // Failed before the fix: PERCENT_TEXT required end-of-string after %, so
    // lettered result cells got percent: null and hide-decimals skipped them.
    const book = bookFromRunTable([
      ['', 'Total', 'UK'],
      ['Agree', text, '43.2%'],
    ])!;
    const row = (
      book.rows as Array<{ cells: Array<{ percent: number | null; text: string }> }>
    )[0]!;
    expect(row.cells[0]!.percent).toBe(percent);
    expect(row.cells[0]!.text).toBe(text);
    expect(row.cells[1]!.percent).toBe(43.2);
  });

  it.each([[[]], [[['only header', 'x']]], [[['a'], ['b']]]])(
    'returns nothing for a grid with no body or no value column (%j)',
    grid => {
      expect(bookFromRunTable(grid as string[][])).toBeNull();
    }
  );

  it('marks NET, Total and Base rows so they are protected from sorting', () => {
    const book = bookFromRunTable(SINGLE)!;
    const kinds = (book.rows as Array<{ kind: string }>).map(row => row.kind);
    expect(kinds).toEqual(['value', 'value', 'net', 'base']);
  });
});

describe('analysis result tables on the page', () => {
  it.each([
    { name: 'shares', grid: SHARES },
    { name: 'means with a count over a thousand', grid: MEANS },
    { name: 'repeated labels', grid: SINGLE },
  ])('show the result exactly as given when nothing is edited ($name)', ({ grid }) => {
    const book = bookFromRunTable(grid)!;
    // The corner above the row labels is always blank on the page.
    const expected = grid.map((row, index) => (index === 0 ? ['', ...row.slice(1)] : row));
    expect(shown(canvasGridForTableObject(book, obj()))).toEqual(expected);
  });

  it.each([
    { name: 'a rename', label: 'Happy' },
    { name: 'a rename with symbols', label: 'Very happy & loyal (2026)' },
    { name: 'a short rename', label: 'OK' },
  ])('renames a row by its id ($name)', ({ label }) => {
    const book = bookFromRunTable(SHARES)!;
    const rowId = (book.rows as Array<{ id: string }>)[0]!.id;
    const grid = canvasGridForTableObject(book, obj([], { renames: { [rowId]: label } }));
    expect(grid.rows[1]!.cells[0]!.text).toBe(label);
    expect(grid.rows[1]!.cells[1]!.text).toBe('55.0%');
  });

  it('hides a row and a column the user hid, in any table', () => {
    for (const source of [SHARES, MEANS]) {
      const book = bookFromRunTable(source)!;
      const rowId = (book.rows as Array<{ id: string }>)[1]!.id;
      const colId = (book.banner_columns as Array<{ id: string }>)[0]!.id;
      const grid = canvasGridForTableObject(
        book,
        obj([], { hiddenRowIds: [rowId], hiddenColumnIds: [colId] })
      );
      expect(grid.rows.length).toBe(source.length - 1);
      expect(grid.rows[0]!.cells.length).toBe(source[0]!.length - 1);
    }
  });

  it.each([
    {
      name: 'shares, high to low on South',
      grid: SHARES,
      col: 1,
      dir: 'desc' as const,
      first: 'Dissatisfied',
    },
    {
      name: 'shares, low to high on North',
      grid: SHARES,
      col: 0,
      dir: 'asc' as const,
      first: 'Dissatisfied',
    },
    {
      name: 'plain numbers, high to low',
      grid: MEANS,
      col: 1,
      dir: 'desc' as const,
      first: 'Quality',
    },
    {
      name: 'plain numbers, low to high',
      grid: MEANS,
      col: 0,
      dir: 'asc' as const,
      first: 'Value for money',
    },
  ])('sorts rows by a column ($name)', ({ grid, col, dir, first }) => {
    const book = bookFromRunTable(grid)!;
    const colId = (book.banner_columns as Array<{ id: string }>)[col]!.id;
    const out = canvasGridForTableObject(book, obj(withColumnSort([], colId, dir)));
    expect(out.rows[1]!.cells[0]!.text).toBe(first);
  });

  it('keeps NET and Base rows in place when sorting', () => {
    const book = bookFromRunTable(SINGLE)!;
    const colId = (book.banner_columns as Array<{ id: string }>)[0]!.id;
    const out = canvasGridForTableObject(book, obj(withColumnSort([], colId, 'asc')));
    const labels = out.rows.slice(1).map(row => row.cells[0]!.text);
    expect(labels.slice(-2)).toEqual(['Net positive', 'Base']);
  });

  it('merges answers that exclude each other into a NET that is their sum', () => {
    const book = bookFromRunTable(SHARES)!;
    const ids = (book.rows as Array<{ id: string }>).map(row => row.id);
    const out = canvasGridForTableObject(
      book,
      obj([], {
        merges: [
          { id: 'net-1', label: 'Not unhappy', rowIds: [ids[0]!, ids[1]!], hideMembers: true },
        ],
      })
    );
    const net = out.rows.find(row => row.cells[0]!.text === 'Not unhappy')!;
    expect(net.cells[1]!.text).toBe('80%');
    expect(net.cells[2]!.text).toBe('50.5%');
  });

  it('does not invent a NET when the shares pass 100', () => {
    const book = bookFromRunTable([
      ['', 'All'],
      ['A', '70%'],
      ['B', '60%'],
    ])!;
    const ids = (book.rows as Array<{ id: string }>).map(row => row.id);
    const out = canvasGridForTableObject(
      book,
      obj([], { merges: [{ id: 'n', label: 'Either', rowIds: ids, hideMembers: true }] })
    );
    expect(out.rows[1]!.cells[1]!.text).toBe('—');
  });
});

describe('analysisRunLiveBook', () => {
  it.each([
    { runId: 'run-a', grid: SHARES },
    { runId: 'run-b', grid: MEANS },
    { runId: 'run-c', grid: SINGLE },
  ])('keys the book by run_id for live-text refresh ($runId)', ({ runId, grid }) => {
    const book = analysisRunLiveBook(runId, grid);
    expect(book?.run_id).toBe(runId);
    expect(book?.rows?.length).toBeGreaterThan(0);
  });
});
