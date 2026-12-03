import {
  canPreviewMerge,
  copyableVariables,
  defaultIdPick,
  defaultMergeVariables,
  keepValidPicks,
  mergeReportLines,
  mergeRequestBody,
  mergeSourceChoices,
  toggleVariable,
  variablesHeading,
  type MergeIdOption,
  type MergeOptions,
  type MergeReport,
  type MergeVariable,
} from './project-merge';

const id: MergeIdOption = { key: 'rid', source_key: 'resp', label: 'Respondent ID' };

function vars(...rows: [string, boolean][]): MergeVariable[] {
  return rows.map(([name, already]) => ({
    name,
    label: name.toUpperCase(),
    already_here: already,
  }));
}

function options(partial: Partial<MergeOptions>): MergeOptions {
  return {
    source_name: 'Other',
    id_options: [],
    suggested_key: null,
    variables: [],
    tables_available: 0,
    ...partial,
  };
}

function report(partial: Partial<MergeReport>): MergeReport {
  return {
    n_rows: 10,
    variables_copied: ['A'],
    variables_already_here: [],
    respondents_matched: 10,
    respondents_without_match: 0,
    respondents_only_there: 0,
    tables_copied: 0,
    tables_skipped_questions: [],
    summary: '',
    ...partial,
  };
}

describe('copy from another project (TEN-196)', () => {
  it.each([
    [{ a: 'Alpha', b: 'Beta', me: 'Mine' }, 'me', ['Alpha', 'Beta']],
    [{ me: 'Mine' }, 'me', []],
    [{ z: 'Zed', a: 'Alpha', m: 'Mid', cur: 'Cur' }, 'cur', ['Alpha', 'Mid', 'Zed']],
  ])('lists other projects only, alphabetically (%j)', (names, current, expected) => {
    expect(mergeSourceChoices(names, current).map(choice => choice.label)).toEqual(expected);
  });

  it('ignores blank project names and missing maps', () => {
    expect(mergeSourceChoices({ a: '  ', b: 'B' }, 'x')).toEqual([{ value: 'b', label: 'B' }]);
    expect(mergeSourceChoices(null, 'x')).toEqual([]);
  });

  it('starts on the ID the server is sure of, or the only one, or none', () => {
    expect(defaultIdPick(options({ suggested_key: id, id_options: [id] }))).toEqual(id);
    expect(defaultIdPick(options({ id_options: [id] }))).toEqual(id);
    expect(defaultIdPick(options({ id_options: [id, { ...id, key: 'x' }] }))).toBeNull();
    expect(defaultIdPick(null)).toBeNull();
  });

  it.each([
    [vars(['a', false], ['b', false]), ['a', 'b']],
    [vars(['a', true], ['b', false]), ['b']],
    [vars(['resp', false], ['b', false], ['c', true]), ['b']],
    [[], []],
  ])('ticks every copyable variable and never the ID or ones already here', (list, expected) => {
    expect(defaultMergeVariables(list, id)).toEqual(expected);
    expect(copyableVariables(list, id).map(v => v.name)).toEqual(expected);
  });

  it('drops picks that stop being copyable when the ID changes', () => {
    const list = vars(['resp', false], ['other_id', false], ['b', false]);
    const next: MergeIdOption = { key: 'k', source_key: 'other_id', label: 'K' };
    expect(keepValidPicks(['resp', 'other_id', 'b'], list, next)).toEqual(['resp', 'b']);
    expect(keepValidPicks(['gone', 'b'], list, id)).toEqual(['b']);
  });

  it('toggles a variable once, never twice', () => {
    expect(toggleVariable(['a'], 'b', true)).toEqual(['a', 'b']);
    expect(toggleVariable(['a', 'b'], 'b', true)).toEqual(['a', 'b']);
    expect(toggleVariable(['a', 'b'], 'a', false)).toEqual(['b']);
    expect(variablesHeading(3, 14)).toBe('Variables to copy · 3 of 14');
  });

  it('needs a project, an ID and at least one variable before checking counts', () => {
    const ok = { sourceId: 'p', idPick: id, selected: ['a'], busy: false };
    expect(canPreviewMerge(ok)).toBe(true);
    expect(canPreviewMerge({ ...ok, sourceId: '' })).toBe(false);
    expect(canPreviewMerge({ ...ok, idPick: null })).toBe(false);
    expect(canPreviewMerge({ ...ok, selected: [] })).toBe(false);
    expect(canPreviewMerge({ ...ok, busy: true })).toBe(false);
  });

  it('sends the chosen variables, or none named when all are chosen', () => {
    const base = { sourceId: 'p', idPick: id, allCount: 3, copyTables: true, preview: true };
    expect(mergeRequestBody({ ...base, selected: ['a'] })).toEqual({
      source_project_id: 'p',
      key: 'rid',
      source_key: 'resp',
      variables: ['a'],
      copy_tables: true,
      preview: true,
    });
    expect(
      mergeRequestBody({ ...base, selected: ['a', 'b', 'c'], preview: false }).variables
    ).toBeNull();
    expect(mergeRequestBody({ ...base, selected: ['a'], copyTables: false }).copy_tables).toBe(
      false
    );
  });

  it.each([
    [
      report({
        preview: true,
        respondents_matched: 2331,
        respondents_without_match: 150,
        respondents_only_there: 12,
        variables_copied: ['A', 'B', 'C'],
        tables_copied: 6,
        tables_skipped_questions: ['Region'],
      }),
      '2,331 respondents match',
      [
        '150 respondents here have no match and stay blank. 12 respondents only in Wave 3 are left out.',
        'Will copy 3 variables and 6 tables.',
        'Tables that use “Region” are left out because that question is not in this project.',
      ],
    ],
    [report({ respondents_matched: 1 }), '1 respondent matches', ['Copied 1 variable.']],
    [
      report({
        respondents_without_match: 1,
        variables_copied: ['A', 'B'],
        tables_copied: 1,
        tables_skipped_questions: ['One', 'Two', 'Three', 'Four'],
      }),
      '10 respondents match',
      [
        '1 respondent here has no match and stays blank.',
        'Copied 2 variables and 1 table.',
        'Tables that use “One”, “Two”, “Three” and 1 more are left out because those questions are not in this project.',
      ],
    ],
  ])('words the counts in labels', (input, headline, lines) => {
    const shown = mergeReportLines(input, 'Wave 3');
    expect(shown?.headline).toBe(headline);
    expect(shown?.lines).toEqual(lines);
    expect(mergeReportLines(null, 'Wave 3')).toBeNull();
  });
});
