import {
  cleanPersonLabel,
  dependentColumns,
  openEndColumns,
  qualChatInScope,
  questionnaireOutline,
  stripStructuralItemQualifiers,
  stripSurveyCodeBrackets,
  tableStubPickerOptions,
} from './flow-columns';

describe('ANOVA dependent columns', () => {
  it('keeps a numeric companion when the preview type is text and id is the only numeric type', () => {
    const names = dependentColumns([
      { name: 'id', type: 'numeric', column_kind: 'id' },
      { name: 'agree_value_numeric', type: 'numeric', measure: 'scale' },
      { name: 'comment', type: 'string' },
    ]);
    expect(names).toContain('agree_value_numeric');
    expect(names).not.toContain('id');
    expect(names).not.toContain('comment');
  });

  it('keeps a scale measure whose stored type is not numeric', () => {
    expect(dependentColumns([{ name: 'satisfaction', type: 'string', measure: 'scale' }])).toEqual([
      'satisfaction',
    ]);
  });
});

describe('qual chat scope', () => {
  const closed = [
    { name: 'region', type: 'string', measure: 'nominal', n_unique: 4, n_rows: 80 },
    { name: 'brand_used', type: 'string', measure: 'nominal', n_unique: 6, n_rows: 80 },
  ];

  it('stays off a quant-only file with no interviews', () => {
    expect(qualChatInScope(0, closed)).toBe(false);
  });

  it('turns on when the project has interviews or an open end', () => {
    expect(qualChatInScope(3, closed)).toBe(true);
    expect(
      qualChatInScope(0, [
        ...closed,
        { name: 'why_score', type: 'string', n_unique: 40, n_rows: 80 },
      ])
    ).toBe(true);
  });
});

describe('code frame open ends', () => {
  it('keeps text columns and drops numeric and already-coded ones', () => {
    expect(
      openEndColumns([
        { name: 'comments', type: 'string' },
        { name: 'Q7', type: 'numeric' },
        { name: 'agree_value', type: 'string', measure: 'ordinal' },
        {
          name: 'comments_codes',
          type: 'string',
          source_text_column: 'comments',
          coded_multi: true,
        },
        { name: 'region', type: 'string', measure: 'nominal', n_unique: 4, n_rows: 80 },
        { name: 'brand_used', type: 'string', measure: 'nominal', n_unique: 6, n_rows: 80 },
        { name: 'why_score', type: 'string', n_unique: 40, n_rows: 80 },
      ])
    ).toEqual(['comments', 'why_score']);
  });

  it('offers a raw open end whose name ends in _coding and drops a plain coded name', () => {
    expect(
      openEndColumns([
        { name: 'comments_coding', type: 'text', n_unique: 40, n_rows: 80 },
        {
          name: 'notes',
          type: 'string',
          n_unique: 40,
          n_rows: 80,
          source_text_column: 'comments_coding',
          producing_operation: 'open_end_coding',
        },
      ])
    ).toEqual(['comments_coding']);
  });

  it('keeps a raw open end whose label looks like a code frame', () => {
    expect(
      openEndColumns([
        {
          name: 'parking',
          label: 'Codes for parking',
          type: 'text',
          n_unique: 40,
          n_rows: 80,
        },
        {
          name: 'visit',
          label: 'Visit themes',
          type: 'text',
          n_unique: 40,
          n_rows: 80,
        },
        {
          name: 'notes',
          label: 'Notes',
          type: 'string',
          n_unique: 40,
          n_rows: 80,
          source_text_column: 'parking',
          producing_operation: 'open_end_coding',
        },
      ])
    ).toEqual(['parking', 'visit']);
  });

  it('keeps a slim-schema open end whose type is categorical and storage is string', () => {
    expect(
      openEndColumns([
        {
          name: 'why',
          type: 'categorical',
          measure: 'nominal',
          storage_type: 'string',
          open_end: true,
        },
        {
          name: 'region',
          type: 'categorical',
          measure: 'nominal',
          storage_type: 'numeric',
          open_end: false,
        },
      ])
    ).toEqual(['why']);
  });

  it('keeps the raw question after coding stamps its own codeframe', () => {
    expect(
      openEndColumns([
        {
          name: 'why',
          type: 'text',
          n_unique: 40,
          n_rows: 80,
          codeframe: { source_text_column: 'why', codes: [] },
        },
        {
          name: 'notes',
          type: 'string',
          n_unique: 40,
          n_rows: 80,
          source_text_column: 'why',
          first_theme_of: 'why_codes',
        },
      ])
    ).toEqual(['why']);
  });

  it('keeps a repeated satisfaction reason as an open end beside its main theme', () => {
    // Coffee sat_reason: 16 repeated phrases across 800 rows. Tables may list a
    // short unlabelled string as a category. Themes still has to offer Code themes.
    expect(
      openEndColumns([
        {
          name: 'sat_reason',
          label: 'Why did you give that satisfaction score?',
          type: 'string',
          measure: 'nominal',
          n_unique: 16,
          n_rows: 800,
        },
        {
          name: 'sat_reason_themes_main',
          label: 'Why did you give that satisfaction score? themes (main theme)',
          type: 'string',
          source_text_column: 'sat_reason',
          first_theme_of: 'sat_reason',
          n_unique: 8,
          n_rows: 800,
        },
        {
          name: 'region_text',
          label: 'Region',
          type: 'string',
          measure: 'nominal',
          n_unique: 5,
          n_rows: 800,
        },
      ])
    ).toEqual(['sat_reason']);
  });

  it('drops labelled categoricals and multi-response copies (not open ends)', () => {
    expect(
      openEndColumns([
        { name: 'why', type: 'string', label: 'Why that score?' },
        {
          name: 'brand_a_rebased',
          type: 'categorical',
          measure: 'nominal',
          multi_response: true,
          value_labels: { '1': 'Yes', '0': 'No' },
          label: 'Brand A (rebased to NET)',
        },
        {
          name: 'brand_b_rebased',
          type: 'string',
          measure: 'nominal',
          multi_response: true,
          value_labels: { Yes: 'Yes', No: 'No' },
          label: 'Brand B (rebased to NET)',
        },
        {
          name: 'gender',
          type: 'categorical',
          measure: 'nominal',
          value_labels: { '1': 'Female', '2': 'Male' },
        },
      ])
    ).toEqual(['why']);
  });
});

