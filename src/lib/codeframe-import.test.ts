import {
  CODEFRAME_IMPORT_MODES,
  codeframeImportSummary,
  codesForImportMode,
  countCodeframeNets,
  keepPrecodedImportRequest,
  matchImportedThemes,
  mergeCodeframeThemes,
  shouldUseImportFrameApply,
  textColumnFromCodeColumn,
} from './codeframe-import';

describe('codeframe import helpers', () => {
  it('reads the verbatim column from the API record, not the coded name', () => {
    expect(textColumnFromCodeColumn('comment_codes', { source_text_column: 'comment' })).toBe(
      'comment'
    );
    expect(
      textColumnFromCodeColumn('sat_reason_themes', { source_text_column: 'sat_reason' })
    ).toBe('sat_reason');
    expect(textColumnFromCodeColumn('comment_codes')).toBe('comment_codes');
    expect(textColumnFromCodeColumn('Q22')).toBe('Q22');
  });

  it('counts matching and new themes against the current frame', () => {
    const current = [
      { id: 'price', label: 'Price' },
      { id: 'staff', label: 'Staff' },
    ];
    const imported = [
      { id: 'price', label: 'Price too high' },
      { id: 'quality', label: 'Quality' },
      { id: 'wait', label: 'Wait time' },
    ];
    expect(matchImportedThemes(imported, current)).toEqual({ matched: 1, newCount: 2 });
  });

  it('matches rail rows that only have labels', () => {
    const current = [{ id: 'Price', label: 'Price' }];
    const imported = [{ id: 'price', label: 'Price' }];
    expect(matchImportedThemes(imported, current).matched).toBe(1);
  });

  it('builds the Paper 9d summary with nets', () => {
    const summary = codeframeImportSummary(
      {
        codes: [
          { id: 'a', label: 'A', net: 'Value' },
          { id: 'b', label: 'B', net: 'Service' },
          { id: 'c', label: 'C', net: 'Service' },
        ],
        code_count: 3,
        net_count: 2,
      },
      [{ id: 'a', label: 'A' }]
    );
    expect(summary).toBe('3 codes, 2 nets. 1 match current themes, 2 are new.');
    expect(countCodeframeNets([{ id: 'a', label: 'A', net: 'Value' }])).toBe(1);
  });

  it('names pre-coded answer counts in the import summary', () => {
    const summary = codeframeImportSummary(
      {
        codes: [{ id: 'good_value:_positive', label: 'Good value: positive' }],
        code_count: 1,
        assignment_count: 50,
        assignments: Array.from({ length: 50 }, (_, i) => ({
          respondent_id: String(1001 + i),
          codes: ['Good value: positive'],
        })),
      },
      [{ id: 'good_value:_positive', label: 'Good value: positive' }]
    );
    expect(summary).toContain('50 pre-coded answers');
    expect(
      codesForImportMode(
        'keep_precoded',
        [{ id: 'new', label: 'New' }],
        [{ id: 'old', label: 'Old' }]
      ).map(item => item.id)
    ).toEqual(['old', 'new']);
  });

  it.each([
    {
      name: 'resp_id CSV',
      assignments: [
        { respondent_id: '1001', codes: ['Good value: positive'] },
        { respondent_id: '1002', codes: ['Good value: positive'] },
        { respondent_id: '1003', codes: ['High prices: negative'] },
      ],
      imported: [{ id: 'good_value:_positive', label: 'Good value: positive' }],
      current: [{ id: '1', label: 'Good value: positive' }],
    },
    {
      name: 'fifty-row outside file',
      assignments: Array.from({ length: 50 }, (_, i) => ({
        respondent_id: String(2000 + i),
        codes: ['Quick service: positive'],
      })),
      imported: [{ id: 'quick', label: 'Quick service: positive' }],
      current: [
        { id: '1', label: 'Coffee quality: positive' },
        { id: '2', label: 'Quick service: positive' },
      ],
    },
    {
      name: 'string serial ids',
      assignments: [
        { respondent_id: 'R-9', codes: ['Friendly staff: positive'] },
        { respondent_id: 'R-10', codes: ['Friendly staff: positive'] },
      ],
      imported: [{ id: 'staff', label: 'Friendly staff: positive' }],
      current: [{ id: 'staff', label: 'Friendly staff: positive' }],
    },
  ])('Keep pre-coded request keeps assignments for $name', ({ assignments, imported, current }) => {
    const body = keepPrecodedImportRequest({
      parsed: {
        codes: imported,
        assignments,
        assignment_count: assignments.length,
        document: { codes: imported },
      },
      current,
      textColumn: 'why_score',
      filename: 'outside.csv',
    });
    expect(body.apply).toBe(true);
    expect(body.use_model).toBe(false);
    expect(body.frame.assignments).toHaveLength(assignments.length);
    expect(body.frame.assignments[0].respondent_id).toBe(assignments[0].respondent_id);
    expect(body.frame.codes.length).toBeGreaterThanOrEqual(current.length);
    expect(body.text_column).toBe('why_score');
  });

  it('merges imported themes into the current frame', () => {
    const merged = mergeCodeframeThemes(
      [
        { id: 'price', label: 'Price', keywords: ['cost'] },
        { id: 'staff', label: 'Staff', keywords: ['staff'] },
      ],
      [
        { id: 'price', label: 'Price too high', keywords: ['expensive'] },
        { id: 'quality', label: 'Quality', keywords: ['build'] },
      ]
    );
    expect(merged.map(item => item.id)).toEqual(['price', 'staff', 'quality']);
    expect(merged[0].label).toBe('Price too high');
    expect(codesForImportMode('replace', merged, []).map(item => item.id)).toEqual([
      'price',
      'staff',
      'quality',
    ]);
    expect(shouldUseImportFrameApply('keep_precoded')).toBe(true);
    expect(shouldUseImportFrameApply('replace')).toBe(false);
    expect(CODEFRAME_IMPORT_MODES.map(item => item.label)).toEqual([
      'Use theirs, re-code answers',
      'Merge with current',
      'Keep pre-coded answers',
    ]);
  });
});
