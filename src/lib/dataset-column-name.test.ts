import { columnValuesRequestPath, resolveDatasetColumnName } from './dataset-column-name';

describe('resolveDatasetColumnName (TEN-148)', () => {
  it('maps open-end theme labels with ? and spaces to the stored name', () => {
    const columns = [
      {
        name: 'sat_reason_themes',
        label: 'Why did you give that satisfaction score? themes',
      },
      {
        name: 'q7_open_themes',
        label: 'What else would you change? themes (all mentioned)',
      },
      {
        name: 'notes_first_theme',
        label: 'Any other comments? themes (main theme)',
      },
    ];

    expect(
      resolveDatasetColumnName('Why did you give that satisfaction score? themes', columns)
    ).toBe('sat_reason_themes');
    expect(
      resolveDatasetColumnName('What else would you change? themes (all mentioned)', columns)
    ).toBe('q7_open_themes');
    expect(resolveDatasetColumnName('Any other comments? themes (main theme)', columns)).toBe(
      'notes_first_theme'
    );
  });

  it('maps a themes set stem onto main / all-mentioned members, never the stem itself', () => {
    // Three synthetic coded pairs: different wordings, sizes, and name shapes.
    const coffee = [
      {
        name: 'sat_reason_themes',
        label: 'Why did you give that satisfaction score? themes (all mentioned)',
      },
      {
        name: 'sat_reason_themes_main',
        label: 'Why did you give that satisfaction score? themes (main theme)',
      },
    ];
    const brand = [
      {
        name: 'brand_like_codes',
        label: 'What do you like about the brand? themes (all mentioned)',
      },
      {
        name: 'brand_like_first_theme',
        label: 'What do you like about the brand? themes (main theme)',
      },
    ];
    const short = [
      {
        name: 'oe_a_themes',
        label: 'Anything else? themes (all mentioned)',
      },
      {
        name: 'oe_a_themes_main',
        label: 'Anything else? themes (main theme)',
      },
    ];

    // Bare set stem → all-mentioned member (code frame), not the parent title.
    expect(
      resolveDatasetColumnName('Why did you give that satisfaction score? themes', coffee)
    ).toBe('sat_reason_themes');
    expect(resolveDatasetColumnName('What do you like about the brand? themes', brand)).toBe(
      'brand_like_codes'
    );
    expect(resolveDatasetColumnName('Anything else? themes', short)).toBe('oe_a_themes');

    // Role-qualified labels pick the matching member.
    expect(
      resolveDatasetColumnName(
        'Why did you give that satisfaction score? themes (main theme)',
        coffee
      )
    ).toBe('sat_reason_themes_main');
    expect(
      resolveDatasetColumnName('What do you like about the brand? themes (all mentioned)', brand)
    ).toBe('brand_like_codes');
    expect(resolveDatasetColumnName('Anything else? themes (main theme)', short)).toBe(
      'oe_a_themes_main'
    );
  });

  it('prefers variable_names at the sheet index over a colliding label', () => {
    const columns = [
      { name: 'region', label: 'Region' },
      { name: 'region_themes', label: 'Region themes' },
    ];
    // Header text alone is ambiguous; the parallel name list wins.
    expect(
      resolveDatasetColumnName('Region', columns, {
        variableNames: ['id', 'region', 'region_themes'],
        headerIndex: 1,
      })
    ).toBe('region');
    expect(
      resolveDatasetColumnName('Region themes', columns, {
        variableNames: ['id', 'region', 'region_themes'],
        headerIndex: 2,
      })
    ).toBe('region_themes');
    expect(
      resolveDatasetColumnName('Region', columns, {
        variableNames: ['wgt', 'region'],
        headerIndex: 1,
      })
    ).toBe('region');
  });

  it('keeps an already-stored name and builds an encoded values path', () => {
    const columns = [
      { name: 'brew_score', label: 'How satisfied are you with Brew & Co?' },
      { name: 'age_band', label: 'Age band' },
      { name: 'oe_price_themes', label: 'Why that price? themes' },
    ];

    expect(resolveDatasetColumnName('brew_score', columns)).toBe('brew_score');
    expect(resolveDatasetColumnName('age_band', columns)).toBe('age_band');
    expect(resolveDatasetColumnName('oe_price_themes', columns)).toBe('oe_price_themes');

    expect(columnValuesRequestPath('ds-1', 'sat_reason_themes')).toBe(
      '/datasets/ds-1/columns/sat_reason_themes/values'
    );
    // Labels must never be path segments — callers resolve first; encoding alone is not enough.
    expect(
      columnValuesRequestPath('ds-1', 'Why did you give that satisfaction score? themes')
    ).toBe(
      '/datasets/ds-1/columns/Why%20did%20you%20give%20that%20satisfaction%20score%3F%20themes/values'
    );
    expect(resolveDatasetColumnName('Why that price? themes', columns)).toBe('oe_price_themes');
  });
});
