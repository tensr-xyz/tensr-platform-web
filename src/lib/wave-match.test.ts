import {
  answerBandsNote,
  brokenVariableRows,
  columnsTheNewFileSupplies,
  matchWave,
  pickableNextColumns,
  waveRefreshPlan,
  type WaveChoices,
  type WaveDifference,
} from './wave-match';

const none = (): WaveChoices => ({ kept: {}, picked: {}, dropped: {} });

describe('wave match', () => {
  it('matches by name, then by label, and lists what is missing', () => {
    const matched = matchWave(
      [
        { name: 'q1', label: 'Age' },
        { name: 'q2', label: 'Role' },
        { name: 'q3', label: 'City' },
      ],
      [
        { name: 'q1', label: 'Age band' },
        { name: 'role_w2', label: 'Role' },
      ]
    );
    expect(matched.byName).toEqual(['q1']);
    expect(matched.byLabel).toEqual([{ previous: 'q2', next: 'role_w2', label: 'Role' }]);
    expect(matched.missing).toEqual(['City']);
    expect(matched.missingColumns).toEqual([{ name: 'q3', label: 'City' }]);
  });
});

describe('wave refresh plan: unmatched questions picked by hand', () => {
  it.each([
    {
      shape: 'single-choice question renamed and relabelled',
      previous: [
        { name: 'gender', label: 'Gender' },
        { name: 'att_grid', label: 'Key attitudes grid' },
      ],
      next: [
        { name: 'gender', label: 'Gender' },
        { name: 'attitudes_v2', label: 'Attitude statements' },
        { name: 'spare', label: 'Something new' },
      ],
      pick: { att_grid: 'attitudes_v2' },
      label: 'Key attitudes grid',
    },
    {
      shape: 'multi-response set with a coded name and no label match',
      previous: [{ name: 'Q7_r', label: 'Brands used in the past month' }],
      next: [
        { name: 'Q9_r', label: 'Brands used, last 4 weeks' },
        { name: 'Q10', label: 'Region' },
      ],
      pick: { Q7_r: 'Q9_r' },
      label: 'Brands used in the past month',
    },
    {
      shape: 'numeric with label-only previous column',
      previous: [
        { name: 'hh_income', label: 'hh_income' },
        { name: 'age', label: 'Age in years' },
      ],
      next: [
        { name: 'income_band', label: 'Annual household income' },
        { name: 'age', label: 'Age in years' },
      ],
      pick: { hh_income: 'income_band' },
      label: 'hh_income',
    },
  ])(
    'maps a hand pick into column_map and variables ($shape)',
    ({ previous, next, pick, label }) => {
      const matched = matchWave(previous, next);
      const [[prev, chosen]] = Object.entries(pick);
      expect(matched.missingColumns.map(column => column.name)).toContain(prev);
      const plan = waveRefreshPlan(previous, next, matched, { ...none(), picked: pick });
      expect(plan.columnMap[prev]).toBe(chosen);
      expect(plan.excludePrevious).not.toContain(prev);
      expect(plan.variables).toContainEqual({ name: chosen, label });
      expect(plan.unresolved).toEqual([]);
      // Without the pick, the same question stays unresolved and unmapped.
      const bare = waveRefreshPlan(previous, next, matched, none());
      expect(bare.columnMap[prev]).toBeUndefined();
      expect(bare.unresolved).toEqual([label]);
    }
  );

  it('drops an unmatched question instead of mapping it, even if a pick lingers', () => {
    const previous = [
      { name: 'a', label: 'Awareness' },
      { name: 'b', label: 'Barrier' },
    ];
    const next = [{ name: 'aw', label: 'Brand awareness' }];
    const matched = matchWave(previous, next);
    const plan = waveRefreshPlan(previous, next, matched, {
      kept: {},
      picked: { a: 'aw', b: 'aw' },
      dropped: { b: true },
    });
    expect(plan.columnMap).toEqual({ a: 'aw' });
    expect(plan.excludePrevious).toEqual(['b']);
    expect(plan.variables.map(item => item.label)).toEqual(['Awareness']);
  });

  it('Change on a label match uses the hand pick, or excludes it when nothing is picked', () => {
    const previous = [
      { name: 'seniority', label: 'Job level' },
      { name: 'q2', label: 'Region' },
    ];
    const next = [
      { name: 'level_a', label: 'Job level' },
      { name: 'level_b', label: 'Seniority band' },
      { name: 'q2', label: 'Region' },
    ];
    const matched = matchWave(previous, next);
    expect(matched.byLabel).toEqual([
      { previous: 'seniority', next: 'level_a', label: 'Job level' },
    ]);
    const kept = waveRefreshPlan(previous, next, matched, none());
    expect(kept.columnMap.seniority).toBe('level_a');
    const changed = waveRefreshPlan(previous, next, matched, {
      kept: { seniority: false },
      picked: { seniority: 'level_b' },
      dropped: {},
    });
    expect(changed.columnMap.seniority).toBe('level_b');
    expect(changed.excludePrevious).toEqual([]);
    const changedBare = waveRefreshPlan(previous, next, matched, {
      kept: { seniority: false },
      picked: {},
      dropped: {},
    });
    expect(changedBare.columnMap.seniority).toBeUndefined();
    expect(changedBare.excludePrevious).toEqual(['seniority']);
    expect(changedBare.unresolved).toEqual(['Job level']);
  });

  it('never maps two previous questions onto the same new question', () => {
    const previous = [
      { name: 'x1', label: 'First' },
      { name: 'x2', label: 'Second' },
    ];
    const next = [{ name: 'only', label: 'Only one' }];
    const matched = matchWave(previous, next);
    const plan = waveRefreshPlan(previous, next, matched, {
      kept: {},
      picked: { x1: 'only', x2: 'only' },
      dropped: {},
    });
    expect(Object.values(plan.columnMap)).toEqual(['only']);
    expect(plan.unresolved).toEqual(['Second']);
  });
});

