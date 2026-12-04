import {
  activeQuestions,
  canAddQuestion,
  reportFilterAsFlowFilters,
  reportFilterBanner,
  reportFilterChoices,
  reportFilterErrorText,
  reportFilterKey,
  reportFilterOfTotal,
  reportFilterParam,
  reportFilterSummary,
  tableBookPath,
  toggleAnswer,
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
  it('lists answer questions only: dates and empty lists are left out', () => {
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
    expect(choices.map(choice => choice.label)).toEqual(['Region', 'Brands']);
  });
});
