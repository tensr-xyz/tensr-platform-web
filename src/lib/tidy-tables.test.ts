import {
  DEFAULT_TIDY_CRITERIA,
  mergeTidyScan,
  reasonRowLabel,
  tidyActionIds,
  tidyConfirmLabel,
  tidyCriteriaBody,
  tidyInterestingRowLabel,
  tidyInterestingTables,
  tidyModeLabel,
  tidyNeedsRebuildCount,
  tidyNeedsRebuildNote,
  tidyProgressNote,
  tidyReasonRows,
  tidyScanBody,
  tidyScopeNote,
} from './tidy-tables';

describe('tidy tables helpers', () => {
  it('builds Paper 9b criterion labels and confirm copy', () => {
    expect(reasonRowLabel('not_significant')).toBe('No significant differences at 95%');
    expect(reasonRowLabel('small_base')).toBe('Every column base under 50');
    expect(reasonRowLabel('broken')).toBe('Broken (a source question was removed)');
    expect(reasonRowLabel('needs_rebuild')).toBe('Need a rebuild first');
    expect(tidyModeLabel('park', 25)).toBe('Park 25 tables');
    expect(tidyModeLabel('delete', 1)).toBe('Delete 1 table');
    expect(tidyModeLabel('hide', 0)).toBe('Hide 0 tables');
  });

  it('posts scan_saved dry-run and apply bodies with criteria', () => {
    expect(JSON.parse(tidyScanBody(DEFAULT_TIDY_CRITERIA, true))).toEqual({
      scan_saved: true,
      dry_run: true,
      apply_to_report: true,
      criteria: tidyCriteriaBody(DEFAULT_TIDY_CRITERIA),
    });
    expect(tidyCriteriaBody({ ...DEFAULT_TIDY_CRITERIA, mode: 'delete' })).toMatchObject({
      mode: 'delete',
      alpha: 0.05,
      min_base: 50,
      delete_if_broken: true,
      delete_if_not_significant: true,
      hide_small_base: true,
    });
  });

  it('prefers API reason rows and confirm labels', () => {
    const rows = tidyReasonRows({
      reason_counts: { not_significant: 19, small_base: 4, broken: 2, needs_rebuild: 4 },
      reason_rows: [
        { reason: 'not_significant', count: 19, label: 'No significant differences at 95%' },
        { reason: 'small_base', count: 4, label: 'Every column base under 50' },
        { reason: 'broken', count: 2, label: 'Broken (a source question was removed)' },
        { reason: 'needs_rebuild', count: 4, label: 'Need a rebuild first' },
      ],
      n_pruned: 25,
      n_needs_rebuild: 4,
      confirm_label: 'Park 25 tables',
      criteria: { mode: 'park' },
    });
    // Prune rows + no_comparison; rebuild count is separate.
    expect(rows.map(row => row.count)).toEqual([19, 4, 2, 0]);
    expect(tidyNeedsRebuildCount({ n_needs_rebuild: 4 })).toBe(4);
    expect(tidyNeedsRebuildNote(4)).toBe('4 tables need a rebuild first — left alone.');
    expect(tidyNeedsRebuildNote(1)).toBe('1 table needs a rebuild first — left alone.');
    expect(
      tidyConfirmLabel(
        { confirm_label: 'Park 25 tables', criteria: { mode: 'park' }, n_pruned: 25 },
        'park'
      )
    ).toBe('Park 25 tables');
    expect(tidyConfirmLabel({ n_pruned: 4 }, 'hide')).toBe('Hide 4 tables');
  });
});

describe('tidy scan scope note', () => {
  it.each([
    [
      { n_tables: 55, n_tables_total: 55, n_unchecked: 0 },
      'Checked every saved table on this project (55).',
    ],
    [{ n_tables: 1, n_tables_total: 1 }, 'Checked every saved table on this project (1).'],
    [
      { n_tables: 30, n_tables_total: 40, n_unchecked: 10 },
      'Checked 30 of 40 saved tables. 10 tables were not checked and left alone.',
    ],
    [
      { n_tables: 4, n_tables_total: 5, n_unchecked: 1 },
      'Checked 4 of 5 saved tables. 1 table was not checked and left alone.',
    ],
    [{ n_tables: 0, n_tables_total: 0 }, ''],
  ])('says what %j covered', (result, note) => {
    expect(tidyScopeNote(result)).toBe(note);
  });

  it('says nothing before a scan has come back', () => {
    expect(tidyScopeNote(null)).toBe('');
  });
});