describe('picker columns', () => {
  it('drops row ids, coding scratch with provenance, and admin fields', () => {
    const { pickerColumns, isInternalColumn } = jest.requireActual('./flow-columns');
    expect(
      pickerColumns([
        { name: '_row_uid' },
        {
          name: 'scratch_log',
          producing_operation: 'open_end_coding_scratch',
        },
        { name: 'comments_coding' },
        { name: 'comments_codes' },
        { name: 'region' },
        { name: 'ResponseId', role: 'admin' },
      ]).map((column: { name: string }) => column.name)
    ).toEqual(['comments_coding', 'comments_codes', 'region']);
    expect(isInternalColumn('source_wave')).toBe(false);
    expect(isInternalColumn('comments_coding')).toBe(false);
    expect(
      pickerColumns([{ name: 'region' }, { name: undefined as unknown as string }]).map(
        (column: { name: string }) => column.name
      )
    ).toEqual(['region']);
  });

  it('collapses multi-select sets and skips admin columns in the outline', () => {
    const outline = questionnaireOutline(
      [
        { name: 'ResponseId', label: 'Response ID', role: 'admin' },
        { name: 'q_6_1', label: 'Which types of media do you prefer? - Email' },
        { name: 'q_6_2', label: 'Which types of media do you prefer? - Social' },
        { name: 'q_6_3', label: 'Which types of media do you prefer? - Podcasts' },
        {
          name: 'q_6_4_text',
          label: 'Which types of media do you prefer? - Other (please specify)',
          type: 'string',
        },
        { name: 'region', label: 'Region' },
        { name: 'weight', label: 'Weight', role: 'weight' },
      ],
      [
        {
          id: 'q_6',
          name: 'Which types of media do you prefer?',
          label: 'Which types of media do you prefer?',
          kind: 'multiple_response',
          columns: ['q_6_1', 'q_6_2', 'q_6_3'],
          text_columns: [
            {
              column: 'q_6_4_text',
              label: 'Which types of media do you prefer? - Other (please specify)',
            },
          ],
        },
      ],
      { weightName: 'weight', kinds: { region: 'single', q_6_1: 'multi' } }
    );
    expect(outline.map(item => item.label)).toEqual([
      'Which types of media do you prefer?',
      'Region',
    ]);
    expect(outline[0].kind).toBe('multi');
    expect(outline[0].columns).toEqual(['q_6_1', 'q_6_2', 'q_6_3']);
    expect(outline[0].stubValue).toBe('Which types of media do you prefer?');
  });

  it('offers one stub choice per brand multi set, not each member column', () => {
    const options = tableStubPickerOptions(
      [
        { name: 'r1', label: 'Read last month: Title A' },
        { name: 'r2', label: 'Read last month: Title B' },
        { name: 'r3', label: 'Read last month: Title C' },
        { name: 'aud', label: 'Audience', value_labels: { '1': 'North', '2': 'South' } },
        { name: 'w', label: 'Weight', role: 'weight' },
      ],
      [
        {
          id: 'read_last_month',
          name: 'Read last month',
          label: 'Read last month',
          kind: 'multiple_response',
          columns: ['r1', 'r2', 'r3'],
        },
      ],
      ['w']
    );
    expect(options.map(item => ({ value: item.value, label: item.label }))).toEqual([
      { value: 'Read last month', label: 'Read last month' },
      { value: 'aud', label: 'Audience' },
    ]);
    expect(options[0].keywords).toMatch(/Title A/);
  });

  it('shows file question numbers on stub picker labels as "Q3. Label"', () => {
    const options = tableStubPickerOptions(
      [
        {
          name: 'Q3',
          label: 'Which titles have you read',
          type: 'numeric',
          value_labels: { '1': 'Yes', '0': 'No' },
        },
        {
          name: 'Q7',
          label: 'Q7 Trust in brand',
          type: 'numeric',
          measure: 'ordinal',
          value_labels: { '1': 'Low', '5': 'High' },
        },
        {
          name: 'S4',
          label: 'Job title',
          type: 'numeric',
          value_labels: { '1': 'Analyst', '2': 'Manager' },
        },
        { name: 'region', label: 'Region', value_labels: { '1': 'North', '2': 'South' } },
        {
          name: 'Q4_1',
          label: 'Have you heard of: Brew',
          type: 'numeric',
          value_labels: { '0': 'No', '1': 'Yes' },
        },
        {
          name: 'Q4_2',
          label: 'Have you heard of: Grind',
          type: 'numeric',
          value_labels: { '0': 'No', '1': 'Yes' },
        },
      ],
      [
        {
          id: 'Q4',
          name: 'Q4',
          label: 'Have you heard of…',
          kind: 'multiple_response',
          columns: ['Q4_1', 'Q4_2'],
        },
      ],
      []
    );
    expect(options.map(item => ({ value: item.value, label: item.label }))).toEqual([
      { value: 'Q3', label: 'Q3. Which titles have you read' },
      { value: 'Q7', label: 'Q7. Trust in brand' },
      { value: 'S4', label: 'S4. Job title' },
      { value: 'region', label: 'Region' },
      { value: 'Q4', label: 'Q4. Have you heard of…' },
    ]);
  });

  it('keeps unlabelled text categoricals on the stub list when n_unique is low', () => {
    const options = tableStubPickerOptions(
      [
        {
          name: 'gender',
          label: 'What is your gender?',
          type: 'string',
          n_unique: 2,
          n_rows: 400,
        },
        {
          name: 'region',
          label: 'Which region?',
          type: 'string',
          n_unique: 4,
          n_rows: 400,
        },
        {
          name: 'brand',
          label: 'Which brand?',
          type: 'string',
          n_unique: 6,
          n_rows: 400,
        },
        {
          name: 'why',
          label: 'Why that score?',
          type: 'string',
          n_unique: 180,
          n_rows: 400,
        },
        {
          name: 'rating',
          label: 'How would you rate the product? (1-5)',
          type: 'numeric',
        },
        {
          name: 'spend',
          label: 'How much did you spend?',
          type: 'numeric',
        },
      ],
      [],
      []
    );
    expect(options.map(item => item.label)).toEqual([
      'What is your gender?',
      'Which region?',
      'Which brand?',
      'How would you rate the product? (1-5)',
      'How much did you spend?',
    ]);
  });

  it('groups shared Question - Option labels when sets are missing and hides admin / Other', () => {
    const options = tableStubPickerOptions(
      [
        { name: 'SubmittedOn', label: 'Submitted On' },
        {
          name: 't1',
          label: 'What food and nutrition topics do you keep informed about? - Obesity',
        },
        {
          name: 't2',
          label: 'What food and nutrition topics do you keep informed about? - Diabetes',
        },
        {
          name: 't3',
          label: 'What food and nutrition topics do you keep informed about? - Other Choice',
          type: 'string',
        },
        { name: 'region', label: 'Region', value_labels: { '1': 'North', '2': 'South' } },
      ],
      [],
      []
    );
    expect(options.map(item => item.label)).toEqual([
      'What food and nutrition topics do you keep informed about?',
      'Region',
    ]);
    expect(options[0].value).toBe('What food and nutrition topics do you keep informed about?');
  });

  it('keeps questionnaire order and groups open-end boxes as one open question', () => {
    const outline = questionnaireOutline(
      [
        { name: 'region', label: 'Region' },
        {
          name: 'q_12_1',
          label: 'Can you share some of your favourite sources - 1',
          type: 'string',
        },
        {
          name: 'q_12_2',
          label: 'Can you share some of your favourite sources - 2',
          type: 'string',
        },
        {
          name: 'q_12_3',
          label: 'Can you share some of your favourite sources - 3',
          type: 'string',
        },
        { name: 'q_9_1_1', label: 'Source A - Price' },
        { name: 'q_9_1_2', label: 'Source A - Speed' },
        { name: 'q_9_2_1', label: 'Source B - Price' },
        { name: 'q_9_2_2', label: 'Source B - Speed' },
      ],
      [
        {
          id: 'q_9',
          name: 'Sources grid',
          label: 'Sources grid',
          kind: 'grid',
          columns: ['q_9_1_1', 'q_9_1_2', 'q_9_2_1', 'q_9_2_2'],
        },
        {
          id: 'q_12',
          name: 'Can you share some of your favourite sources',
          label: 'Can you share some of your favourite sources',
          kind: 'group',
          structure: 'open_end',
          columns: ['q_12_1', 'q_12_2', 'q_12_3'],
        },
      ],
      { kinds: { region: 'single' } }
    );
    expect(outline.map(item => item.kind)).toEqual(['single', 'open', 'grid']);
    expect(outline.map(item => item.label)).toEqual([
      'Region',
      'Can you share some of your favourite sources',
      'Sources grid',
    ]);
    expect(outline[1].columns).toEqual(['q_12_1', 'q_12_2', 'q_12_3']);
  });

  it('keeps rebased NET copies and the raw open end out of the theme picker', () => {
    const { themeColumns, isCodedOpenEndColumn, openEndColumns } =
      jest.requireActual('./flow-columns');
    const question = 'Why did you give that satisfaction score?';
    const columns = [
      {
        name: 'sat_reason',
        label: question,
        type: 'string',
        // Coding stores the frame on the source so Edit code frame can find it.
        // That does not make the verbatim column a theme.
        codeframe: { source_text_column: 'sat_reason', codes: [] },
      },
      {
        name: 'aware_brewco_rebased',
        label: 'Aware of Brew & Co (rebased to NET)',
        type: 'categorical',
        multi_response: true,
      },
      {
        name: 'aware_daily_rebased',
        label: 'Aware of Daily Grind (rebased to NET)',
        type: 'categorical',
        multi_response: true,
      },
      {
        name: 'aware_bean_rebased',
        label: 'Aware of Bean There (rebased to NET)',
        type: 'categorical',
        multi_response: true,
      },
      {
        name: 'sat_reason_codes',
        label: `${question} themes (all mentioned)`,
        source_text_column: 'sat_reason',
        coded_multi: true,
        multi_response: true,
      },
      {
        name: 'sat_reason_themes_main',
        label: 'sat_reason themes (main theme)',
        source_text_column: 'sat_reason',
      },
    ];
    expect(isCodedOpenEndColumn(columns[0])).toBe(false);
    expect(isCodedOpenEndColumn(columns[1])).toBe(false);
    expect(openEndColumns(columns)).toEqual(['sat_reason']);
    const themes = themeColumns(columns);
    expect(themes.map((item: { value: string }) => item.value)).toEqual([
      'sat_reason_codes',
      'sat_reason_themes_main',
    ]);
    expect(themes.map((item: { label: string }) => item.label)).toEqual([question, question]);
    expect(themes.some((item: { label: string }) => /rebased to NET/i.test(item.label))).toBe(
      false
    );
    expect(
      themes.some((item: { label: string }) => item.label === 'sat_reason themes (main theme)')
    ).toBe(false);
  });

  it('offers coded open ends from stored provenance, not from the column name', () => {
    const { themeColumns } = jest.requireActual('./flow-columns');
    expect(
      themeColumns([
        {
          name: 'comments_codes',
          label: 'Codes for comments',
          source_text_column: 'comments',
          producing_operation: 'open_end_coding',
        },
        { name: 'Q7_codes', source_text_column: 'Q7', producing_operation: 'open_end_coding' },
        { name: 'region', label: 'Region' },
      ])
    ).toEqual([
      { value: 'comments_codes', label: 'comments' },
      { value: 'Q7_codes', label: 'Q7' },
    ]);
  });

  it('offers agent-coded *_themes columns and metadata-coded frames', () => {
    const { themeColumns, isCodedOpenEndColumn, sourceTextColumnFor } =
      jest.requireActual('./flow-columns');
    const columns = [
      {
        name: 'sat_reason_themes',
        label: 'Why did you give that satisfaction score? themes',
        source_text_column: 'sat_reason',
        coded_multi: true,
      },
      { name: 'sat_reason', label: 'Why did you give that satisfaction score?' },
      {
        name: 'notes_coded',
        label: 'Notes themes',
        source_text_column: 'notes',
        codeframe: { source_text_column: 'notes', codes: [] },
      },
      { name: 'region', label: 'Region' },
    ];
    expect(themeColumns(columns)).toEqual([
      { value: 'sat_reason_themes', label: 'Why did you give that satisfaction score?' },
      { value: 'notes_coded', label: 'Notes' },
    ]);
    expect(isCodedOpenEndColumn(columns[0])).toBe(true);
    expect(isCodedOpenEndColumn(columns[3])).toBe(false);
    expect(sourceTextColumnFor(columns[0], columns)).toBe('sat_reason');
    expect(sourceTextColumnFor({ name: 'open_end_codes' }, columns)).toBe('open_end_codes');
  });

  it('does not treat a raw open end as coded because of its label', () => {
    const { isCodedOpenEndColumn, themeColumns } = jest.requireActual('./flow-columns');
    expect(
      isCodedOpenEndColumn({
        name: 'parking',
        label: 'Codes for parking',
      })
    ).toBe(false);
    expect(
      isCodedOpenEndColumn({
        name: 'visit',
        label: 'Visit themes',
      })
    ).toBe(false);
    expect(
      themeColumns([
        { name: 'parking', label: 'Codes for parking' },
        { name: 'visit', label: 'Visit themes' },
        {
          name: 'notes',
          label: 'Notes',
          source_text_column: 'parking',
          coded_multi: true,
        },
      ])
    ).toEqual([{ value: 'notes', label: 'Notes' }]);
  });

  it('recognises coded columns from provenance when the name is ordinary', () => {
    const { isCodedOpenEndColumn, isMainThemeColumn, themeColumns } =
      jest.requireActual('./flow-columns');
    expect(isMainThemeColumn({ first_theme_of: 'feedback' })).toBe(true);
    expect(isMainThemeColumn({ producing_operation: 'first_theme' })).toBe(true);
    expect(isMainThemeColumn({ coded_multi: true, first_theme_of: 'feedback' })).toBe(false);
    expect(
      isCodedOpenEndColumn({
        name: 'coded_feedback',
        label: 'What stood out?',
        source_text_column: 'feedback',
        first_theme_of: 'feedback',
      })
    ).toBe(true);
    expect(
      isCodedOpenEndColumn({
        name: 'coded_short',
        label: 'Anything else?',
        source_text_column: 'short_oe',
        coded_multi: true,
      })
    ).toBe(true);
    expect(
      isCodedOpenEndColumn({
        name: 'plain_score',
        label: 'Overall score',
      })
    ).toBe(false);
    const themes = themeColumns([
      {
        name: 'feedback_themes',
        label: 'What stood out? themes (all mentioned)',
        source_text_column: 'feedback',
        coded_multi: true,
      },
      {
        name: 'feedback_themes_main',
        label: 'What stood out? themes (main theme)',
        source_text_column: 'feedback',
      },
      {
        name: 'nps_first_theme',
        label: 'Why that score? themes (main theme)',
        source_text_column: 'nps_reason',
      },
    ]);
    expect(themes.map((item: { value: string }) => item.value)).toEqual([
      'feedback_themes',
      'feedback_themes_main',
      'nps_first_theme',
    ]);
  });

  it('gives single and multi theme columns distinct outline titles', () => {
    const {
      questionnaireOutline: outlineFn,
      outlineCodedThemeLabel,
      tableStubPickerOptions,
      isCodedMultiThemeColumn,
    } = jest.requireActual('./flow-columns');
    const stem = 'Why did you give that satisfaction score?';
    const shared = `${stem} themes`;
    const bothAllMentioned = `${stem} themes (all mentioned)`;
    expect(
      outlineCodedThemeLabel({
        name: 'sat_reason_themes',
        label: shared,
        coded_multi: true,
        source_text_column: 'sat_reason',
      })
    ).toBe(`${stem} themes (all mentioned)`);
    expect(
      outlineCodedThemeLabel({
        name: 'sat_reason_first_theme',
        label: shared,
        source_text_column: 'sat_reason',
        first_theme_of: 'sat_reason',
      })
    ).toBe(`${stem} themes (main theme)`);
    // Column type (kind) wins over a shared ``_themes`` name and a wrong stored label.
    expect(
      isCodedMultiThemeColumn(
        {
          name: 'feedback_themes',
          label: bothAllMentioned,
          source_text_column: 'feedback',
        },
        'single'
      )
    ).toBe(false);
    expect(
      outlineCodedThemeLabel(
        {
          name: 'feedback_themes',
          label: 'What stood out? themes (all mentioned)',
          source_text_column: 'feedback',
        },
        'single'
      )
    ).toBe('What stood out? themes (main theme)');
    expect(
      outlineCodedThemeLabel(
        {
          name: 'nps_comment_codes',
          label: 'Any other comments? themes (all mentioned)',
          coded_multi: true,
          source_text_column: 'nps_comment',
        },
        'multi'
      )
    ).toBe('Any other comments? themes (all mentioned)');
    expect(
      outlineCodedThemeLabel(
        {
          name: 'brand_like_themes',
          label: 'What do you like about the brand? themes',
          source_text_column: 'brand_like',
        },
        'single'
      )
    ).toBe('What do you like about the brand? themes (main theme)');
    const outline = outlineFn(
      [
        { name: 'sat_reason', label: stem, type: 'string' },
        {
          name: 'sat_reason_themes',
          label: bothAllMentioned,
          coded_multi: true,
          multi_response: true,
          source_text_column: 'sat_reason',
        },
        {
          // Same ``_themes`` suffix and identical stored label; kind alone separates them.
          name: 'sat_reason_themes_main',
          label: bothAllMentioned,
          source_text_column: 'sat_reason',
          first_theme_of: 'sat_reason',
        },
      ],
      [],
      {
        kinds: {
          sat_reason: 'open',
          sat_reason_themes: 'multi',
          sat_reason_themes_main: 'single',
        },
      }
    );
    expect(outline.map((item: { label: string }) => item.label)).toEqual([stem]);
    const themeLabels = { Price: 'Price', Taste: 'Taste', Service: 'Service' };
    const stubs = tableStubPickerOptions(
      [
        {
          name: 'sat_reason_themes',
          label: bothAllMentioned,
          coded_multi: true,
          multi_response: true,
          source_text_column: 'sat_reason',
          value_labels: themeLabels,
        },
        {
          name: 'sat_reason_themes_main',
          label: bothAllMentioned,
          source_text_column: 'sat_reason',
          value_labels: themeLabels,
        },
      ],
      [],
      []
    );
    // Without explicit kinds, multi flags vs labelled single still separate the titles.
    expect(stubs.map(item => item.label)).toEqual([]);
  });
});

