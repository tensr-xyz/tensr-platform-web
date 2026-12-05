import {
  leadWithoutRestatedFigures,
  parseWriteUp,
  reportedWriteUp,
  restyleColumnHeaders,
  restylePValueCells,
  withoutDanglingTail,
  writeUpSentence,
  type WriteUpFigures,
} from '@/lib/output-styles';

const anova = (over: Partial<WriteUpFigures> = {}): WriteUpFigures => ({
  kind: 'comparison',
  test: 'one-way ANOVA',
  outcome: 'Pain score',
  grouping: 'Study arm',
  statistic: { symbol: 'F', value: 5.5, df: [2, 97], p: 0.0053, effects: [['η²', 0.102]], n: null },
  groups: [
    { label: 'Placebo', n: 30, mean: 4.1234, sd: 1.2 },
    { label: 'Low dose', n: 34, mean: 3.4, sd: 1.05 },
    { label: 'High dose', n: 36, mean: 2.9, sd: 1.1 },
  ],
  weighted: false,
  ...over,
});

describe('a write-up built from the result figures', () => {
  it('carries df, N-free F, italic symbols and two-decimal M and SD', () => {
    const text = writeUpSentence('apa7', anova(), { markup: 'markdown' });
    expect(text).toContain('A one-way ANOVA showed that pain score differed by study arm,');
    expect(text).toContain('*F*(2, 97) = 5.50, *p* = .005, η² = .10.');
    expect(text).toContain('Placebo (*M* = 4.12, *SD* = 1.20) had the highest mean');
    expect(text).toContain('High dose (*M* = 2.90, *SD* = 1.10) the lowest.');
  });

  it.each([
    [
      'a large weighted five-group result',
      anova({
        outcome: 'NPS',
        grouping: 'Region',
        statistic: {
          symbol: 'F',
          value: 7.505,
          df: [4, 495],
          p: 0.00001,
          effects: [['η²', 0.057]],
          n: null,
        },
        groups: ['North', 'South', 'East', 'West', 'Islands'].map((label, index) => ({
          label,
          n: 100,
          mean: 3.3 + index * 0.17,
          sd: 1 + index / 10,
        })),
        weighted: true,
      }),
      [
        'A one-way ANOVA showed that NPS differed by region',
        '*F*(4, 495) = 7.50, *p* < .001, η² = .06',
        'Islands (*M* = 3.98, *SD* = 1.40) had the highest mean and North (*M* = 3.30, *SD* = 1.00) the lowest.',
      ],
    ],
    [
      'a result that does not differ',
      anova({
        statistic: {
          symbol: 'F',
          value: 0.8,
          df: [2, 97],
          p: 0.45,
          effects: [['η²', 0.016]],
          n: null,
        },
      }),
      [
        'pain score did not differ by study arm',
        'Means ranged from High dose (*M* = 2.90, *SD* = 1.10) to Placebo (*M* = 4.12, *SD* = 1.20).',
      ],
    ],
    [
      'a Welch t test with two groups',
      {
        kind: 'comparison' as const,
        test: 'Welch t test',
        outcome: 'Basket value',
        grouping: 'Channel',
        statistic: {
          symbol: 't',
          value: 2.31,
          df: [97.6],
          p: 0.023,
          effects: [['d', 0.46]],
          n: null,
        },
        groups: [
          { label: 'Online', n: 50, mean: 31.456, sd: 8.2 },
          { label: 'In store', n: 50, mean: 27.9, sd: 7.7 },
        ],
        weighted: false,
      },
      [
        'A Welch t test showed that basket value differed by channel, *t*(97.6) = 2.31, *p* = .023, *d* = 0.46.',
        'The mean was higher for Online (*M* = 31.46, *SD* = 8.20) than for In store (*M* = 27.90, *SD* = 7.70).',
      ],
    ],
  ])('%s', (_name, figures, expected) => {
    const text = writeUpSentence('apa7', figures, { markup: 'markdown' });
    for (const piece of expected) expect(text).toContain(piece);
  });

  it('reports the chosen style, not a fixed one', () => {
    const harvard = writeUpSentence('harvard', anova());
    expect(harvard).toContain('F(2, 97) = 5.50, p = 0.005, η² = 0.10');
    const spss = writeUpSentence('spss', anova());
    expect(spss).toContain('Sig. (2-tailed)');
    expect(writeUpSentence('apa7', anova(), { decimals: 3 })).toContain('(M = 4.123, SD = 1.200)');
  });

  it('escapes group labels for html and markdown', () => {
    const figures = anova({
      groups: [
        { label: 'Scotland & Wales', n: 5, mean: 4, sd: 1 },
        { label: 'London <core>', n: 5, mean: 3, sd: 1 },
        { label: 'Midlands', n: 5, mean: 3.5, sd: 1 },
      ],
    });
    expect(writeUpSentence('apa7', figures, { markup: 'html' })).toContain(
      'Scotland &amp; Wales (<i>M</i> = 4.00'
    );
    expect(writeUpSentence('apa7', figures, { markup: 'html' })).toContain('London &lt;core&gt;');
    expect(
      writeUpSentence(
        'apa7',
        anova({
          groups: [
            { label: 'A*B', n: 1, mean: 1, sd: 1 },
            { label: 'C', n: 1, mean: 2, sd: 1 },
            { label: 'D', n: 1, mean: 3, sd: 1 },
          ],
        }),
        { markup: 'markdown' }
      )
    ).toContain('A\\*B');
  });

  it('names the pairs that differ, or what to ask for when no post hoc ran', () => {
    expect(writeUpSentence('apa7', anova())).toContain(
      'Post hoc comparisons were not run. Ask for Tukey HSD'
    );
    const withHoc = anova({
      postHoc: {
        method: 'Tukey HSD',
        pairs: [
          { a: 'Placebo', b: 'High dose', diff: 1.2, p: 0.004, significant: true },
          { a: 'Placebo', b: 'Low dose', diff: 0.7, p: 0.09, significant: false },
        ],
      },
    });
    const text = writeUpSentence('apa7', withHoc);
    expect(text).toContain(
      'Tukey HSD comparisons showed that Placebo and High dose (p = .004) differed.'
    );
    expect(text).not.toContain('were not run');
    const none = writeUpSentence(
      'apa7',
      anova({
        postHoc: {
          method: 'Bonferroni',
          pairs: [{ a: 'A', b: 'B', diff: 0.1, p: 0.8, significant: false }],
        },
      })
    );
    expect(none).toContain('Bonferroni comparisons found no pair of groups that differed.');
    const weighted = writeUpSentence('apa7', { ...withHoc, weighted: true });
    expect(weighted).toContain('do not use the weight');
    // Not significant overall, or two groups: nothing to offer.
    expect(
      writeUpSentence(
        'apa7',
        anova({ statistic: { symbol: 'F', value: 1, df: [2, 97], p: 0.4, effects: [], n: null } })
      )
    ).not.toContain('Post hoc');
  });

  it('writes an association with N and no group means', () => {
    const text = writeUpSentence(
      'apa7',
      {
        kind: 'association',
        test: 'chi-square test of independence',
        outcome: 'Overall satisfaction',
        grouping: 'Age group',
        statistic: {
          symbol: 'χ²',
          value: 12.345,
          df: [8],
          p: 0.137,
          effects: [['V', 0.079]],
          n: 500,
        },
        groups: [],
        weighted: false,
      },
      { markup: 'markdown' }
    );
    expect(text).toBe(
      'A chi-square test of independence showed no significant association between overall satisfaction and age group, χ²(8, *N* = 500) = 12.35, *p* = .137, *V* = .08.'
    );
  });

  it.each([
    [
      'a label that opens with a name keeps its capital',
      'Acme & Co is a name I trust',
      'Region',
      'that acme',
      false,
    ],
    [
      'a plain label drops its capital mid-sentence',
      'Overall satisfaction',
      'Age group',
      'overall satisfaction',
      true,
    ],
    [
      'a working tag is not part of the name',
      'Time on site',
      'Channel (QA test)',
      'by channel,',
      true,
    ],
    ['a tag and a name together', 'Rating of Foo Bar', 'Segment [test copy]', 'by segment,', true],
    ['an acronym stays as written', 'NPS', 'Region (demo)', 'that NPS differed by region,', true],
  ])('%s', (_name, outcome, grouping, expected, shouldContain) => {
    const text = writeUpSentence('apa7', anova({ outcome, grouping }), { markup: 'plain' });
    expect(text.includes(expected)).toBe(shouldContain);
    expect(text).not.toMatch(/\((?:QA|demo)|\[test/i);
    if (outcome.startsWith('Acme'))
      expect(text).toContain('that Acme & Co is a name I trust differed by region');
  });

  it('keeps a bracket that is part of the label', () => {
    const text = writeUpSentence('apa7', anova({ grouping: 'Age group (years)' }));
    expect(text).toContain('by age group (years),');
  });

  it('falls back to the headline figures when the result carries no write-up', () => {
    const metrics = [
      { label: 'F statistic', value: '5.50' },
      { label: 'p-value', value: '0.005' },
    ];
    expect(reportedWriteUp('apa7', { metrics })).toBe('F = 5.50, p = .005');
    expect(reportedWriteUp('apa7', { metrics, writeUp: anova() })).toContain(
      'differed by study arm'
    );
  });
});

describe('reading the API write-up block', () => {
  it('keeps what is a number and drops what is not', () => {
    const parsed = parseWriteUp({
      kind: 'comparison',
      test: 'one-way ANOVA',
      outcome: 'Score',
      grouping: 'Arm',
      statistic: {
        symbol: 'F',
        value: 5,
        df: [2, 'x', 40],
        p: 0.01,
        effects: [
          ['η²', 0.1],
          ['bad', null],
        ],
        n: null,
      },
      groups: [
        { label: 'A', n: 3, mean: 1, sd: null },
        { label: '', mean: 2 },
      ],
      post_hoc: {
        method: 'Tukey HSD',
        pairs: [{ a: 'A', b: 'B', diff: null, p: 0.2, significant: false }, { a: 1 }],
      },
      weighted: true,
    });
    expect(parsed?.statistic.df).toEqual([2, 40]);
    expect(parsed?.statistic.effects).toEqual([['η²', 0.1]]);
    expect(parsed?.groups).toEqual([{ label: 'A', n: 3, mean: 1, sd: null }]);
    expect(parsed?.postHoc?.pairs).toHaveLength(1);
    expect(parsed?.weighted).toBe(true);
    expect(parseWriteUp(null)).toBeNull();
    expect(parseWriteUp({ statistic: { symbol: 'F', value: 1 } })).toBeNull();
  });
});

describe('the lead without what the write-up restates', () => {
  it.each([
    [
      'Overall satisfaction differs by Region. Overall satisfaction by Region: Weighted F(4, 495) = 7.505, p < .001, η² = 0.057, unlikely to be chance. Means: North 3.751, South 3.500. n = 500. Weighted by Project weight.',
      'Overall satisfaction differs by Region. n = 500. Weighted by Project weight.',
    ],
    [
      'Basket value differs between Online and In store. Basket value for Online and In store: t(97.6) = 2.310, p = .023, d = 0.460, unlikely to be chance. Means: Online 31.456, In store 27.900. n = 100.',
      'Basket value differs between Online and In store. n = 100.',
    ],
    [
      'Satisfaction is about the same across ages. n = 40.',
      'Satisfaction is about the same across ages. n = 40.',
    ],
  ])('%#', (lead, kept) => {
    expect(leadWithoutRestatedFigures(lead)).toBe(kept);
  });
});

describe('a post hoc says which rows it was computed on', () => {
  const pairs = [{ a: 'A', b: 'B', diff: -1.1, p: 0.004, significant: true }];
  it.each([
    ['weighted', true, 'The post hoc comparisons use the weight.'],
    ['weighted', false, 'The post hoc comparisons use the weight.'],
    ['unweighted', true, 'The post hoc comparisons do not use the weight.'],
    ['', true, 'The post hoc comparisons do not use the weight.'],
  ] as const)('basis %s on a run with weight %s', (basis, weighted, expected) => {
    const text = writeUpSentence(
      'apa7',
      anova({ weighted, postHoc: { method: 'Tukey HSD', basis, pairs } })
    );
    expect(text).toContain(expected);
  });

  it('says nothing about the weight on an unweighted run with no stated basis', () => {
    const text = writeUpSentence('apa7', anova({ postHoc: { method: 'Tukey HSD', pairs } }));
    expect(text).not.toContain('the weight');
  });

  it('reads the basis from the API block', () => {
    const parsed = parseWriteUp({
      kind: 'comparison',
      test: 'one-way ANOVA',
      statistic: { symbol: 'F', value: 4.8, df: [2, 797], p: 0.009, effects: [] },
      groups: [],
      weighted: true,
      post_hoc: {
        method: 'Tukey HSD',
        basis: 'weighted',
        pairs: [{ a: 'A', b: 'B', diff: 1, p: 0.01, significant: true }],
      },
    });
    expect(parsed?.postHoc?.basis).toBe('weighted');
  });
});

describe('an adjusted p column prints in the style', () => {
  const columns = ['Group', 'Compared with', 'Mean difference', 'Adjusted p', 'Differs'];
  it.each([
    ['apa7', ['.002', '.062', '.742']],
    ['harvard', ['.002', '.062', '.742']],
    ['mla', ['.002', '.062', '.742']],
    ['chicago', ['.002', '.062', '.742']],
  ])('%s: p to three decimals and no leading zero', (style, expected) => {
    const rows = [
      ['A', 'B', '-6.14', '0.002', 'Yes'],
      ['A', 'C', '-1.2', '0.062', 'No'],
      ['B', 'C', '0.3', '0.742', 'No'],
    ];
    const shown = restylePValueCells(rows, columns, style).map(row => row[3]);
    expect(shown.map(value => value.replace(/^0/, ''))).toEqual(expected);
    expect(restyleColumnHeaders(columns, style)[3]).toBe('Adjusted p');
  });

  it('names the column Sig. in an SPSS-style table, and handles other spellings', () => {
    expect(restyleColumnHeaders(['p (adj)', 'p-adj', 'Adj. p'], 'spss')).toEqual([
      'Sig.',
      'Sig.',
      'Sig.',
    ]);
    expect(
      restylePValueCells(
        [
          ['A', '0.0004'],
          ['B', '0.5'],
        ],
        ['Group', 'p-adj'],
        'apa7'
      )
    ).toEqual([
      ['A', '< .001'],
      ['B', '.500'],
    ]);
  });
});

describe('a lead that stops half way', () => {
  it.each([
    [
      'Levene does not reject equal variances, so the equal-variance ANOVA is appropriate. The result is',
      'Levene does not reject equal variances, so the equal-variance ANOVA is appropriate.',
    ],
    ['Spend differs by region. The gap between the groups is', 'Spend differs by region.'],
    ['Spend differs by region. The table shows:', 'Spend differs by region.'],
    ['A finished sentence.', 'A finished sentence.'],
    ['The base is 500', 'The base is 500'],
    ['First line.\nSecond line that was cut and', 'First line.'],
  ])('%s', (lead, expected) => {
    expect(withoutDanglingTail(lead)).toBe(expected);
  });
});
