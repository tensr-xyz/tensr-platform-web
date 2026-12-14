import {
  applyTablePresentation,
  canMergeRowKind,
  moveRowTo,
  rowDropPlacement,
  comparableBannerIds,
  normalizeTableEdits,
  normalizeTableRules,
  normalizeTableStyle,
  TABLE_RULE_CATALOG,
  tableRuleLabel,
  tableRuleSkipReason,
  tableStylePresetLabel,
} from './table-presentation';

function syntheticBook() {
  return {
    banner_columns: [
      { id: 'total', label: 'Total' },
      { id: 'north', label: 'North' },
      { id: 'south', label: 'South' },
      { id: 'empty_col', label: 'Empty' },
    ],
    letters: [{ stub_row_id: 'alpha', banner_id: 'north', letter: 'A' }],
    rows: [
      {
        id: 'alpha',
        label: 'Alpha',
        kind: 'category',
        cells: [
          { stub_row_id: 'alpha', banner_id: 'total', percent: 40, unweighted_n: 80 },
          { stub_row_id: 'alpha', banner_id: 'north', percent: 55, unweighted_n: 40 },
          { stub_row_id: 'alpha', banner_id: 'south', percent: 25, unweighted_n: 40 },
          {
            stub_row_id: 'alpha',
            banner_id: 'empty_col',
            percent: 0,
            unweighted_n: 0,
            column_unweighted_n: 0,
          },
        ],
      },
      {
        id: 'beta',
        label: 'Beta',
        kind: 'category',
        cells: [
          { stub_row_id: 'beta', banner_id: 'total', percent: 30, unweighted_n: 20 },
          { stub_row_id: 'beta', banner_id: 'north', percent: 20, unweighted_n: 10 },
          { stub_row_id: 'beta', banner_id: 'south', percent: 40, unweighted_n: 10 },
          {
            stub_row_id: 'beta',
            banner_id: 'empty_col',
            percent: 0,
            unweighted_n: 0,
            column_unweighted_n: 0,
          },
        ],
      },
      {
        id: 'gamma',
        label: 'Gamma',
        kind: 'category',
        cells: [
          { stub_row_id: 'gamma', banner_id: 'total', percent: 20, unweighted_n: 8 },
          { stub_row_id: 'gamma', banner_id: 'north', percent: 10, unweighted_n: 4 },
          { stub_row_id: 'gamma', banner_id: 'south', percent: 30, unweighted_n: 4 },
          {
            stub_row_id: 'gamma',
            banner_id: 'empty_col',
            percent: 0,
            unweighted_n: 0,
            column_unweighted_n: 0,
          },
        ],
      },
      {
        id: 'empty_row',
        label: 'Empty',
        kind: 'category',
        cells: [
          { stub_row_id: 'empty_row', banner_id: 'total', percent: 0, unweighted_n: 0 },
          { stub_row_id: 'empty_row', banner_id: 'north', percent: 0, unweighted_n: 0 },
          { stub_row_id: 'empty_row', banner_id: 'south', percent: 0, unweighted_n: 0 },
          {
            stub_row_id: 'empty_row',
            banner_id: 'empty_col',
            percent: 0,
            unweighted_n: 0,
            column_unweighted_n: 0,
          },
        ],
      },
      {
        id: 'net-agree',
        label: 'NET Agree',
        kind: 'net',
        cells: [
          { stub_row_id: 'net-agree', banner_id: 'total', percent: 70, unweighted_n: 100 },
          { stub_row_id: 'net-agree', banner_id: 'north', percent: 75, unweighted_n: 50 },
          { stub_row_id: 'net-agree', banner_id: 'south', percent: 65, unweighted_n: 50 },
          {
            stub_row_id: 'net-agree',
            banner_id: 'empty_col',
            percent: 0,
            unweighted_n: 0,
            column_unweighted_n: 0,
          },
        ],
      },
    ],
  };
}

