import { canvasGridForTableObject, rowOrderIsChosen } from './table-canvas-grid';
import {
  applyTablePresentation,
  currentRowOrder,
  moveRowInOrder,
  normalizeTableEdits,
  normalizeTableRules,
  normalizeTableStyle,
  tableRowsForEditing,
  tableRuleLabel,
  withColumnSort,
} from './table-presentation';

type Spec = { id: string; label: string; kind?: string; shares: number[] };

function book(columns: string[], rows: Spec[], extra: Record<string, unknown> = {}) {
  return {
    banner_columns: columns.map(id => ({ id, label: id.toUpperCase() })),
    rows: rows.map(row => ({
      id: row.id,
      label: row.label,
      kind: row.kind || 'category',
      cells: columns.map((id, index) => ({
        stub_row_id: row.id,
        banner_id: id,
        percent: row.shares[index] ?? null,
        unweighted_n: 40,
      })),
    })),
    ...extra,
  };
}

function obj(partial: { style?: unknown; rules?: unknown; edits?: unknown }) {
  return {
    tableStyle: normalizeTableStyle(partial.style || {}),
    tableRules: normalizeTableRules(partial.rules || []),
    tableEdits: normalizeTableEdits(partial.edits || {}),
  };
}

const bodyIds = (grid: ReturnType<typeof canvasGridForTableObject>) =>
  grid.rows.filter(row => !row.header).map(row => row.id);

describe('canvasGridForTableObject header letter slots', () => {
  // Failed before the fix: letter_slot stayed off the header, so fit never saw
  // "United Kingdom (A)" and could not keep "UK (A)" apart from glued "UKA".
  it.each([
    {
      name: 'markets with A/B/C slots',
      columns: [
        { id: 'uk', label: 'United Kingdom', letter_slot: 'A' },
        { id: 'us', label: 'United States', letter_slot: 'B' },
        { id: 'de', label: 'Germany', letter_slot: 'C' },
      ],
      expect: ['United Kingdom (A)', 'United States (B)', 'Germany (C)'],
    },
    {
      name: 'already lettered labels are left alone',
      columns: [
        { id: 'uk', label: 'United Kingdom (A)', letter_slot: 'A' },
        { id: 'us', label: 'US (B)', letter_slot: 'B' },
      ],
      expect: ['United Kingdom (A)', 'US (B)'],
    },
    {
      name: 'no slots stays plain',
      columns: [
        { id: 'north', label: 'North' },
        { id: 'south', label: 'South' },
      ],
      expect: ['North', 'South'],
    },
  ])('puts letter_slot on headers apart from the name ($name)', ({ columns, expect: expected }) => {
    const data = {
      banner_columns: columns,
      rows: [
        {
          id: 'r1',
          label: 'Agree',
          cells: columns.map(col => ({ banner_id: col.id, percent: 40 })),
        },
      ],
      significance_display: 'column_letters',
    };
    const grid = canvasGridForTableObject(data, obj({}));
    const headers = grid.rows[0]!.cells.slice(1).map(cell => cell.text);
    expect(headers).toEqual(expected);
  });
});

