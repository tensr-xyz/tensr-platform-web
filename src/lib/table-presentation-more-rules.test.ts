import { canvasGridForTableObject } from './table-canvas-grid';
import {
  applyTablePresentation,
  normalizeTableEdits,
  normalizeTableRule,
  normalizeTableRules,
  normalizeTableStyle,
  styledCellText,
  tableRuleLabel,
  tableRuleSkipReason,
  tableRulesForApi,
  withColouredColumn,
  withColouredRows,
  withColumnComparison,
} from './table-presentation';

type Spec = { id: string; label: string; kind?: string; shares: Array<number | null> };

function book(columns: string[], rows: Spec[]) {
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
        unweighted_n: 100,
      })),
    })),
  };
}

function styleMap(source: ReturnType<typeof book>, rules: unknown[]) {
  const out = applyTablePresentation(source, { rules });
  return new Map(
    out.presentation.cellStyles.map(item => [`${item.rowId}::${item.columnId}`, item])
  );
}

function labels(source: ReturnType<typeof book>, rules: unknown[]) {
  return applyTablePresentation(source, { rules }).rows.map(row => String(row.label));
}

describe('text rules', () => {
  it.each([
    { symbol: 'n/a', expected: 'n/a' },
    { symbol: '', expected: '–' },
    { symbol: '*', expected: '*' },
  ])('puts "$expected" in empty cells only', ({ symbol, expected }) => {
    const source = book(
      ['total', 'a'],
      [
        { id: 'r1', label: 'One', shares: [10, null] },
        { id: 'r2', label: 'Two', shares: [null, null] },
        { id: 'r3', label: 'Three', shares: [30, 40] },
      ]
    );
    const styles = styleMap(source, [{ type: 'text_for_missing', text: symbol }]);
    const marked = [...styles.entries()].filter(([, v]) => v.text === expected).map(([k]) => k);
    expect(marked.sort()).toEqual(['r1::a', 'r2::a', 'r2::total']);
  });

  it.each([
    { value: 5, hit: ['r1::a'] },
    { value: 20, hit: ['r1::a', 'r2::a'] },
    { value: 0.5, hit: [] as string[] },
  ])('replaces values under $value with text and leaves NETs alone', ({ value, hit }) => {
    const source = book(
      ['a'],
      [
        { id: 'r1', label: 'A', shares: [3] },
        { id: 'r2', label: 'B', shares: [15] },
        { id: 'r3', label: 'C', shares: [60] },
        { id: 'n', label: 'NET', kind: 'net', shares: [1] },
      ]
    );
    const styles = styleMap(source, [{ type: 'text_for_small', value, text: 'low' }]);
    expect([...styles.keys()].sort()).toEqual(hit);
    for (const key of hit) expect(styles.get(key)?.text).toBe('low');
  });

  it.each([
    { op: 'above', value: 30, hit: ['r3::a'] },
    { op: 'below', value: 10, hit: ['r1::a'] },
    { op: 'above', value: 99, hit: [] as string[] },
  ])('adds text to values $op $value', ({ op, value, hit }) => {
    const source = book(
      ['a'],
      [
        { id: 'r1', label: 'A', shares: [4] },
        { id: 'r2', label: 'B', shares: [20] },
        { id: 'r3', label: 'C', shares: [45] },
      ]
    );
    const styles = styleMap(source, [{ type: 'text_on_threshold', op, value, text: '▲' }]);
    expect([...styles.keys()].sort()).toEqual(hit);
    expect(styledCellText({ suffix: '▲' }, '45.0%')).toBe('45.0% ▲');
    expect(styledCellText({ suffix: '▲' }, '—')).toBe('—');
    expect(styledCellText({ text: 'n/a' }, '5%')).toBe('n/a');
  });

  it('shows rule text on the page grid', () => {
    const source = book(
      ['a', 'b'],
      [
        { id: 'r1', label: 'Only', shares: [10, 80] },
        { id: 'r2', label: 'Gap', shares: [null, 30] },
      ]
    );
    const grid = canvasGridForTableObject(source, {
      tableStyle: normalizeTableStyle({}),
      tableRules: normalizeTableRules([
        { type: 'text_for_missing', text: 'n/a' },
        { type: 'text_on_threshold', op: 'above', value: 50, text: 'high' },
        { type: 'text_for_small', value: 15, text: '<15%' },
      ]),
      tableEdits: normalizeTableEdits({}),
    });
    const cells = (id: string) => grid.rows.find(row => row.id === id)!.cells.map(c => c.text);
    expect(cells('r1')).toEqual(['Only', '<15%', '80% high']);
    expect(cells('r2')).toEqual(['Gap', 'n/a', '30%']);
  });
});