describe('question kind', () => {
  it('reads the type from labels, values, and response sets', () => {
    const { questionKind } = jest.requireActual('./flow-columns');
    expect(questionKind({ name: 'aware', type: 'numeric' }, [0, 1, 1, 0])).toBe('single');
    expect(questionKind({ name: 'likes', type: 'numeric' }, [1, 2, 5, 4, 3])).toBe('scale 1-5');
    expect(questionKind({ name: 'nps', type: 'numeric' }, [0, 7, 10, 9, 3])).toBe('scale 0-10');
    expect(questionKind({ name: 'region', type: 'numeric' }, [1, 2, 2, 1])).toBe('single');
    expect(questionKind({ name: 'wave', type: 'string' }, ['a', 'b', 'a', 'b', 'a'])).toBe(
      'single'
    );
    expect(questionKind({ name: 'why', type: 'string' }, ['too dear', 'staff', 'slow'])).toBe(
      'open'
    );
    expect(questionKind({ name: 'gender', type: 'string', n_unique: 2, n_rows: 400 }, [])).toBe(
      'single'
    );
    expect(questionKind({ name: 'comment', type: 'string', n_unique: 180, n_rows: 400 }, [])).toBe(
      'open'
    );
    expect(questionKind({ name: 'q5_1', type: 'numeric' }, [1], new Set(['q5_1']))).toBe('multi');
    expect(questionKind({ name: 'weight', type: 'numeric' }, [0.8, 1.2, 1.1])).toBe('numeric');
  });

  it('keeps labelled nominals as single choice, not a rating scale', () => {
    const { questionKind } = jest.requireActual('./flow-columns');
    const regionLabels = {
      '1': 'North',
      '2': 'South',
      '3': 'East',
      '4': 'West',
      '5': 'Central',
    };
    expect(
      questionKind(
        {
          name: 'region',
          type: 'numeric',
          measure: 'nominal',
          value_labels: regionLabels,
        },
        [1, 2, 3, 4, 5]
      )
    ).toBe('single');
    expect(
      questionKind(
        {
          name: 'region',
          type: 'numeric',
          measure: 'scale',
          value_labels: regionLabels,
        },
        [1, 2, 3, 4, 5]
      )
    ).toBe('single');
    expect(
      questionKind(
        {
          name: 'profession',
          type: 'numeric',
          value_labels: {
            '1': 'GP',
            '2': 'Nurse',
            '3': 'Pharmacist',
            '4': 'Dietitian',
            '5': 'Specialist',
            '6': 'Other clinician',
            '7': 'Prefer not to say',
          },
        },
        [1, 2, 3, 4, 5, 6, 7]
      )
    ).toBe('single');
    expect(
      questionKind(
        {
          name: 'agree',
          type: 'numeric',
          measure: 'ordinal',
          value_labels: {
            '1': 'Strongly disagree',
            '2': 'Disagree',
            '3': 'Neither',
            '4': 'Agree',
            '5': 'Strongly agree',
          },
        },
        [1, 2, 3, 4, 5]
      )
    ).toBe('scale 1-5');
    expect(
      questionKind(
        { name: 'why', type: 'numeric', measure: 'nominal', n_unique: 200, n_rows: 300 },
        []
      )
    ).not.toBe('numeric');
  });

  it('types unlabelled free-text open ends as open, not single, even with a sparse preview', () => {
    const { questionKind } = jest.requireActual('./flow-columns');
    expect(
      questionKind(
        {
          name: 'sat_reason',
          label: 'Why did you give that satisfaction score?',
          type: 'string',
          measure: 'nominal',
          n_unique: 80,
          n_rows: 200,
        },
        ['ok', 'ok', 'fine', 'ok']
      )
    ).toBe('open');
    expect(
      questionKind(
        { name: 'gender', type: 'string', measure: 'nominal', n_unique: 2, n_rows: 200 },
        ['a', 'b', 'a', 'b']
      )
    ).toBe('single');
  });

  it('keeps Coffee spend numeric and the satisfaction reason open on a 60-row page', () => {
    const { questionKind } = jest.requireActual('./flow-columns');
    const spend = Array.from({ length: 60 }, (_, index) => 8.5 + index * 0.73);
    const reasons = [
      'Staff seem rushed',
      'Nice place to sit and work',
      'Not enough seating',
      'Consistent quality',
      'Decent oat milk options',
      'Friendly staff',
      'Queues are too long',
      'Too expensive for what it is',
      'Coffee is always good',
      'Convenient location near work',
      'Prices went up again',
    ];
    const reasonPage = Array.from({ length: 60 }, (_, index) =>
      index % 3 === 0 ? '' : reasons[index % reasons.length]
    );
    expect(
      questionKind(
        {
          name: 'spend_month',
          label: 'Monthly spend on coffee out of home (GBP)',
          type: 'numeric',
          measure: 'scale',
          n_unique: 757,
          n_rows: 800,
        },
        spend
      )
    ).toBe('numeric');
    expect(
      questionKind(
        {
          name: 'sat_reason',
          label: 'Why did you give that satisfaction score?',
          type: 'string',
          measure: 'nominal',
          n_rows: 800,
        },
        reasonPage
      )
    ).toBe('open');
    expect(
      questionKind(
        {
          name: 'nps_brewco',
          label: 'How likely are you to recommend Brew & Co to a friend? (0-10)',
          type: 'numeric',
          measure: 'scale',
          n_unique: 12,
          n_rows: 800,
        },
        [6, 10, 8, 7, 10, 6, 8, 7, 3, 9, 5, 4]
      )
    ).toMatch(/^scale /);
  });
});

