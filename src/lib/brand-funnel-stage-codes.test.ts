import { suggestedPassCodes } from './brand-funnel-stage-codes';

describe('suggestedPassCodes', () => {
  it.each([
    [
      [
        { category: '0', label: 'No', n: 10 },
        { category: '1', label: 'Yes', n: 40 },
      ],
      ['1'],
    ],
    [
      [
        { category: '1', label: 'Never', n: 5 },
        { category: '2', label: 'Rarely', n: 8 },
        { category: '3', label: 'Monthly', n: 12 },
        { category: '4', label: 'Weekly', n: 20 },
        { category: '5', label: 'Daily', n: 15 },
      ],
      ['4', '5'],
    ],
    [
      [
        { category: '1', label: 'Disagree', n: 4 },
        { category: '2', label: 'Neutral', n: 6 },
        { category: '3', label: 'Agree', n: 10 },
      ],
      ['3'],
    ],
  ])('suggests pass codes from the answer shape %#', (rows, expected) => {
    expect(suggestedPassCodes(rows)).toEqual(expected);
  });
});
