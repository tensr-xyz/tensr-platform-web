import {
  highlightAnswerChoices,
  highlightCategoryFills,
  HIGHLIGHT_PEER_GREY,
  normalizeProjectHighlight,
  projectHighlightAnswer,
  sameProjectHighlight,
} from './project-highlight';
import { matchHighlightLabel } from './flow-survey';
import type { FlowColumn, OutlineSet } from './flow-columns';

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

describe('highlightAnswerChoices', () => {
  it.each([
    {
      columns: [
        { name: 'brand', value_labels: { '1': 'Alpha Co', '2': 'Beta Co' } },
        { name: 'region', value_labels: { '1': 'North', '2': 'South' } },
      ] as FlowColumn[],
      sets: [] as OutlineSet[],
      want: ['Alpha Co', 'Beta Co', 'North', 'South'],
    },
    {
      columns: [{ name: 'q1', value_labels: { '1': 'Yes', '0': 'No' } }] as FlowColumn[],
      sets: [
        {
          id: 'titles',
          items: [
            { column: 't1', label: 'Daily News' },
            { column: 't2', label: 'Evening Post' },
            { column: 't3', label: 'Daily News' },
          ],
        },
      ] as OutlineSet[],
      want: ['Daily News', 'Evening Post', 'No', 'Yes'],
    },
    {
      columns: [
        { name: 'seg', value_labels: { a: 'Heavy users', b: 'Light users', c: '  Heavy users ' } },
      ] as FlowColumn[],
      sets: [{ id: 'empty', items: [{ label: '' }, { label: 'Lapsed' }] }] as OutlineSet[],
      want: ['Heavy users', 'Lapsed', 'Light users'],
    },
  ])('collects labels from columns and sets %#', ({ columns, sets, want }) => {
    expect(highlightAnswerChoices(columns, sets)).toEqual(want);
  });

  it('returns an empty list when the file has no answers yet', () => {
    expect(highlightAnswerChoices([], [])).toEqual([]);
    expect(highlightAnswerChoices(undefined, undefined)).toEqual([]);
  });
});

describe('highlightCategoryFills', () => {
  it.each([
    {
      labels: ['Alpha', 'Beta', 'Gamma'],
      answer: 'Beta',
      accent: '#112233',
      want: ['#CFCFCB', '#112233', '#CFCFCB'],
    },
    {
      labels: ['North', 'South', 'East', 'West'],
      answer: 'west',
      accent: '#0B6E4F',
      want: [HIGHLIGHT_PEER_GREY, HIGHLIGHT_PEER_GREY, HIGHLIGHT_PEER_GREY, '#0B6E4F'],
    },
    {
      labels: ['Heavy users', 'Light users', 'Lapsed'],
      answer: 'Light users',
      accent: '#7A1FA2',
      want: [HIGHLIGHT_PEER_GREY, '#7A1FA2', HIGHLIGHT_PEER_GREY],
    },
  ])('colours the matched answer and greys the rest %#', ({ labels, answer, accent, want }) => {
    expect(highlightCategoryFills(labels, answer, accent)).toEqual(want);
  });

  it('returns null when nothing matches so the chart keeps its palette', () => {
    expect(highlightCategoryFills(['Alpha', 'Beta'], 'Not here', '#112233')).toBeNull();
    expect(highlightCategoryFills(['Alpha', 'Beta'], '', '#112233')).toBeNull();
  });
});

describe('matchHighlightLabel', () => {
  it.each([
    [['Alpha', 'Beta', 'Gamma'], 'beta', 'Beta'],
    [['North region', 'South region'], 'South', undefined],
    [['North region', 'South region'], 'South region', 'South region'],
    [['18-34', '35-54', '55+'], '35-54', '35-54'],
    [['Alpha', 'Beta'], 'Not here', undefined],
    [['Alpha', 'Beta'], '', undefined],
    [['Female', 'Male'], 'Male', 'Male'],
    [['Female', 'Male'], 'Female', 'Female'],
    [['UK market', 'US market'], 'UK', undefined],
    [['UK market', 'US market'], 'UK market', 'UK market'],
    [['Female', 'Male'], 'ale', undefined],
    [['Light users', 'Heavy users'], 'Light', undefined],
  ])('%j / %j', (labels, answer, want) => {
    expect(matchHighlightLabel(labels, answer)).toBe(want);
  });
});
