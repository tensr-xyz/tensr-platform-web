import {
  VARIABLE_TOOL_GROUPS,
  addLabel,
  addedNote,
  defaultOptions,
  makesOneVariable,
  newVariableProblem,
  newVariableRequest,
  previewLabels,
  questionOptionLabels,
  questionsFor,
  usableQuestions,
  type QuestionChoice,
  type VariableOptions,
  type VariableTool,
} from './new-variable';

const opts = (patch: Partial<VariableOptions> = {}): VariableOptions => ({
  ...defaultOptions(),
  ...patch,
});

const questions: QuestionChoice[] = [
  { name: 'spend', label: 'Monthly spend', type: 'numeric' },
  { name: 'sat', label: 'Satisfaction', type: 'text', value_labels: { '1': 'Low', '5': 'High' } },
  { name: 'when', label: 'Interview date', type: 'date' },
  { name: 'notes', label: 'Comments', type: 'text' },
];

describe('tool list', () => {
  it('offers every tool the engine can run exactly once', () => {
    const tools = VARIABLE_TOOL_GROUPS.flatMap(group => group.tools.map(tool => tool.value));
    expect(new Set(tools).size).toBe(tools.length);
    expect(tools).toEqual(
      expect.arrayContaining([
        'log',
        'sqrt',
        'case_shares',
        'set_missing',
        'cap',
        'midpoints',
        'top_k',
        'bottom_k',
        'count_selected',
        'one_of',
        'combinations',
        'combine_mentions',
        'chaid_combine',
        'rebase_to_net',
        'date_period',
        'date_contrast',
        'date_shift',
      ])
    );
  });

  it('never shows a variable name or code as a button label', () => {
    for (const tool of VARIABLE_TOOL_GROUPS.flatMap(group => group.tools)) {
      expect(tool.label).not.toMatch(/_/);
    }
  });
});

describe('questionsFor', () => {
  it.each<[VariableTool, string[]]>([
    ['log', ['spend', 'sat']],
    ['top_k', ['spend', 'sat']],
    ['date_period', ['when']],
    ['date_shift', ['when']],
    ['combinations', ['spend', 'sat', 'when', 'notes']],
  ])('%s offers the questions it can use', (tool, expected) => {
    expect(questionsFor(tool, questions).map(question => question.name)).toEqual(expected);
  });

  it('falls back to every question rather than an empty list', () => {
    const text: QuestionChoice[] = [{ name: 'a', label: 'A', type: 'text' }];
    expect(questionsFor('log', text)).toEqual(text);
    expect(questionsFor('date_period', text)).toEqual(text);
    expect(questionsFor('log', [])).toEqual([]);
  });
});

describe('newVariableProblem', () => {
  it.each<[VariableTool, string[], Partial<VariableOptions>, string]>([
    ['log', [], {}, 'Pick at least one question.'],
    ['date_period', [], {}, 'Pick a date question.'],
    [
      'standardize',
      ['a'],
      { scope: 'case' },
      'Within each respondent needs two or more questions.',
    ],
    ['set_missing', ['a'], {}, 'Enter a number to set above or below.'],
    ['set_missing', ['a'], { above: 'x' }, 'Above needs a number.'],
    ['cap', ['a'], {}, 'Enter a number to cap at.'],
    ['cap', ['a'], { high: '3', low: '9' }, 'The bottom limit is above the top limit.'],
    ['top_k', ['a'], { k: '0' }, 'How many answers needs a whole number.'],
    ['bottom_k', ['a'], { k: '2.5' }, 'How many answers needs a whole number.'],
    ['one_of', ['a'], {}, 'Pick two or more questions.'],
    ['combinations', ['a'], {}, 'Pick two or more questions.'],
    ['combine_mentions', ['a'], {}, 'Pick two or more questions.'],
    ['rebase_to_net', ['a'], {}, 'Pick two or more questions.'],
    ['chaid_combine', [], {}, 'Pick at least one question.'],
    ['chaid_combine', ['a', 'b'], {}, 'Pick one question whose categories to combine.'],
    ['chaid_combine', ['a'], {}, 'Pick a second question to base the combining on.'],
    [
      'chaid_combine',
      ['a'],
      { basedOn: 'a' },
      'The second question must be different from the first.',
    ],
    ['date_contrast', ['d'], {}, 'Give two date ranges to compare.'],
    [
      'date_contrast',
      ['d'],
      {
        ranges: [
          { label: 'A', start: '2026-03-01', end: '2026-01-01' },
          { label: 'B', start: '2026-04-01', end: '' },
        ],
      },
      'A range ends before it starts.',
    ],
    [
      'date_contrast',
      ['d'],
      {
        ranges: [
          { label: 'Same', start: '', end: '2026-01-01' },
          { label: 'same', start: '2026-02-01', end: '' },
        ],
      },
      'Two ranges have the same name.',
    ],
    ['date_shift', ['d'], {}, 'Enter an amount or a time zone.'],
    [
      'date_shift',
      ['d'],
      { amount: '1.5', unit: 'months' },
      'A number of months needs a whole number.',
    ],
  ])('%s with %j says why it is not ready', (tool, picked, patch, message) => {
    expect(newVariableProblem(tool, picked, opts(patch))).toBe(message);
  });

  it.each<[VariableTool, string[], Partial<VariableOptions>]>([
    ['log', ['a'], {}],
    ['center', ['a', 'b'], { scope: 'case' }],
    ['set_missing', ['a'], { below: '0' }],
    ['cap', ['a'], { high: '99' }],
    ['top_k', ['a', 'b'], { k: '3' }],
    ['count_selected', ['a'], {}],
    ['rebase_to_net', ['a', 'b'], {}],
    ['combine_mentions', ['a', 'b'], {}],
    ['chaid_combine', ['a'], { basedOn: 'b' }],
    ['date_shift', ['d'], { timezone: 'Europe/London' }],
    [
      'date_contrast',
      ['d'],
      {
        ranges: [
          { label: 'Before', start: '', end: '2026-01-31' },
          { label: 'After', start: '2026-02-01', end: '' },
        ],
      },
    ],
  ])('%s is ready with %j', (tool, picked, patch) => {
    expect(newVariableProblem(tool, picked, opts(patch))).toBe('');
  });
});

