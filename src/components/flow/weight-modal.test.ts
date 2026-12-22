import {
  achievedShare,
  buildCalibrateEssBody,
  buildCombineWeightsBody,
  buildFileWeightBody,
  buildFrequencyBody,
  buildPanelBody,
  buildScreenRakeBody,
  buildSpanBody,
  categoryMeanWeight,
  countsFromPercents,
  describeUncoveredRows,
  fileMatchLines,
  groupTargetsBody,
  formatEffectiveBase,
  marginFor,
  numericTargetsBody,
  PREVIOUS_WEIGHT,
  resolveCode,
  resolveWeightedTotal,
  shareLabel,
  unweightedShare,
  sharesMissHundred,
  targetPercents,
  targetSum,
} from './weight-targets';
import { recoverSavedWeightVersion } from './weight-modal';

describe('weight modal', () => {
  it.each([
    [
      'parent-a',
      [
        { dataset_id: 'old', parent_dataset_id: 'parent-a', updated_at: '2026-12-01T10:00:00Z' },
        {
          dataset_id: 'new',
          parent_dataset_id: 'parent-a',
          original_filename: 'Raked weight',
          updated_at: '2026-12-09T18:23:26Z',
        },
        { dataset_id: 'other', parent_dataset_id: 'elsewhere', updated_at: '2026-12-10T10:00:00Z' },
      ],
      'new',
    ],
    [
      'tip-1',
      [
        {
          id: 'child-1',
          parent_dataset_id: 'tip-1',
          created_at: '2026-12-08T12:00:00Z',
          original_filename: 'Combined',
        },
      ],
      'child-1',
    ],
    [
      'wave-x',
      [
        {
          dataset_id: 'later',
          parent_dataset_id: 'wave-x',
          updated_at: '2026-12-09T20:00:00Z',
        },
        {
          dataset_id: 'earlier',
          parent_dataset_id: 'wave-x',
          updated_at: '2026-12-09T19:00:00Z',
        },
      ],
      'later',
    ],
  ] as const)(
    'recovers the newest child when a weight save times out after commit: %s',
    async (parent, rows, expectedId) => {
      const recovered = await recoverSavedWeightVersion(parent, async () => [...rows]);
      expect(recovered?.derived_dataset_id || recovered?.dataset_id).toBe(expectedId);
      expect(recovered?.parent_dataset_id).toBe(parent);
    }
  );

  it('returns null when no child version landed', async () => {
    expect(await recoverSavedWeightVersion('missing', async () => [])).toBeNull();
    expect(
      await recoverSavedWeightVersion('p', async () => [
        { dataset_id: 'x', parent_dataset_id: 'other' },
      ])
    ).toBeNull();
  });
  it('sends the typed percents, the same encoding the agent uses', () => {
    expect(
      targetPercents([
        { code: 'East', percent: '25' },
        { code: 'West', percent: '75' },
        { code: 'Blank', percent: '' },
      ])
    ).toEqual({ East: 25, West: 75 });
  });

  it('still converts percents to counts when a caller asks for expansion totals', () => {
    expect(countsFromPercents([{ code: 'East', percent: '25' }], 400)).toEqual({ East: 100 });
    expect(countsFromPercents([{ code: 'East', percent: '' }], 400)).toEqual({});
  });

  it('reads the weighted share and the category mean from the rake margin', () => {
    const margin = marginFor(
      [{ column: 'region', level: 'East', achieved: 100 }],
      'region',
      'East'
    );
    expect(shareLabel(0.182)).toBe('18.2%');
    expect(shareLabel(unweightedShare(154, 800))).toBe('19.3%');
    expect(shareLabel(unweightedShare(131, 800))).toBe('16.4%');
    expect(achievedShare(margin?.achieved || 0, 400)).toBe('25.0%');
    expect(categoryMeanWeight(100, 80)).toBe('1.25');
  });

  it('posts floor, cap, and a named design weight with the percent targets', () => {
    expect(
      buildScreenRakeBody(
        [
          {
            column: 'region',
            codes: [
              { code: 'East', percent: '40' },
              { code: 'West', percent: '60' },
            ],
          },
        ],
        { floor: '0.5', cap: '3', startFrom: 'panel_weight', preview: true }
      )
    ).toEqual({
      categorical_targets: { region: { East: 40, West: 60 } },
      lower: 0.5,
      upper: 3,
      design_weight_column: 'panel_weight',
      preview: true,
    });
  });

  it('posts use_existing_weight when the screen starts from the previous weight', () => {
    expect(
      buildScreenRakeBody([{ column: 'sex', codes: [{ code: 'F', percent: '51' }] }], {
        startFrom: PREVIOUS_WEIGHT,
      })
    ).toEqual({
      categorical_targets: { sex: { F: 51 } },
      use_existing_weight: true,
    });
  });

  it('resolves weighted totals for sample, people, thousands, and custom', () => {
    expect(resolveWeightedTotal('sample', '1204')).toBeUndefined();
    expect(resolveWeightedTotal('people', '45200')).toBe(45200);
    expect(resolveWeightedTotal('thousands', '45.2')).toBe(45200);
    expect(resolveWeightedTotal('custom', '0')).toBeUndefined();
  });

  it('posts weighted_total with the rake body when Limits & total sets one', () => {
    expect(
      buildScreenRakeBody([{ column: 'region', codes: [{ code: 'East', percent: '40' }] }], {
        weightedTotal: 500,
        floor: '0.3',
        cap: '3',
      })
    ).toEqual({
      categorical_targets: { region: { East: 40 } },
      lower: 0.3,
      upper: 3,
      weighted_total: 500,
    });
  });

  it('builds a combine body with at least two columns and an optional total', () => {
    expect(buildCombineWeightsBody(['design_wt'])).toBeNull();
    expect(buildCombineWeightsBody(['design_wt', 'nr_wt'], { total: 1204 })).toEqual({
      columns: ['design_wt', 'nr_wt'],
      total: 1204,
    });
  });

  it('shows effective base as a whole count across fractional inputs', () => {
    expect(formatEffectiveBase(751.058)).toBe('751');
    expect(formatEffectiveBase(204.2)).toBe('204');
    expect(formatEffectiveBase(15272.7)).toBe('15,273');
    expect(formatEffectiveBase('not-a-number')).toBe('');
  });

  it.each([
    [[{ column: 'spend', target: '1,200' }], { spend: 1200 }],
    [
      [
        { column: 'people', target: ' 3.5 ' },
        { column: '', target: '10' },
        { column: 'age', target: 'abc' },
      ],
      { people: 3.5 },
    ],
    [[{ column: 'visits', target: '' }], {}],
  ])('keeps only numeric targets with a variable and a number (%#)', (rows, expected) => {
    expect(numericTargetsBody(rows)).toEqual(expected);
  });

  it('allows numeric targets on their own and mixed with category targets', () => {
    expect(
      buildScreenRakeBody([], { numericTargets: [{ column: 'spend', target: '500' }] })
    ).toEqual({
      categorical_targets: {},
      numeric_targets: { spend: 500 },
    });
    expect(
      buildScreenRakeBody([{ column: 'sex', codes: [{ code: 'F', percent: '52' }] }], {
        numericTargets: [{ column: 'hh', target: '2.4' }],
      })
    ).toEqual({
      categorical_targets: { sex: { F: 52 } },
      numeric_targets: { hh: 2.4 },
    });
    expect(buildScreenRakeBody([], { numericTargets: [{ column: 'x', target: '' }] })).toBeNull();
  });

  it('flags counts, force-to-100 and per-group raking only when they apply', () => {
    const groups = [{ column: 'region', codes: [{ code: 'N', percent: '6000' }] }];
    expect(buildScreenRakeBody(groups, { targetsAreCounts: true, forceTo100: true })).toEqual({
      categorical_targets: { region: { N: 6000 } },
      targets_are_counts: true,
    });
    expect(buildScreenRakeBody(groups, { forceTo100: true, recomputeBy: 'wave' })).toEqual({
      categorical_targets: { region: { N: 6000 } },
      force_targets_to_100: true,
      recompute_by: 'wave',
    });
    // Numeric targets alone have no categories to count or scale.
    expect(
      buildScreenRakeBody([], {
        targetsAreCounts: true,
        forceTo100: true,
        recomputeBy: 'wave',
        numericTargets: [{ column: 'spend', target: '10' }],
      })
    ).toEqual({ categorical_targets: {}, numeric_targets: { spend: 10 } });
  });

  it.each([
    [
      [
        { code: 'a', percent: '40' },
        { code: 'b', percent: '50' },
      ],
      90,
      true,
    ],
    [
      [
        { code: 'a', percent: '49.5' },
        { code: 'b', percent: '50.5' },
      ],
      100,
      false,
    ],
    [
      [
        { code: 'a', percent: '0.6' },
        { code: 'b', percent: '0.4' },
      ],
      1,
      false,
    ],
    [[{ code: 'a', percent: '' }], null, false],
  ])('warns when shares do not add up to 100 (%#)', (codes, sum, warn) => {
    expect(targetSum(codes)).toBe(sum);
    expect(sharesMissHundred(targetSum(codes))).toBe(warn);
  });

  it.each([
    [{}, {}],
    [{ stratum: 'region' }, { stratum_column: 'region' }],
    [{ stratum: ' ', designWeight: 'dw' }, { design_weight_column: 'dw' }],
  ])('builds a calibrate-to-effective-base body (%#)', (options, expected) => {
    expect(buildCalibrateEssBody(options)).toEqual(expected);
  });

  it('builds frequency bodies and needs a count column', () => {
    expect(buildFrequencyBody({ column: '' })).toBeNull();
    expect(buildFrequencyBody({ column: 'n_cases' })).toEqual({ column: 'n_cases' });
    expect(buildFrequencyBody({ column: ' cnt ', roundCounts: true })).toEqual({
      column: 'cnt',
      round_counts: true,
    });
  });

  it.each([
    [{ respondent: '' }, null],
    [{ respondent: 'pid' }, { respondent_column: 'pid', mode: 'per_respondent' }],
    [
      { respondent: 'pid', weightColumn: 'dw', mode: 'consistent' as const, total: '1,500' },
      { respondent_column: 'pid', mode: 'consistent', weight_column: 'dw', total: 1500 },
    ],
    [
      { respondent: 'id', total: '-4' },
      { respondent_column: 'id', mode: 'per_respondent' },
    ],
  ])('builds a panel weight body (%#)', (options, expected) => {
    expect(buildPanelBody(options)).toEqual(expected);
  });

  it.each([
    [{ column: 'seg' }, null],
    [
      { column: 'seg', levels: ['a', 'b'], minimum: '3' },
      { column: 'seg', levels: ['a', 'b'], outside: 'neutral' },
    ],
    [
      { column: 'age', minimum: '18', maximum: '34', outside: 'exclude' as const },
      { column: 'age', minimum: 18, maximum: 34, outside: 'exclude' },
    ],
    [
      { column: 'age', maximum: '65', weightColumn: 'dw' },
      { column: 'age', maximum: 65, weight_column: 'dw', outside: 'neutral' },
    ],
  ])('builds a span-only body from categories or a range (%#)', (options, expected) => {
    expect(buildSpanBody(options)).toEqual(expected);
  });

  it.each([
    [{ otherId: '', weightColumn: 'w', keys: [{ here: 'id', other: 'id' }] }, null],
    [{ otherId: 'f2', weightColumn: '', keys: [{ here: 'id', other: 'id' }] }, null],
    [{ otherId: 'f2', weightColumn: 'w', keys: [{ here: 'id', other: '' }] }, null],
    [
      { otherId: 'f2', weightColumn: 'dw', keys: [{ here: 'pid', other: 'panelist' }] },
      {
        other_dataset_id: 'f2',
        keys: [{ here: 'pid', other: 'panelist' }],
        weight_column: 'dw',
        unmatched: 'exclude',
      },
    ],
    [
      {
        otherId: ' f9 ',
        weightColumn: ' w ',
        keys: [
          { here: 'wave', other: 'w' },
          { here: '', other: '' },
          { here: 'person', other: 'p' },
        ],
        unmatched: 'neutral' as const,
        total: '2,400',
      },
      {
        other_dataset_id: 'f9',
        keys: [
          { here: 'wave', other: 'w' },
          { here: 'person', other: 'p' },
        ],
        weight_column: 'w',
        unmatched: 'neutral',
        total: 2400,
      },
    ],
  ])(
    'builds a weight-from-another-file body once every choice is made (%#)',
    (options, expected) => {
      expect(buildFileWeightBody(options)).toEqual(expected);
    }
  );

  it.each([
    [undefined, []],
    [{ matched: 10, n_rows: 10 }, ['10 of 10 cases matched']],
    [
      {
        matched: 1184,
        n_rows: 1200,
        unmatched: 16,
        unmatched_sample: ['a1', 'b2'],
        other_unused: 42,
        other_file: 'panel.csv',
      },
      [
        '1,184 of 1,200 cases matched',
        '16 had no match and are left out of the weighted base. For example a1, b2.',
        '42 cases in panel.csv matched no one here.',
      ],
    ],
    [
      { matched: 9, n_rows: 10, unmatched: 1, unmatched_handling: 'neutral', other_unused: 1 },
      [
        '9 of 10 cases matched',
        '1 had no match and get weight 1.',
        '1 case in the other file matched no one here.',
      ],
    ],
  ])('says how well the cases matched (%#)', (report, expected) => {
    expect(fileMatchLines(report)).toEqual(expected);
  });
});

