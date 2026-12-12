import {
  activeQuestions,
  canAddQuestion,
  isGenericAnswer,
  periodText,
  plainQuestionLabel,
  reportFilterAsFlowFilters,
  reportFilterBanner,
  reportFilterChoices,
  reportFilterErrorText,
  reportFilterFromBannerColumn,
  reportFilterKey,
  reportFilterOfTotal,
  reportFilterParam,
  reportFilterSummary,
  samePeriod,
  tableBookPath,
  toggleAnswer,
  togglePeriod,
  type ReportFilter,
} from './report-filter';

const answer = (value: string, label = value) => ({ value, label });

describe('toggleAnswer', () => {
  it('adds a question with its first answer, then more answers in list order', () => {
    const order = ['1', '2', '3', '4'];
    let filter: ReportFilter = [];
    filter = toggleAnswer(filter, { column: 'a', label: 'Region' }, answer('3', 'North'), {
      order,
    });
    filter = toggleAnswer(filter, { column: 'a', label: 'Region' }, answer('1', 'London'), {
      order,
    });
    expect(filter).toEqual([
      { column: 'a', label: 'Region', answers: [answer('1', 'London'), answer('3', 'North')] },
    ]);
  });

  it('drops a question when its last answer is unticked', () => {
    const start: ReportFilter = [{ column: 'a', label: 'Age', answers: [answer('1', '18-34')] }];
    expect(toggleAnswer(start, { column: 'a', label: 'Age' }, answer('1', '18-34'))).toEqual([]);
  });

  it.each([1, 2, 5])('never holds more than three questions (%i already there)', count => {
    const base: ReportFilter = Array.from({ length: Math.min(count, 3) }, (_, i) => ({
      column: `q${i}`,
      label: `Q ${i}`,
      answers: [answer('1')],
    }));
    const next = toggleAnswer(base, { column: 'new', label: 'New' }, answer('1'));
    expect(next.length).toBeLessThanOrEqual(3);
    expect(canAddQuestion(next)).toBe(next.length < 3);
    // A question already there can still change its answers when the filter is full.
    const full: ReportFilter = ['x', 'y', 'z'].map(column => ({
      column,
      label: column,
      answers: [answer('1')],
    }));
    expect(toggleAnswer(full, { column: 'x', label: 'x' }, answer('2'))[0].answers).toHaveLength(2);
  });
});

describe('what the API and the reader see', () => {
  const filter: ReportFilter = [
    { column: 'c_region', label: 'Region', answers: [answer('1', 'London')] },
    {
      column: 'c_sex',
      label: 'Gender',
      answers: [answer('2', 'Female'), answer('3', 'Non-binary')],
    },
    { column: 'c_empty', label: 'Empty', answers: [] },
  ];

  it('sends codes to the API and drops a question with no answers', () => {
    expect(JSON.parse(reportFilterParam(filter))).toEqual([
      { column: 'c_region', values: ['1'] },
      { column: 'c_sex', values: ['2', '3'] },
    ]);
    expect(reportFilterParam([])).toBe('');
    expect(reportFilterKey(null)).toBe('');
    expect(activeQuestions(filter)).toHaveLength(2);
    expect(reportFilterAsFlowFilters(filter)[1]).toEqual({
      column: 'c_sex',
      op: 'is_any_of',
      values: ['2', '3'],
    });
  });

  it('says who is kept with labels and the filtered base, never codes', () => {
    expect(reportFilterBanner(filter.slice(0, 1), 249)).toBe('Filtered: London · n = 249');
    expect(reportFilterBanner(filter, 1204)).toBe(
      'Filtered: London · Female, Non-binary · n = 1,204'
    );
    expect(reportFilterBanner(filter.slice(0, 1))).toBe('Filtered: London');
    expect(reportFilterBanner([])).toBe('');
    expect(reportFilterBanner(filter, 3)).not.toMatch(/c_region|c_sex/);
    expect(reportFilterOfTotal(1000)).toBe('of 1,000 respondents');
    expect(reportFilterOfTotal(0)).toBe('');
  });

  it('shortens a long answer list', () => {
    const many: ReportFilter = [
      {
        column: 'q',
        label: 'Store',
        answers: ['A', 'B', 'C', 'D', 'E'].map(value => answer(value)),
      },
    ];
    expect(reportFilterSummary(many)).toBe('A, B, C and 2 more');
  });
});

