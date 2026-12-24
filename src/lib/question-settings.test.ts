import {
  answerRows,
  applyPastedLabels,
  codeKey,
  combineEdit,
  flattenEdit,
  hasValueAttributeEdit,
  isGridStructure,
  pasteSummary,
  rankingBaseNote,
  rankingRows,
  restructureProblem,
  splitEdit,
  structureEdit,
  unlabelledCount,
  valueAttributeEdit,
  type AnswerRow,
} from '@/lib/question-settings';

describe('answerRows for the answers a set shares', () => {
  it.each([
    [
      'a 1 to 3 scale across four items',
      {
        shared: true,
        values: ['1', '2', '3'],
        value_labels: { '1': 'Poor', '2': 'Fair', '3': 'Good' },
        counts: { '1': 40, '2': 52, '3': 28 },
        flagged_missing: [],
      },
      ['Poor', 'Fair', 'Good'],
      [40, 52, 28],
      [false, false, false],
    ],
    [
      'a yes/no list where one answer does not count',
      {
        shared: true,
        values: ['1', '2'],
        value_labels: { '1': 'Yes', '2': 'Unsure' },
        counts: { '1': 9, '2': 3 },
        flagged_missing: ['2'],
      },
      ['Yes', 'Unsure'],
      [9, 3],
      [false, true],
    ],
    [
      'an answer that nobody gave yet',
      {
        shared: true,
        values: ['1', '2', '5'],
        value_labels: { '1': 'A', '2': 'B', '5': 'E' },
        counts: { '1': 2, '2': 2 },
        flagged_missing: [],
      },
      ['A', 'B', 'E'],
      [2, 2, null],
      [false, false, false],
    ],
  ])('lists %s', (_name, payload, labels, people, missing) => {
    const rows = answerRows(payload);
    expect(rows.map(row => row.label)).toEqual(labels);
    expect(rows.map(row => row.people)).toEqual(people);
    expect(rows.map(row => row.missing)).toEqual(missing);
  });

  it('lists nothing for a set with no shared answers', () => {
    expect(answerRows({ shared: false })).toEqual([]);
  });
});

describe('answerRows', () => {
  it.each([
    [
      'integer codes with labels and counts',
      {
        values: ['1', '2', '3'],
        value_labels: { '1': 'Low', '2': 'Mid', '3': 'High' },
        counts: { '1': 5, '2': 7, '3': 2 },
      },
      ['Low', 'Mid', 'High'],
      [5, 7, 2],
    ],
    [
      'float label keys line up with integer values',
      {
        values: ['1', '2'],
        value_labels: { '1.0': 'Yes', '2.0': 'No' },
        counts: { '1': 10, '2': 4 },
      },
      ['Yes', 'No'],
      [10, 4],
    ],
    [
      'text codes and an answer with no label or count',
      { values: ['a', 'b', 'c'], value_labels: { a: 'Alpha' }, counts: { a: 3, b: 1 } },
      ['Alpha', '', ''],
      [3, 1, null],
    ],
  ])('%s', (_name, payload, labels, people) => {
    const rows = answerRows(payload);
    expect(rows.map(row => row.label)).toEqual(labels);
    expect(rows.map(row => row.people)).toEqual(people);
  });

  it('marks flagged codes missing, even a flagged code that is not in the data', () => {
    const rows = answerRows({ values: ['1', '9'], flagged_missing: ['9', '99'] });
    expect(rows.map(row => [row.code, row.missing])).toEqual([
      ['1', false],
      ['9', true],
      ['99', true],
    ]);
  });

  it('returns nothing before the answers load', () => {
    expect(answerRows(null)).toEqual([]);
    expect(answerRows({})).toEqual([]);
  });

  it('counts answers with no label', () => {
    expect(
      unlabelledCount(answerRows({ values: ['1', '2', '3'], value_labels: { '2': 'x' } }))
    ).toBe(2);
  });
});

