/**
 * Pick the independent-samples t-test row the tables report (Levene-chosen).
 * Lead, Copy and metrics must use the same row (TEN-251 C3 / lesson L5).
 */

export type ChosenIndependentTtest = {
  tStatistic: number | null;
  pValue: number | null;
  degreesOfFreedom: number | null;
  equalVariancesAssumed: boolean | null;
  useWelch: boolean | null;
};

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function rowOf(record: Record<string, unknown>, key: string): Record<string, unknown> | null {
  const row = record[key];
  return row && typeof row === 'object' && !Array.isArray(row)
    ? (row as Record<string, unknown>)
    : null;
}

export function equalVariancesAssumed(record: Record<string, unknown>): boolean | null {
  if (record.equal_variances_assumed != null) return Boolean(record.equal_variances_assumed);
  const levene = rowOf(record, 'levene_test');
  const p = levene ? asNumber(levene.p_value) : null;
  if (p == null) return null;
  return p >= 0.05;
}

export function chosenIndependentTtest(record: Record<string, unknown>): ChosenIndependentTtest {
  const assumed = equalVariancesAssumed(record);
  const row =
    assumed === true
      ? rowOf(record, 'ttest_equal_variances')
      : assumed === false
        ? rowOf(record, 'ttest_unequal_variances')
        : null;
  const tStatistic = asNumber(row?.t_statistic) ?? asNumber(record.t_statistic);
  const pValue = asNumber(row?.p_value) ?? asNumber(record.p_value);
  const degreesOfFreedom = asNumber(row?.degrees_of_freedom) ?? asNumber(record.degrees_of_freedom);
  return {
    tStatistic,
    pValue,
    degreesOfFreedom,
    equalVariancesAssumed: assumed,
    useWelch: assumed == null ? null : !assumed,
  };
}

/** Rewrite metric labels/values so the Open page lead matches the table. */
export function metricsWithChosenTtest(
  metrics: Array<{ label: string; value: string }> | undefined,
  record: Record<string, unknown> | null | undefined
): Array<{ label: string; value: string }> | undefined {
  if (!metrics?.length || !record) return metrics;
  const isT =
    record.test === 'independent_samples_t' ||
    record.ttest_equal_variances != null ||
    record.ttest_unequal_variances != null;
  if (!isT) return metrics;
  const chosen = chosenIndependentTtest(record);
  if (chosen.tStatistic == null || chosen.pValue == null) return metrics;
  const tag = chosen.useWelch ? ' (Welch)' : '';
  const fmt = (n: number) => String(n);
  return metrics.map(item => {
    const label = item.label.trim().toLowerCase();
    if (label.startsWith('t statistic')) {
      return { label: `t statistic${tag}`, value: fmt(chosen.tStatistic!) };
    }
    if (label.startsWith('p-value') || label === 'p' || label.startsWith('sig')) {
      return { label: `p-value${tag}`, value: fmt(chosen.pValue!) };
    }
    if (label.startsWith('df')) {
      return {
        label: `df${tag}`,
        value: chosen.degreesOfFreedom == null ? item.value : fmt(chosen.degreesOfFreedom),
      };
    }
    return item;
  });
}

type WriteUpLike = {
  test?: string;
  statistic?: { symbol?: string; value?: number; df?: number[]; p?: number; effects?: unknown };
  [key: string]: unknown;
};

/** Patch a stored write-up so its t/df/p match the table's variance row. */
export function writeUpWithChosenTtest<T extends WriteUpLike>(
  writeUp: T | null | undefined,
  record: Record<string, unknown> | null | undefined
): T | null | undefined {
  if (!writeUp?.statistic || !record) return writeUp;
  const isT =
    record.test === 'independent_samples_t' ||
    record.ttest_equal_variances != null ||
    record.ttest_unequal_variances != null;
  if (!isT) return writeUp;
  const chosen = chosenIndependentTtest(record);
  if (chosen.tStatistic == null || chosen.pValue == null) return writeUp;
  const df = chosen.degreesOfFreedom == null ? writeUp.statistic.df : [chosen.degreesOfFreedom];
  const test =
    chosen.useWelch === true
      ? 'Welch t test'
      : chosen.useWelch === false
        ? 'independent-samples t test'
        : writeUp.test;
  return {
    ...writeUp,
    test,
    statistic: {
      ...writeUp.statistic,
      value: chosen.tStatistic,
      p: chosen.pValue,
      df,
    },
  };
}
