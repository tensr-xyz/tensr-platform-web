import {
  composerRecipeOptions,
  recipeSentLabels,
  normalizeRecipeReferenceFiles,
  normalizeTableDefaults,
  tableDefaultsSummary,
  recipeOpsFromRuns,
  recipeRunMessage,
  recipesUsedLines,
  recipeStepLabels,
  standingInstructionsBlock,
} from '@/lib/recipe-instructions';

describe('recipe standing instructions', () => {
  it('keeps labelled reference files only', () => {
    expect(normalizeRecipeReferenceFiles('nope')).toEqual([]);
    expect(
      normalizeRecipeReferenceFiles([
        { label: ' Brand voice ', filename: 'voice.pdf' },
        { filename: 'prior.xlsx' },
        { note: 'orphan' },
      ])
    ).toEqual([
      { label: 'Brand voice', filename: 'voice.pdf' },
      { label: 'prior.xlsx', filename: 'prior.xlsx' },
    ]);
  });

  it('builds a standing-instructions block for leads and reports', () => {
    expect(standingInstructionsBlock(null)).toBe('');
    expect(
      standingInstructionsBlock({
        when_to_use: 'Every lead',
        instructions: 'Sentence case titles. Cite tables, not codes.',
        reference_files: [{ label: 'Brand voice' }],
      })
    ).toBe(
      [
        'When to use: Every lead',
        'Sentence case titles. Cite tables, not codes.',
        'Reference files: Brand voice.',
      ].join('\n\n')
    );
  });

  it('labels recipe steps for the editor without codes', () => {
    expect(recipeStepLabels(null)).toEqual([]);
    expect(
      recipeStepLabels([
        { op: 'import', role: 'survey' },
        { op: 'weight', method: 'rake' },
        { op: 'analysis', analysis_type: 'frequencies' },
        { op: 'analysis', analysis_type: 'banner_table', title: 'Awareness funnel by region' },
      ])
    ).toEqual(['Weight to targets', 'Frequencies', 'Awareness funnel by region']);
  });
});

describe('recipes saved from a run', () => {
  const frequencies = (extra: Record<string, unknown> = {}) => ({
    op: 'frequencies',
    body: { columns: ['q1'], dataset_id: 'ds-1', ...extra },
  });

  it('keeps a repeated table once and drops the file id', () => {
    const ops = recipeOpsFromRuns([frequencies(), frequencies(), null, { body: {} }]);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toEqual({
      op: 'analysis',
      analysis_type: 'frequencies',
      input: 'survey',
      body: { columns: ['q1'] },
    });
  });

  it('treats key order as the same step and different settings as different steps', () => {
    const reordered = [
      { op: 'banner_table', body: { a: 1, b: { y: 2, x: 1 } } },
      { op: 'banner_table', body: { b: { x: 1, y: 2 }, a: 1 } },
      { op: 'banner_table', body: { a: 1, b: { x: 1, y: 3 } } },
      { op: 'nps', body: { a: 1, b: { x: 1, y: 2 } } },
    ];
    expect(recipeOpsFromRuns(reordered).map(step => step.analysis_type)).toEqual([
      'banner_table',
      'banner_table',
      'nps',
    ]);
    expect(recipeOpsFromRuns([])).toEqual([]);
  });

  it('tells a weighted step from an unweighted one of the same kind', () => {
    const steps = recipeOpsFromRuns([frequencies(), frequencies({ weight_column: 'wt' })]);
    expect(recipeStepLabels(steps)).toEqual([
      expect.stringMatching(/\(unweighted\)$/),
      expect.stringMatching(/\(weighted\)$/),
    ]);
    const other = recipeOpsFromRuns([
      frequencies({ weight_column: 'a' }),
      frequencies({ weight_column: 'b' }),
    ]);
    expect(recipeStepLabels(other).every(label => !/weighted/.test(label))).toBe(true);
    expect(recipeStepLabels(recipeOpsFromRuns([frequencies()])).join('')).not.toMatch(/weighted/);
  });
});

