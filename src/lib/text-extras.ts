/** Pure helpers for TEN-169 text extras dialogs (list items, topics, wave trends). */

export type TextExtrasKind =
  | 'list_items'
  | 'entities'
  | 'keywords'
  | 'topics'
  | 'wave_trends'
  | 'sentiment_by_entity';

export const TEXT_EXTRAS_OPTIONS: {
  kind: TextExtrasKind;
  label: string;
  hint: string;
}[] = [
  { kind: 'list_items', label: 'List of items', hint: 'Brands named → multi-response set' },
  { kind: 'entities', label: 'Entity extraction', hint: 'Brands and places in the answers' },
  {
    kind: 'sentiment_by_entity',
    label: 'Sentiment by entity',
    hint: 'Positive / neutral / negative for each named brand',
  },
  { kind: 'keywords', label: 'Keywords', hint: 'Words and short phrases with counts' },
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
  sentimentColumn?: string;
  waveColumnCount?: number;
}): string {
  if (input.kind === 'wave_trends') {
    if ((input.waveColumnCount ?? 1) < 1) {
      return 'No wave column in this file. Stack wave files first (Data tools → Stack files), then come back.';
    }
    if (!input.stubColumn) return 'Choose the theme or sentiment column.';
    if (!input.waveColumn) return 'Choose the wave column.';
    return '';
  }
  if (!input.textColumn) return 'Choose the answers to read.';
  if (input.kind === 'list_items' && parseItemList(input.itemsText).length < 1) {
    return 'List at least one brand or item, one per line.';
  }
  if (input.kind === 'sentiment_by_entity' && parseItemList(input.itemsText).length < 1) {
    return 'List at least one brand or entity, one per line.';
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
  sentimentColumn?: string;
  saveKeywords?: boolean;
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
  if (input.kind === 'sentiment_by_entity') {
    const entities = parseItemList(input.itemsText);
    const sentiment = (input.sentimentColumn || '').trim();
    return {
      path: 'sentiment-by-entity',
      body: {
        text_column: input.textColumn,
        entities,
        ...(sentiment ? { sentiment_column: sentiment } : {}),
        ...(weight ? { weight_column: weight } : {}),
      },
    };
  }
  if (input.kind === 'keywords') {
    return {
      path: 'keywords',
      body: {
        text_column: input.textColumn,
        save_as_variables: input.saveKeywords !== false,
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

export type KeywordTerm = { term?: string; n?: number; kind?: string };
export type WaveTrendCell = {
  wave?: string;
  percent?: number;
  n?: number;
  sig?: string;
};
export type WaveTrendRow = { label?: string; cells?: WaveTrendCell[] };
export type WaveChartSeries = {
  label?: string;
  points?: { wave?: string; percent?: number }[];
};

/** Keywords summary: terms with counts, phrases first when present. */
export function formatKeywordLines(result: Record<string, unknown>): string[] {
  const phrases = (result.phrases as KeywordTerm[]) || [];
  const words = (result.keywords as KeywordTerm[]) || [];
  const lines: string[] = [];
  for (const row of [...phrases, ...words]) {
    const term = String(row.term || '').trim();
    if (!term) continue;
    const n = Number(row.n);
    lines.push(Number.isFinite(n) ? `${term} (${n})` : term);
    if (lines.length >= 12) break;
  }
  return lines;
}

/** Wave table rows for the result panel (labels + % + sig arrow). */
export function waveTrendTable(result: Record<string, unknown>): {
  waves: string[];
  rows: { label: string; cells: { percent: number; sig: string }[] }[];
} {
  const waves = ((result.waves as string[]) || []).map(String);
  const rows = ((result.rows as WaveTrendRow[]) || []).map(row => ({
    label: String(row.label || ''),
    cells: waves.map(wave => {
      const cell = (row.cells || []).find(item => String(item.wave || '') === wave);
      return {
        percent: Math.round(Number(cell?.percent || 0) * 10) / 10,
        sig: String(cell?.sig || ''),
      };
    }),
  }));
  return { waves, rows: rows.filter(row => row.label) };
}

/** Simple polyline points (0–100%) for a sparkline chart of one series. */
export function waveChartPolylines(
  result: Record<string, unknown>,
  width = 280,
  height = 80
): { label: string; points: string }[] {
  const series = ((result.chart as { series?: WaveChartSeries[] } | undefined)?.series || []).slice(
    0,
    4
  );
  const waves = ((result.waves as string[]) || []).map(String);
  if (!waves.length || !series.length) return [];
  return series.map(item => {
    const pts = waves.map((wave, index) => {
      const hit = (item.points || []).find(p => String(p.wave || '') === wave);
      const pct = Math.max(0, Math.min(100, Number(hit?.percent || 0)));
      const x = waves.length === 1 ? width / 2 : (index / (waves.length - 1)) * width;
      const y = height - (pct / 100) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return { label: String(item.label || ''), points: pts.join(' ') };
  });
}

export function textExtrasSummary(kind: TextExtrasKind, result: Record<string, unknown>): string {
  if (kind === 'sentiment_by_entity') {
    const entities =
      (result.entities as { entity?: string; shares?: { label?: string; percent?: number }[] }[]) ||
      [];
    if (!entities.length) return 'No entities were found to score by sentiment.';
    return entities
      .slice(0, 5)
      .map(row => {
        const shares = (row.shares || [])
          .slice(0, 3)
          .map(share => `${share.label} ${Math.round(Number(share.percent || 0) * 10) / 10}%`)
          .join(', ');
        return `${row.entity}${shares ? ` (${shares})` : ''}`;
      })
      .join(' · ');
  }
  if (kind === 'list_items' || kind === 'entities') {
    const shares = (result.shares as { label?: string; percent?: number }[]) || [];
    if (!shares.length) return 'No items were found in these answers.';
    return shares
      .slice(0, 6)
      .map(share => `${share.label} ${Math.round(Number(share.percent || 0) * 10) / 10}%`)
      .join(' · ');
  }
  if (kind === 'keywords') {
    const lines = formatKeywordLines(result);
    return lines.length ? lines.join(' · ') : 'No keywords found.';
  }
  if (kind === 'topics') {
    const topics = (result.topics as { label?: string; terms?: string[]; n?: number }[]) || [];
    return topics
      .map(topic => {
        const n = Number(topic.n);
        const head = Number.isFinite(n) ? `${topic.label} (${n})` : topic.label;
        return `${head}: ${(topic.terms || []).slice(0, 4).join(', ')}`;
      })
      .join(' · ');
  }
  const table = waveTrendTable(result);
  if (!table.rows.length) return 'No theme shares by wave.';
  return table.rows
    .slice(0, 4)
    .map(row => {
      const cells = row.cells
        .map((cell, index) => {
          const wave = table.waves[index] || '';
          const arrow = cell.sig ? ` ${cell.sig}` : '';
          return `${wave} ${cell.percent}%${arrow}`;
        })
        .join(', ');
      return `${row.label} (${cells})`;
    })
    .join(' · ');
}
