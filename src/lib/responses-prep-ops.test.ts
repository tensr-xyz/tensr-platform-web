import {
  RESPONSES_PREP_OPS,
  RESPONSES_REORDER_MOVES,
  columnPrepBody,
  filterFromAnswersBody,
  parseFilterAnswerLabels,
  parseGeographyGroups,
  responsesPrepOpBody,
  responsesPrepOpNote,
  responsesPrepOpPath,
} from './responses-prep-ops';

describe('responses prep ops (TEN-161)', () => {
  it('exposes C3 + C8–C10 column-menu ops', () => {
    expect(RESPONSES_PREP_OPS.map(op => op.label)).toEqual([
      'Filter',
      'Filter by question',
      'Set missing',
      'Exclude from averages',
      'Hide empty',
      'Merge Other',
      'Cut-off',
      'Hide uninteresting',
      'Train / test split',
      'Turn missing off',
      'Add empty',
      'Combine by value',
      'Combine by geography',
      'Make unique IDs',
      'Delete personal data',
      'Random subset',
    ]);
    expect(RESPONSES_REORDER_MOVES.map(item => item.move)).toEqual([
      'filters_top',
      'weights_top',
      'hidden_bottom',
    ]);
  });

  it('builds paths and bodies for three synthetic columns', () => {
    const columns = ['visit_freq', 'age_band', 'brand_hear'];
    for (const column of columns) {
      for (const op of RESPONSES_PREP_OPS) {
        expect(responsesPrepOpPath('ds-x', op)).toBe(`/datasets/ds-x/${op.pathSegment}`);
        if (op.confirmPii) {
          expect(responsesPrepOpBody(op, column)).toEqual({ confirm: true });
        } else if (op.id === 'split_sample') {
          expect(responsesPrepOpBody(op, column)).toEqual({ parts: ['train', 'test'], seed: 42 });
        } else if (op.promptSubset) {
          expect(responsesPrepOpBody(op, column)).toBeNull();
        } else if (op.id === 'make_unique_ids') {
          expect(responsesPrepOpBody(op, column)).toEqual({ column });
        } else if (op.promptLabel) {
          expect(responsesPrepOpBody(op, column, ['None of these'])).toEqual(
            op.id === 'add_empty'
              ? { column, label: 'None of these' }
              : { columns: [column], values: ['None of these'] }
          );
          expect(responsesPrepOpBody(op, column)).toBeNull();
        } else if (op.promptCombine) {
          expect(responsesPrepOpBody(op, column, ['4', '5'])).toEqual({
            column,
            values: ['4', '5'],
          });
          expect(responsesPrepOpBody(op, column, ['4'])).toBeNull();
        } else if (op.promptGeography) {
          const groups = [
            { label: 'North', values: ['A', 'B'] },
            { label: 'South', values: ['C'] },
          ];
          expect(responsesPrepOpBody(op, column, undefined, undefined, groups)).toEqual({
            column,
            groups,
          });
          expect(responsesPrepOpBody(op, column)).toBeNull();
        } else if (op.wholeFile) {
          expect(responsesPrepOpBody(op, column)).toEqual({});
        } else if (op.promptByQuestion) {
          expect(responsesPrepOpBody(op, column, ['Yes'], 'Aware')).toEqual({
            column,
            by: 'Aware',
            answers: ['Yes'],
          });
          expect(responsesPrepOpBody(op, column, ['Yes'])).toBeNull();
        } else if (op.promptAnswers) {
          expect(responsesPrepOpBody(op, column, ['Yes', 'Weekly'])).toEqual({
            column,
            answers: ['Yes', 'Weekly'],
          });
          expect(responsesPrepOpBody(op, column, [])).toBeNull();
        } else {
          expect(responsesPrepOpBody(op, column)).toEqual({ columns: [column] });
        }
      }
    }
    expect(filterFromAnswersBody('q1', ['Often'])).toEqual({
      column: 'q1',
      answers: ['Often'],
    });
    expect(columnPrepBody('q2')).toEqual({ columns: ['q2'] });
  });

  it('parses named regions and the countries in each', () => {
    expect(
      parseGeographyGroups('North America: United States, Canada; Europe: United Kingdom, France')
    ).toEqual([
      { label: 'North America', values: ['United States', 'Canada'] },
      { label: 'Europe', values: ['United Kingdom', 'France'] },
    ]);
    expect(parseGeographyGroups('Asia: Singapore, Japan')).toEqual([
      { label: 'Asia', values: ['Singapore', 'Japan'] },
    ]);
    expect(parseGeographyGroups('no regions named')).toEqual([]);
    expect(parseGeographyGroups('')).toEqual([]);
  });

  it('parses answer labels from varied typed wordings', () => {
    expect(parseFilterAnswerLabels('Yes, No')).toEqual(['Yes', 'No']);
    expect(parseFilterAnswerLabels('  Weekly ; Monthly | Rarely  ')).toEqual([
      'Weekly',
      'Monthly',
      'Rarely',
    ]);
    expect(parseFilterAnswerLabels('')).toEqual([]);
    expect(parseFilterAnswerLabels('   ,  ; ')).toEqual([]);
  });

  it('prefers API summaries and falls back per op', () => {
    const filter = RESPONSES_PREP_OPS.find(op => op.id === 'filter')!;
    const missing = RESPONSES_PREP_OPS.find(op => op.id === 'set_missing')!;
    const empty = RESPONSES_PREP_OPS.find(op => op.id === 'hide_empty')!;
    const averages = RESPONSES_PREP_OPS.find(op => op.id === 'exclude_from_averages')!;
    expect(responsesPrepOpNote(filter, 'Added the filter Visit: Yes.')).toBe(
      'Added the filter Visit: Yes.'
    );
    expect(responsesPrepOpNote(missing)).toBe("Don't know marked as missing in a new version.");
    expect(responsesPrepOpNote(empty, '  ')).toBe('Empty end answers hidden in a new version.');
    expect(responsesPrepOpNote(averages)).toMatch(/averages/i);
  });
});