describe('pickable next columns', () => {
  const previous = [
    { name: 'id', label: 'Respondent' },
    { name: 'role', label: 'Role' },
    { name: 'gone', label: 'Old attitude' },
    { name: 'gone2', label: 'Old usage' },
  ];
  const next = [
    { name: 'id', label: 'Respondent' },
    { name: 'role_w2', label: 'Role' },
    { name: 'att', label: 'New attitude' },
    { name: 'use', label: 'New usage' },
  ];
  const matched = matchWave(previous, next);

  it('offers only questions no other match or pick already uses', () => {
    const options = pickableNextColumns(next, matched, none(), 'gone').map(c => c.name);
    expect(options).toEqual(['att', 'use']);
  });

  it('hides a question another row picked, but keeps the row’s own pick', () => {
    const choices = { kept: {}, picked: { gone2: 'use', gone: 'att' }, dropped: {} };
    expect(pickableNextColumns(next, matched, choices, 'gone').map(c => c.name)).toEqual(['att']);
    expect(pickableNextColumns(next, matched, choices, 'gone2').map(c => c.name)).toEqual(['use']);
  });

  it('frees the auto label match once the user chooses Change', () => {
    const choices = { kept: { role: false }, picked: {}, dropped: {} };
    expect(pickableNextColumns(next, matched, choices, 'gone').map(c => c.name)).toEqual([
      'role_w2',
      'att',
      'use',
    ]);
  });
});

describe('difference helpers', () => {
  const difference: WaveDifference = {
    code_changes: [
      { label: 'Household income', n_before: 7, n_after: 8 },
      { label: 'Region', n_before: 4, n_after: 4 },
      { label: 'Tenure' },
    ],
    broken_variables: [
      { label: 'Age group', message: 'Age group may be wrong: Age is not in the new file.' },
      { label: '', message: 'ignored' },
    ],
  };

  it.each([
    [['Household income'], 'Answer bands differ: 7 then, 8 now'],
    [['  household INCOME '], 'Answer bands differ: 7 then, 8 now'],
    [['Annual income', 'Household income'], 'Answer bands differ: 7 then, 8 now'],
    [['Region'], 'Answer codes differ'],
    [['Tenure'], 'Answer bands differ'],
    [['Seniority'], ''],
  ])('names how answers differ for %j', (labels, expected) => {
    expect(answerBandsNote(difference, ...labels)).toBe(expected);
  });

  it('is quiet without a report', () => {
    expect(answerBandsNote(null, 'Region')).toBe('');
    expect(answerBandsNote(undefined)).toBe('');
    expect(brokenVariableRows(null)).toEqual([]);
  });

  it('lists broken derived variables that have a label and a message', () => {
    expect(brokenVariableRows(difference)).toEqual([
      { label: 'Age group', message: 'Age group may be wrong: Age is not in the new file.' },
    ]);
  });
});

describe('looksLikeSameStudy (≥80% name-or-label overlap)', () => {
  it.each([
    {
      shape: 'near-identical tracker with one renamed region',
      previous: [
        { name: 'region', label: 'Region' },
        { name: 'gender', label: 'Gender' },
        { name: 'sat', label: 'Satisfaction' },
        { name: 'trust', label: 'Trust' },
        { name: 'spend', label: 'Spend' },
      ],
      next: [
        { name: 'region_w2', label: 'Region' },
        { name: 'gender', label: 'Gender' },
        { name: 'sat', label: 'Satisfaction' },
        { name: 'trust', label: 'Trust' },
        { name: 'spend', label: 'Spend' },
      ],
      overlap: 1,
      same: true,
    },
    {
      shape: 'weighted multi-response set with one dropped stub',
      previous: [
        { name: 'brand_a', label: 'Brand A' },
        { name: 'brand_b', label: 'Brand B' },
        { name: 'brand_c', label: 'Brand C' },
        { name: 'wt', label: 'Weight' },
      ],
      next: [
        { name: 'brand_a', label: 'Brand A' },
        { name: 'brand_b', label: 'Brand B' },
        { name: 'brand_c', label: 'Brand C' },
        { name: 'wt', label: 'Weight' },
        { name: 'brand_d', label: 'Brand D' },
      ],
      overlap: 1,
      same: true,
    },
    {
      shape: 'unrelated study under the threshold',
      previous: [
        { name: 'q1', label: 'Age' },
        { name: 'q2', label: 'City' },
        { name: 'q3', label: 'Income' },
        { name: 'q4', label: 'Brand used most' },
        { name: 'q5', label: 'NPS' },
      ],
      next: [
        { name: 'q1', label: 'Age' },
        { name: 'x2', label: 'Something else' },
        { name: 'x3', label: 'Other' },
        { name: 'x4', label: 'Misc' },
        { name: 'x5', label: 'Noise' },
      ],
      overlap: 0.2,
      same: false,
    },
  ])('$shape', ({ previous, next, overlap, same }) => {
    const { sameStudyOverlap, looksLikeSameStudy } = jest.requireActual(
      './wave-match'
    ) as typeof import('./wave-match');
    expect(sameStudyOverlap(previous, next)).toBeCloseTo(overlap, 5);
    expect(looksLikeSameStudy(previous, next)).toBe(same);
  });
});

