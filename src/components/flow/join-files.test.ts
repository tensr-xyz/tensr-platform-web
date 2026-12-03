import {
  joinColumnSummary,
  manualJoinKey,
  noSharedColumnHint,
  sharedIdOptions,
} from './join-files';

describe('sharedIdOptions', () => {
  it('matches columns by label when the variable names differ', () => {
    const options = sharedIdOptions(
      [
        { name: 'resp_id', label: 'Respondent ID' },
        { name: 'age', label: 'Age' },
      ],
      [
        { name: 'id', label: 'Respondent ID' },
        { name: 'age', label: 'Age' },
      ]
    );
    expect(options).toEqual([
      { leftName: 'resp_id', rightName: 'id', label: 'Respondent ID' },
      { leftName: 'age', rightName: 'age', label: 'Age' },
    ]);
  });

  it('falls back to the column name when there is no label', () => {
    const options = sharedIdOptions(
      [{ name: 'case_id' }, { name: 'score' }],
      [{ name: 'case_id' }, { name: 'score' }]
    );
    expect(options.map(option => option.label)).toEqual(['case_id', 'score']);
  });
});

describe('joinColumnSummary', () => {
  it('names the first labels and counts the rest, using labels not codes', () => {
    expect(
      joinColumnSummary([
        { name: 'q1', label: 'Respondent ID' },
        { name: 'q2', label: 'Age band' },
        { name: 'q3', label: 'Region' },
        { name: 'q4', label: 'Brand' },
        { name: 'q5', label: 'Spend' },
      ])
    ).toBe('Respondent ID, Age band, Region and 2 more');
  });

  it('reads short lists in plain words and falls back to the name with no label', () => {
    expect(joinColumnSummary([{ name: 'id' }])).toBe('id');
    expect(
      joinColumnSummary([
        { name: 'a', label: 'Age' },
        { name: 'b', label: 'Region' },
      ])
    ).toBe('Age and Region');
    expect(
      joinColumnSummary([
        { name: 'a', label: 'Age' },
        { name: 'b', label: 'Region' },
        { name: 'c', label: 'Brand' },
      ])
    ).toBe('Age, Region and Brand');
  });

  it('ignores repeated labels and handles an empty file', () => {
    expect(
      joinColumnSummary([
        { name: 'a', label: 'Age' },
        { name: 'b', label: 'age' },
      ])
    ).toBe('Age');
    expect(joinColumnSummary([])).toBe('no columns');
  });
});

describe('noSharedColumnHint', () => {
  it('names both files and what each offers, then says how to pick one', () => {
    const hint = noSharedColumnHint(
      'Wave 1',
      'Wave 2 export',
      [
        { name: 'a', label: 'Respondent ID' },
        { name: 'b', label: 'Age' },
      ],
      [{ name: 'x', label: 'Response number' }]
    );
    expect(hint.title).toBe('No column is shared by both files');
    expect(hint.detail).toContain('Wave 1 has Respondent ID and Age.');
    expect(hint.detail).toContain('Wave 2 export has Response number.');
    expect(hint.action).toMatch(/Pick the column/);
    expect(hint.detail).not.toMatch(/\b[ab]\b,|\bx\b\./);
  });
});

describe('manualJoinKey', () => {
  const left = [
    { name: 'resp', label: 'Respondent ID' },
    { name: 'age', label: 'Age' },
  ];
  const right = [
    { name: 'rid', label: 'Response number' },
    { name: 'age2', label: 'Age' },
  ];

  it('pairs a column from each file and labels the pair', () => {
    expect(manualJoinKey(left, right, 'resp', 'rid')).toEqual({
      leftName: 'resp',
      rightName: 'rid',
      label: 'Respondent ID ↔ Response number',
    });
    expect(manualJoinKey(left, right, 'age', 'age2')?.label).toBe('Age');
  });

  it('needs a real column on both sides', () => {
    expect(manualJoinKey(left, right, '', 'rid')).toBeNull();
    expect(manualJoinKey(left, right, 'resp', 'missing')).toBeNull();
    expect(manualJoinKey([], [], 'resp', 'rid')).toBeNull();
  });
});