describe('reading a table under a filter', () => {
  it('uses the saved-table route, with the filter only when one is on', () => {
    expect(tableBookPath('d1', 's 1')).toBe('/datasets/d1/tables/s%201');
    const url = tableBookPath('d1', 's1', '[{"column":"a","values":["1"]}]');
    expect(url.startsWith('/datasets/d1/tables/s1?report_filter=')).toBe(true);
    expect(decodeURIComponent(url.split('=')[1])).toBe('[{"column":"a","values":["1"]}]');
  });

  it('shows the API sentence for a failed filtered read, else a fallback', () => {
    expect(
      reportFilterErrorText(new Error('{"detail":"No respondents match that filter."}'), 'x')
    ).toBe('No respondents match that filter.');
    expect(
      reportFilterErrorText(new Error('Filter a report by up to 3 questions at a time.'), 'x')
    ).toBe('Filter a report by up to 3 questions at a time.');
    expect(reportFilterErrorText(new Error('{"oops":1}'), 'Fallback')).toBe('Fallback');
    expect(reportFilterErrorText('nope', 'Fallback')).toBe('Fallback');
  });
});

describe('the questions on offer', () => {
  it('lists answer questions and date questions: empty answer lists are left out', () => {
    const choices = reportFilterChoices({
      filters: [
        { column: 'a', label: 'Region', type: 'dropdown', options: [answer('1', 'London')] },
        { column: 'b', label: 'Visit date', type: 'date', options: [] },
        { column: 'c', label: 'Nothing', type: 'listbox', options: [] },
        {
          column: 'd',
          label: 'Brands',
          type: 'listbox',
          options: [answer('x', 'A'), answer('y', 'B')],
        },
      ],
    });
    expect(choices.map(choice => choice.label)).toEqual(['Region', 'Visit date', 'Brands']);
  });
});

describe('naming who is kept', () => {
  it.each([
    ['C-suite [NET] (S4)', 'C-suite'],
    ['Region (Q3_2)', 'Region'],
    ['Age group', 'Age group'],
    ['Brand (2019)', 'Brand (2019)'],
    ['Top spender [NET]', 'Top spender'],
  ])('shows %s as %s', (label, expected) => {
    expect(plainQuestionLabel(label)).toBe(expected);
  });

  it.each([
    [{ label: 'C-suite [NET] (S4)', answers: [answer('1', 'Selected')] }, 'C-suite'],
    [{ label: 'Bought online', answers: [answer('1', 'Yes')] }, 'Bought online'],
    [
      { label: 'Owns a car (D7)', answers: [answer('0', 'Not selected')] },
      'Owns a car: Not selected',
    ],
    [
      { label: 'Likes tea', answers: [answer('1', 'Yes'), answer('0', 'No')] },
      'Likes tea: Yes, No',
    ],
    [{ label: 'Region', answers: [answer('1', 'London'), answer('2', 'Wales')] }, 'London, Wales'],
  ])('names the question when the answer says nothing alone (%j)', (question, expected) => {
    const filter: ReportFilter = [{ column: 'c', ...question }];
    expect(reportFilterSummary(filter)).toBe(expected);
    expect(reportFilterBanner(filter, 4675)).toBe(`Filtered: ${expected} · n = 4,675`);
    expect(reportFilterBanner(filter)).not.toMatch(/\[NET\]|\(S4\)|\(D7\)/);
  });

  it('recognises the answers that are meaningless without their question', () => {
    expect(['Selected', 'yes', 'Not selected', 'No'].every(isGenericAnswer)).toBe(true);
    expect(['London', '18-34', 'Never'].some(isGenericAnswer)).toBe(false);
  });

  it('offers the question by its plain label', () => {
    const choices = reportFilterChoices({
      filters: [
        {
          column: 'c',
          label: 'C-suite [NET] (S4)',
          type: 'dropdown',
          options: [answer('1', 'Selected')],
        },
      ],
    });
    expect(choices[0].label).toBe('C-suite');
  });
});

