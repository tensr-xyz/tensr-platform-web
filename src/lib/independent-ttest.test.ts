import {
  chosenIndependentTtest,
  dedupeLeveneTables,
  metricsWithChosenTtest,
  reportedIndependentTtestLead,
  writeUpWithChosenTtest,
} from '@/lib/independent-ttest';

const equalAssumed = {
  test: 'independent_samples_t',
  t_statistic: 1.721,
  p_value: 0.086,
  degrees_of_freedom: 599.9,
  cohens_d: 0.128,
  levene_test: { statistic: 0.4, p_value: 0.52 },
  ttest_equal_variances: { t_statistic: 1.754, p_value: 0.08, degrees_of_freedom: 798 },
  ttest_unequal_variances: { t_statistic: 1.721, p_value: 0.086, degrees_of_freedom: 599.9 },
  group_labels: ['North', 'South'],
  group_means: [12.5, 10.1],
  group_sds: [3.2, 2.8],
  group_sizes: [40, 38],
};

const welchNeeded = {
  ...equalAssumed,
  levene_test: { statistic: 12, p_value: 0.001 },
  t_statistic: 2.1,
  p_value: 0.041,
  degrees_of_freedom: 88.4,
  ttest_equal_variances: { t_statistic: 1.9, p_value: 0.06, degrees_of_freedom: 120 },
  ttest_unequal_variances: { t_statistic: 2.1, p_value: 0.041, degrees_of_freedom: 88.4 },
};

const flagOnlyWelch = { ...welchNeeded, equal_variances_assumed: false };

describe('chosen independent t-test (TEN-251:C3)', () => {
  it.each([
    ['equal assumed', equalAssumed, 1.754, 798, false],
    ['welch needed', welchNeeded, 2.1, 88.4, true],
    ['flag only', flagOnlyWelch, 2.1, 88.4, true],
  ] as const)('%s matches the table row', (_name, raw, t, df, welch) => {
    const chosen = chosenIndependentTtest(raw);
    expect(chosen.tStatistic).toBe(t);
    expect(chosen.degreesOfFreedom).toBe(df);
    expect(chosen.useWelch).toBe(welch);
  });

  it('rewrites metrics so the lead agrees with the table', () => {
    const metrics = [
      { label: 't statistic (Welch)', value: '1.721' },
      { label: 'p-value (Welch)', value: '0.086' },
      { label: 'df (Welch)', value: '599.9' },
    ];
    const next = metricsWithChosenTtest(metrics, equalAssumed)!;
    expect(next[0].value).toBe('1.754');
    expect(next[0].label).toBe('t statistic');
    expect(next[2].value).toBe('798');
  });

  it('rewrites write-up figures the same way', () => {
    const writeUp = {
      test: 'Welch t test',
      statistic: { symbol: 't', value: 1.721, df: [599.9], p: 0.086, effects: [] },
    };
    const next = writeUpWithChosenTtest(writeUp, equalAssumed)!;
    expect(next.test).toBe('independent-samples t test');
    expect(next.statistic.value).toBe(1.754);
    expect(next.statistic.df).toEqual([798]);
  });

  it.each([
    ['apa equal', equalAssumed, 'apa7', 't(798)', 'p = .080', '599.9'],
    ['harvard equal', equalAssumed, 'harvard', 't(798)', 'p = 0.080', '1.721'],
    ['welch shape', welchNeeded, 'apa7', 't(88.4)', 'p = .041', 't(120)'],
  ] as const)(
    'rebuilds the Open-page lead from the table row (%s)',
    (_name, raw, style, expectFrag, expectP, forbid) => {
      const staleWriteUp = {
        kind: 'comparison' as const,
        test: 'Welch t test',
        outcome: 'spend',
        grouping: 'region',
        statistic: {
          symbol: 't',
          value: Number(raw.t_statistic),
          df: [Number(raw.degrees_of_freedom)],
          p: Number(raw.p_value),
          effects: [['d', 0.12] as [string, number]],
          n: null,
        },
        groups: [],
        weighted: false,
      };
      const lead = reportedIndependentTtestLead({
        style,
        decimals: 1,
        writeUp: staleWriteUp,
        metrics: [
          { label: 't statistic (Welch)', value: String(raw.t_statistic) },
          { label: 'p-value', value: String(raw.p_value) },
        ],
        record: raw,
      });
      expect(lead).toContain(expectFrag);
      expect(lead).toContain(expectP);
      expect(lead).not.toContain(forbid);
      expect(lead.toLowerCase().includes('welch')).toBe(
        raw === welchNeeded || raw === flagOnlyWelch
      );
    }
  );

  it('drops a bare Test table when Levene already lists the same F and p', () => {
    const tables = [
      {
        id: 'levene_test',
        title: "Levene's Test for Equality of Variances",
        columns: ['', 'F', 'Sig.'],
        rows: [['Equal variances', '0.014', '.907']],
      },
      {
        id: 'bare_test',
        title: 'Test',
        columns: ['statistic', 'p value'],
        rows: [['0.014', '.907']],
      },
      {
        id: 'independent_samples_test',
        title: 'Independent Samples Test',
        columns: ['', 't', 'df', 'Sig. (2-tailed)'],
        rows: [['Equal variances assumed', '1.754', '798', '.080']],
      },
    ];
    const next = dedupeLeveneTables(tables);
    expect(next.map(t => t.id)).toEqual(['levene_test', 'independent_samples_test']);
  });
});