describe('outline weights and multi stems', () => {
  it('sets weight columns aside and does not list them as questions', () => {
    const { questionnaireOutline: outlineFn, looksLikeWeightColumn } =
      jest.requireActual('./flow-columns');
    expect(looksLikeWeightColumn({ name: 'wgt', label: 'Design weight', role: 'weight' })).toBe(
      true
    );
    expect(looksLikeWeightColumn({ name: 'wgt', label: 'Design weight' })).toBe(false);
    const outline = outlineFn(
      [
        { name: 'region', label: 'Region' },
        { name: 'wgt', label: 'Design weight', type: 'numeric', role: 'weight' },
        { name: 'score', label: 'Score', type: 'numeric' },
        { name: 'age_split', label: 'Age split', column_kind: 'user_variable' },
      ],
      []
    );
    expect(outline.map((item: { label: string }) => item.label)).toEqual([
      'Region',
      'Score',
      'Age split',
    ]);
  });

  it('shows a proper multi-set stem with brands when the stored label is a fragment', () => {
    const { questionnaireOutline: outlineFn } = jest.requireActual('./flow-columns');
    const outline = outlineFn(
      [
        { name: 'a1', label: 'Have you heard of Brew & Co' },
        { name: 'a2', label: 'Have you heard of Daily Grind' },
        { name: 'a3', label: 'Have you heard of Bean There' },
      ],
      [
        {
          id: 'aware',
          name: 'have you heard of',
          label: 'have you heard of',
          kind: 'multiple_response',
          columns: ['a1', 'a2', 'a3'],
          items: [
            { column: 'a1', label: 'Brew & Co' },
            { column: 'a2', label: 'Daily Grind' },
            { column: 'a3', label: 'Bean There' },
          ],
        },
      ]
    );
    expect(outline).toHaveLength(1);
    expect(outline[0].kind).toBe('multi');
    expect(outline[0].label).toBe('Have you heard of…? (Brew & Co, Daily Grind, Bean There)');
  });

  it('does not show a joined question-mark title in the Tables picker (TEN-253 C10)', () => {
    const { tableStubPickerOptions } = jest.requireActual(
      './flow-columns'
    ) as typeof import('./flow-columns');
    const stubs = tableStubPickerOptions(
      [
        { name: 'aware_brewco', label: 'Have you heard of Brew & Co?' },
        { name: 'aware_dailygrind', label: 'Have you heard of Daily Grind?' },
        { name: 'aware_beanthere', label: 'Have you heard of Bean There?' },
        { name: 'region', label: 'Region' },
      ],
      [
        {
          id: 'aware',
          name: 'aware',
          label: 'Have you heard of…? (Brew & Co?, Daily Grind?, Bean There?)',
          kind: 'multiple_response',
          columns: ['aware_brewco', 'aware_dailygrind', 'aware_beanthere'],
          items: [
            { column: 'aware_brewco', label: 'Brew & Co?' },
            { column: 'aware_dailygrind', label: 'Daily Grind?' },
            { column: 'aware_beanthere', label: 'Bean There?' },
          ],
        },
      ],
      []
    );
    const aware = stubs.find(
      item => item.value === 'aware' || item.label.toLowerCase().includes('heard')
    );
    expect(aware?.label).toBeTruthy();
    expect(aware?.label).not.toMatch(/Brew & Co\?/);
    expect(aware?.label).not.toMatch(/Daily Grind\?/);
    expect(aware?.label).not.toMatch(/Bean There\?/);
    expect(aware?.label?.toLowerCase()).toContain('have you heard of');
  });

  it('keeps Choice + PI set titles plain on the Details outline', () => {
    const { questionnaireOutline: outlineFn } = jest.requireActual('./flow-columns');
    const outline = outlineFn(
      [
        { name: 'md1', label: 'MaxDiff task 1: item 1 shown' },
        { name: 'md2', label: 'MaxDiff task 1: most important' },
        { name: 'cbc1', label: 'CBC task 1 option 1: brand' },
        { name: 'cbc2', label: 'CBC task 1: which option would you choose?' },
        { name: 'gg1', label: 'Gabor-Granger: would you buy at £1.49?' },
        { name: 'gg2', label: 'Gabor-Granger: would you buy at £1.99?' },
        { name: 'pi1', label: 'How likely would you be to buy Concept A?' },
        { name: 'pi2', label: 'How likely would you be to buy Concept B?' },
        { name: 'pi3', label: 'How likely would you be to buy Concept C?' },
      ],
      [
        {
          id: 'maxdiff',
          name: 'MaxDiff task',
          label: 'MaxDiff task',
          kind: 'grid',
          columns: ['md1', 'md2'],
          items: [
            { column: 'md1', label: 'MaxDiff task 1 - item 1 shown' },
            { column: 'md2', label: 'MaxDiff task 1 - most important' },
          ],
        },
        {
          id: 'cbc1',
          name: 'CBC task 1',
          label: 'CBC task 1',
          kind: 'grid',
          columns: ['cbc1', 'cbc2'],
          items: [
            { column: 'cbc1', label: 'CBC task 1 option 1 - brand' },
            { column: 'cbc2', label: 'CBC task 1 - which option would you choose?' },
          ],
        },
        {
          id: 'gabor',
          name: 'Gabor-Granger',
          label: 'Gabor-Granger',
          kind: 'multiple_response',
          columns: ['gg1', 'gg2'],
          items: [
            { column: 'gg1', label: 'would you buy at £1.49?' },
            { column: 'gg2', label: 'would you buy at £1.99?' },
          ],
        },
        {
          id: 'pi',
          name: 'How likely would you be to buy Concept',
          label: 'How likely would you be to buy Concept',
          kind: 'group',
          columns: ['pi1', 'pi2', 'pi3'],
          items: [
            { column: 'pi1', label: 'A?' },
            { column: 'pi2', label: 'B?' },
            { column: 'pi3', label: 'C?' },
          ],
        },
      ]
    );
    const labels = outline.map((item: { label: string }) => item.label);
    expect(labels).toEqual([
      'MaxDiff task',
      'CBC task 1',
      'Gabor-Granger',
      'How likely would you be to buy Concept',
    ]);
    expect(labels.join(' ')).not.toMatch(/…\?/);
    expect(labels.join(' ')).not.toMatch(/Likely would be/);
    expect(labels.join(' ')).not.toMatch(/Maxdiff|Cbc/);
  });
});

