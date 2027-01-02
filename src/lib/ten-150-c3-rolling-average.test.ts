/** TEN-150 C3: rolling_average rule normalises and smooths wave columns. */

import {
  applyTablePresentation,
  normalizeTableRule,
  TABLE_RULE_CATALOG,
} from './table-presentation';

describe('TEN-150 C3 rolling average', () => {
  it('lists a 2-wave rolling average in the Add rule catalog', () => {
    const entry = TABLE_RULE_CATALOG.find(item => item.id === 'rolling-average');
    expect(entry?.rule.type).toBe('rolling_average');
    expect(entry?.rule.k).toBe(2);
  });

  it('normalises aliases to rolling_average with k', () => {
    const rule = normalizeTableRule({ type: 'replace_with_rolling_average', periods: 3 });
    expect(rule?.type).toBe('rolling_average');
    expect(rule?.k).toBe(3);
  });

  it('replaces later wave cells with the lagged mean and clears early periods', () => {
    const book = {
      banner_columns: [
        { id: 'total', label: 'Total' },
        { id: 'w1', label: 'Wave 1' },
        { id: 'w2', label: 'Wave 2' },
        { id: 'w3', label: 'Wave 3' },
      ],
      rows: [
        {
          id: 'top2',
          label: 'Top 2',
          kind: 'category',
          cells: [
            { banner_id: 'total', percent: 50 },
            { banner_id: 'w1', percent: 10, text: '10%' },
            { banner_id: 'w2', percent: 20, text: '20%' },
            { banner_id: 'w3', percent: 30, text: '30%' },
          ],
        },
      ],
      letters: [{ stub_row_id: 'top2', banner_id: 'w3', vs: 'w2', letter: 'b' }],
      significance_pairs: { mode: 'previous_wave' },
    };
    const presented = applyTablePresentation(book, {
      rules: [{ type: 'rolling_average', k: 2, enabled: true, id: 'roll' }],
    });
    const cells = Object.fromEntries(
      (presented.rows[0]?.cells || []).map(cell => [String(cell.banner_id), cell])
    );
    expect(cells.w1?.percent).toBeNull();
    expect(cells.w2?.percent).toBe(15);
    expect(cells.w3?.percent).toBe(25);
    expect(presented.letters).toEqual(book.letters);
  });

  it('leaves a region banner unchanged', () => {
    const book = {
      banner_columns: [
        { id: 'total', label: 'Total' },
        { id: 'north', label: 'North' },
        { id: 'south', label: 'South' },
      ],
      rows: [
        {
          id: 'sat',
          label: 'Satisfied',
          kind: 'category',
          cells: [
            { banner_id: 'total', percent: 40 },
            { banner_id: 'north', percent: 36, text: '36%' },
            { banner_id: 'south', percent: 44, text: '44%' },
          ],
        },
      ],
    };
    const presented = applyTablePresentation(book, {
      rules: [{ type: 'rolling_average', k: 2, enabled: true, id: 'roll' }],
    });
    const cells = Object.fromEntries(
      (presented.rows[0]?.cells || []).map(cell => [String(cell.banner_id), cell])
    );
    expect(cells.north?.percent).toBe(36);
    expect(cells.south?.percent).toBe(44);
  });
});
