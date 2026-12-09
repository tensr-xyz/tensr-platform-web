import {
  codingApplyBody,
  codingProposeBody,
  isPrecodedAssignmentFile,
  verbatimQueryBody,
  VERBATIM_SEARCH_MODES,
} from './coding-verbatims';

describe('coding-verbatims helpers', () => {
  it('defaults propose to split sentiment and can merge', () => {
    expect(codingProposeBody({ textColumn: 'comment' }).split_sentiment).toBe(true);
    expect(
      codingProposeBody({ textColumn: 'comment', splitSentiment: false }).split_sentiment
    ).toBe(false);
    expect(
      codingProposeBody({ textColumn: 'oe', useModel: true, confirm: true }).confirm_verbatims_sent
    ).toBe(true);
  });

  it('builds apply bodies with optional code subset', () => {
    const withSubset = codingApplyBody({
      textColumn: 'comment',
      codes: [{ id: 'a', label: 'A', keywords: ['a'] }],
      codeKeys: ['r1', 'r2'],
      useModel: true,
    });
    expect(withSubset.code_keys).toEqual(['r1', 'r2']);
    expect(withSubset.use_model).toBe(true);
    const everyone = codingApplyBody({
      textColumn: 'comment',
      codes: [{ id: 'a', label: 'A', keywords: ['a'] }],
    });
    expect(everyone.code_keys).toBeUndefined();
  });

  it.each([
    [{ column: 'region', value: 'North' }, 'contains'],
    [{ column: 'age', value: '18-34' }, 'whole_word'],
    [{ column: 'brand', value: ['A', 'B'] }, 'regex'],
  ] as const)('builds a verbatim query for filter %#', (filter, mode) => {
    const body = verbatimQueryBody({
      textColumn: 'reason',
      themeColumn: 'reason_codes',
      theme: 'Coffee: positive',
      rowFilters: [filter],
      search: 'lukewarm',
      searchMode: mode,
      groupSimilar: true,
    });
    expect(body.text_column).toBe('reason');
    expect(body.theme).toBe('Coffee: positive');
    expect(body.row_filters).toEqual([{ column: filter.column, op: '=', value: filter.value }]);
    expect(body.search_mode).toBe(mode);
    expect(body.group_similar).toBe(true);
  });

  it('recognises pre-coded assignment files', () => {
    expect(isPrecodedAssignmentFile('outside.csv', 50)).toBe(true);
    expect(isPrecodedAssignmentFile('frame.json', 50)).toBe(false);
    expect(isPrecodedAssignmentFile('outside.csv', 0)).toBe(false);
    expect(VERBATIM_SEARCH_MODES.map(mode => mode.id)).toEqual(['contains', 'whole_word', 'regex']);
  });
});