describe('canvasGridForTableObject cell formats', () => {
  it.each([
    {
      name: 'colour scale fills every value cell, not the label or header',
      columns: ['total', 'a'],
      rows: [
        { id: 'r1', label: 'One', shares: [10, 20] },
        { id: 'r2', label: 'Two', shares: [60, 80] },
        { id: 'r3', label: 'Three', shares: [30, 50] },
      ],
      rules: [{ type: 'colour_scale', statistic: 'percent' }],
      expectFilled: 6,
    },
    {
      name: 'highlight above a value fills only the cells over it',
      columns: ['total', 'a', 'b'],
      rows: [
        { id: 'r1', label: 'One', shares: [90, 10, 20] },
        { id: 'r2', label: 'Two', shares: [5, 95, 15] },
      ],
      rules: [{ type: 'highlight', op: 'above', value: 80, statistic: 'percent', fill: '#DCEFE8' }],
      expectFilled: 2,
    },
    {
      name: 'highlight below a value on a single row table',
      columns: ['total'],
      rows: [{ id: 'only', label: 'Only', shares: [12] }],
      rules: [{ type: 'highlight', op: 'below', value: 20, statistic: 'percent', fill: '#F5E6C8' }],
      expectFilled: 1,
    },
  ])('$name', ({ columns, rows, rules, expectFilled }) => {
    const grid = canvasGridForTableObject(book(columns, rows), obj({ rules }));
    const body = grid.rows.filter(row => !row.header);
    const valueCells = body.flatMap(row => row.cells.slice(1));
    expect(valueCells.filter(cell => cell.fill).length).toBe(expectFilled);
    expect(body.every(row => !row.cells[0]!.fill)).toBe(true);
    expect(grid.rows[0]!.cells.every(cell => !cell.fill)).toBe(true);
  });

  it('banded shades every second body row and the NET rows rule shades nets', () => {
    const data = book(
      ['total'],
      [
        { id: 'a', label: 'A', shares: [10] },
        { id: 'b', label: 'B', shares: [20] },
        { id: 'c', label: 'C', shares: [30] },
        { id: 'n', label: 'NET', kind: 'net', shares: [60] },
      ]
    );
    const banded = canvasGridForTableObject(data, obj({ style: { preset: 'banded' } }));
    expect(banded.rows.filter(r => !r.header).map(r => Boolean(r.cells[1]!.fill))).toEqual([
      false,
      true,
      false,
      true,
    ]);
    const nets = canvasGridForTableObject(
      data,
      obj({ rules: [{ type: 'shade_net_rows', fill: '#E8F1ED' }] })
    );
    expect(nets.rows.filter(r => !r.header).map(r => Boolean(r.cells[1]!.fill))).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it('carries per-cell fill, bold and border and leaves other cells alone', () => {
    const grid = canvasGridForTableObject(
      book(
        ['total', 'a'],
        [
          { id: 'x', label: 'X', shares: [10, 20] },
          { id: 'y', label: 'Y', shares: [30, 40] },
        ]
      ),
      obj({
        style: {
          cell_formats: [
            { row_id: 'y', column_id: 'a', fill: '#ffeecc', bold: true, border_color: '#112233' },
          ],
        },
      })
    );
    const y = grid.rows.find(row => row.id === 'y')!;
    expect(y.cells[2]).toMatchObject({ fill: '#FFEECC', bold: true, borderColor: '#112233' });
    expect(y.cells[1]!.fill).toBeUndefined();
    expect(grid.rows.find(row => row.id === 'x')!.cells[2]!.fill).toBeUndefined();
  });

  it.each([
    {
      name: 'one letter on a banner cell',
      letters: [{ stub_row_id: 'r1', banner_id: 'a', letter: 'B' }],
      expectOn: 'a',
      mark: 'B',
    },
    {
      name: 'several letters on one cell',
      letters: [
        { stub_row_id: 'r1', banner_id: 'b', letter: 'C' },
        { stub_row_id: 'r1', banner_id: 'b', letter: 'D' },
        { stub_row_id: 'r1', banner_id: 'b', letter: 'E' },
      ],
      expectOn: 'b',
      mark: 'CDE',
    },
    {
      name: 'letters off when significance is hidden',
      letters: [{ stub_row_id: 'r1', banner_id: 'a', letter: 'B' }],
      display: 'none',
      expectOn: 'a',
      mark: '',
    },
  ])(
    'puts sig letters on the same line as the value ($name)',
    ({ letters, expectOn, mark, display }) => {
      const grid = canvasGridForTableObject(
        book(['total', 'a', 'b'], [{ id: 'r1', label: 'One', shares: [50, 60, 70] }], {
          significance_display: display || 'column_letters',
          letters,
        }),
        obj({})
      );
      const body = grid.rows.find(row => row.id === 'r1')!;
      const cell = body.cells.find(item => item.columnId === expectOn)!;
      if (mark) {
        expect(cell.text).toMatch(/%/);
        expect(cell.text.replace(/\s/g, '')).toContain(mark);
        // Non-breaking join so the letters cannot wrap onto their own line.
        expect(cell.text.includes('\u00a0')).toBe(true);
      } else {
        expect(cell.text).toBe('60%');
      }
    }
  );

  it.each([
    {
      name: 'several column letters on one cell',
      shares: [69.2, 45.7, 43.2],
      letters: [{ stub_row_id: 'r1', banner_id: 'total', letter: 'BCD' }],
      expectOn: 'total',
      expected: '69%\u00a0BCD',
    },
    {
      name: 'a lowercase letter on a mid column',
      shares: [69.2, 45.7, 43.2],
      letters: [{ stub_row_id: 'r1', banner_id: 'a', letter: 'b' }],
      expectOn: 'a',
      expected: '45%\u00a0b',
    },
    {
      name: 'no letters on a cell still truncates',
      shares: [69.2, 45.7, 43.2],
      letters: [{ stub_row_id: 'r1', banner_id: 'total', letter: 'B' }],
      expectOn: 'b',
      expected: '43%',
    },
    {
      name: 'pre-baked cell text that already carries letters',
      shares: [51.7, 48.9, 50.7],
      letters: [],
      cellText: { a: '48.9% B' },
      expectOn: 'a',
      expected: '48% B',
    },
  ])(
    'hide decimals truncates the value and keeps sig letters ($name)',
    ({ shares, letters, expectOn, expected, cellText }) => {
      // Failed before the fix: lettered cells either kept 69.2% or dropped the letters.
      const data = book(['total', 'a', 'b'], [{ id: 'r1', label: 'One', shares }], {
        significance_display: 'column_letters',
        letters,
      });
      if (cellText) {
        for (const row of data.rows as Array<{ cells: Array<Record<string, unknown>> }>) {
          for (const cell of row.cells) {
            const baked = (cellText as Record<string, string>)[String(cell.banner_id)];
            if (baked) cell.text = baked;
          }
        }
      }
      const grid = canvasGridForTableObject(
        data,
        obj({ rules: [{ type: 'hide_decimals', places: 0 }] })
      );
      const body = grid.rows.find(row => row.id === 'r1')!;
      const cell = body.cells.find(item => item.columnId === expectOn)!;
      expect(cell.text).toBe(expected);
    }
  );

  it.each([
    {
      name: 'long letter cluster with percent missing',
      text: '69.2% BCDEFGHIJKL',
      expected: '69% BCDEFGHIJKL',
    },
    {
      name: 'nbsp-joined lowercase letter with percent missing',
      text: '45.7%\u00a0b',
      expected: '45%\u00a0b',
    },
    {
      name: 'plain baked percent with percent missing',
      text: '43.2%',
      expected: '43%',
    },
  ])(
    'hide decimals reads the figure from baked cell text when percent is null ($name)',
    ({ text, expected }) => {
      // Failed before the fix: cellStat ignored lettered display text, so hide_decimals
      // never wrote a style and the page kept 69.2% BCDEFGHIJKL.
      const data = book(['total', 'a', 'b'], [{ id: 'r1', label: 'One', shares: [0, 0, 0] }], {
        significance_display: 'column_letters',
        letters: [],
      });
      for (const row of data.rows as Array<{ cells: Array<Record<string, unknown>> }>) {
        for (const cell of row.cells) {
          if (String(cell.banner_id) === 'total') {
            cell.percent = null;
            cell.text = text;
          } else {
            cell.percent = null;
            cell.text = '37.1%';
          }
        }
      }
      const grid = canvasGridForTableObject(
        data,
        obj({ rules: [{ type: 'hide_decimals', places: 0 }] })
      );
      const body = grid.rows.find(row => row.id === 'r1')!;
      expect(body.cells.find(item => item.columnId === 'total')!.text).toBe(expected);
      expect(body.cells.find(item => item.columnId === 'a')!.text).toBe('37%');
    }
  );
});

describe('canvasGridForTableObject row edits', () => {
  const data = book(
    ['total', 'a'],
    [
      { id: 'no', label: 'No', kind: 'value', shares: [30, 20] },
      { id: 'yes', label: 'Yes', kind: 'value', shares: [70, 80] },
    ]
  );

  it('puts Yes first on its own but keeps a row order the user chose', () => {
    expect(bodyIds(canvasGridForTableObject(data, obj({})))).toEqual(['yes', 'no']);
    const chosen = obj({ edits: { row_order: ['no', 'yes'] } });
    expect(rowOrderIsChosen(chosen)).toBe(true);
    expect(bodyIds(canvasGridForTableObject(data, chosen))).toEqual(['no', 'yes']);
  });

  it.each([
    { rowIds: ['r1'], ids: ['r2', 'r3'] },
    { rowIds: ['r2', 'r3'], ids: ['r1'] },
    { rowIds: [], ids: ['r1', 'r2', 'r3'] },
  ])('hides rows $rowIds', ({ rowIds, ids }) => {
    const grid = canvasGridForTableObject(
      book(
        ['total'],
        [
          { id: 'r1', label: 'One', shares: [10] },
          { id: 'r2', label: 'Two', shares: [20] },
          { id: 'r3', label: 'Three', shares: [30] },
        ]
      ),
      obj({ edits: { hidden_row_ids: rowIds } })
    );
    expect(bodyIds(grid)).toEqual(ids);
  });

  it('a column sort rule orders rows by that column and names it by its label', () => {
    const rules = withColumnSort([], 'a', 'desc');
    const grid = canvasGridForTableObject(
      book(
        ['total', 'a'],
        [
          { id: 'lo', label: 'Lo', shares: [90, 5] },
          { id: 'hi', label: 'Hi', shares: [10, 80] },
          { id: 'mid', label: 'Mid', shares: [50, 40] },
        ]
      ),
      { ...obj({}), tableRules: rules }
    );
    expect(bodyIds(grid)).toEqual(['hi', 'mid', 'lo']);
    expect(tableRuleLabel(rules[0]!, { a: 'North' })).toBe('Sort rows by North (high to low)');
    expect(tableRuleLabel(rules[0]!)).toBe('Sort rows by a column (high to low)');
  });

  it('a new column sort replaces the old one', () => {
    const first = withColumnSort([], 'a', 'asc');
    const second = withColumnSort(
      [...first, ...normalizeTableRules([{ type: 'shade_alternate_rows' }])],
      'b',
      'desc'
    );
    expect(second.filter(rule => rule.type === 'sort')).toHaveLength(1);
    expect(second.find(rule => rule.type === 'sort')?.by).toBe('b');
    expect(second.some(rule => rule.type === 'shade_alternate_rows')).toBe(true);
  });

  it('counts body rows left off the preview', () => {
    const rows = Array.from({ length: 15 }, (_, index) => ({
      id: `r${index}`,
      label: `Row ${index}`,
      shares: [index],
    }));
    const grid = canvasGridForTableObject(book(['total'], rows), obj({}));
    expect(bodyIds(grid)).toHaveLength(12);
    expect(grid.hiddenBodyRows).toBe(3);
  });

  it('returns nothing for an empty or missing book', () => {
    expect(canvasGridForTableObject(null, obj({})).rows).toEqual([]);
    expect(canvasGridForTableObject({ banner_columns: [], rows: [] }, obj({})).rows).toEqual([]);
  });
});

describe('row ordering helpers', () => {
  it.each([
    { live: ['a', 'b', 'c'], chosen: [], expected: ['a', 'b', 'c'] },
    { live: ['a', 'b', 'c'], chosen: ['c', 'a'], expected: ['c', 'a', 'b'] },
    { live: ['a', 'b'], chosen: ['gone', 'b', 'b'], expected: ['b', 'a'] },
  ])('current order $chosen over $live', ({ live, chosen, expected }) => {
    expect(currentRowOrder(live, chosen)).toEqual(expected);
  });

  it.each([
    { order: ['a', 'b', 'c'], row: 'b', delta: -1 as const, expected: ['b', 'a', 'c'] },
    { order: ['a', 'b', 'c'], row: 'b', delta: 1 as const, expected: ['a', 'c', 'b'] },
    { order: ['a', 'b', 'c'], row: 'a', delta: -1 as const, expected: ['a', 'b', 'c'] },
    { order: ['a', 'b', 'c'], row: 'c', delta: 1 as const, expected: ['a', 'b', 'c'] },
    { order: ['a', 'b', 'c'], row: 'zz', delta: 1 as const, expected: ['a', 'b', 'c'] },
  ])('moves $row by $delta', ({ order, row, delta, expected }) => {
    expect(moveRowInOrder(order, row, delta)).toEqual(expected);
  });

  it('lists the rows a user can act on, without header rows', () => {
    const rows = tableRowsForEditing({
      rows: [
        { id: 'h', label: 'Section', kind: 'header' },
        { id: 'x', label: 'X', kind: 'category' },
        { id: 'x', label: 'Duplicate' },
        { id: 'n', label: 'NET', kind: 'net' },
      ],
    });
    expect(rows).toEqual([
      { id: 'x', label: 'X', kind: 'category' },
      { id: 'n', label: 'NET', kind: 'net' },
    ]);
  });
});

describe('NET merge', () => {
  const mergeNet = (data: Record<string, unknown>, rowIds: string[]) => {
    const presented = applyTablePresentation(data, {
      edits: { merges: [{ label: 'NET', rowIds }] },
    });
    const net = presented.rows.find(row => row.kind === 'net')!;
    return (net.cells as Array<Record<string, unknown>>).map(cell => cell.percent);
  };

  it.each([
    {
      shares: [
        [40, 10],
        [20, 30],
        [40, 60],
      ],
      members: ['r0', 'r1'],
      expected: [60, 40],
    },
    {
      shares: [
        [5, 25],
        [15, 25],
        [25, 25],
        [55, 25],
      ],
      members: ['r0', 'r1', 'r2'],
      expected: [45, 75],
    },
    { shares: [[100], [0]], members: ['r0', 'r1'], expected: [100] },
  ])('sums the shares of answers that exclude each other', ({ shares, members, expected }) => {
    const columns = shares[0]!.map((_, index) => `c${index}`);
    const data = book(
      columns,
      shares.map((row, index) => ({ id: `r${index}`, label: `R${index}`, shares: row }))
    );
    expect(mergeNet(data, members)).toEqual(expected);
  });

  it('leaves the NET empty when people can pick several answers or the shares pass 100', () => {
    const multi = book(
      ['total'],
      [
        { id: 'a', label: 'A', shares: [40] },
        { id: 'b', label: 'B', shares: [30] },
      ],
      { spec: { stubs: [{ multiple_response: true }] } }
    );
    expect(mergeNet(multi, ['a', 'b'])).toEqual([null]);
    const over = book(
      ['total'],
      [
        { id: 'a', label: 'A', shares: [80] },
        { id: 'b', label: 'B', shares: [70] },
      ]
    );
    expect(mergeNet(over, ['a', 'b'])).toEqual([null]);
  });
});
