/** Pure helpers for TEN-169 Advanced text tools (map, tree, PCA, TDM, tidied, setup). */

export type TextAdvancedKind =
  | 'co_occurrence'
  | 'word_tree'
  | 'text_pca'
  | 'term_document'
  | 'tidied_text'
  | 'text_setup';

export const TEXT_ADVANCED_OPTIONS: {
  kind: TextAdvancedKind;
  label: string;
  hint: string;
}[] = [
  { kind: 'co_occurrence', label: 'Word map', hint: 'Co-occurring words' },
  { kind: 'word_tree', label: 'Predictive tree', hint: 'Words that predict an outcome' },
  { kind: 'text_pca', label: 'Text PCA', hint: 'Components from the answers' },
  { kind: 'term_document', label: 'Term–document matrix', hint: 'Top terms per answer' },
  { kind: 'tidied_text', label: 'Tidied text', hint: 'Stemmed variable to save' },
  { kind: 'text_setup', label: 'Text setup', hint: 'Stemming, spelling, stop words' },
];

export function textAdvancedBlocker(input: {
  kind: TextAdvancedKind;
  textColumn: string;
  outcomeColumn?: string;
}): string {
  if (!input.textColumn) return 'Choose the answers to read.';
  if (input.kind === 'word_tree' && !(input.outcomeColumn || '').trim()) {
    return 'Choose the outcome to predict.';
  }
  return '';
}

export function textAdvancedRequest(input: {
  kind: TextAdvancedKind;
  textColumn: string;
  seed?: string;
  outcomeColumn?: string;
  stemming?: boolean;
  extraStopWords?: string;
  weightColumn?: string;
}): { path: string; body: Record<string, unknown> } {
  const setup: Record<string, unknown> = {
    stemming: input.stemming !== false,
  };
  const extras = String(input.extraStopWords || '')
    .split(/[\n,]+/)
    .map(part => part.trim())
    .filter(Boolean);
  if (extras.length) setup.extra_stop_words = extras;
  const weight = (input.weightColumn || '').trim();
  const base = {
    text_column: input.textColumn,
    setup,
    ...(weight ? { weight_column: weight } : {}),
  };
  if (input.kind === 'co_occurrence') {
    return { path: 'co-occurrence', body: { ...base, top_n: 40 } };
  }
  if (input.kind === 'word_tree') {
    const seed = (input.seed || '').trim();
    const outcome = (input.outcomeColumn || '').trim();
    return {
      path: 'word-tree',
      body: {
        ...base,
        ...(seed ? { seed } : {}),
        ...(outcome ? { outcome_column: outcome } : {}),
      },
    };
  }
  if (input.kind === 'text_pca') {
    return { path: 'text-pca', body: { ...base, n_components: 3, save_scores: true } };
  }
  if (input.kind === 'term_document') {
    return {
      path: 'term-document-matrix',
      body: { ...base, top_terms: 40, save_columns: true, include_counts: true },
    };
  }
  if (input.kind === 'tidied_text') {
    return { path: 'tidied-text', body: base };
  }
  return { path: 'text-setup', body: { ...base, sample_size: 8 } };
}

export function textAdvancedSummary(
  kind: TextAdvancedKind,
  result: Record<string, unknown>
): string {
  if (kind === 'co_occurrence') {
    const edges = (result.edges as { label?: string; weight?: number }[]) || [];
    if (!edges.length) return 'No co-occurring word pairs found.';
    return edges
      .slice(0, 6)
      .map(edge => `${edge.label} (${Math.round(Number(edge.weight || 0))})`)
      .join(' · ');
  }
  if (kind === 'word_tree') {
    const tree = result.tree as { label?: string; children?: { label?: string }[] } | undefined;
    if (!tree?.label) return 'No word tree.';
    const kids = (tree.children || [])
      .map(child => child.label)
      .filter(Boolean)
      .slice(0, 6);
    return kids.length ? `${tree.label} → ${kids.join(', ')}` : String(tree.label);
  }
  if (kind === 'text_pca') {
    const components =
      (result.components as { label?: string; terms?: { label?: string }[] }[]) || [];
    return components
      .map(comp => {
        const terms = (comp.terms || [])
          .slice(0, 4)
          .map(term => term.label)
          .filter(Boolean);
        return `${comp.label}: ${terms.join(', ')}`;
      })
      .join(' · ');
  }
  if (kind === 'term_document') {
    const terms = (result.terms as { label?: string; total?: number }[]) || [];
    if (!terms.length) return 'No terms found.';
    return terms
      .slice(0, 8)
      .map(term => `${term.label} (${term.total})`)
      .join(' · ');
  }
  if (kind === 'tidied_text') {
    const preview = (result.preview as string[]) || [];
    const label = String(result.label || 'Tidied text');
    return preview.length ? `${label}: ${preview.slice(0, 3).join(' · ')}` : label;
  }
  const samples = (result.samples as { original?: string; tidied?: string }[]) || [];
  if (!samples.length) return 'No sample answers after setup.';
  return samples
    .slice(0, 3)
    .map(sample => sample.tidied || '')
    .filter(Boolean)
    .join(' · ');
}