describe('colour rules', () => {
  it.each([
    { chosen: { rowIds: ['r2'] }, expected: ['r2::a', 'r2::b'] },
    { chosen: { rowIds: ['Second'] }, expected: ['r2::a', 'r2::b'] },
    { chosen: { columnIds: ['B'] }, expected: ['r1::b', 'r2::b', 'r3::b'] },
    {
      chosen: { rowIds: ['r1'], columnIds: ['a'] },
      expected: ['r1::a', 'r1::b', 'r2::a', 'r3::a'],
    },
  ])('colours chosen rows or columns by id or label', ({ chosen, expected }) => {
    const source = book(
      ['a', 'b'],
      [
        { id: 'r1', label: 'First', shares: [1, 2] },
        { id: 'r2', label: 'Second', shares: [3, 4] },
        { id: 'r3', label: 'Third', shares: [5, 6] },
      ]
    );
    const styles = styleMap(source, [{ type: 'colour_chosen', fill: '#ffcc00', ...chosen }]);
    expect([...styles.keys()].sort()).toEqual(expected);
    expect(styles.get(expected[0]!)?.fill).toBe('#FFCC00');
  });

  it.each([
    { net: [30, 30], op: 'above', hit: ['high::a', 'high::b'] },
    { net: [30, 30], op: 'below', hit: ['low::a', 'low::b'] },
    { net: [5, 50], op: 'above', hit: ['high::a', 'low::a'] },
  ])('colours cells $op the NET of their own column', ({ net, op, hit }) => {
    const source = book(
      ['a', 'b'],
      [
        { id: 'low', label: 'Low', shares: [10, 20] },
        { id: 'high', label: 'High', shares: [40, 45] },
        { id: 'n', label: 'NET', kind: 'net', shares: net },
      ]
    );
    const styles = styleMap(source, [{ type: 'highlight_vs_reference', reference: 'net', op }]);
    expect([...styles.keys()].sort()).toEqual([...hit].sort());
  });

  it.each([
    { reference: 'a', op: 'above', hit: ['y::b'] },
    { reference: 'A', op: 'below', hit: ['x::b', 'z::b'] },
    { reference: 'b', op: 'above', hit: ['x::a', 'z::a'] },
  ])('colours cells $op the column $reference', ({ reference, op, hit }) => {
    const source = book(
      ['a', 'b'],
      [
        { id: 'x', label: 'X', shares: [10, 5] },
        { id: 'y', label: 'Y', shares: [10, 30] },
        { id: 'z', label: 'Z', shares: [40, 20] },
      ]
    );
    const styles = styleMap(source, [{ type: 'highlight_vs_reference', reference, op }]);
    expect([...styles.keys()].sort()).toEqual(hit);
  });

  it('says why a comparison or colour rule has nothing to do', () => {
    const noNet = book(['a'], [{ id: 'r', label: 'A', shares: [1] }]);
    const rule = (raw: unknown) => normalizeTableRule(raw)!;
    expect(tableRuleSkipReason(noNet, rule({ type: 'highlight_vs_reference' }))).toBe(
      'This table has no NET row to compare against.'
    );
    expect(
      tableRuleSkipReason(noNet, rule({ type: 'highlight_vs_reference', reference: 'Nowhere' }))
    ).toBe('The column to compare against is not on this table.');
    expect(tableRuleSkipReason(noNet, rule({ type: 'colour_chosen' }))).toBe(
      'Choose the rows or columns to colour.'
    );
    expect(tableRuleSkipReason(noNet, rule({ type: 'colour_chosen', rowIds: ['A'] }))).toBeNull();
  });

  it('adds colour rules from the right-click menu without stacking duplicates', () => {
    let rules = withColouredRows([], ['r1']);
    rules = withColouredRows(rules, ['r2', 'r1']);
    rules = withColouredColumn(rules, 'a');
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({ rowIds: ['r1', 'r2'], columnIds: ['a'] });
    rules = withColumnComparison(rules, 'b', 'above');
    rules = withColumnComparison(rules, 'b', 'above');
    expect(rules.filter(rule => rule.type === 'highlight_vs_reference')).toHaveLength(1);
    expect(withColouredRows(rules, [])).toBe(rules);
  });
});