describe('columnsTheNewFileSupplies', () => {
  const files = [
    {
      question: { name: 'q_visit', label: 'Visit', column_kind: 'raw_question' },
      open: { name: 'q_words', label: 'Words', column_kind: 'raw_open_text' },
      rowId: { name: 'row_key', label: 'Row', column_kind: 'id', role: 'id' },
      importedWeight: {
        name: 'sample_scale',
        label: 'Scale',
        column_kind: 'weight',
        role: 'weight',
      },
      theme: {
        name: 'topic_a',
        label: 'Topic',
        column_kind: 'coded_output',
        source_text_column: 'q_words',
        producing_operation: 'open_end_coding',
        coded_multi: true,
      },
      recode: {
        name: 'banded',
        label: 'Band',
        column_kind: 'user_variable',
        producing_operation: 'recode',
      },
      calculated: { name: 'balance', label: 'Balance', column_kind: 'weight', role: 'weight' },
      scratch: {
        name: 'topic_a',
        label: 'Scratch',
        producing_operation: 'open_end_coding_scratch',
      },
      system: { name: '_row', label: 'Hidden' },
    },
    {
      question: { name: 'brand', label: 'Brand' },
      open: { name: 'comment', label: 'Comment', column_kind: 'raw_open_text' },
      rowId: { name: 'person', label: 'Person', role: 'id' },
      importedWeight: { name: 'wt', label: 'Wt', role: 'weight' },
      theme: {
        name: 'first_mention',
        label: 'First',
        first_theme_of: 'comment',
        producing_operation: 'first_theme',
      },
      recode: { name: 'net', label: 'Net', producing_operation: 'create_variables' },
      calculated: {
        name: 'adjusted',
        label: 'Adjusted',
        column_kind: 'weight',
        producing_operation: 'weight:rake',
      },
      scratch: { name: '_scratch', label: 'Scratch' },
      system: { name: '', label: 'Empty' },
    },
  ];

  it.each(files)('keeps file columns and drops columns Tensr made', file => {
    const kept = columnsTheNewFileSupplies(
      [
        file.question,
        file.open,
        file.rowId,
        file.importedWeight,
        file.theme,
        file.recode,
        file.calculated,
        file.scratch,
        file.system,
      ],
      { weightVectorColumn: file.calculated.name }
    );
    expect(kept.map(column => column.name)).toEqual([
      file.question.name,
      file.open.name,
      file.rowId.name,
      file.importedWeight.name,
    ]);
  });

  it.each([
    {
      question: {
        name: 'why_score',
        label: 'Why that score',
        column_kind: 'raw_open_text',
        source_text_column: 'why_score',
      },
      theme: {
        name: 'why_score_codes',
        label: 'Why codes',
        column_kind: 'coded_output',
        source_text_column: 'why_score',
        coded_multi: true,
      },
    },
    {
      question: {
        name: 'comment',
        label: 'Comment',
        column_kind: 'raw_open_text',
        source_text_column: 'comment',
      },
      theme: {
        name: 'first_mention',
        label: 'First mention',
        column_kind: 'coded_output',
        first_theme_of: 'comment',
      },
    },
  ])('keeps a coded open end and drops the theme column', file => {
    const kept = columnsTheNewFileSupplies([file.question, file.theme]);
    expect(kept.map(column => column.name)).toEqual([file.question.name]);
  });

  it('does not list a rebuilt column as missing when the new file has the questions', () => {
    const previous = columnsTheNewFileSupplies(
      [
        { name: 'q_visit', label: 'Visit', column_kind: 'raw_question' },
        {
          name: 'topic_a',
          label: 'Topic',
          column_kind: 'coded_output',
          source_text_column: 'q_visit',
        },
        { name: 'balance', label: 'Balance', column_kind: 'weight' },
      ],
      { weightVectorColumn: 'balance' }
    );
    const next = columnsTheNewFileSupplies([
      { name: 'q_visit', label: 'Visit', column_kind: 'raw_question' },
    ]);
    expect(matchWave(previous, next).missing).toEqual([]);
  });
});