describe('rows the targets do not cover', () => {
  const nameOf = (column: string) => ({ region: 'Region', q3: 'Brand used' })[column] || column;
  const levelOf = (column: string, code: string) =>
    ({ 'region:4': 'London', 'q3:9': 'Other' })[`${column}:${code}`] || code;

  it('names the variable, the category and the count, never empty brackets', () => {
    expect(
      describeUncoveredRows(
        [{ column: 'region', missing_rows: 0, untargeted: { '4': 497 } }],
        nameOf,
        levelOf
      )
    ).toEqual(['Region: 497 in London']);
    expect(
      describeUncoveredRows(
        [{ column: 'q3', missing_rows: 12, untargeted: { '9': 1200, '8': 3 } }],
        nameOf,
        levelOf
      )
    ).toEqual(['Brand used: 1,200 in Other, 3 in 8, 12 blank']);
    expect(describeUncoveredRows([{ column: 'region', missing_rows: 7 }], nameOf, levelOf)).toEqual(
      ['Region: 7 blank']
    );
  });

  it('leaves out variables with nothing uncovered', () => {
    expect(
      describeUncoveredRows(
        [
          { column: 'region', missing_rows: 0, untargeted: {} },
          { column: 'q3', missing_rows: 2 },
        ],
        nameOf,
        levelOf
      )
    ).toEqual(['Brand used: 2 blank']);
    expect(describeUncoveredRows([], nameOf, levelOf)).toEqual([]);
  });

  it('matches stored target levels to the codes the column lists', () => {
    expect(resolveCode(['1.0', '2.0'], '2')).toBe('2.0');
    expect(resolveCode(['1', '2'], '2.0')).toBe('2');
    expect(resolveCode(['East', 'West'], 'East')).toBe('East');
    expect(resolveCode(['East'], 'North')).toBe('North');
    expect(marginFor([{ column: 'a', level: '3.0', achieved: 5 }], 'a', '3')?.achieved).toBe(5);
  });
});

