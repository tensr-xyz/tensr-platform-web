import {
  formatKeywordLines,
  parseItemList,
  textExtrasBlocker,
  textExtrasRequest,
  textExtrasSummary,
  waveChartPolylines,
  waveTrendTable,
} from './text-extras';

describe('parseItemList', () => {
  it.each([
    ['Brew & Co\nDaily Grind\n\nBean There', ['Brew & Co', 'Daily Grind', 'Bean There']],
    ['Same\nsame\nOther', ['Same', 'Other']],
    ['', []],
  ])('reads %j', (text, expected) => {
    expect(parseItemList(text)).toEqual(expected);
  });
});

describe('textExtrasBlocker', () => {
  it.each([
    [
      {
        kind: 'list_items' as const,
        textColumn: '',
        itemsText: 'A\nB',
        stubColumn: '',
        waveColumn: '',
      },
      'Choose the answers',
    ],
    [
      {
        kind: 'list_items' as const,
        textColumn: 'open',
        itemsText: '',
        stubColumn: '',
        waveColumn: '',
      },
      'at least one brand',
    ],
    [
      {
        kind: 'wave_trends' as const,
        textColumn: '',
        itemsText: '',
        stubColumn: 'themes',
        waveColumn: '',
      },
      'wave column',
    ],
    [
      {
        kind: 'wave_trends' as const,
        textColumn: '',
        itemsText: '',
        stubColumn: 'themes',
        waveColumn: '',
        waveColumnCount: 0,
      },
      'Stack files',
    ],
  ])('blocks %#', (input, needle) => {
    expect(textExtrasBlocker(input)).toContain(needle);
  });

  it('allows a ready list-items run', () => {
    expect(
      textExtrasBlocker({
        kind: 'list_items',
        textColumn: 'open',
        itemsText: 'A\nB',
        stubColumn: '',
        waveColumn: '',
      })
    ).toBe('');
  });
});

describe('textExtrasRequest', () => {
  it.each([
    ['list_items' as const, 'list-items'],
    ['entities' as const, 'entities'],
    ['keywords' as const, 'keywords'],
    ['topics' as const, 'topics'],
    ['wave_trends' as const, 'wave-trends'],
    ['sentiment_by_entity' as const, 'sentiment-by-entity'],
  ])('%s posts to %s', (kind, path) => {
    const req = textExtrasRequest({
      kind,
      textColumn: 'open',
      itemsText: 'Brand A\nBrand B',
      stubColumn: 'themes',
      waveColumn: 'wave',
      weightColumn: 'wt',
      sentimentColumn: 'open_sentiment',
    });
    expect(req.path).toBe(path);
    if (kind === 'wave_trends') {
      expect(req.body.stub_column).toBe('themes');
      expect(req.body.wave_column).toBe('wave');
    } else {
      expect(req.body.text_column).toBe('open');
    }
    expect(req.body.weight_column).toBe('wt');
    if (kind === 'keywords') {
      expect(req.body.save_as_variables).toBe(true);
    }
  });

  it('sends entities and optional sentiment column for sentiment by entity', () => {
    expect(
      textExtrasRequest({
        kind: 'sentiment_by_entity',
        textColumn: 'reason',
        itemsText: 'Brew & Co\nDaily Grind',
        stubColumn: '',
        waveColumn: '',
        sentimentColumn: 'reason_sentiment',
      })
    ).toEqual({
      path: 'sentiment-by-entity',
      body: {
        text_column: 'reason',
        entities: ['Brew & Co', 'Daily Grind'],
        sentiment_column: 'reason_sentiment',
      },
    });
  });
});