describe('a rolling period on a date question', () => {
  const when = { column: 'd', label: 'Fieldwork date' };

  it.each([
    [{ n: 1, unit: 'months' as const }, 'last month'],
    [{ n: 3, unit: 'months' as const }, 'last 3 months'],
    [{ n: 12, unit: 'months' as const }, 'last 12 months'],
    [{ n: 1, unit: 'years' as const }, 'this calendar year'],
    [{ n: 2, unit: 'quarters' as const }, 'last 2 quarters'],
    [{ n: 1, unit: 'quarters' as const }, 'last quarter'],
  ])('says %j in words, never as a unit code', (period, text) => {
    expect(periodText(period)).toBe(text);
  });

  it('sets, replaces and clears the period, and clears on the same pick again', () => {
    let filter = togglePeriod([], when, { n: 3, unit: 'months' });
    expect(filter).toEqual([{ ...when, answers: [], period: { n: 3, unit: 'months' } }]);
    filter = togglePeriod(filter, when, { n: 12, unit: 'months' });
    expect(filter[0].period).toEqual({ n: 12, unit: 'months' });
    expect(togglePeriod(filter, when, { n: 12, unit: 'months' })).toEqual([]);
  });

  it('counts against the question limit like any other question', () => {
    const full: ReportFilter = ['a', 'b', 'c'].map(column => ({
      column,
      label: column,
      answers: [answer('1')],
    }));
    expect(togglePeriod(full, when, { n: 3, unit: 'months' })).toBe(full);
  });

  it.each([
    [
      [{ ...when, answers: [], period: { n: 3, unit: 'months' as const } }],
      '[{"column":"d","period":{"n":3,"unit":"months"}}]',
    ],
    [
      [
        { column: 'r', label: 'Region', answers: [answer('1', 'London')] },
        { ...when, answers: [], period: { n: 1, unit: 'years' as const } },
      ],
      '[{"column":"r","values":["1"]},{"column":"d","period":{"n":1,"unit":"years"}}]',
    ],
    [
      [{ ...when, answers: [], period: { n: 6, unit: 'months' as const } }],
      '[{"column":"d","period":{"n":6,"unit":"months"}}]',
    ],
  ])('sends the period, not answers, to the API (%#)', (filter, param) => {
    expect(reportFilterParam(filter)).toBe(param);
    expect(reportFilterKey(filter)).toBe(param);
  });

  it('shows the period in the banner and keeps it out of the respondent counts', () => {
    const filter: ReportFilter = [
      { column: 'r', label: 'Region', answers: [answer('1', 'London')] },
      { ...when, answers: [], period: { n: 3, unit: 'months' } },
    ];
    expect(reportFilterSummary(filter)).toBe('London · last 3 months');
    expect(reportFilterBanner(filter)).toBe('Filtered: London · last 3 months');
    expect(reportFilterAsFlowFilters(filter)).toEqual([
      { column: 'r', op: 'is_any_of', values: ['1'] },
    ]);
    expect(activeQuestions(filter)).toHaveLength(2);
  });

  it('offers a date question its periods, and still hides one with nothing to pick', () => {
    const choices = reportFilterChoices({
      filters: [
        { column: 'd', label: 'Fieldwork date', type: 'date', options: [] },
        { column: 'r', label: 'Region', type: 'dropdown', options: [answer('1', 'London')] },
        { column: 'e', label: 'Empty', type: 'dropdown', options: [] },
      ],
    });
    expect(choices.map(choice => [choice.column, choice.kind])).toEqual([
      ['d', 'date'],
      ['r', undefined],
    ]);
  });

  it('compares periods by size and unit', () => {
    expect(samePeriod({ n: 3, unit: 'months' }, { n: 3, unit: 'months' })).toBe(true);
    expect(samePeriod({ n: 3, unit: 'months' }, { n: 3, unit: 'quarters' })).toBe(false);
    expect(samePeriod(undefined, { n: 3, unit: 'months' })).toBe(false);
  });

  it('builds a table path that carries the period', () => {
    const param = reportFilterParam([{ ...when, answers: [], period: { n: 3, unit: 'months' } }]);
    expect(tableBookPath('ds', 't1', param)).toContain(encodeURIComponent('"period"'));
  });
});

describe('reportFilterFromBannerColumn (TEN-149 C3/C8 Segments → Filter)', () => {
  it.each([
    {
      name: 'binary NET Selected',
      column: {
        id: 'role=1',
        label: 'C-suite [NET]',
        column_label: 'C-suite [NET] (S4)',
        codes: [{ column: 'role', code: '1' }],
      },
      want: [{ column: 'role', label: 'C-suite', answers: [answer('1', 'Selected')] }],
    },
    {
      name: 'region leaf',
      column: {
        id: 'region=2',
        label: 'North',
        column_label: 'Region',
        codes: [{ column: 'region', code: '2' }],
      },
      want: [{ column: 'region', label: 'Region', answers: [answer('2', '2')] }],
    },
    {
      name: 'top-2 NET keeps every code',
      column: {
        id: 'sat=4|sat=5',
        label: 'Top two box',
        column_label: 'Satisfaction',
        codes: [
          { column: 'sat', code: '4' },
          { column: 'sat', code: '5' },
        ],
      },
      want: [
        {
          column: 'sat',
          label: 'Satisfaction',
          answers: [answer('4', '4'), answer('5', '5')],
        },
      ],
    },
  ])('builds the same picks Filter would for $name', ({ column, want }) => {
    expect(reportFilterFromBannerColumn(column)).toEqual(want);
    expect(reportFilterParam(reportFilterFromBannerColumn(column))).toBe(reportFilterParam(want));
  });

  it('parses id= predicates when codes are missing', () => {
    expect(
      reportFilterFromBannerColumn({
        id: 'gender=Female',
        label: 'Female',
        column_label: 'Gender',
      })
    ).toEqual([{ column: 'gender', label: 'Gender', answers: [answer('Female', 'Female')] }]);
  });

  it('returns empty for total and logic-only leaves', () => {
    expect(reportFilterFromBannerColumn({ id: 'total', label: 'Total' })).toEqual([]);
    expect(
      reportFilterFromBannerColumn({ id: 'logic:Heavy users', label: 'Heavy users', codes: [] })
    ).toEqual([]);
  });
});