describe('row rules', () => {
  const answers = (extra: Spec[] = []) =>
    book(
      ['a'],
      [
        ...'ABCDE'.split('').map((letter, i) => ({ id: `r${i}`, label: letter, shares: [i] })),
        ...extra,
      ]
    );
  it.each([
    { start: 1, end: 2, expected: ['A', 'B', 'NET'] },
    { start: 2, end: null, expected: ['B', 'C', 'D', 'E', 'NET'] },
    { start: 3, end: 4, expected: ['C', 'D', 'NET'] },
    { start: 4, end: 2, expected: ['B', 'C', 'D', 'NET'] },
  ])('shows rows $start to $end and keeps NETs', ({ start, end, expected }) => {
    const source = answers([{ id: 'n', label: 'NET', kind: 'net', shares: [9] }]);
    expect(labels(source, [{ type: 'show_row_range', start, end }])).toEqual(expected);
  });

  it.each([['Base'], ['Base', 'Std dev'], ['Sample']])(
    'moves bottom statistics %j to the top',
    (...names) => {
      const stats: Spec[] = names.map((label, i) => ({
        id: `s${i}`,
        label,
        kind: 'base',
        shares: [100],
      }));
      const source = book(
        ['a'],
        [{ id: 'r1', label: 'A', shares: [1] }, { id: 'r2', label: 'B', shares: [2] }, ...stats]
      );
      expect(labels(source, [{ type: 'stats_to_top' }])).toEqual([...names, 'A', 'B']);
    }
  );

  it('leaves a table with no statistic rows alone', () => {
    const source = answers([{ id: 'n', label: 'NET', kind: 'net', shares: [9] }]);
    expect(labels(source, [{ type: 'stats_to_top' }])).toEqual(['A', 'B', 'C', 'D', 'E', 'NET']);
  });
});

describe('rule plumbing', () => {
  it('normalises aliases and defaults', () => {
    expect(normalizeTableRule({ type: 'missing_symbol' })).toMatchObject({
      type: 'text_for_missing',
      text: '–',
    });
    expect(normalizeTableRule({ type: 'colour_vs_column', column_id: 'b' })).toMatchObject({
      type: 'highlight_vs_reference',
      reference: 'b',
    });
    expect(normalizeTableRule({ type: 'row_range', from: 5, to: 2 })).toMatchObject({
      start: 2,
      end: 5,
    });
    expect(normalizeTableRule({ type: 'show_row_range', start: 3 })).toMatchObject({
      start: 3,
      end: null,
    });
    expect(normalizeTableRule({ type: 'decimals_without_rounding', decimals: 99 })).toMatchObject({
      type: 'hide_decimals',
      places: 6,
    });
    expect(normalizeTableRule({ type: 'shade_spans', fill: '#abc' })).toMatchObject({
      type: 'shade_alternate_spans',
    });
  });

  it('round-trips through the API shape and names every rule in plain words', () => {
    const rules = normalizeTableRules([
      { type: 'text_for_small', value: 2, text: '<2%' },
      { type: 'colour_chosen', rowIds: ['r1', 'r2'] },
      { type: 'highlight_vs_reference', reference: 'b', op: 'below' },
      { type: 'show_row_range', start: 2, end: 6 },
      { type: 'stats_to_top' },
      { type: 'hide_decimals', places: 0 },
      { type: 'shade_alternate_spans' },
    ]);
    const again = normalizeTableRules(tableRulesForApi(rules));
    expect(again.map(rule => ({ ...rule, id: '' }))).toEqual(
      rules.map(rule => ({ ...rule, id: '' }))
    );
    const words = rules.map(rule => tableRuleLabel(rule, { b: 'Under 35' }));
    expect(words).toEqual([
      'Show <2% for values under 2',
      'Colour 2 chosen rows',
      'Colour cells below Under 35',
      'Show rows 2 to 6',
      'Move bottom statistics to the top',
      'Hide decimals without rounding',
      'Shade alternate column groups',
    ]);
  });
});