describe('textExtrasSummary', () => {
  it.each([
    [
      'list_items' as const,
      {
        shares: [
          { label: 'Brand A', percent: 40 },
          { label: 'Brand B', percent: 25 },
        ],
      },
      'Brand A 40%',
    ],
    [
      'topics' as const,
      { topics: [{ label: 'Price', terms: ['price', 'cost'], n: 12 }] },
      'Price (12): price, cost',
    ],
    [
      'keywords' as const,
      {
        keywords: [{ term: 'staff', n: 9 }],
        phrases: [
          { term: 'oat milk', n: 11 },
          { term: 'loyalty app', n: 7 },
        ],
      },
      'oat milk (11)',
    ],
    [
      'wave_trends' as const,
      {
        waves: ['Wave 1', 'Wave 2'],
        rows: [
          {
            label: 'Staff',
            cells: [
              { wave: 'Wave 1', percent: 20, sig: '' },
              { wave: 'Wave 2', percent: 35, sig: '↑' },
            ],
          },
        ],
      },
      'Staff',
    ],
  ])('summarises %s', (kind, result, needle) => {
    expect(textExtrasSummary(kind, result)).toContain(needle);
  });

  it('keeps every entity, share, topic term, and wave in the result summary', () => {
    const entities = textExtrasSummary('sentiment_by_entity', {
      entities: [
        {
          entity: 'staff',
          shares: [
            { label: 'Positive', percent: 40 },
            { label: 'Neutral', percent: 20 },
            { label: 'Negative', percent: 40 },
          ],
        },
        { entity: 'price', shares: [{ label: 'Negative', percent: 70 }] },
        { entity: 'app', shares: [{ label: 'Positive', percent: 55 }] },
        { entity: 'queue', shares: [{ label: 'Negative', percent: 80 }] },
        { entity: 'seating', shares: [{ label: 'Neutral', percent: 50 }] },
        { entity: 'oat milk', shares: [{ label: 'Positive', percent: 33 }] },
      ],
    });
    expect(entities).toContain('oat milk (Positive 33%)');
    expect(entities).toContain('staff (Positive 40%, Neutral 20%, Negative 40%)');

    const shares = textExtrasSummary('list_items', {
      shares: [
        { label: 'Brand A', percent: 20 },
        { label: 'Brand B', percent: 18 },
        { label: 'Brand C', percent: 16 },
        { label: 'Brand D', percent: 14 },
        { label: 'Brand E', percent: 12 },
        { label: 'Brand F', percent: 10 },
        { label: 'Brand G', percent: 10 },
      ],
    });
    expect(shares).toContain('Brand G 10%');

    const topics = textExtrasSummary('topics', {
      topics: [{ label: 'Service', terms: ['staff', 'queue', 'wait', 'rush', 'friendly'], n: 18 }],
    });
    expect(topics).toContain('friendly');

    const waves = textExtrasSummary('wave_trends', {
      waves: ['Wave 1', 'Wave 2'],
      rows: ['Staff', 'Price', 'Queue', 'App', 'Seating'].map(label => ({
        label,
        cells: [
          { wave: 'Wave 1', percent: 10, sig: '' },
          { wave: 'Wave 2', percent: 12, sig: '' },
        ],
      })),
    });
    expect(waves).toContain('Seating');
  });

  it('keyword summary includes counts and phrases, not a bare word list', () => {
    const summary = textExtrasSummary('keywords', {
      keywords: [
        { term: 'staff', n: 4 },
        { term: 'app', n: 3 },
      ],
      phrases: [{ term: 'loyalty app', n: 5 }],
    });
    expect(summary).toContain('loyalty app (5)');
    expect(summary).toContain('staff (4)');
    expect(
      formatKeywordLines({
        keywords: [{ term: 'staff', n: 4 }],
        phrases: [{ term: 'oat milk', n: 2 }],
      })
    ).toEqual(['oat milk (2)', 'staff (4)']);
  });
});

describe('waveTrendTable and chart', () => {
  const result = {
    waves: ['North', 'South'],
    rows: [
      {
        label: 'Loyalty app',
        cells: [
          { wave: 'North', percent: 22.5, sig: '' },
          { wave: 'South', percent: 31, sig: '↑' },
        ],
      },
      {
        label: 'Staff',
        cells: [
          { wave: 'North', percent: 18, sig: '' },
          { wave: 'South', percent: 12, sig: '↓' },
        ],
      },
    ],
    chart: {
      kind: 'line',
      series: [
        {
          label: 'Loyalty app',
          points: [
            { wave: 'North', percent: 22.5 },
            { wave: 'South', percent: 31 },
          ],
        },
      ],
    },
  };

  it('builds a labelled table with significance arrows', () => {
    const table = waveTrendTable(result);
    expect(table.waves).toEqual(['North', 'South']);
    expect(table.rows[0]?.label).toBe('Loyalty app');
    expect(table.rows[0]?.cells[1]?.sig).toBe('↑');
    expect(table.rows[0]?.cells[1]?.percent).toBe(31);
  });

  it('builds chart polylines for the line chart', () => {
    const lines = waveChartPolylines(result);
    expect(lines[0]?.label).toBe('Loyalty app');
    expect(lines[0]?.points.split(' ')).toHaveLength(2);
  });

  it.each([
    {
      waves: ['Wave A', 'Wave B'],
      rows: [{ label: 'Price', cells: [{ wave: 'Wave A', percent: 10, sig: '' }] }],
    },
    {
      waves: ['Spring', 'Autumn'],
      rows: [
        {
          label: 'Quality',
          cells: [
            { wave: 'Spring', percent: 40, sig: '' },
            { wave: 'Autumn', percent: 55, sig: '↑' },
          ],
        },
      ],
    },
    {
      waves: ['One'],
      rows: [{ label: 'Only', cells: [{ wave: 'One', percent: 100, sig: '' }] }],
    },
  ])('keeps readable wave and theme labels %#', sample => {
    const table = waveTrendTable(sample);
    expect(table.rows.every(row => Boolean(row.label) && !row.label.includes('_'))).toBe(true);
    expect(table.waves.every(wave => Boolean(wave) && !String(wave).endsWith('.0'))).toBe(true);
  });
});
