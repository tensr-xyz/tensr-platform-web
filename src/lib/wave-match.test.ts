import { answerBandsNote, brokenVariableRows, matchWave, type WaveDifference } from './wave-match';

describe('wave match', () => {
  it('matches by name, then by label, and lists what is missing', () => {
    const matched = matchWave(
      [
        { name: 'q1', label: 'Age' },
        { name: 'q2', label: 'Role' },
        { name: 'q3', label: 'City' },
      ],
      [
        { name: 'q1', label: 'Age band' },
        { name: 'role_w2', label: 'Role' },
      ]
    );
    expect(matched.byName).toEqual(['q1']);
    expect(matched.byLabel).toEqual([{ previous: 'q2', next: 'role_w2', label: 'Role' }]);
    expect(matched.missing).toEqual(['City']);
  });
});

describe('difference helpers', () => {
  const difference: WaveDifference = {
    code_changes: [
      { label: 'Household income', n_before: 7, n_after: 8 },
      { label: 'Region', n_before: 4, n_after: 4 },
      { label: 'Tenure' },
    ],
    broken_variables: [
      { label: 'Age group', message: 'Age group may be wrong: Age is not in the new file.' },
      { label: '', message: 'ignored' },
    ],
  };

  it.each([
    [['Household income'], 'Answer bands differ: 7 then, 8 now'],
    [['  household INCOME '], 'Answer bands differ: 7 then, 8 now'],
    [['Annual income', 'Household income'], 'Answer bands differ: 7 then, 8 now'],
    [['Region'], 'Answer codes differ'],
    [['Tenure'], 'Answer bands differ'],
    [['Seniority'], ''],
  ])('names how answers differ for %j', (labels, expected) => {
    expect(answerBandsNote(difference, ...labels)).toBe(expected);
  });

  it('is quiet without a report', () => {
    expect(answerBandsNote(null, 'Region')).toBe('');
    expect(answerBandsNote(undefined)).toBe('');
    expect(brokenVariableRows(null)).toEqual([]);
  });

  it('lists broken derived variables that have a label and a message', () => {
    expect(brokenVariableRows(difference)).toEqual([
      { label: 'Age group', message: 'Age group may be wrong: Age is not in the new file.' },
    ]);
  });
});
