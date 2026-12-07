import {
  filterFirstRunQuestions,
  firstRunAgentPrompts,
  firstRunGroupChips,
  firstRunQuestionTypeLabel,
  firstRunSuggestedQuestions,
  isTablesFirstRun,
  summaryTablesNote,
} from './tables-first-run';
import type { OutlineQuestion } from '@/lib/flow-columns';

const outline: OutlineQuestion[] = [
  {
    key: 'titles',
    label: 'Which titles have you read',
    kind: 'multi',
    columns: ['q3_a', 'q3_b'],
    stubValue: 'titles',
  },
  {
    key: 'trust',
    label: 'Trust in brand',
    kind: 'scale 1-5',
    columns: ['q7'],
    stubValue: 'q7',
    measureColumn: 'q7',
  },
  {
    key: 'region',
    label: 'Region',
    kind: 'single',
    columns: ['region'],
    stubValue: 'region',
    measureColumn: 'region',
  },
  {
    key: 'audience',
    label: 'Audience',
    kind: 'single',
    columns: ['audience'],
    stubValue: 'audience',
    measureColumn: 'audience',
  },
  {
    key: 'comment',
    label: 'Any other comments',
    kind: 'open',
    columns: ['oe'],
    stubValue: 'oe',
  },
];

describe('isTablesFirstRun', () => {
  it('is true only when the rail is ready, nothing is saved, and no stub is picked', () => {
    expect(isTablesFirstRun({ railReady: true, savedCount: 0, stub: '' })).toBe(true);
    expect(isTablesFirstRun({ railReady: false, savedCount: 0, stub: '' })).toBe(false);
    expect(isTablesFirstRun({ railReady: true, savedCount: 1, stub: '' })).toBe(false);
    expect(isTablesFirstRun({ railReady: true, savedCount: 0, stub: 'q7' })).toBe(false);
  });
});

describe('firstRunQuestionTypeLabel', () => {
  it('maps outline kinds to plain words', () => {
    expect(firstRunQuestionTypeLabel('multi')).toBe('Multiple choice');
    expect(firstRunQuestionTypeLabel('scale 1-5')).toBe('Rating scale');
    expect(firstRunQuestionTypeLabel('single')).toBe('Single choice');
    expect(firstRunQuestionTypeLabel('numeric')).toBe('Number');
  });

  it('shows labelled regions as Single choice on the first-run board', () => {
    const { questionKind } = jest.requireActual('./flow-columns');
    const kind = questionKind(
      {
        name: 'region',
        type: 'numeric',
        measure: 'nominal',
        value_labels: {
          '1': 'North',
          '2': 'South',
          '3': 'East',
          '4': 'West',
          '5': 'Central',
        },
      },
      [1, 2, 3, 4, 5]
    );
    expect(firstRunQuestionTypeLabel(kind)).toBe('Single choice');
  });
});

describe('firstRunSuggestedQuestions', () => {
  it('takes labelled questions from the outline and skips open ends', () => {
    const rows = firstRunSuggestedQuestions(outline, 3);
    expect(rows).toEqual([
      { value: 'titles', label: 'Which titles have you read', typeLabel: 'Multiple choice' },
      { value: 'q7', label: 'q7. Trust in brand', typeLabel: 'Rating scale' },
      { value: 'region', label: 'Region', typeLabel: 'Single choice' },
    ]);
    expect(rows.every(row => row.label !== 'Any other comments')).toBe(true);
  });

  it('shows file question numbers as "Q3. Label" and leaves unnumbered questions alone', () => {
    const numbered: OutlineQuestion[] = [
      {
        key: 'Q3',
        label: 'Which titles have you read',
        kind: 'multi',
        columns: ['Q3_a', 'Q3_b'],
        stubValue: 'Q3',
      },
      {
        key: 'Q7',
        label: 'Trust in Global Ledger',
        kind: 'scale 1-5',
        columns: ['Q7'],
        stubValue: 'Q7',
        measureColumn: 'Q7',
      },
      {
        key: 'region',
        label: 'Region',
        kind: 'single',
        columns: ['region'],
        stubValue: 'region',
        measureColumn: 'region',
      },
    ];
    expect(firstRunSuggestedQuestions(numbered, 3).map(row => row.label)).toEqual([
      'Q3. Which titles have you read',
      'Q7. Trust in Global Ledger',
      'Region',
    ]);
  });
});

describe('firstRunGroupChips', () => {
  it('prefers low-cardinality singles and excludes the picked stub', () => {
    const chips = firstRunGroupChips(
      outline,
      [
        { name: 'region', n_unique: 4 },
        { name: 'audience', n_unique: 3 },
        { name: 'q7', n_unique: 5 },
      ],
      { exclude: 'q7', limit: 3 }
    );
    expect(chips.map(item => item.value)).toEqual(['audience', 'region']);
    expect(chips.every(item => item.value !== 'q7')).toBe(true);
  });
});

describe('firstRunAgentPrompts', () => {
  it('builds prompts from this file and ends with a generic ask', () => {
    const prompts = firstRunAgentPrompts(outline, 3);
    expect(prompts).toHaveLength(3);
    expect(prompts[0]).toContain('by');
    expect(prompts[prompts.length - 1]).toBe('What should I look at first?');
    expect(prompts.join(' ')).not.toMatch(/Global Ledger|Northwind/i);
  });
});

describe('filterFirstRunQuestions', () => {
  it('filters by label without exposing variable names as the match target', () => {
    const hits = filterFirstRunQuestions(outline, 'trust');
    expect(hits).toEqual([{ value: 'q7', label: 'q7. Trust in brand', typeLabel: 'Rating scale' }]);
    expect(filterFirstRunQuestions(outline, 'q7')).toEqual([
      { value: 'q7', label: 'q7. Trust in brand', typeLabel: 'Rating scale' },
    ]);
    expect(filterFirstRunQuestions(outline, '')).toHaveLength(4);
  });
});

describe('summaryTablesNote', () => {
  it.each([
    [{ n_saved: 0 }, 'No questions here are ready for a summary table.'],
    [{ n_saved: 1 }, 'Saved 1 summary table.'],
    [{ n_saved: 12 }, 'Saved 12 summary tables.'],
    [{ n_saved: 1200 }, 'Saved 1,200 summary tables.'],
    [{}, 'No questions here are ready for a summary table.'],
  ])('says what was saved for %j', (result, expected) => {
    expect(summaryTablesNote(result)).toBe(expected);
  });

  it('says so when the cap cut the run short', () => {
    expect(summaryTablesNote({ n_saved: 80, truncated: true, limit: 80 })).toBe(
      'Saved 80 summary tables. Stopped at 80; ask the agent for the rest.'
    );
  });
});
