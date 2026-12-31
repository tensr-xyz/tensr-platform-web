import {
  columnOrderAfterDrag,
  filterByQuestionOptions,
  hideQuestionsBody,
  hideQuestionsPath,
  isUserHiddenColumn,
  pickerExcludesUserHidden,
  reorderOrderBody,
  reorderVariablesPath,
  sheetColumnsWithoutUserHidden,
  unhideAllBody,
} from './responses-hide-reorder';

describe('responses hide / reorder (TEN-161 C2)', () => {
  it('marks user-hidden columns and keeps system helpers without the flag', () => {
    expect(isUserHiddenColumn({ name: 'ts', user_hidden: true, role: 'helper' })).toBe(true);
    expect(isUserHiddenColumn({ name: 'other_text', role: 'helper' })).toBe(false);
    expect(isUserHiddenColumn({ name: 'age', role: null })).toBe(false);
    expect(
      sheetColumnsWithoutUserHidden([
        { name: 'age' },
        { name: 'ts', user_hidden: true, role: 'helper' },
        { name: 'brand' },
      ]).map(column => column.name)
    ).toEqual(['age', 'brand']);
  });

  it('drops hidden labels from picker lists for varied names', () => {
    const columns = [
      { name: 'q_visit', label: 'How often do you visit?', user_hidden: true, role: 'helper' },
      { name: 'region', label: 'Region' },
      { name: 'shop', label: 'Main supermarket', user_hidden: true, role: 'helper' },
    ];
    expect(
      pickerExcludesUserHidden(columns, [
        'How often do you visit?',
        'Region',
        'Main supermarket',
        'Brand',
      ])
    ).toEqual(['Region', 'Brand']);
    expect(pickerExcludesUserHidden(columns, ['q_visit', 'region', 'shop'])).toEqual(['region']);
    expect(pickerExcludesUserHidden([], ['Region'])).toEqual(['Region']);
  });

  it('keeps a hidden question out of Filter by question', () => {
    const columns = [
      { name: 'town', label: 'Town' },
      { name: 'note', label: 'Note', user_hidden: true, role: 'helper' },
      { name: 'age', label: 'Age band' },
      { name: 'shop', label: 'Main supermarket', user_hidden: true, role: 'helper' },
    ];
    expect(filterByQuestionOptions(columns, 'town')).toEqual([{ value: 'age', label: 'Age band' }]);
    expect(filterByQuestionOptions(columns, 'age').map(option => option.value)).toEqual(['town']);
    expect(filterByQuestionOptions([{ name: 'region', label: 'Region' }], 'region')).toEqual([]);
  });

  it('computes drag order for three varied column sets', () => {
    expect(columnOrderAfterDrag(['a', 'b', 'c', 'd'], 'd', 'a')).toEqual(['d', 'a', 'b', 'c']);
    expect(columnOrderAfterDrag(['w', 'x', 'y'], 'w', 'y')).toEqual(['x', 'w', 'y']);
    expect(columnOrderAfterDrag(['q1', 'q2', 'q3', 'q4', 'q5'], 'q3', 'q5')).toEqual([
      'q1',
      'q2',
      'q4',
      'q3',
      'q5',
    ]);
    expect(columnOrderAfterDrag(['a', 'b'], 'a', 'a')).toBeNull();
    expect(columnOrderAfterDrag(['a', 'b'], 'z', 'a')).toBeNull();
  });

  it('builds hide and reorder request paths and bodies', () => {
    expect(hideQuestionsPath('ds-1')).toBe('/datasets/ds-1/hide-questions');
    expect(reorderVariablesPath('ds-2')).toBe('/datasets/ds-2/reorder-variables');
    expect(hideQuestionsBody('note_ts')).toEqual({ columns: ['note_ts'] });
    expect(unhideAllBody()).toEqual({ unhide_all: true });
    expect(reorderOrderBody(['b', 'a'])).toEqual({ move: 'order', columns: ['b', 'a'] });
  });
});
