import {
  normalizeRecipeReferenceFiles,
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
    ).toEqual(['House style: Agency voice', 'Recipe used: NPS by group']);
  });

  it('asks the assistant to follow the recipe by its name', () => {
    expect(recipeRunMessage('Wave update')).toContain('“Wave update”');
    expect(recipeRunMessage('  ')).toContain('this recipe');
  });
});