describe('hide decimals without rounding', () => {
  it.each([
    { value: 12.9, places: 0, expected: '12%' },
    { value: 56.25, places: 1, expected: '56.2%' },
    { value: 0.9, places: 0, expected: '0%' },
    { value: -3.9, places: 0, expected: '-3%' },
  ])('truncates $value to $places places as $expected', ({ value, places, expected }) => {
    const source = book(['a', 'b'], [{ id: 'r1', label: 'A', shares: [value, value] }]);
    const styles = styleMap(source, [{ type: 'hide_decimals', places }]);
    expect([...styles.values()].map(item => item.text)).toEqual([expected, expected]);
  });

  it.each([
    { shown: '69.2% BCD', text: '69%', expected: '69% BCD' },
    { shown: '45.7%\u00a0b', text: '45%', expected: '45%\u00a0b' },
    { shown: '51.7% B', text: '51%', expected: '51% B' },
    { shown: '12.9%', text: '12%', expected: '12%' },
    { shown: '5% A', text: 'n/a', expected: 'n/a' },
    { shown: '0.4% Z', text: '<1%', expected: '<1%' },
  ])('keeps letters on numeric replacements ($shown → $expected)', ({ shown, text, expected }) => {
    // Failed before the fix: styledCellText({ text: '69%' }, '69.2% BCD') returned '69%'.
    expect(styledCellText({ text }, shown)).toBe(expected);
  });
});

describe('shade alternate column groups', () => {
  it.each([
    {
      columns: [
        { id: 'total', label: 'Total', span: 'total' },
        { id: 'a', label: 'A', span: 'Brand' },
        { id: 'b', label: 'B', span: 'Brand' },
        { id: 'c', label: 'C', span: 'Other' },
      ],
      expected: ['r1::c'],
    },
    {
      columns: [
        { id: 'uk', label: 'UK', span: 'Market' },
        { id: 'us', label: 'US', span: 'Market' },
        { id: 'm', label: 'Men', span: 'Gender' },
        { id: 'w', label: 'Women', span: 'Gender' },
      ],
      expected: ['r1::m', 'r1::w'],
    },
    {
      // No span field: each column is its own group; Total is skipped from the count.
      columns: [
        { id: 'total', label: 'Total' },
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
        { id: 'c', label: 'C' },
      ],
      expected: ['r1::b'],
    },
  ])('shades the odd column groups %#', ({ columns, expected }) => {
    const source = {
      banner_columns: columns,
      rows: [
        {
          id: 'r1',
          label: 'Row',
          kind: 'category',
          cells: columns.map(col => ({
            stub_row_id: 'r1',
            banner_id: col.id,
            percent: 10,
            unweighted_n: 50,
          })),
        },
      ],
    };
    const styles = styleMap(source, [{ type: 'shade_alternate_spans', fill: '#f6f6f3' }]);
    const shaded = [...styles.entries()]
      .filter(([, v]) => v.fill === '#F6F6F3')
      .map(([k]) => k)
      .sort();
    expect(shaded).toEqual(expected.sort());
  });

  it('says why a single column group cannot be shaded', () => {
    const source = {
      banner_columns: [
        { id: 'a', label: 'A', span: 'Only' },
        { id: 'b', label: 'B', span: 'Only' },
      ],
      rows: [
        {
          id: 'r1',
          label: 'Row',
          kind: 'category',
          cells: [
            { stub_row_id: 'r1', banner_id: 'a', percent: 1 },
            { stub_row_id: 'r1', banner_id: 'b', percent: 2 },
          ],
        },
      ],
    };
    const rule = normalizeTableRule({ type: 'shade_alternate_spans' })!;
    expect(tableRuleSkipReason(source, rule)).toBe(
      'This table has only one column group to shade.'
    );
    expect(styleMap(source, [rule]).size).toBe(0);
  });
});