describe('newVariableRequest', () => {
  it('sends only what the chosen tool uses', () => {
    expect(newVariableRequest('log', ['a'], opts({ above: '5', k: '9' }))).toEqual({
      operation: 'log',
      columns: ['a'],
    });
    expect(newVariableRequest('rank', ['a', 'b'], opts({ scope: 'case' }))).toEqual({
      operation: 'rank',
      columns: ['a', 'b'],
      scope: 'case',
    });
    expect(newVariableRequest('set_missing', ['a'], opts({ above: '100', below: '' }))).toEqual({
      operation: 'set_missing',
      columns: ['a'],
      above: 100,
    });
    expect(newVariableRequest('cap', ['a'], opts({ high: '10', low: '1' }))).toEqual({
      operation: 'cap',
      columns: ['a'],
      high: 10,
      low: 1,
    });
    expect(newVariableRequest('bottom_k', ['a'], opts({ k: '3' }))).toEqual({
      operation: 'bottom_k',
      columns: ['a'],
      k: 3,
    });
    expect(
      newVariableRequest('chaid_combine', ['age'], opts({ basedOn: 'sat', chaidMode: 'adjacent' }))
    ).toEqual({
      operation: 'chaid_combine',
      columns: ['age'],
      based_on: 'sat',
      mode: 'adjacent',
    });
    expect(newVariableRequest('combine_mentions', ['first', 'other'], opts())).toEqual({
      operation: 'combine_mentions',
      columns: ['first', 'other'],
    });
  });

  it('sends date options in the shape the engine reads', () => {
    expect(
      newVariableRequest('date_period', ['d'], opts({ period: 'week', weekStart: 'Sunday' }))
    ).toEqual({ operation: 'date_period', columns: ['d'], period: 'week', week_start: 'sunday' });
    expect(
      newVariableRequest('date_period', ['d'], opts({ period: 'quarter', yearStartMonth: 'April' }))
    ).toEqual({
      operation: 'date_period',
      columns: ['d'],
      period: 'quarter',
      year_start_month: 'april',
    });
    expect(newVariableRequest('date_period', ['d'], opts({ period: 'month' }))).toEqual({
      operation: 'date_period',
      columns: ['d'],
      period: 'month',
    });
    expect(
      newVariableRequest(
        'date_contrast',
        ['d'],
        opts({
          ranges: [
            { label: ' Before ', start: '', end: '2026-01-31' },
            { label: '', start: '2026-02-01', end: '' },
            { label: 'ignored', start: '', end: '' },
          ],
        })
      ).ranges
    ).toEqual([{ label: 'Before', end: '2026-01-31' }, { start: '2026-02-01' }]);
    expect(
      newVariableRequest(
        'date_shift',
        ['d'],
        opts({ amount: '-3', unit: 'months', timezone: ' Asia/Tokyo ' })
      )
    ).toEqual({
      operation: 'date_shift',
      columns: ['d'],
      amount: -3,
      unit: 'months',
      to_timezone: 'Asia/Tokyo',
    });
  });

  it('puts a typed name on one new variable, never on several', () => {
    expect(newVariableRequest('log', ['a'], opts({ name: ' Spend, logged ' })).label).toBe(
      'Spend, logged'
    );
    expect(newVariableRequest('log', ['a', 'b'], opts({ name: 'Spend' })).label).toBeUndefined();
    expect(
      newVariableRequest('count_selected', ['a', 'b', 'c'], opts({ name: 'Brands' })).label
    ).toBe('Brands');
  });
});

