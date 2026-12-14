import { bannerFootnote } from '@/lib/flow-survey';
import {
  clientMethodsNotes,
  formatFooterCount,
  tableFooterExtras,
  tableFooterNoteLines,
} from '@/lib/table-footer';
import { tablePreviewFootnote } from '@/lib/report-document';

function book(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    answered_n: 25000,
    respondent_n: 25000,
    significance_display: 'cell_comparisons',
    mcc: 'fdr',
    weight: { weight_aware: true, label: 'Population weight (people)' },
    banner_columns: [
      { id: 'total', label: 'Total', bases: { column: { unweighted_n: 25000 } } },
      { id: 'uk', label: 'United Kingdom', bases: { column: { unweighted_n: 8200 } } },
      { id: 'us', label: 'United States', bases: { column: { unweighted_n: 9100 } } },
      { id: 'sg', label: 'Singapore', bases: { column: { unweighted_n: 840 } } },
      { id: 'my', label: 'Malaysia', bases: { column: { unweighted_n: 920 } } },
    ],
    base_rules: { min_base: 1100, low_base: true },
    spec: { low_base_threshold: 1100 },
    tests: [
      { left: 'uk', right: 'total' },
      { left: 'us', right: 'total' },
      { left: 'sg', right: 'total' },
      { left: 'my', right: 'total' },
    ],
    stubs: [{ column: 'reach', label: 'Title reach' }],
    column_metadata: {
      reach: { question: 'Which of these titles did you read or use yesterday?' },
    },
    methods_notes: [
      'Effective n is the Kish estimate; Displayr estimates it with a different design-effect method, so its figure differs.',
      'Arrows use no multiple-comparison correction.',
    ],
    ...overrides,
  };
}

