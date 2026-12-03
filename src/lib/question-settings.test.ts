import {
  answerRows,
  codeKey,
  combineEdit,
  flattenEdit,
  hasValueAttributeEdit,
  isGridStructure,
  restructureProblem,
  splitEdit,
  structureEdit,
  unlabelledCount,
  valueAttributeEdit,
} from '@/lib/question-settings';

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
      { labels: { '1': 'Very low' }, missing: [], not_missing: [] },
    ],
    [
      'flagging an answer missing',
      (rows: typeof before) => rows.map(r => (r.code === '2' ? { ...r, missing: true } : r)),
      { labels: {}, missing: ['2'], not_missing: [] },
    ],
    [
      'clearing a missing flag and relabelling together',
      (rows: typeof before) =>
        rows.map(r => (r.code === '9' ? { ...r, missing: false, label: "Don't know" } : r)),
      { labels: { '9': "Don't know" }, missing: [], not_missing: ['9'] },
    ],
  ])('sends only %s', (_name, change, expected) => {
    expect(valueAttributeEdit(before, change(before))).toEqual(expected);
  });

  it('sends nothing when nothing changed or a label was blanked', () => {
    expect(hasValueAttributeEdit(valueAttributeEdit(before, before))).toBe(false);
    const blanked = before.map(r => (r.code === '1' ? { ...r, label: '  ' } : r));
    expect(hasValueAttributeEdit(valueAttributeEdit(before, blanked))).toBe(false);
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
