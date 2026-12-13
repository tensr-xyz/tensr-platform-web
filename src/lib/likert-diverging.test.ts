import {
  assignLikertSides,
  isDivergingNeutral,
  likertSideForLabel,
  signDivergingValues,
} from './likert-diverging';

describe('likertSideForLabel', () => {
  it.each([
    ['Strongly disagree', 'neg'],
    ['Dissatisfied', 'neg'],
    ['Very unlikely', 'neg'],
    ['Agree', 'pos'],
    ['Very satisfied', 'pos'],
    ['Definitely yes', 'pos'],
    ['Neither agree nor disagree', 'neu'],
    ['Neutral', 'neu'],
    ['Brand X', null],
  ] as const)('classifies %s as %s', (label, side) => {
    expect(likertSideForLabel(label)).toBe(side);
  });
});

describe('assignLikertSides', () => {
  it.each([
    {
      name: 'agree scale',
      labels: ['Strongly disagree', 'Disagree', 'Neither', 'Agree', 'Strongly agree'],
      expect: {
        'Strongly disagree': 'neg',
        Disagree: 'neg',
        Neither: 'neu',
        Agree: 'pos',
        'Strongly agree': 'pos',
      },
    },
    {
      name: 'satisfaction scale',
      labels: ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'],
      expect: {
        'Very dissatisfied': 'neg',
        Dissatisfied: 'neg',
        Neutral: 'neu',
        Satisfied: 'pos',
        'Very satisfied': 'pos',
      },
    },
    {
      name: 'numbered ordered scale without polarity words',
      labels: ['1', '2', '3', '4', '5'],
      expect: { '1': 'neg', '2': 'neg', '3': 'neu', '4': 'pos', '5': 'pos' },
    },
  ])('splits $name into left / centre / right', ({ labels, expect: expected }) => {
    const sides = assignLikertSides(labels);
    expect(sides).not.toBeNull();
    for (const [label, side] of Object.entries(expected)) {
      expect(sides!.get(label)).toBe(side);
    }
  });

  it('returns null when there is nothing to diverge', () => {
    expect(assignLikertSides([])).toBeNull();
    expect(assignLikertSides(['Only one'])).toBeNull();
  });
});

describe('signDivergingValues', () => {
  it('negates the negative side and leaves the rest positive', () => {
    const labels = ['Disagree', 'Neutral', 'Agree'];
    const sides = assignLikertSides(labels)!;
    expect(signDivergingValues(labels, [20, 10, 30], sides)).toEqual([-20, 10, 30]);
    expect(isDivergingNeutral('Neutral', sides)).toBe(true);
    expect(isDivergingNeutral('Agree', sides)).toBe(false);
  });
});