describe('different targets for each group', () => {
  const shared = [
    {
      column: 'sex',
      codes: [
        { code: '1', percent: '50' },
        { code: '2', percent: '50' },
      ],
    },
  ];

  it('posts only the groups and variables with a typed number', () => {
    expect(
      groupTargetsBody({
        '1': { sex: { '1': '48', '2': '52' } },
        '2': { sex: { '1': '', '2': ' ' } },
        '3': { sex: { '1': 'abc' }, age: { a: '60', b: '40' } },
      })
    ).toEqual({
      '1': { sex: { '1': 48, '2': 52 } },
      '3': { age: { a: 60, b: 40 } },
    });
    expect(groupTargetsBody(undefined)).toEqual({});
    expect(groupTargetsBody({})).toEqual({});
  });

  it.each([
    ['wave', { W1: { sex: { '1': '40', '2': '60' } } }],
    ['region', { N: { sex: { '1': '45', '2': '55' } }, S: { sex: { '1': '55', '2': '45' } } }],
    ['period', { Q4: { sex: { '1': '10.5', '2': '89.5' } } }],
  ])('sends group targets next to the shared ones when raking within %s', (by, groupTargets) => {
    const body = buildScreenRakeBody(shared, { recomputeBy: by, groupTargets });
    expect(body?.recompute_by).toBe(by);
    expect(body?.categorical_targets).toEqual({ sex: { '1': 50, '2': 50 } });
    expect(body?.group_targets).toEqual(groupTargetsBody(groupTargets));
  });

  it('allows group targets alone, and drops them when not raking within a group', () => {
    const groupTargets = { W1: { sex: { '1': '40', '2': '60' } } };
    expect(
      buildScreenRakeBody([{ column: 'sex', codes: [] }], { recomputeBy: 'wave', groupTargets })
    ).toMatchObject({
      recompute_by: 'wave',
      group_targets: { W1: { sex: { '1': 40, '2': 60 } } },
    });
    expect(buildScreenRakeBody([{ column: 'sex', codes: [] }], { groupTargets })).toBeNull();
    expect(buildScreenRakeBody(shared, { groupTargets })).not.toHaveProperty('group_targets');
  });
});
