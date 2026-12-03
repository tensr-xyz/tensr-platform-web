import {
  TAB_SPEC_TOTAL_ONLY,
  tabSpecHeading,
  tabSpecNotCarried,
  tabSpecBuildableCount,
  tabSpecBuildLabel,
  tabSpecChoiceFor,
  tabSpecChoices,
  tabSpecConfidenceLabel,
  tabSpecOpenCount,
  tabSpecPickKey,
  tabSpecPickable,
  tabSpecPickerOptions,
  tabSpecSuggestedPicks,
  type TabSpecRow,
  tabSpecFileLine,
  tabSpecIsMatched,
  tabSpecPreviewRows,
  tabSpecReviewLabel,
  tabSpecStatusLabel,
  tabSpecSummaryLine,
  type TabSpecReport,
} from './tab-spec-panel';

const report: TabSpecReport = {
  filename: 'W4 tab plan.xlsx',
  n_tables: 42,
  n_banners: 3,
  n_matched: 40,
  n_needs_you: 2,
  file_line: '42 tables · 3 banners',
  summary_line: '40 matched · 2 need you · stat tests, bases and nets taken from the spec',
  tables: [
    {
      index: 1,
      title: 'Awareness (prompted)',
      banner_label: 'Demographics',
      status: 'matched',
      status_label: 'Matched',
    },
    {
      index: 3,
      title: '"Q22 recode 1-3 = Low"',
      banner_label: 'Demographics',
      status: 'needs_question',
      status_label: 'Pick question',
      refusal: { reason: 'The stub text does not match one question in this file.' },
    },
  ],
};

describe('tab spec panel helpers', () => {
  it('keeps Paper 10h file and summary lines', () => {
    expect(tabSpecFileLine(report)).toBe('42 tables · 3 banners');
    expect(tabSpecSummaryLine(report)).toContain('40 matched');
    expect(tabSpecBuildLabel(40)).toBe('Build 40 tables');
    expect(tabSpecReviewLabel(2)).toBe('Review 2');
  });

  it('labels matched and pick-question rows', () => {
    expect(tabSpecStatusLabel(report.tables![0])).toBe('Matched');
    expect(tabSpecStatusLabel(report.tables![1])).toBe('Pick question');
    expect(tabSpecIsMatched(report.tables![0])).toBe(true);
    expect(tabSpecIsMatched(report.tables![1])).toBe(false);
  });

  it('filters preview rows for review', () => {
    const review = tabSpecPreviewRows(report, { reviewOnly: true });
    expect(review).toHaveLength(1);
    expect(review[0].status).toBe('needs_question');
  });
});

const pickRow = (overrides: Partial<TabSpecRow>): TabSpecRow => ({
  index: 1,
  title: 'T',
  banner_label: 'Region',
  status: 'needs_question',
  ...overrides,
});

