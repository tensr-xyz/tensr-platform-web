/** Pure helpers for TEN-169 text extras dialogs (list items, topics, wave trends). */

export type TextExtrasKind = 'list_items' | 'entities' | 'keywords' | 'topics' | 'wave_trends';

export const TEXT_EXTRAS_OPTIONS: {
  kind: TextExtrasKind;
  label: string;
  hint: string;
}[] = [
  { kind: 'list_items', label: 'List of items', hint: 'Brands named → multi-response set' },
  { kind: 'entities', label: 'Entity extraction', hint: 'Brands and places in the answers' },
  { kind: 'keywords', label: 'Keywords', hint: 'Words and short phrases' },
  { kind: 'topics', label: 'Topic view', hint: 'Co-occurring themes' },
  { kind: 'wave_trends', label: 'Across waves', hint: 'Themes or sentiment by wave' },
];

/** One item label per line. */
export function parseItemList(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of String(text || '').split(/\r?\n/)) {
    const label = raw.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
  }
  return out;
}

export function textExtrasBlocker(input: {
  kind: TextExtrasKind;
  textColumn: string;
  itemsText: string;
  stubColumn: string;
  waveColumn: string;
}): string {
  if (input.kind === 'wave_trends') {
    if (!input.stubColumn) return 'Choose the theme or sentiment column.';
    if (!input.waveColumn) return 'Choose the wave column.';
    return '';
  }
  if (!input.textColumn) return 'Choose the answers to read.';
  if (input.kind === 'list_items' && parseItemList(input.itemsText).length < 1) {
    return 'List at least one brand or item, one per line.';
  }
  return '';
}

export function textExtrasRequest(input: {
  kind: TextExtrasKind;
  textColumn: string;
  itemsText: string;
  stubColumn: string;
  waveColumn: string;
  weightColumn?: string;
  nTopics?: number;
}): { path: string; body: Record<string, unknown> } {
  const weight = (input.weightColumn || '').trim();
  if (input.kind === 'list_items') {
    return {
      path: 'list-items',
      body: {
        text_column: input.textColumn,
        items: parseItemList(input.itemsText),
        ...(weight ? { weight_column: weight } : {}),
      },
    };
  }
  if (input.kind === 'entities') {
    const known = parseItemList(input.itemsText);
    return {
      path: 'entities',
      body: {
        text_column: input.textColumn,
        ...(known.length ? { known_items: known } : {}),
        ...(weight ? { weight_column: weight } : {}),
      },
    };
  }
  if (input.kind === 'keywords') {
    return {
      path: 'keywords',
      body: {
        text_column: input.textColumn,
        ...(weight ? { weight_column: weight } : {}),
      },
    };
  }
  if (input.kind === 'topics') {
    return {
      path: 'topics',
      body: {
        text_column: input.textColumn,
        n_topics: input.nTopics || 5,
        ...(weight ? { weight_column: weight } : {}),
      },
    };
  }
  return {
    path: 'wave-trends',
    body: {
      stub_column: input.stubColumn,
      wave_column: input.waveColumn,
      ...(weight ? { weight_column: weight } : {}),
    },
  };
}

export function textExtrasSummary(kind: TextExtrasKind, result: Record<string, unknown>): string {
  if (kind === 'list_items' || kind === 'entities') {
    const shares = (result.shares as { label?: string; percent?: number }[]) || [];
    if (!shares.length) return 'No items were found in these answers.';
    return shares
      .slice(0, 6)
      .map(share => `${share.label} ${Math.round(Number(share.percent || 0) * 10) / 10}%`)
      .join(' · ');
  }
  if (kind === 'keywords') {
    const words = (result.keywords as { term?: string }[]) || [];
    const phrases = (result.phrases as { term?: string }[]) || [];
    const terms = [...words, ...phrases]
      .map(row => row.term)
      .filter(Boolean)
      .slice(0, 8);
    return terms.length ? terms.join(' · ') : 'No keywords found.';
  }
  if (kind === 'topics') {
    const topics = (result.topics as { label?: string; terms?: string[] }[]) || [];
    return topics
      .map(topic => `${topic.label}: ${(topic.terms || []).slice(0, 4).join(', ')}`)
      .join(' · ');
  }
  const rows =
    (result.rows as { label?: string; cells?: { wave?: string; percent?: number }[] }[]) || [];
  const waves = (result.waves as string[]) || [];
  if (!rows.length) return 'No theme shares by wave.';
  const head = rows.slice(0, 4);
  return head
    .map(row => {
      const cells = (row.cells || [])
        .map(cell => `${cell.wave} ${Math.round(Number(cell.percent || 0) * 10) / 10}%`)
        .join(', ');
      return `${row.label} (${cells || waves.join('/')})`;
    })
    .join(' · ');
}
