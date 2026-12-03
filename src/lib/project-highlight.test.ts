import {
  normalizeProjectHighlight,
  projectHighlightAnswer,
  sameProjectHighlight,
} from './project-highlight';
import { matchHighlightLabel } from './flow-survey';

describe('normalizeProjectHighlight', () => {
  it.each([
    [undefined, { answer: '', comparator: '' }],
    ['Alpha', { answer: '', comparator: '' }],
    [{ answer: '  North   region ' }, { answer: 'North region', comparator: '' }],
    [
      { answer: 'Segment A', comparator: 'Segment B' },
      { answer: 'Segment A', comparator: 'Segment B' },
    ],
    [
      { answer: 'Brand X', comparator: 'brand x' },
      { answer: 'Brand X', comparator: '' },
    ],
    [{ comparator: 'Orphan' }, { answer: '', comparator: '' }],
    [
      { answer: 42, comparator: ['x'] },
      { answer: '', comparator: '' },
    ],
  ])('reads %j', (raw, want) => {
    expect(normalizeProjectHighlight(raw)).toEqual(want);
  });

  it('exposes only the answer for chart defaults', () => {
    expect(projectHighlightAnswer({ answer: 'West', comparator: 'East' })).toBe('West');
    expect(projectHighlightAnswer(null)).toBe('');
  });

  it('compares two highlights', () => {
    expect(
      sameProjectHighlight({ answer: 'a', comparator: '' }, { answer: 'a', comparator: '' })
    ).toBe(true);
    expect(
      sameProjectHighlight({ answer: 'a', comparator: 'b' }, { answer: 'a', comparator: '' })
    ).toBe(false);
  });
});

describe('matchHighlightLabel', () => {
  it.each([
    [['Alpha', 'Beta', 'Gamma'], 'beta', 'Beta'],
    [['North region', 'South region'], 'South', 'South region'],
    [['18-34', '35-54', '55+'], '35-54', '35-54'],
    [['Alpha', 'Beta'], 'Not here', undefined],
    [['Alpha', 'Beta'], '', undefined],
  ])('%j / %j', (labels, answer, want) => {
    expect(matchHighlightLabel(labels, answer)).toBe(want);
  });
});