describe('tab spec review picks', () => {
  it('formats a confidence and hides a missing one', () => {
    expect(tabSpecConfidenceLabel(0.97)).toBe('97%');
    expect(tabSpecConfidenceLabel(1)).toBe('100%');
    expect(tabSpecConfidenceLabel(0)).toBe('');
    expect(tabSpecConfidenceLabel(undefined)).toBe('');
  });

  it('offers a picker only for the pieces that are open', () => {
    const row = pickRow({
      status: 'check_match',
      stub_matches: [
        { text: 'Q5', column: 'q5', confidence: 0.97 },
        { text: 'Hyper', column: 'fmt', confidence: 0.7 },
      ],
      banner_matches: [{ text: 'Region', column: 'region', confidence: 1 }],
    });
    expect(tabSpecPickable(row)).toEqual({ stub: [1], banner: [] });
    expect(tabSpecPickable(pickRow({ status: 'matched' }))).toEqual({ stub: [], banner: [] });
  });

  it('keeps confident pieces when one piece of a row is picked', () => {
    const row = pickRow({
      stub_matches: [
        { text: 'Q5', column: 'q5', confidence: 0.97 },
        { text: 'Nope', column: null, confidence: 0 },
      ],
      banner_matches: [{ text: 'Region', column: 'region', confidence: 1 }],
    });
    expect(tabSpecChoiceFor(row, {})).toBeUndefined();
    expect(tabSpecChoiceFor(row, { [tabSpecPickKey(1, 'stub', 1)]: 'income' })).toEqual({
      stub_columns: ['q5', 'income'],
    });
  });

  it('treats a blank banner as open and allows Total only', () => {
    const row = pickRow({
      banner_label: '—',
      stub_matches: [{ text: 'Region', column: 'region', confidence: 1 }],
      banner_matches: [],
    });
    expect(tabSpecPickable(row).banner).toEqual([0]);
    expect(
      tabSpecChoiceFor(row, { [tabSpecPickKey(1, 'banner', 0)]: TAB_SPEC_TOTAL_ONLY })
    ).toEqual({
      banner_columns: [],
    });
  });

  it('does not offer to re-pick a banner written as code', () => {
    const row = pickRow({
      stub_matches: [{ text: 'Zzz', column: null }],
      banner_matches: [
        { text: 'Young: Age(1)', column: null, method: 'banner code', confidence: 1 },
      ],
    });
    expect(tabSpecPickable(row).banner).toEqual([]);
  });

  it('counts a row as buildable once every open piece has a pick', () => {
    const rows = [
      pickRow({ index: 1, status: 'matched' }),
      pickRow({
        index: 2,
        stub_matches: [{ text: 'a', column: null }],
        banner_matches: [{ column: 'r', confidence: 1 }],
      }),
      pickRow({
        index: 3,
        stub_matches: [{ text: 'b', column: null }],
        banner_matches: [{ column: 'r', confidence: 1 }],
      }),
    ];
    const report: TabSpecReport = { tables: rows };
    expect(tabSpecBuildableCount(report, {})).toBe(1);
    expect(tabSpecOpenCount(report, {})).toBe(2);
    const picks = { [tabSpecPickKey(2, 'stub', 0)]: 'x' };
    expect(tabSpecBuildableCount(report, picks)).toBe(2);
    expect(Object.keys(tabSpecChoices(report, picks))).toEqual(['2']);
  });

  it('puts the row candidates before the other variables in a picker', () => {
    const report: TabSpecReport = {
      variables: [
        { column: 'a', label: 'A' },
        { column: 'b', label: 'B' },
        { column: 'c', label: 'C' },
      ],
    };
    const options = tabSpecPickerOptions(report, {
      candidates: [{ column: 'b', label: 'B', confidence: 0.8 }],
    });
    expect(options.map(item => item.column)).toEqual(['b', 'a', 'c']);
  });

  it('fills open pieces from the best suggestion', () => {
    const row = pickRow({
      stub_matches: [
        { text: 'Hyper', column: null, candidates: [{ column: 'fmt', label: 'Format' }] },
      ],
      banner_matches: [{ text: 'Shopper', column: 'shop', confidence: 0.6 }],
    });
    expect(tabSpecSuggestedPicks(row)).toEqual({ '1:stub:0': 'fmt', '1:banner:0': 'shop' });
  });
});

describe('setup files from another tool', () => {
  it.each([
    ['WinCross job', 'Bring in your tables from WinCross job'],
    ['Quantum axis', 'Bring in your tables from Quantum axis'],
    ['SPSS syntax', 'Bring in your tables from SPSS syntax'],
  ])('heads the review for %s', (kind, title) => {
    const heading = tabSpecHeading({ source_kind: kind });
    expect(heading.title).toBe(title);
    expect(heading.eyebrow).toContain('Setup file');
  });

  it('keeps the tab plan heading when no setup file was read', () => {
    for (const report of [undefined, null, {}, { source_kind: '  ' }]) {
      expect(tabSpecHeading(report).title).toBe('Build tables from your spec');
    }
  });

  it('lists only the lines that say something about what was not carried across', () => {
    expect(tabSpecNotCarried(undefined)).toEqual([]);
    expect(tabSpecNotCarried({ not_carried: [] })).toEqual([]);
    expect(tabSpecNotCarried({ not_carried: ['  ', '2 recodes were not applied.', ''] })).toEqual([
      '2 recodes were not applied.',
    ]);
    expect(tabSpecNotCarried({ not_carried: ['a', 'b', 'c'] })).toHaveLength(3);
  });
});