describe('valueAttributeEdit', () => {
  const before = answerRows({
    values: ['1', '2', '9'],
    value_labels: { '1': 'Low', '2': 'High', '9': 'Unsure' },
    flagged_missing: ['9'],
  });

  it.each([
    [
      'a label change',
      (rows: typeof before) =>
        rows.map(r => (r.code === '1' ? { ...r, label: ' Very   low ' } : r)),
      { labels: { '1': 'Very low' }, missing: [], not_missing: [], codes: {} },
    ],
    [
      'flagging an answer missing',
      (rows: typeof before) => rows.map(r => (r.code === '2' ? { ...r, missing: true } : r)),
      { labels: {}, missing: ['2'], not_missing: [], codes: {} },
    ],
    [
      'clearing a missing flag and relabelling together',
      (rows: typeof before) =>
        rows.map(r => (r.code === '9' ? { ...r, missing: false, label: "Don't know" } : r)),
      { labels: { '9': "Don't know" }, missing: [], not_missing: ['9'], codes: {} },
    ],
  ])('sends only %s', (_name, change, expected) => {
    expect(valueAttributeEdit(before, change(before))).toEqual(expected);
  });

  it('sends nothing when nothing changed or a label was blanked', () => {
    expect(hasValueAttributeEdit(valueAttributeEdit(before, before))).toBe(false);
    const blanked = before.map(r => (r.code === '1' ? { ...r, label: '  ' } : r));
    expect(hasValueAttributeEdit(valueAttributeEdit(before, blanked))).toBe(false);
  });

  it('sends a changed answer code against the code that was loaded', () => {
    const edited = before.map(row => (row.code === '2' ? { ...row, code: '20' } : row));
    expect(valueAttributeEdit(before, edited)).toEqual({
      labels: {},
      missing: [],
      not_missing: [],
      codes: { '2': '20' },
    });
  });
});

describe('set edits', () => {
  it('builds each request body for any set reference', () => {
    expect(structureEdit('likes', 'ranking')).toEqual({
      op: 'structure',
      set: 'likes',
      structure: 'ranking',
    });
    expect(flattenEdit('Brand grid')).toEqual({ op: 'flatten', set: 'Brand grid' });
    expect(splitEdit('g', { by: 'rows' })).toEqual({ op: 'split', set: 'g', by: 'rows' });
    expect(splitEdit('g', { name: ' Mobile ', columns: ['a', 'b'] })).toEqual({
      op: 'split',
      set: 'g',
      groups: [{ name: 'Mobile', columns: ['a', 'b'] }],
    });
  });

  it('combines as a grid or as one set, trimming the name', () => {
    expect(combineEdit(['a', 'b'], ' Both ', false)).toEqual({
      op: 'combine',
      sets: ['a', 'b'],
      name: 'Both',
    });
    expect(combineEdit(['a', 'b', 'c'], 'Grid', true, 'numeric_grid')).toEqual({
      op: 'combine_grid',
      sets: ['a', 'b', 'c'],
      name: 'Grid',
      structure: 'numeric_grid',
    });
  });

  it.each([
    ['binary_grid', true],
    ['numeric_grid', true],
    ['nominal_multi', false],
    ['ranking', false],
    ['', false],
  ])('knows %s grid=%s', (structure, expected) => {
    expect(isGridStructure(structure)).toBe(expected);
  });

  it.each([
    ['split', { name: '', picked: ['a'], grid: false }, 'Name the new question.'],
    ['split', { name: 'X', picked: [], grid: false }, 'Pick at least one item to move into it.'],
    ['split', { name: '', picked: [], grid: true }, ''],
    [
      'combine',
      { name: 'X', picked: [], grid: false },
      'Pick at least one other question to combine with.',
    ],
    ['combine', { name: ' ', picked: ['b'], grid: false }, 'Name the combined question.'],
    ['combine', { name: 'Both', picked: ['b'], grid: false }, ''],
  ] as const)('says what is missing for %s', (action, state, message) => {
    expect(restructureProblem(action, { ...state, picked: [...state.picked] })).toBe(message);
  });

  it('normalises codes', () => {
    expect(codeKey('3.0')).toBe('3');
    expect(codeKey(' 12 ')).toBe('12');
    expect(codeKey('3.5')).toBe('3.5');
  });
});