describe('table presentation engine', () => {
  it('normalises style, rules and edits', () => {
    const style = normalizeTableStyle({
      preset: 'client',
      freezeHeader: true,
      rowHeights: { alpha: 24 },
      cellFormats: [{ rowId: 'alpha', columnId: 'north', fill: '#abc', bold: true }],
    });
    expect(style.preset).toBe('client');
    expect(style.fontFamily).toBe('Georgia');
    expect(style.freezeHeader).toBe(true);
    expect(style.cellFormats[0]?.fill).toBe('#AABBCC');
    expect(normalizeTableStyle({ preset: 'house' }).preset).toBe('default');
    expect(normalizeTableStyle({ preset: 'minimal' }).preset).toBe('compact');
    expect(tableStylePresetLabel('default')).toBe('House');
    expect(tableStylePresetLabel('banded')).toBe('Banded');
    expect(
      tableRuleLabel({
        id: 'r1',
        type: 'highlight',
        enabled: true,
        op: 'below',
        value: 50,
        statistic: 'unweighted_n',
        fill: '#F5E6C8',
        color: '#A15C12',
      })
    ).toBe('Amber when base under 50');

    const rules = normalizeTableRules([
      { type: 'hide_small_bases', threshold: 25, mode: 'blank_cell' },
      { type: 'color_scale', lowColor: '#fff', highColor: '#1e6b58' },
      { type: 'unknown_rule' },
    ]);
    expect(rules.map(rule => rule.type)).toEqual(['hide_small_base', 'colour_scale']);

    const edits = normalizeTableEdits({
      rowRenames: { alpha: 'Brand A' },
      hiddenRowIds: ['gamma'],
      merges: [{ label: 'NET Top', rowIds: ['alpha', 'beta'] }],
    });
    expect(edits.renames.alpha).toBe('Brand A');
    expect(edits.merges[0]?.label).toBe('NET Top');
  });

  it('re-applies rules and edits on a fresh book', () => {
    const book = syntheticBook();
    const presented = applyTablePresentation(book, {
      style: { preset: 'brand_health', freeze_header: true },
      rules: [
        { type: 'hide_empty', axis: 'both' },
        { type: 'hide_small_base', threshold: 9, mode: 'hide_row' },
        { type: 'show_top_k', k: 2, by: 'north' },
        { type: 'highlight', op: 'above', value: 50, statistic: 'percent', fill: '#DCEFE8' },
        { type: 'shade_net_rows', fill: '#E8F1ED' },
      ],
      edits: { renames: { alpha: 'Brand A' } },
    });

    const labels = presented.rows.map(row => String(row.label || ''));
    expect(labels).not.toContain('Empty');
    expect(labels).not.toContain('Gamma');
    expect(labels).toContain('Brand A');
    expect(
      presented.banner_columns?.every(col => (col as { id?: string }).id !== 'empty_col')
    ).toBe(true);
    const categories = presented.rows
      .filter(row => row.kind !== 'net')
      .map(row => String(row.label || ''));
    expect(categories).toEqual(['Brand A', 'Beta']);
    expect(presented.presentation.style.preset).toBe('brand_health');
    expect(
      presented.presentation.cellStyles.some(
        item => item.rowId === 'alpha' && item.columnId === 'north' && item.fill === '#DCEFE8'
      )
    ).toBe(true);
    expect(book.rows[0]?.label).toBe('Alpha');
  });

  it('applies banded preset shading without an explicit alternate-row rule', () => {
    const presented = applyTablePresentation(syntheticBook(), {
      style: { preset: 'banded' },
      rules: [],
    });
    expect(presented.presentation.style.preset).toBe('banded');
    expect(
      presented.presentation.cellStyles.some(
        item => item.rowId === 'beta' && item.fill === '#F6F6F3'
      )
    ).toBe(true);
  });

  it('merges rows into a presentation NET and blanks small bases', () => {
    const presented = applyTablePresentation(syntheticBook(), {
      rules: [{ type: 'hide_small_base', threshold: 15, mode: 'blank_cell' }],
      edits: {
        merges: [{ label: 'NET Top two', rowIds: ['alpha', 'beta'], hideMembers: true }],
        hiddenRowIds: ['empty_row'],
      },
    });
    const ids = presented.rows.map(row => String(row.id || ''));
    expect(ids).not.toContain('alpha');
    expect(ids).not.toContain('beta');
    expect(presented.rows.some(row => row.label === 'NET Top two' && row.kind === 'net')).toBe(
      true
    );
    const gamma = presented.rows.find(row => row.id === 'gamma') as {
      cells: Array<{ blanked_small_base?: boolean; percent?: number | null }>;
    };
    expect(gamma.cells.some(cell => cell.blanked_small_base && cell.percent == null)).toBe(true);
  });

  it('adds rank and difference columns from rules', () => {
    const presented = applyTablePresentation(syntheticBook(), {
      rules: [
        {
          type: 'add_rank_column',
          id: 'rank-1',
          by: 'north',
          direction: 'desc',
          label: 'Rank',
        },
        {
          type: 'add_difference_column',
          id: 'diff-1',
          leftColumnId: 'North',
          rightColumnId: 'South',
        },
      ],
    });
    const banners = Object.fromEntries(
      (presented.banner_columns || []).map(col => {
        const record = col as { id?: string; label?: string; kind?: string };
        return [String(record.id || ''), record];
      })
    );
    expect(banners['rank-rank-1']?.label).toBe('Rank');
    expect(banners['rank-rank-1']?.kind).toBe('rank');
    expect(banners['diff-diff-1']?.label).toBe('North − South');

    const cellValue = (rowId: string, columnId: string) => {
      const row = presented.rows.find(item => item.id === rowId) as {
        cells: Array<{ banner_id?: string; percent?: number | null }>;
      };
      return row.cells.find(cell => cell.banner_id === columnId)?.percent ?? null;
    };

    expect(cellValue('alpha', 'rank-rank-1')).toBe(1);
    expect(cellValue('beta', 'rank-rank-1')).toBe(2);
    expect(cellValue('net-agree', 'rank-rank-1')).toBeNull();
    expect(cellValue('alpha', 'diff-diff-1')).toBe(30);
    expect(cellValue('beta', 'diff-diff-1')).toBe(-20);
    expect(tableRuleLabel({ id: 'r', type: 'add_rank_column', enabled: true, label: 'Rank' })).toBe(
      'Add rank column (Rank)'
    );
  });

  it('labels hide+sort rules the way chat adds them (TEN-147 C5)', () => {
    const hide = normalizeTableRules([
      { type: 'hide_small_bases', min_base: 30, mode: 'hide_row' },
    ])[0]!;
    const sortById = normalizeTableRules([{ type: 'sort', by: 'total', direction: 'desc' }])[0]!;
    const sortByLabel = normalizeTableRules([{ type: 'sort', by: 'Total', direction: 'desc' }])[0]!;
    expect(tableRuleLabel(hide)).toBe('Hide rows with base under 30');
    expect(tableRuleLabel(sortById, { total: 'Total' })).toBe('Sort rows by Total (high to low)');
    expect(tableRuleLabel(sortByLabel, { total: 'Total' })).toBe(
      'Sort rows by Total (high to low)'
    );
    expect(tableRuleLabel(sortByLabel)).toBe('Sort rows by Total (high to low)');
  });

  it.each([
    {
      name: 'Total-only topline',
      book: {
        banner_columns: [{ id: 'total', label: 'Total' }],
        rows: [
          {
            id: 'yes',
            label: 'Yes',
            kind: 'category',
            cells: [{ stub_row_id: 'yes', banner_id: 'total', percent: 71.2, unweighted_n: 140 }],
          },
          {
            id: 'no',
            label: 'No',
            kind: 'category',
            cells: [{ stub_row_id: 'no', banner_id: 'total', percent: 28.8, unweighted_n: 140 }],
          },
          {
            id: 'base',
            label: 'Base',
            kind: 'base',
            cells: [{ stub_row_id: 'base', banner_id: 'total', percent: null, unweighted_n: 280 }],
          },
        ],
      },
      expectDiffSkip: 'Need two banner columns besides Total to compare.',
      expectRankSkip: null as string | null,
      expectRank: { yes: 1, no: 2, base: null as number | null },
    },
    {
      name: 'weighted two-banner',
      book: {
        banner_columns: [
          { id: 'total', label: 'Total' },
          { id: 'east', label: 'East' },
          { id: 'west', label: 'West' },
        ],
        rows: [
          {
            id: 'item_a',
            label: 'Item A',
            kind: 'category',
            cells: [
              {
                stub_row_id: 'item_a',
                banner_id: 'total',
                percent: 50,
                unweighted_n: 100,
                weighted_n: 120,
              },
              {
                stub_row_id: 'item_a',
                banner_id: 'east',
                percent: 60,
                unweighted_n: 55,
                weighted_n: 70,
              },
              {
                stub_row_id: 'item_a',
                banner_id: 'west',
                percent: 40,
                unweighted_n: 45,
                weighted_n: 50,
              },
            ],
          },
          {
            id: 'item_b',
            label: 'Item B',
            kind: 'category',
            cells: [
              {
                stub_row_id: 'item_b',
                banner_id: 'total',
                percent: 35,
                unweighted_n: 80,
                weighted_n: 90,
              },
              {
                stub_row_id: 'item_b',
                banner_id: 'east',
                percent: 25,
                unweighted_n: 30,
                weighted_n: 35,
              },
              {
                stub_row_id: 'item_b',
                banner_id: 'west',
                percent: 45,
                unweighted_n: 50,
                weighted_n: 55,
              },
            ],
          },
        ],
      },
      expectDiffSkip: null as string | null,
      expectRankSkip: null as string | null,
      expectRank: { item_a: 1, item_b: 2, base: undefined },
    },
    {
      name: 'empty stub book',
      book: {
        banner_columns: [
          { id: 'total', label: 'Total' },
          { id: 'a', label: 'Segment A' },
          { id: 'b', label: 'Segment B' },
        ],
        rows: [],
      },
      expectDiffSkip: null as string | null,
      expectRankSkip: 'No rows to rank on this table.',
      expectRank: {},
    },
  ])(
    'skip reasons and rank apply for $name',
    ({ book, expectDiffSkip, expectRankSkip, expectRank }) => {
      const diffRule = {
        id: 'd1',
        type: 'add_difference_column' as const,
        enabled: true,
      };
      const rankRule = {
        id: 'r1',
        type: 'add_rank_column' as const,
        enabled: true,
        by: 'average',
        label: 'Rank',
        protectNets: true,
      };
      expect(tableRuleSkipReason(book, diffRule)).toBe(expectDiffSkip);
      expect(tableRuleSkipReason(book, rankRule)).toBe(expectRankSkip);

      if (Object.keys(expectRank).length === 0) return;

      const presented = applyTablePresentation(book, { rules: [rankRule, diffRule] });
      const rankCol = (presented.banner_columns || []).find(
        col => (col as { kind?: string }).kind === 'rank'
      ) as { id?: string; label?: string } | undefined;
      expect(rankCol?.label).toBe('Rank');
      const rankId = String(rankCol?.id || '');
      const cellValue = (rowId: string) => {
        const row = presented.rows.find(item => item.id === rowId) as
          | { cells: Array<{ banner_id?: string; percent?: number | null }> }
          | undefined;
        return row?.cells.find(cell => cell.banner_id === rankId)?.percent ?? null;
      };
      for (const [rowId, expected] of Object.entries(expectRank)) {
        if (expected === undefined) continue;
        expect(cellValue(rowId)).toBe(expected);
      }
      if (expectDiffSkip) {
        expect(
          (presented.banner_columns || []).some(
            col => (col as { kind?: string }).kind === 'difference'
          )
        ).toBe(false);
      } else if (comparableBannerIds(book).length >= 2) {
        expect(
          (presented.banner_columns || []).some(
            col => (col as { kind?: string }).kind === 'difference'
          )
        ).toBe(true);
      }
    }
  );
});