describe('id columns', () => {
  it('skips a column the API record marks as an id', () => {
    const { isIdColumn } = jest.requireActual('./flow-columns');
    expect(isIdColumn({ name: 'case_key', column_kind: 'id' })).toBe(true);
    expect(isIdColumn({ name: 'resp_id' })).toBe(false);
    expect(isIdColumn({ name: 'region', column_kind: 'raw_question' })).toBe(false);
    expect(isIdColumn('_row_uid')).toBe(true);
  });
});

describe('outline linked other-choice and full stems', () => {
  it('hides Data Preparation flag columns from the questionnaire outline', () => {
    const outline = questionnaireOutline(
      [
        { name: 'region', label: 'Region' },
        {
          name: 'prep_quality',
          label: 'Share of quality checks failed',
          role: 'helper',
          folder: 'Data Preparation',
        },
        {
          name: 'prep_decision',
          label: 'Quality decision (keep, review, or remove)',
          role: 'helper',
          folder: 'Data Preparation',
        },
      ],
      [
        {
          id: 'data_preparation',
          name: 'Data Preparation',
          label: 'Data Preparation',
          kind: 'group',
          columns: ['prep_quality', 'prep_decision'],
        },
      ]
    );
    expect(outline.map(item => item.label)).toEqual(['Region']);
  });

  it('hides id columns and linked Other Choice text from the outline', () => {
    const outline = questionnaireOutline(
      [
        { name: 'Respondent', label: 'Respondent', column_kind: 'id' },
        { name: 'pid', label: 'pid', column_kind: 'id' },
        { name: 'psid', label: 'psid', column_kind: 'id' },
        {
          name: 'q_5',
          label: 'Please select the profession you currently hold.',
        },
        {
          name: 'q_5_text',
          label: 'Please select the profession you currently hold. - Other Choice',
          type: 'string',
          linked_set: 'q_5',
          role: 'helper',
        },
        {
          name: 'q_3_1',
          label: 'Which of the following best describes your race and ethnic background? - Asian',
        },
        {
          name: 'q_3_2',
          label: 'Which of the following best describes your race and ethnic background? - Black',
        },
      ],
      [
        {
          id: 'q_3',
          name: 'Which of the following best describes your race and ethnic background?',
          label: 'Which of the following best describes your race and ethnic background?',
          kind: 'multiple_response',
          columns: ['q_3_1', 'q_3_2'],
        },
      ],
      { kinds: { q_5: 'single' } }
    );
    expect(outline.map(item => item.label)).toEqual([
      'Please select the profession you currently hold.',
      'Which of the following best describes your race and ethnic background?',
    ]);
    expect(outline[1].kind).toBe('multi');
  });

  it('infers brand-prefix grids from the shared question suffix, not each brand', () => {
    const {
      axisOrientation,
      sharedAxisStem,
      questionnaireOutline: outlineFn,
    } = jest.requireActual('./flow-columns') as typeof import('./flow-columns');
    const shared = 'read or used in the last 30 days (any platform)';
    const labels = [`Alpha Brand: ${shared}`, `Beta Brand: ${shared}`, `Gamma Brand: ${shared}`];
    expect(axisOrientation(labels)).toBe('right_stem');
    expect(sharedAxisStem(labels)).toBe(shared);
    const outline = outlineFn(
      [
        { name: 'read_alpha', label: labels[0] },
        { name: 'read_beta', label: labels[1] },
        { name: 'read_gamma', label: labels[2] },
        { name: 'region', label: 'Region' },
      ],
      [],
      { kinds: { region: 'single' } }
    );
    expect(outline.map(item => item.label)).toEqual([
      'Read or used in the last 30 days (any platform)',
      'Region',
    ]);
    expect(outline[0].kind).toBe('multi');
    expect(outline[0].columns).toEqual(['read_alpha', 'read_beta', 'read_gamma']);
  });

  it('infers identical slash-joined brand labels as one multi stub (TEN-246)', () => {
    const { questionnaireOutline: outlineFn, tableStubPickerOptions } = jest.requireActual(
      './flow-columns'
    ) as typeof import('./flow-columns');
    const stem = 'Read or visited in last 30 days';
    const brands = [
      'Northern Herald',
      'Coastal Courier',
      'Prairie Post',
      'Summit Tribune',
      'Harbor Gazette',
    ];
    const slash = `${stem}: ${brands.join(' / ')}`;
    const columns = brands.map((brand, index) => ({
      name: `title_${index}`,
      label: slash,
    }));
    const outline = outlineFn([...columns, { name: 'region', label: 'Region' }], [], {
      kinds: { region: 'single' },
    });
    expect(outline.map(item => item.label)).toEqual([stem, 'Region']);
    expect(outline[0].kind).toBe('multi');
    expect(outline[0].columns).toEqual(columns.map(column => column.name));
    const stubs = tableStubPickerOptions([...columns, { name: 'region', label: 'Region' }], []);
    expect(stubs[0].value).toBe(stem);
    expect(stubs[0].label).toBe(stem);
    expect(stubs.map(item => item.label)).toContain(stem);
    expect(stubs.length).toBe(1); // region alone without kinds may be open and dropped
  });

  it('groups tilde reach labels with bracket qualifiers and searches item labels (TEN-246)', () => {
    const {
      labelAxisParts,
      questionnaireOutline: outlineFn,
      tableStubPickerOptions,
    } = jest.requireActual('./flow-columns') as typeof import('./flow-columns');
    expect(labelAxisParts('Metro Ledger (Brand) (Total Reach) ~ Past 30 days reach')).toEqual([
      'Metro Ledger (Brand) (Total Reach)',
      'Past 30 days reach',
    ]);
    const titles = [
      'Northern Herald (Total Reach) ~ Past 30 days reach',
      'Coastal Courier (Total Reach) ~ Past 30 days reach',
      'Prairie Post (Total Reach) ~ Past 30 days reach',
      'Summit Tribune (Total Reach) ~ Past 30 days reach',
      'Harbor Gazette (Total Reach) ~ Past 30 days reach',
      'Metro Ledger (Brand) (Total Reach) ~ Past 30 days reach',
      'Capital Wire (Digital, Markets, Businessweek) (Total Reach) ~ Past 30 days reach',
      'River Times (Total Reach) ~ Past 30 days reach',
      'Valley Journal (Total Reach) ~ Past 30 days reach',
      'Sunday Harbor (Total Reach) ~ Past 30 days reach',
      'Eastern Telegraph (Total Reach) ~ Past 30 days reach',
      'Western Guardian (UK) (Total Reach) ~ Past 30 days reach',
    ];
    const columns = titles.map((label, index) => ({ name: `reach_${index}`, label }));
    const outline = outlineFn(columns, []);
    expect(outline).toHaveLength(1);
    expect(outline[0].kind).toBe('multi');
    expect(outline[0].columns).toHaveLength(12);
    expect(outline[0].label.toLowerCase()).toContain('past 30 days reach');
    expect(outline[0].keywords).toMatch(/Metro Ledger \(Brand\)/);
    expect(outline[0].keywords).toMatch(/Western Guardian \(UK\)/);
    const stubs = tableStubPickerOptions(columns, []);
    expect(stubs).toHaveLength(1);
    expect(stubs[0].keywords).toMatch(/Capital Wire \(Digital, Markets, Businessweek\)/);
  });
});