describe('previewLabels', () => {
  it('names one new variable for each question with the question label', () => {
    expect(previewLabels('log', ['Spend', 'Income'], opts())).toEqual([
      'Log of Spend',
      'Log of Income',
    ]);
    expect(previewLabels('top_k', ['Trust'], opts({ k: '3' }))).toEqual(['Trust (top 3 box)']);
    expect(previewLabels('bottom_k', ['Trust'], opts({ k: '1' }))).toEqual(['Trust (bottom box)']);
    expect(previewLabels('standardize', ['A', 'B'], opts({ scope: 'case' }))).toEqual([
      'A (z-score, within respondent)',
      'B (z-score, within respondent)',
    ]);
    expect(previewLabels('rebase_to_net', ['Brew & Co', 'Daily Grind'], opts())).toEqual([
      'Brew & Co (rebased to NET)',
      'Daily Grind (rebased to NET)',
    ]);
    expect(previewLabels('date_period', ['Joined'], opts({ period: 'quarter' }))).toEqual([
      'Joined (quarter start)',
    ]);
  });

  it('names one variable for tools that read several questions at once', () => {
    expect(makesOneVariable('count_selected')).toBe(true);
    expect(makesOneVariable('log')).toBe(false);
    expect(previewLabels('count_selected', ['Cinema', 'Streaming'], opts())).toEqual([
      'Number selected from Cinema, Streaming',
    ]);
    expect(previewLabels('combinations', ['A', 'B', 'C', 'D'], opts())).toEqual([
      'Combinations of 4 questions',
    ]);
    expect(previewLabels('combine_mentions', ['First brand', 'Other brands'], opts())).toEqual([
      'Mentions from First brand, Other brands',
    ]);
    expect(previewLabels('chaid_combine', ['Age band'], opts({ basedOn: 'sat' }))).toEqual([
      'Age band (combined by pattern)',
    ]);
    expect(previewLabels('first_value', ['A', 'B'], opts({ name: 'First brand' }))).toEqual([
      'First brand',
    ]);
  });

  it('shows nothing before a question is picked', () => {
    expect(previewLabels('log', [], opts())).toEqual([]);
  });
});

describe('button and note wording', () => {
  it.each([
    [1, 'Add 1 variable'],
    [2, 'Add 2 variables'],
    [0, 'Add 0 variables'],
  ])('says %i as "%s"', (count, text) => {
    expect(addLabel(count)).toBe(text);
  });

  it('shows Adding… while the save is in flight', () => {
    expect(addLabel(1, true)).toBe('Adding…');
    expect(addLabel(3, true)).toBe('Adding…');
  });

  it('says what was added by label', () => {
    expect(addedNote(['Log of Spend'])).toBe('Added \u2018Log of Spend\u2019 as a new variable.');
    expect(addedNote(['A', 'B', 'C'])).toBe('Added 3 new variables.');
  });
});

describe('weights and repeats are not offered as inputs', () => {
  const base: QuestionChoice[] = [
    { name: 'a', label: 'Spend', type: 'numeric' },
    { name: 'b', label: 'Visits', type: 'numeric' },
  ];

  it.each<[string, QuestionChoice[], string[], string[]]>([
    [
      'role weight',
      [...base, { name: 'w', label: 'Design weight', type: 'numeric', role: 'weight' }],
      [],
      ['a', 'b'],
    ],
    [
      'listed weight names',
      [...base, { name: 'rk', label: 'Raked weight', type: 'numeric' }],
      ['RK '],
      ['a', 'b'],
    ],
    [
      'the same column twice',
      [
        ...base,
        { name: 'a', label: 'Spend', type: 'numeric' },
        { name: 'B', label: 'Visits', type: 'numeric' },
      ],
      [],
      ['a', 'b'],
    ],
    ['no weights at all', base, [], ['a', 'b']],
  ])('%s', (_case, input, weights, expected) => {
    expect(usableQuestions(input, weights).map(question => question.name)).toEqual(expected);
    expect(questionsFor('log', input, weights).map(question => question.name)).toEqual(expected);
  });

  it('keeps weights out of the fallback list too', () => {
    const text: QuestionChoice[] = [
      { name: 'a', label: 'A', type: 'text' },
      { name: 'w', label: 'W', type: 'numeric', role: 'weight' },
      { name: 'w2', label: 'W2', type: 'numeric' },
    ];
    expect(questionsFor('date_period', text, ['w2']).map(question => question.name)).toEqual(['a']);
  });

  it('shows the stored name only when two questions share a label', () => {
    const labels = questionOptionLabels([
      { name: 'q1', label: 'Trust' },
      { name: 'q2', label: 'trust' },
      { name: 'q3', label: 'Visits' },
    ]);
    expect(labels).toEqual({ q1: 'Trust (q1)', q2: 'trust (q2)', q3: 'Visits' });
  });
});