describe('pasted labels', () => {
  const rows = (): AnswerRow[] => [
    { code: '1', label: 'Old one', people: 10, missing: false },
    { code: '2', label: '', people: 7, missing: false },
    { code: '99', label: 'Skipped', people: 2, missing: true },
  ];

  it.each([
    [
      'names some answers',
      { changes: [{ field: 'value_label', code: '1', after: 'Low' }] },
      ['Low', '', 'Skipped'],
    ],
    [
      'names every answer, with stray spacing and a float code',
      {
        changes: [
          { field: 'value_label', code: '1.0', after: '  Low  ' },
          { field: 'value_label', code: '2', after: 'Mid   point' },
          { field: 'value_label', code: '99', after: 'No answer' },
        ],
      },
      ['Low', 'Mid point', 'No answer'],
    ],
    ['reads nothing', { changes: [], unmatched: [{ code: '7' }] }, ['Old one', '', 'Skipped']],
    ['has no result', null, ['Old one', '', 'Skipped']],
  ])('applies a paste that %s', (_name, result, labels) => {
    expect(applyPastedLabels(rows(), result).map(row => row.label)).toEqual(labels);
  });

  it('never touches the missing flags or the head counts', () => {
    const next = applyPastedLabels(rows(), {
      changes: [{ field: 'value_label', code: '99', after: 'No answer' }],
    });
    expect(next[2]).toMatchObject({ missing: true, people: 2 });
  });

  it.each([
    [
      { changes: [{ field: 'value_label' }, { field: 'value_label' }] },
      '2 labels read from your paste.',
    ],
    [{ changes: [{ field: 'value_label' }] }, '1 label read from your paste.'],
    [{ changes: [], unmatched: [{}, {}], unread: ['x'] }, 'No new labels in your paste.'],
  ])('says what a paste did', (result, start) => {
    expect(pasteSummary(result)).toContain(start);
  });

  it('counts lines that were not read without listing codes', () => {
    const text = pasteSummary({ changes: [], unmatched: [{ code: '7' }], unread: ['a', 'b'] });
    expect(text).toContain('1 line names an answer this question does not have.');
    expect(text).toContain('2 lines could not be read.');
    expect(text).not.toMatch(/\b7\b/);
  });
});

describe('ranking summary rows', () => {
  it.each([
    [
      'rounds the average to one decimal and shares to whole percents',
      { rows: [{ label: 'Alpha', average_rank: 1.2345, top_1: 49.6, top_2: 80.2, top_3: 100 }] },
      [{ label: 'Alpha', average: '1.2', first: '50%', topTwo: '80%', topThree: '100%' }],
    ],
    [
      'shows a dash where nobody ranked the item and falls back to the column name',
      { rows: [{ column: 'rk_c', average_rank: null, top_1: null, top_2: null, top_3: null }] },
      [{ label: 'rk_c', average: '–', first: '–', topTwo: '–', topThree: '–' }],
    ],
    ['has no rows', {}, []],
    ['has no payload', null, []],
  ])('%s', (_name, payload, expected) => {
    expect(rankingRows(payload)).toEqual(expected);
  });

  it.each([
    [{ base_n: 0 }, 'Nobody has ranked these items yet.'],
    [{ base_n: 1 }, 'Base: 1 person who ranked at least one item.'],
    [
      { base_n: 1200, weighted: true },
      'Weighted. Base: 1,200 people who ranked at least one item.',
    ],
  ])('describes the base', (payload, expected) => {
    expect(rankingBaseNote(payload)).toContain(expected);
  });
});