describe('which recipe was used', () => {
  it('names the house style and the chosen recipe, and skips rows without a name', () => {
    expect(recipesUsedLines(undefined)).toEqual([]);
    expect(
      recipesUsedLines([
        { recipe_id: 'a', name: 'Agency voice', role: 'house_style' },
        { recipe_id: 'b', name: ' NPS by group ', role: 'chosen' },
        { recipe_id: 'c', name: '  ' },
        null,
      ])
    ).toEqual(['House style: Agency voice', 'Used recipe: NPS by group']);
  });

  it('asks the assistant to follow the recipe by its name', () => {
    expect(recipeRunMessage('Wave update')).toContain('“Wave update”');
    expect(recipeRunMessage('  ')).toContain('this recipe');
  });
});

describe('recipe picker in the chat box', () => {
  const step = { op: 'analysis', analysis_type: 'frequencies' };
  const starterNames = [
    'Brand funnel and awareness',
    'Jobs to be done',
    'Needs and occasions',
    'Net Promoter Score',
    'Outlier and conflict detection',
    'Satisfaction drivers',
    'Tracker wave update',
    'Triggers and barriers',
    'Typologies and personas',
  ];

  it('lists recipes that have instructions or steps, by name, without the house style', () => {
    const cases: Array<[Parameters<typeof composerRecipeOptions>[0], string[]]> = [
      [null, starterNames],
      [
        [
          { recipe_id: 'b', name: 'Zed pack', instructions: 'Be brief.', when_to_use: 'Waves' },
          { recipe_id: 'a', name: 'Alpha', ops: [step], description: 'Tables' },
          { recipe_id: 'c', name: 'Empty', instructions: ' ' },
        ],
        ['Alpha', ...starterNames, 'Zed pack'],
      ],
      [
        [
          {
            recipe_id: 'h',
            name: 'Voice',
            instructions: 'Plain words.',
            applies_as_house_style: true,
          },
          { name: 'No id', instructions: 'x' },
          { recipe_id: 'n', name: ' ', instructions: 'x' },
          { recipe_id: 'k', name: 'Kept', instructions: 'x' },
        ],
        [
          'Brand funnel and awareness',
          'Jobs to be done',
          'Kept',
          'Needs and occasions',
          'Net Promoter Score',
          'Outlier and conflict detection',
          'Satisfaction drivers',
          'Tracker wave update',
          'Triggers and barriers',
          'Typologies and personas',
        ],
      ],
    ];
    for (const [recipes, names] of cases) {
      expect(composerRecipeOptions(recipes).map(item => item.name)).toEqual(names);
    }
  });

  it('uses when to use, then the description, as the hint', () => {
    const options = composerRecipeOptions([
      { recipe_id: '1', name: 'A', instructions: 'x', when_to_use: 'Any rating', description: 'd' },
      { recipe_id: '2', name: 'B', instructions: 'x', description: 'Only a description' },
      { recipe_id: '3', name: 'C', instructions: 'x' },
    ]);
    const byName = Object.fromEntries(options.map(item => [item.name, item.hint]));
    expect([byName.A, byName.B, byName.C]).toEqual(['Any rating', 'Only a description', '']);
  });

  it('lists starters that are not yet saved, and skips ones already added by name', () => {
    const starters = [
      { key: 'nps', name: 'Net Promoter Score', when_to_use: 'Any 0 to 10 recommend question.' },
      {
        key: 'satisfaction_drivers',
        name: 'Satisfaction drivers',
        description: 'What moves overall satisfaction.',
      },
      { key: 'brand_funnel', name: 'Brand funnel and awareness', description: 'Funnel stages.' },
    ];
    const withStarter = composerRecipeOptions(
      [{ recipe_id: 'saved', name: 'Net Promoter Score', instructions: 'Break by region.' }],
      starters
    );
    expect(withStarter.map(item => item.name)).toEqual(starterNames);
    expect(withStarter.find(item => item.name === 'Net Promoter Score')?.id).toBe('saved');
    expect(withStarter.find(item => item.name === 'Satisfaction drivers')?.id).toBe(
      'starter:satisfaction_drivers'
    );
    // Fallbacks keep every starter in the menu even when the API list is empty.
    const fallbackIds = [
      'starter:brand_funnel',
      'starter:jobs_to_be_done',
      'starter:needs_occasions',
      'starter:nps',
      'starter:outlier_conflict',
      'starter:satisfaction_drivers',
      'starter:tracker_wave_update',
      'starter:triggers_barriers',
      'starter:typologies_personas',
    ];
    expect(composerRecipeOptions([]).map(item => item.id)).toEqual(fallbackIds);
    expect(composerRecipeOptions([], starters).map(item => item.id)).toEqual(fallbackIds);
  });

  it('names the house style and the picked recipe as sent with the message', () => {
    const recipes = [
      {
        recipe_id: 'h',
        name: 'Agency voice',
        instructions: 'Plain.',
        applies_as_house_style: true,
      },
      { recipe_id: 'n', name: 'Net Promoter Score', instructions: 'Name the lowest group.' },
    ];
    expect(recipeSentLabels(recipes, null)).toEqual(['House style · Agency voice']);
    expect(recipeSentLabels(recipes, 'n')).toEqual([
      'House style · Agency voice',
      'Recipe · Net Promoter Score',
    ]);
    expect(recipeSentLabels(recipes, 'gone')).toEqual(['House style · Agency voice']);
    expect(recipeSentLabels([], 'n')).toEqual([]);
    expect(recipeSentLabels([], 'starter:satisfaction_drivers')).toEqual([
      'Recipe · Satisfaction drivers',
    ]);
    expect(recipeSentLabels(undefined, null)).toEqual([]);
  });

  it.each([
    [
      { decimal_places: 0, show_bases: true },
      { decimal_places: 0, show_bases: true },
    ],
    [{ decimal_places: '2' }, { decimal_places: 2 }],
    [{ decimal_places: 3, show_bases: false }, { decimal_places: 3 }],
    [{ decimal_places: 7, colour: 'red' }, {}],
    [{ decimal_places: 1.5, show_bases: 'yes' }, {}],
    [null, {}],
    ['0 decimals', {}],
  ])('keeps only the two table settings from %j', (raw, expected) => {
    expect(normalizeTableDefaults(raw)).toEqual(expected);
  });

  it.each([
    [{ decimal_places: 0 }, 'whole numbers'],
    [{ decimal_places: 1, show_bases: true }, '1 decimal place, bases shown'],
    [{ decimal_places: 3 }, '3 decimal places'],
    [{ show_bases: true }, 'bases shown'],
    [{}, ''],
  ])('describes %j as "%s"', (raw, text) => {
    expect(tableDefaultsSummary(raw)).toBe(text);
  });

  it('lets a recipe that only sets table defaults be picked for a message', () => {
    const recipes = [
      { recipe_id: 'a', name: 'Plain numbers', table_defaults: { decimal_places: 0 } },
      { recipe_id: 'b', name: 'Bases on', table_defaults: { show_bases: true } },
      { recipe_id: 'c', name: 'Empty', table_defaults: {} },
    ];
    expect(composerRecipeOptions(recipes).map(option => option.name)).toEqual([
      'Bases on',
      'Brand funnel and awareness',
      'Jobs to be done',
      'Needs and occasions',
      'Net Promoter Score',
      'Outlier and conflict detection',
      'Plain numbers',
      'Satisfaction drivers',
      'Tracker wave update',
      'Triggers and barriers',
      'Typologies and personas',
    ]);
  });
});