describe('Q019 computation rules', () => {
  it.each([
    {
      name: 'two spans average',
      kind: 'add_span_average' as const,
      spans: {
        Age: [
          ['a18', '18-34', 10],
          ['a35', '35-54', 20],
        ],
        Region: [
          ['north', 'North', 30],
          ['south', 'South', 40],
        ],
      },
      expectLabels: ['Age · Average', 'Region · Average'],
      expectYes: { 'Age · Average': 15, 'Region · Average': 35 },
    },
    {
      name: 'wave total',
      kind: 'add_span_total' as const,
      spans: {
        Wave: [
          ['w1', 'Wave 1', 10],
          ['w2', 'Wave 2', 20],
          ['w3', 'Wave 3', 30],
        ],
      },
      expectLabels: ['Wave · Total'],
      expectYes: { 'Wave · Total': 60 },
    },
    {
      name: 'brand average',
      kind: 'add_span_average' as const,
      spans: {
        Brand: [
          ['b1', 'Brand A', 10],
          ['b2', 'Brand B', 20],
        ],
      },
      expectLabels: ['Brand · Average'],
      expectYes: { 'Brand · Average': 15 },
    },
  ])('adds span summary for $name', ({ kind, spans, expectLabels, expectYes }) => {
    const banners: Array<Record<string, unknown>> = [
      { id: 'total', label: 'Total', span: 'total' },
    ];
    const yesValues: Record<string, number> = { total: 50 };
    for (const [span, cols] of Object.entries(spans)) {
      for (const [id, label, pct] of cols) {
        banners.push({ id, label, span });
        yesValues[id as string] = pct as number;
      }
    }
    const book = {
      banner_columns: banners,
      rows: [
        {
          id: 'yes',
          label: 'Yes',
          kind: 'category',
          cells: Object.entries(yesValues).map(([banner_id, percent]) => ({
            stub_row_id: 'yes',
            banner_id,
            percent,
          })),
        },
        {
          id: 'no',
          label: 'No',
          kind: 'category',
          cells: Object.entries(yesValues).map(([banner_id, percent]) => ({
            stub_row_id: 'no',
            banner_id,
            percent: 100 - percent,
          })),
        },
      ],
    };
    const presented = applyTablePresentation(book, {
      rules: [{ id: 's1', type: kind, enabled: true }],
    });
    const derived = (presented.banner_columns || [])
      .filter(col => (col as { derived?: boolean }).derived)
      .map(col => String((col as { label?: string }).label || ''));
    expect(derived.sort()).toEqual([...expectLabels].sort());
    const yes = presented.rows.find(row => row.id === 'yes') as {
      cells: Array<{ banner_id?: string; percent?: number | null }>;
    };
    const byLabel = new Map(
      (presented.banner_columns || []).map(col => {
        const record = col as { id?: string; label?: string };
        return [String(record.label || ''), String(record.id || '')] as const;
      })
    );
    for (const [label, want] of Object.entries(expectYes)) {
      const bannerId = byLabel.get(label)!;
      expect(yes.cells.find(cell => cell.banner_id === bannerId)?.percent).toBeCloseTo(want);
    }
    expect(tableRuleSkipReason(book, { id: 's1', type: kind, enabled: true })).toBeNull();
  });

  it('skips span summary without a comparable span', () => {
    const book = {
      banner_columns: [
        { id: 'total', label: 'Total', span: 'total' },
        { id: 'solo', label: 'Only one', span: 'Age' },
      ],
      rows: [
        {
          id: 'r',
          label: 'Row',
          kind: 'category',
          cells: [
            { stub_row_id: 'r', banner_id: 'total', percent: 40 },
            { stub_row_id: 'r', banner_id: 'solo', percent: 40 },
          ],
        },
      ],
    };
    expect(tableRuleSkipReason(book, { id: 'x', type: 'add_span_average', enabled: true })).toBe(
      'Need a span with at least two banner columns.'
    );
  });

  it.each([
    {
      name: 'kish when weighted',
      bases: {
        total: { unweighted_n: 200, bases: { column: { kish_effective_base: 150.4 } } },
        urban: { unweighted_n: 90, bases: { column: { kish_effective_base: 70.2 } } },
        rural: { unweighted_n: 110 },
      },
      expect: { total: 150.4, urban: 70.2, rural: 110 },
    },
    {
      name: 'unweighted fallback',
      bases: {
        total: { unweighted_n: 80 },
        east: { unweighted_n: 35 },
        west: { unweighted_n: 45 },
      },
      expect: { total: 80, east: 35, west: 45 },
    },
    {
      name: 'alternate kish keys',
      bases: {
        total: { unweighted_n: 500, bases: { column: { effective_base: 410 } } },
        a: { unweighted_n: 250, bases: { column: { kish_ess: 200.5 } } },
        b: { unweighted_n: 250, bases: { column: { column_effective_base: 190 } } },
      },
      expect: { total: 410, a: 200.5, b: 190 },
    },
  ])('adds effective base for $name', ({ bases, expect: want }) => {
    const ids = Object.keys(want);
    const banners = ids.map(id => ({
      id,
      label: id,
      span: id === 'total' ? 'total' : 'Seg',
    }));
    const book = {
      banner_columns: banners,
      rows: [
        {
          id: 'r1',
          label: 'Aware',
          kind: 'category',
          cells: ids.map(id => ({
            stub_row_id: 'r1',
            banner_id: id,
            percent: 40,
            ...(bases as Record<string, Record<string, unknown>>)[id],
          })),
        },
      ],
    };
    const presented = applyTablePresentation(book, {
      rules: [{ id: 'eb', type: 'add_effective_base_row', enabled: true, label: 'Effective base' }],
    });
    const row = presented.rows.find(
      item =>
        (item as { kind?: string; derived?: boolean }).kind === 'base' &&
        (item as { derived?: boolean }).derived
    ) as { label?: string; cells: Array<{ banner_id?: string; percent?: number | null }> };
    expect(row.label).toBe('Effective base');
    for (const [id, value] of Object.entries(want)) {
      expect(row.cells.find(cell => cell.banner_id === id)?.percent).toBeCloseTo(value);
    }
  });

  it.each([
    { rowA: undefined, rowB: undefined, label: 'Yes − No', total: 20 },
    { rowA: 'Yes', rowB: 'No', label: 'Yes − No', total: 20 },
    { rowA: 'aware', rowB: 'unaware', label: 'Aware − Unaware', total: -10 },
  ])('adds row difference ($label)', ({ rowA, rowB, label, total }) => {
    const book = label.startsWith('Aware')
      ? {
          banner_columns: [
            { id: 'total', label: 'Total' },
            { id: 'n', label: 'North' },
            { id: 's', label: 'South' },
          ],
          rows: [
            {
              id: 'aware',
              label: 'Aware',
              kind: 'category',
              cells: [
                { stub_row_id: 'aware', banner_id: 'total', percent: 40 },
                { stub_row_id: 'aware', banner_id: 'n', percent: 55 },
                { stub_row_id: 'aware', banner_id: 's', percent: 25 },
              ],
            },
            {
              id: 'unaware',
              label: 'Unaware',
              kind: 'category',
              cells: [
                { stub_row_id: 'unaware', banner_id: 'total', percent: 50 },
                { stub_row_id: 'unaware', banner_id: 'n', percent: 45 },
                { stub_row_id: 'unaware', banner_id: 's', percent: 75 },
              ],
            },
          ],
        }
      : {
          banner_columns: [
            { id: 'total', label: 'Total' },
            { id: 'g', label: 'Group' },
          ],
          rows: [
            {
              id: 'yes',
              label: 'Yes',
              kind: 'category',
              cells: [
                { stub_row_id: 'yes', banner_id: 'total', percent: 60 },
                { stub_row_id: 'yes', banner_id: 'g', percent: 70 },
              ],
            },
            {
              id: 'no',
              label: 'No',
              kind: 'category',
              cells: [
                { stub_row_id: 'no', banner_id: 'total', percent: 40 },
                { stub_row_id: 'no', banner_id: 'g', percent: 30 },
              ],
            },
          ],
        };
    const presented = applyTablePresentation(book, {
      rules: [
        {
          id: 'rd',
          type: 'add_row_difference',
          enabled: true,
          rowA,
          rowB,
        },
      ],
    });
    const diff = presented.rows.find(
      row =>
        (row as { kind?: string; derived?: boolean }).kind === 'difference' &&
        (row as { derived?: boolean }).derived
    ) as { label?: string; cells: Array<{ banner_id?: string; percent?: number | null }> };
    expect(diff.label).toBe(label);
    expect(diff.cells.find(cell => cell.banner_id === 'total')?.percent).toBeCloseTo(total);
  });

  it('catalog offers the four Q019 rules', () => {
    const labels = TABLE_RULE_CATALOG.map(entry => entry.label);
    expect(labels).toEqual(
      expect.arrayContaining([
        'Average within each span',
        'Total within each span',
        'Add effective base row',
        'Add difference between rows',
      ])
    );
  });
});

