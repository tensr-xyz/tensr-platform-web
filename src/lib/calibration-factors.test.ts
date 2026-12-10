import {
  buildCalibration,
  parseCalibrationRows,
  suggestedInputs,
  type CalibrationRow,
} from './calibration-factors';

const rows = (specs: [string, number, number | null][]): CalibrationRow[] =>
  specs.map(([label, n, factor], i) => ({ category: String(i + 1), label, n, factor }));

describe('calibration factors', () => {
  it.each([
    [
      'five-point scale',
      rows([
        ['Definitely would buy', 10, 75],
        ['Probably would buy', 20, 25],
        ['Not sure', 5, 0],
      ]),
      {
        'Definitely would buy': 75,
        '1': 75,
        'Probably would buy': 25,
        '2': 25,
        'Not sure': 0,
        '3': 0,
      },
    ],
    [
      'three-point scale',
      rows([
        ['Would buy', 3, 75],
        ['Might buy', 4, 25],
        ['Would never buy', 9, 0],
      ]),
      {
        'Would buy': 75,
        '1': 75,
        'Might buy': 25,
        '2': 25,
        'Would never buy': 0,
        '3': 0,
      },
    ],
    ['one answer', rows([['Yes', 7, 40]]), { Yes: 40, '1': 40 }],
  ])('sends the suggested factors by label and category for a %s', (_name, input, expected) => {
    expect(buildCalibration(input, suggestedInputs(input))).toEqual({ calibration: expected });
  });

  it('sends no map when nothing is suggested or typed', () => {
    const input = rows([
      ['Low', 3, null],
      ['High', 4, null],
    ]);
    expect(buildCalibration(input, suggestedInputs(input))).toEqual({});
    expect(buildCalibration([], {})).toEqual({});
  });

  it.each([
    ['a blank for an answer people gave', { '1': '50', '2': '' }, /Say how much “B” counts/],
    ['text', { '1': '50', '2': 'lots' }, /needs a number/],
    ['above the top of the range', { '1': '50', '2': '120' }, /0 to 100/],
    ['below zero', { '1': '-5', '2': '10' }, /0 to 100/],
  ])('refuses %s with a plain message', (_name, inputs, message) => {
    const input = rows([
      ['A', 5, null],
      ['B', 5, null],
    ]);
    expect(buildCalibration(input, inputs).error).toMatch(message);
  });

  it('lets an answer nobody gave stay blank', () => {
    const input = rows([
      ['A', 5, null],
      ['B', 0, null],
    ]);
    expect(buildCalibration(input, { '1': '100', '2': '' })).toEqual({
      calibration: { A: 100, '1': 100 },
    });
  });

  it('never leaves a raw API JSON string as the only message shape', () => {
    // AgencyDialog uses formatApiErrorMessage — covered in api-error.test.ts and
    // agency-dialog-errors.test.tsx. Dual keys above are the factor-alignment half.
    const input = rows([
      ['Definitely would buy', 10, 75],
      ['Might or might not buy', 5, 10],
    ]);
    const { calibration } = buildCalibration(input, suggestedInputs(input));
    expect(calibration).toMatchObject({
      'Definitely would buy': 75,
      '1': 75,
      'Might or might not buy': 10,
      '2': 10,
    });
  });

  it('reads the categories payload and ignores junk', () => {
    expect(parseCalibrationRows(null)).toEqual([]);
    expect(parseCalibrationRows({ categories: 'x' })).toEqual([]);
    expect(
      parseCalibrationRows({
        categories: [
          { category: '5', label: 'Definitely', n: 4, factor: 75 },
          { category: '', label: 'skip' },
          { category: '2', n: 1, factor: null },
          null,
        ],
      })
    ).toEqual([
      { category: '5', label: 'Definitely', n: 4, factor: 75 },
      { category: '2', label: '2', n: 1, factor: null },
    ]);
  });
});
