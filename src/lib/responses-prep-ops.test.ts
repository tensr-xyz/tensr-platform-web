import {
  RESPONSES_PREP_OPS,
  columnPrepBody,
  filterFromAnswersBody,
  parseFilterAnswerLabels,
  responsesPrepOpBody,
  responsesPrepOpNote,
  responsesPrepOpPath,
} from './responses-prep-ops';

describe('responses prep ops (TEN-161 C3)', () => {
  it('exposes the five column-menu ops QA expects', () => {
    expect(RESPONSES_PREP_OPS.map(op => op.label)).toEqual([
      'Filter',
      'Set missing',
      'Hide empty',
      'Merge Other',
      'Cut-off',
    ]);
  });

  it('builds paths and bodies for three synthetic columns', () => {
    const columns = ['visit_freq', 'age_band', 'brand_hear'];
    for (const column of columns) {
      for (const op of RESPONSES_PREP_OPS) {
        expect(responsesPrepOpPath('ds-x', op)).toBe(`/datasets/ds-x/${op.pathSegment}`);
        if (op.promptAnswers) {
          expect(responsesPrepOpBody(op, column, ['Yes', 'Weekly'])).toEqual({
            column,
            answers: ['Yes', 'Weekly'],
          });
          expect(responsesPrepOpBody(op, column, [])).toBeNull();
          expect(responsesPrepOpBody(op, column)).toBeNull();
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
    expect(responsesPrepOpNote(filter, 'Added the filter Visit: Yes.')).toBe(
      'Added the filter Visit: Yes.'
    );
    expect(responsesPrepOpNote(missing)).toBe("Don't know marked as missing in a new version.");
    expect(responsesPrepOpNote(empty, '  ')).toBe('Empty end answers hidden in a new version.');
  });
});