describe('TEN-147 C6 table footer (Q018)', () => {
  it.each([
    [25000, '25,000'],
    [1100, '1,100'],
    [42, '42'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatFooterCount(value)).toBe(expected);
  });

  it('drops Displayr comparison sentences from client methods notes', () => {
    expect(
      clientMethodsNotes([
        'Effective n is the Kish estimate; Displayr estimates it differently.',
        'Arrows use no multiple-comparison correction.',
        7,
        '  ',
      ])
    ).toEqual(['Arrows use no multiple-comparison correction.']);
  });

  it.each([
    {
      name: 'reach by market',
      columns: [
        ['Harbor', 900],
        ['Plains', 2200],
        ['Ridge', 450],
      ] as Array<[string, number]>,
      threshold: 1000,
      wording: 'Which harbour did you visit most often last year?',
      note: 'Wave 3 only.',
    },
    {
      name: 'satisfaction by age',
      columns: [
        ['18-34', 40],
        ['35-54', 200],
        ['55+', 90],
      ] as Array<[string, number]>,
      threshold: 100,
      wording: 'How satisfied are you with the service overall?',
      note: 'Base excludes non-buyers.',
    },
    {
      name: 'brand by region',
      columns: [
        ['North', 4200],
        ['Island', 840],
        ['Capital', 2100],
      ] as Array<[string, number]>,
      threshold: 1100,
      wording: 'In the past 30 days, which brands have you purchased?',
      note: 'Fieldwork ran 1–12 March.',
    },
  ])('builds Q018 lines for $name', ({ columns, threshold, wording, note }) => {
    const banner_columns = [
      { id: 'total', label: 'Total', bases: { column: { unweighted_n: 9000 } } },
      ...columns.map(([label, n], index) => ({
        id: `c${index}`,
        label,
        bases: { column: { unweighted_n: n } },
      })),
    ];
    const extras = tableFooterExtras({
      banner_columns,
      base_rules: { min_base: threshold },
      spec: { low_base_threshold: threshold, stubs: [{ column: 'q1' }] },
      stubs: [{ column: 'q1' }],
      column_metadata: { q1: { question_text: wording } },
      significance_display: 'cell_comparisons',
      tests: columns.map((_, index) => ({ left: `c${index}`, right: 'total' })),
      custom_note: note,
    });
    const lines = tableFooterNoteLines(extras);
    const smallest = [...columns].sort((a, b) => a[1] - b[1])[0];
    expect(lines.some(line => line.includes(`Smallest base: ${smallest[0]}`))).toBe(true);
    expect(lines.some(line => line.startsWith('Low base:') && line.includes(smallest[0]))).toBe(
      true
    );
    expect(lines.some(line => line.startsWith('Columns compared:'))).toBe(true);
    expect(lines).toContain(`Question: ${wording}`);
    expect(lines).toContain(note);
    expect(lines.join(' ')).not.toMatch(/\bc0\b|\bq1\b/);
  });

  it('bannerFootnote uses thousands separators and never mentions Displayr', () => {
    const line = bannerFootnote(book());
    expect(line).toContain('Base: answered 25,000 of 25,000');
    expect(line).toContain('Smallest base: Singapore (n = 840)');
    expect(line).toContain('Low base: Singapore, Malaysia (under 1,100)');
    expect(line).toContain('Columns compared:');
    expect(line).toContain('United Kingdom');
    expect(line).toContain('Question: Which of these titles did you read or use yesterday?');
    expect(line).toContain('Arrows use no multiple-comparison correction.');
    expect(line).not.toMatch(/Displayr/i);
    expect(line).not.toMatch(/25000/);
  });

  it('tablePreviewFootnote on a Report page carries the same Q018 extras and custom note', () => {
    const line = tablePreviewFootnote(book(), {
      customNote: 'Shown for the client deck only.',
    });
    expect(line).toContain('Smallest base: Singapore');
    expect(line).toContain('Low base: Singapore, Malaysia');
    expect(line).toContain('Columns compared:');
    expect(line).toContain('Question: Which of these titles did you read or use yesterday?');
    expect(line).toContain('Shown for the client deck only.');
    expect(line).toContain('Weight: Population weight (people)');
    expect(line).not.toMatch(/Displayr/i);
  });

  // TEN-143 C5 / Done when: how-to-read "Figures shown" must sit on Tables footer
  // and Report table caption (not only Methods pages). Failed before the fix.
  it.each([
    {
      name: 'column % default',
      stats: ['column_proportion'],
      language: 'fr' as const,
      expectEn: ['Figures shown:', 'Column %'],
      expectLocal: ['Chiffres présentés', '% colonne'],
      missing: ['column_proportion', 'Figures shown'],
    },
    {
      name: 'mean + row % held-out',
      stats: ['mean', 'row_proportion'],
      language: 'de' as const,
      expectEn: ['Figures shown:', 'Mean', 'Row %'],
      expectLocal: ['Angezeigte Werte', 'Mittelwert', 'Zeilen-%'],
      missing: ['mean', 'row_proportion', 'Figures shown'],
    },
    {
      name: 'count + median Spanish',
      stats: ['count', 'median'],
      language: 'es' as const,
      expectEn: ['Figures shown:', 'Count', 'Median'],
      expectLocal: ['Cifras mostradas', 'Recuento', 'Mediana'],
      missing: ['count', 'median', 'Figures shown'],
    },
  ])(
    'Tables + Report captions carry translated Figures shown ($name)',
    ({ stats, language, expectEn, expectLocal, missing }) => {
      const shaped = book({
        spec: { low_base_threshold: 1100, statistics: stats },
        statistics: stats,
      });
      const tablesLine = bannerFootnote(shaped);
      for (const bit of expectEn) expect(tablesLine).toContain(bit);
      expect(tablesLine).not.toMatch(/column_proportion|row_proportion/);

      const reportEn = tablePreviewFootnote(shaped);
      for (const bit of expectEn) expect(reportEn).toContain(bit);

      const reportLocal = tablePreviewFootnote(shaped, { language });
      for (const bit of expectLocal) expect(reportLocal).toContain(bit);
      for (const bit of missing) expect(reportLocal).not.toContain(bit);
    }
  );

  it('works when banner ids are codes and labels stay human', () => {
    const line = bannerFootnote(
      book({
        banner_columns: [
          { id: 'total', label: 'Total', bases: { column: { unweighted_n: 500 } } },
          { id: 'v001', label: '18-34', bases: { column: { unweighted_n: 40 } } },
          { id: 'v002', label: '35-54', bases: { column: { unweighted_n: 200 } } },
        ],
        tests: [
          { left: 'v001', right: 'total' },
          { left: 'v002', right: 'total' },
        ],
        base_rules: { min_base: 100 },
        spec: { low_base_threshold: 100 },
      })
    );
    expect(line).toContain('Smallest base: 18-34');
    expect(line).toContain('Columns compared: 18-34, 35-54');
    expect(line).not.toContain('v001');
  });

  it.each([
    {
      name: 'empty markets mixed with thin',
      columns: [
        { id: 'empty_a', label: 'Harbor', n: 0 },
        { id: 'thin', label: 'Island', n: 840 },
        { id: 'solid', label: 'Capital', n: 2100 },
        { id: 'empty_b', label: 'Atoll', n: 0 },
      ],
      threshold: 1100,
      smallest: 'Island',
      flagged: ['Island'],
    },
    {
      name: 'empty age bands mixed with thin',
      columns: [
        { id: 'ghost', label: 'Under 18', n: 0 },
        { id: 'young', label: '18-34', n: 12 },
        { id: 'mid', label: '35-54', n: 400 },
      ],
      threshold: 30,
      smallest: '18-34',
      flagged: ['18-34'],
    },
    {
      name: 'only empty leaves then solid',
      columns: [
        { id: 'ghost', label: 'Ghost', n: 0 },
        { id: 'west', label: 'West', n: 2000 },
        { id: 'east', label: 'East', n: 1800 },
      ],
      threshold: 50,
      smallest: 'East',
      flagged: [] as string[],
    },
  ])('ignores zero-n banner leaves for $name', ({ columns, threshold, smallest, flagged }) => {
    const extras = tableFooterExtras({
      banner_columns: [
        { id: 'total', label: 'Total', bases: { column: { unweighted_n: 9000 } } },
        ...columns.map(column => ({
          id: column.id,
          label: column.label,
          bases: { column: { unweighted_n: column.n } },
        })),
      ],
      base_rules: { min_base: threshold },
      spec: { low_base_threshold: threshold },
      significance_display: 'cell_comparisons',
      tests: columns.map(column => ({ left: column.id, right: 'total' })),
    });
    expect(extras.smallestBase?.label).toBe(smallest);
    expect(extras.smallestBase!.n).toBeGreaterThan(0);
    expect(extras.smallBaseColumns.map(item => item.label)).toEqual(flagged);
    const lines = tableFooterNoteLines(extras);
    for (const column of columns.filter(item => item.n <= 0)) {
      expect(
        lines.some(line => line.startsWith('Smallest base:') && line.includes(column.label))
      ).toBe(false);
      expect(lines.some(line => line.startsWith('Low base:') && line.includes(column.label))).toBe(
        false
      );
    }
  });
});
