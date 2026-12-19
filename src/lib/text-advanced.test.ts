import {
  TEXT_ADVANCED_OPTIONS,
  textAdvancedBlocker,
  textAdvancedRequest,
  textAdvancedSummary,
} from './text-advanced';

describe('TEXT_ADVANCED_OPTIONS', () => {
  it('lists every advanced menu tool', () => {
    expect(TEXT_ADVANCED_OPTIONS.map(option => option.kind)).toEqual([
      'co_occurrence',
      'word_tree',
      'text_pca',
      'term_document',
      'tidied_text',
      'text_setup',
    ]);
  });

  it('describes the predictive tree as words that predict an outcome', () => {
    const tree = TEXT_ADVANCED_OPTIONS.find(option => option.kind === 'word_tree');
    expect(tree?.hint).toBe('Words that predict an outcome');
    expect(tree?.hint).not.toMatch(/next words/i);
  });
});

describe('textAdvancedBlocker', () => {
  it.each([
    [{ kind: 'co_occurrence' as const, textColumn: '' }, 'Choose the answers'],
    [{ kind: 'text_pca' as const, textColumn: 'open' }, ''],
    [{ kind: 'tidied_text' as const, textColumn: 'reason' }, ''],
    [{ kind: 'word_tree' as const, textColumn: 'sat_reason' }, 'Choose the outcome'],
    [{ kind: 'word_tree' as const, textColumn: 'sat_reason', outcomeColumn: 'sat_brewco' }, ''],
  ])('for %#', (input, needle) => {
    const message = textAdvancedBlocker(input);
    if (!needle) expect(message).toBe('');
    else expect(message).toContain(needle);
  });
});

describe('textAdvancedRequest', () => {
  it.each([
    ['co_occurrence' as const, 'co-occurrence'],
    ['word_tree' as const, 'word-tree'],
    ['text_pca' as const, 'text-pca'],
    ['term_document' as const, 'term-document-matrix'],
    ['tidied_text' as const, 'tidied-text'],
    ['text_setup' as const, 'text-setup'],
  ])('%s posts to %s', (kind, path) => {
    const req = textAdvancedRequest({
      kind,
      textColumn: 'open',
      seed: 'price',
      stemming: true,
      extraStopWords: 'brand\nshop',
    });
    expect(req.path).toBe(path);
    expect(req.body.text_column).toBe('open');
    expect(req.body.setup).toMatchObject({
      stemming: true,
      extra_stop_words: ['brand', 'shop'],
    });
  });

  it('omits empty seed and keeps stemming off', () => {
    const req = textAdvancedRequest({
      kind: 'word_tree',
      textColumn: 'notes',
      stemming: false,
    });
    expect(req.body).not.toHaveProperty('seed');
    expect((req.body.setup as { stemming: boolean }).stemming).toBe(false);
  });

  it.each(['sat_overall', 'recommend', 'nps_group'])(
    'sends outcome_column %s for the predictive tree',
    outcome => {
      const req = textAdvancedRequest({
        kind: 'word_tree',
        textColumn: 'notes',
        outcomeColumn: outcome,
      });
      expect(req.body.outcome_column).toBe(outcome);
    }
  );

  it('asks text PCA to save scores and the matrix to include counts', () => {
    expect(textAdvancedRequest({ kind: 'text_pca', textColumn: 'open' }).body.save_scores).toBe(
      true
    );
    expect(
      textAdvancedRequest({ kind: 'term_document', textColumn: 'open' }).body.include_counts
    ).toBe(true);
  });
});

describe('textAdvancedSummary', () => {
  it.each([
    [
      'co_occurrence' as const,
      { edges: [{ label: 'price · quality', weight: 4 }] },
      'price · quality',
    ],
    [
      'word_tree' as const,
      { tree: { label: 'price', children: [{ label: 'high' }, { label: 'fair' }] } },
      'price → high, fair',
    ],
    [
      'text_pca' as const,
      {
        components: [{ label: 'Component 1', terms: [{ label: 'price' }, { label: 'staff' }] }],
      },
      'Component 1: price, staff',
    ],
  ])('%s summarises with labels', (kind, result, needle) => {
    expect(textAdvancedSummary(kind, result)).toContain(needle);
  });
});