describe('TEN-41 person-facing labels', () => {
  it('strips survey codes from picker outline labels', () => {
    expect(stripSurveyCodeBrackets('Job title (S4)')).toBe('Job title');
    expect(stripSurveyCodeBrackets('Personal interests (I1)')).toBe('Personal interests');
    expect(stripSurveyCodeBrackets('Own a luxury watch (L4)')).toBe('Own a luxury watch');
    expect(stripSurveyCodeBrackets('Total (A)')).toBe('Total (A)');
    expect(cleanPersonLabel('Outlook on finances (A5)')).toBe('Outlook on finances');

    const outline = questionnaireOutline(
      [
        { name: 's4', label: 'Job title (S4)' },
        { name: 'i1_golf', label: 'Golf ~ Personal interests (I1)' },
        { name: 'l4', label: 'Own a luxury watch (L4)' },
      ],
      []
    );
    const labels = outline.map(item => item.label);
    expect(labels).toContain('Job title');
    expect(labels.some(label => label.includes('(S4)'))).toBe(false);
    expect(labels.some(label => /\([A-Z]\d/.test(label))).toBe(false);
  });

  it('strips structural Brand / Total Reach tags from item wording', () => {
    expect(stripStructuralItemQualifiers('Metro Ledger (Brand) (Total Reach)')).toBe(
      'Metro Ledger'
    );
    expect(stripStructuralItemQualifiers('Western Guardian (UK) (Total Reach)')).toBe(
      'Western Guardian (UK)'
    );
    expect(
      stripStructuralItemQualifiers('Capital Wire (Digital, Markets, Businessweek) (Total Reach)')
    ).toBe('Capital Wire (Digital, Markets, Businessweek)');
    expect(cleanPersonLabel('Harbor Gazette (Brand) (Total Reach)')).toBe('Harbor Gazette');
  });

  it('TEN-276: a combined audience name keeps every ~ part', () => {
    const cases = [
      'Aurora Daily ~ Past 30 days or Harbor Gazette ~ Past 30 days',
      'Senior leader or Buyer ~ Any purchase decision ~ Past 12 months',
      'Alpha ~ Last 7 days, Beta ~ Last 7 days',
    ];
    for (const label of cases) {
      expect(cleanPersonLabel(label)).toBe(label);
    }
    expect(cleanPersonLabel('Aurora Daily ~ Past 30 days')).toBe('Aurora Daily');
  });

  it('strips period / reach tails from Brand ~ stem labels on pickers', () => {
    expect(cleanPersonLabel('Aurora Daily (Brand) (Total Reach) ~ Past 30 days reach')).toBe(
      'Aurora Daily'
    );
    expect(cleanPersonLabel('Not Harbor Wire (Total Reach) ~ Past 30 days reach')).toBe(
      'Not Harbor Wire'
    );
    expect(cleanPersonLabel('Cedar Press ~ Last 7 days reach')).toBe('Cedar Press');
    expect(cleanPersonLabel('Past 30 days reach, Beta Weekly (any platform)')).toBe('Beta Weekly');
    // Non-period tilde stems stay (item ~ question), aside from survey codes.
    expect(cleanPersonLabel('Golf ~ Personal interests (I1)')).toBe('Golf ~ Personal interests');
  });

  it('TEN-276 C2: plainGridLabel never leaves a tilde or survey code on footers', () => {
    const { plainCompoundPersonLabel, plainGridLabel } = jest.requireActual('./flow-columns');
    const shapes = [
      'Business decision maker ~ Any business purchase decision (B2)',
      'Buyer ~ Any purchase decision (B2)',
      'Finance ~ Involved in business purchase decisions (P3)',
      'Owns the business ~ Company ownership (O1)',
      'Harbor Gazette ~ Past 30 days reach (any platform)',
      'C-suite executives [NET]',
    ];
    for (const raw of shapes) {
      const plain = plainGridLabel(raw);
      expect(plain).toBeTruthy();
      expect(plain).not.toContain(' ~ ');
      expect(plain).not.toMatch(/\((B2|P3|O1)\)/);
      expect(plain).not.toMatch(/\[NET\]/i);
      const joined = plainCompoundPersonLabel(`Leaders or ${raw}`);
      expect(joined).not.toContain(' ~ ');
      expect(joined).toContain('Leaders or ');
    }
  });

  it('opens the Themes screen on the newest main-theme column', () => {
    const { defaultThemeColumn } = jest.requireActual('./flow-columns');
    // Both roles present: the main theme wins, and the later question wins.
    expect(
      defaultThemeColumn([
        {
          name: 'a_themes',
          label: 'A themes (all mentioned)',
          coded_multi: true,
          source_text_column: 'a',
        },
        {
          name: 'a_themes_main',
          label: 'A themes (main theme)',
          source_text_column: 'a',
          first_theme_of: 'a',
        },
        { name: 'region', label: 'Region' },
        {
          name: 'b_first_theme',
          label: 'B first theme',
          source_text_column: 'b',
          first_theme_of: 'b',
        },
        { name: 'b_codes', label: 'B themes', coded_multi: true, source_text_column: 'b' },
      ])
    ).toBe('b_first_theme');
    // Only an all-mentioned column: open on it rather than an empty pane.
    expect(
      defaultThemeColumn([
        { name: 'region', label: 'Region' },
        { name: 'why_themes', label: 'Why themes', coded_multi: true, source_text_column: 'why' },
      ])
    ).toBe('why_themes');
    // A role label alone marks the main theme.
    expect(
      defaultThemeColumn([
        {
          name: 'x_codes',
          label: 'X themes (all mentioned)',
          coded_multi: true,
          source_text_column: 'x',
        },
        {
          name: 'x_main',
          label: 'X themes (main theme)',
          source_text_column: 'x',
          first_theme_of: 'x',
        },
      ])
    ).toBe('x_main');
    // No coded open end: nothing to open.
    expect(defaultThemeColumn([{ name: 'region', label: 'Region' }])).toBe('');
  });
});
