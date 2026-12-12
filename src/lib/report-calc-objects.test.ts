import {
  calcBindingPayload,
  calcCellsFromBook,
  decodeCalcCells,
  encodeCalcCells,
  evaluateCalcFn,
  formatCalcResult,
  resolveCalcOnBook,
} from './report-calc-objects';
import { tablePickerLabel as toolsPickerLabel } from './table-tools';
import {
  alphaFromLevelPercent,
  DEFAULT_TIDY_CRITERIA,
  reasonRowLabel,
  tidyCriteriaBody,
  tidyReasonRows,
} from './tidy-tables';

describe('TEN-164 C6 live calc objects', () => {
  it.each([
    ['sum', [10, 20, 30], 60],
    ['average', [10, 20, 30], 20],
    ['count', [10, null, 30], 2],
    ['max', [10, 50, 30], 50],
    ['min', [10, 50, 30], 10],
    ['divide', [100, 4], 25],
    ['any_of', [0, 0, 2], 1],
  ] as const)('%s reduces %j to %s', (fn, values, expected) => {
    expect(evaluateCalcFn(fn, [...values])).toBe(expected);
  });

  it('re-reads cells from a filtered book so Sum updates', () => {
    const cells = [
      { rowKey: 'Yes', colKey: 'North' },
      { rowKey: 'No', colKey: 'North' },
    ];
    const book = (yes: number, no: number) => ({
      banner_columns: [{ id: 'north', label: 'North' }],
      rows: [
        { id: 'yes', label: 'Yes', cells: [{ banner_id: 'north', percent: yes }] },
        { id: 'no', label: 'No', cells: [{ banner_id: 'north', percent: no }] },
      ],
    });
    expect(resolveCalcOnBook(book(10, 20), { fn: 'sum', cells })).toBe('30');
    expect(resolveCalcOnBook(book(15, 25), { fn: 'sum', cells })).toBe('40');
  });

  it('encodes and decodes cell refs for the binding template', () => {
    const encoded = encodeCalcCells([
      { rowKey: 'Yes', colKey: 'Total' },
      { rowKey: 'No', colKey: 'North' },
    ]);
    expect(decodeCalcCells(encoded)).toEqual([
      { rowKey: 'Yes', colKey: 'Total' },
      { rowKey: 'No', colKey: 'North' },
    ]);
    const payload = calcBindingPayload({ fn: 'sum', cells: decodeCalcCells(encoded) });
    expect(payload.kind).toBe('calc');
    expect(payload.stat).toBe('sum');
  });

  it('picks the first non-total cells from a book', () => {
    const cells = calcCellsFromBook(
      {
        banner_columns: [
          { id: 't', label: 'Total' },
          { id: 'n', label: 'North' },
        ],
        rows: [
          { label: 'Yes', kind: 'category' },
          { label: 'No', kind: 'category' },
          { label: 'NET', kind: 'net' },
        ],
      },
      3
    );
    expect(cells).toEqual([
      { rowKey: 'Yes', colKey: 'North' },
      { rowKey: 'No', colKey: 'North' },
    ]);
    expect(formatCalcResult(12.5)).toBe('12.5');
  });
});

describe('TEN-164 C1 tidy criteria helpers', () => {
  it('posts hide_small_base and custom alpha', () => {
    expect(tidyCriteriaBody({ ...DEFAULT_TIDY_CRITERIA, alpha: 0.01, minBase: 30 })).toMatchObject({
      alpha: 0.01,
      min_base: 30,
      hide_small_base: true,
    });
    expect(alphaFromLevelPercent(99.9)).toBe(0.001);
    expect(alphaFromLevelPercent(90)).toBeCloseTo(0.1);
    expect(reasonRowLabel('no_comparison')).toBe('No comparison (no banner)');
  });

  it('includes no_comparison in reason rows', () => {
    const rows = tidyReasonRows({
      reason_counts: { not_significant: 2, small_base: 1, broken: 0, no_comparison: 3 },
    });
    expect(rows.map(row => row.reason)).toEqual([
      'not_significant',
      'small_base',
      'broken',
      'no_comparison',
    ]);
    expect(rows.find(row => row.reason === 'no_comparison')?.count).toBe(3);
  });
});

describe('TEN-164 C6 table picker T numbers', () => {
  it.each([
    [{ id: 'a', label: 'Gender', number: 3 }, 'T3 · Gender'],
    [{ id: 'b', label: 'Age', number: 1 }, 'T1 · Age'],
    [{ id: 'c', label: 'Brand', number: null }, 'Brand'],
  ])('labels %j as %s', (table, expected) => {
    expect(toolsPickerLabel(table)).toBe(expected);
  });
});