describe('dragging rows', () => {
  it.each([
    [0, 100, 'before'],
    [29, 100, 'before'],
    [50, 100, 'onto'],
    [71, 100, 'after'],
    [10, 20, 'onto'],
    [5, 0, 'onto'],
    [-20, 40, 'before'],
    [999, 40, 'after'],
  ])('drop at %s of %s lands %s', (offset, height, expected) => {
    expect(rowDropPlacement(offset, height)).toBe(expected);
  });

  it.each([
    [['a', 'b', 'c', 'd'], 'd', 'a', 'before', ['d', 'a', 'b', 'c']],
    [['a', 'b', 'c', 'd'], 'a', 'c', 'after', ['b', 'c', 'a', 'd']],
    [['a', 'b'], 'a', 'b', 'before', ['a', 'b']],
    [['a', 'b', 'c'], 'b', 'b', 'after', ['a', 'b', 'c']],
    [['a', 'b', 'c'], 'x', 'b', 'after', ['a', 'b', 'c']],
  ] as const)('moveRowTo %j moves %s %s %s', (order, row, target, placement, expected) => {
    expect(moveRowTo([...order], row, target, placement)).toEqual(expected);
  });

  it('only answers can be merged by dragging, not totals, bases or NETs', () => {
    expect(['value', 'category', undefined, ''].every(kind => canMergeRowKind(kind))).toBe(true);
    expect(
      ['net', 'NET', 'total', 'base', 'sd', 'header'].some(kind => canMergeRowKind(kind))
    ).toBe(false);
  });
});
