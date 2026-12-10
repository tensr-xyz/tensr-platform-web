import {
  parseItemList,
  textExtrasBlocker,
  textExtrasRequest,
  textExtrasSummary,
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
      { topics: [{ label: 'Price', terms: ['price', 'cost'] }] },
      'Price: price, cost',
    ],
    [
      'wave_trends' as const,
      {
        waves: ['Wave 1', 'Wave 2'],
        rows: [{ label: 'Staff', cells: [{ wave: 'Wave 1', percent: 20 }] }],
      },
      'Staff',
    ],
  ])('summarises %s', (kind, result, needle) => {
    expect(textExtrasSummary(kind, result)).toContain(needle);
  });
});