describe('tidy scan in several requests', () => {
  it.each([
    [0, undefined],
    [12, 12],
    [48, 48],
  ])('asks from offset %s', (offset, expected) => {
    const body = JSON.parse(tidyScanBody(DEFAULT_TIDY_CRITERIA, true, { offset }));
    expect(body.scan_offset).toBe(expected);
  });

  it('names the tables to act on when applying', () => {
    const body = JSON.parse(tidyScanBody(DEFAULT_TIDY_CRITERIA, false, { specIds: ['a', 'b'] }));
    expect(body.spec_ids).toEqual(['a', 'b']);
    expect(body.dry_run).toBe(false);
  });

  it.each([
    [
      [
        {
          n_tables_total: 10,
          n_tables: 4,
          n_unchecked: 6,
          n_pruned: 1,
          next_offset: 4,
          reason_counts: { not_significant: 1 },
          decisions: [{ id: 'a', action: 'park' }],
        },
        {
          n_tables_total: 10,
          n_tables: 6,
          n_unchecked: 0,
          n_pruned: 2,
          next_offset: null,
          reason_counts: { not_significant: 1, small_base: 1 },
          decisions: [
            { id: 'b', action: 'park' },
            { id: 'c', action: 'park' },
          ],
        },
      ],
      {
        total: 10,
        unchecked: 0,
        pruned: 3,
        counts: { not_significant: 2, small_base: 1 },
        ids: ['a', 'b', 'c'],
      },
    ],
    [
      [
        {
          n_tables_total: 3,
          n_tables: 3,
          n_unchecked: 0,
          n_pruned: 0,
          reason_counts: {},
          decisions: [],
        },
      ],
      { total: 3, unchecked: 0, pruned: 0, counts: {}, ids: [] },
    ],
    [
      [
        {
          n_tables_total: 90,
          n_tables: 30,
          n_unchecked: 60,
          n_pruned: 5,
          next_offset: 30,
          reason_counts: { broken: 5 },
          decisions: [{ id: 'x', action: 'delete' }],
        },
        {
          n_tables_total: 90,
          n_tables: 30,
          n_unchecked: 30,
          n_pruned: 0,
          next_offset: 60,
          reason_counts: {},
          decisions: [],
        },
      ],
      { total: 90, unchecked: 30, pruned: 5, counts: { broken: 5 }, ids: ['x'] },
    ],
  ])('adds each answer to the running total (%#)', (answers, expected) => {
    let merged = null as ReturnType<typeof mergeTidyScan> | null;
    for (const answer of answers) merged = mergeTidyScan(merged, answer);
    expect(merged?.n_tables_total).toBe(expected.total);
    expect(merged?.n_unchecked).toBe(expected.unchecked);
    expect(merged?.n_pruned).toBe(expected.pruned);
    expect(merged?.reason_counts).toEqual(expected.counts);
    expect(tidyActionIds(merged)).toEqual(expected.ids);
    // Rows come from the counts, so they never show a stale first answer.
    const rows = tidyReasonRows(merged);
    expect(rows.find(row => row.reason === 'not_significant')?.count).toBe(
      expected.counts.not_significant ?? 0
    );
  });

  it('counts a table once even if two answers both list it', () => {
    const one = { n_tables_total: 2, decisions: [{ id: 'a', action: 'park' }] };
    expect(tidyActionIds(mergeTidyScan(one, one))).toEqual(['a']);
    expect(mergeTidyScan(one, one).decisions).toHaveLength(1);
  });

  it.each([
    [48, 12, 'Checking saved tables… 12 of 48'],
    [5, 0, 'Checking saved tables… 0 of 5'],
    [5, 9, 'Checking saved tables… 5 of 5'],
    [0, 0, ''],
  ])('says how far it has got (%s tables, %s checked)', (total, checked, note) => {
    expect(tidyProgressNote(total, checked)).toBe(note);
  });
});

describe('interesting tables', () => {
  it.each([
    [0.05, 'Worth a look: significant differences at 95%'],
    [0.01, 'Worth a look: significant differences at 99%'],
    [0.001, 'Worth a look: significant differences at 99.9%'],
  ])('labels the row for alpha %s', (alpha, label) => {
    expect(tidyInterestingRowLabel({ ...DEFAULT_TIDY_CRITERIA, alpha })).toBe(label);
  });

  it.each([
    [
      [[{ id: 'a', label: 'A', n_significant: 1 }], [{ id: 'b', label: 'B', n_significant: 5 }]],
      ['b', 'a'],
    ],
    [
      [[{ id: 'a', label: 'A', n_significant: 2 }], [{ id: 'a', label: 'A', n_significant: 2 }]],
      ['a'],
    ],
    [
      [
        [],
        [
          { id: 'c', label: 'C', n_significant: 3 },
          { id: 'd', label: 'D', n_significant: 3 },
        ],
      ],
      ['c', 'd'],
    ],
    [[[], []], []],
  ])('keeps one row per table, most differences first, across requests', (rounds, ids) => {
    let merged: ReturnType<typeof mergeTidyScan> | null = null;
    for (const interesting of rounds) {
      merged = mergeTidyScan(merged, { ok: true, interesting });
    }
    expect(tidyInterestingTables(merged).map(item => item.id)).toEqual(ids);
  });

  it('says nothing before a scan has come back or when the answer predates the list', () => {
    expect(tidyInterestingTables(null)).toEqual([]);
    expect(tidyInterestingTables({ ok: true })).toEqual([]);
  });
});
