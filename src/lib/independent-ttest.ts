/**
 * Pick the independent-samples t-test row the tables report (Levene-chosen).
 * Lead, Copy and metrics must use the same row (TEN-251 C3 / lesson L5).
 */

import {
  parseWriteUp,
  reportedResultFromMetrics,
  writeUpSentence,
  type OutputStyleId,
  type WriteUpFigures,
} from '@/lib/output-styles';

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

export function isIndependentTtestRecord(
  record: Record<string, unknown> | null | undefined
): boolean {
  if (!record) return false;
  return (
    record.test === 'independent_samples_t' ||
    record.ttest_equal_variances != null ||
    record.ttest_unequal_variances != null
  );
}

/** Unwrap nested `result` payloads saved on analysis runs. */
export function unwrapTtestRecord(
  raw: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!raw) return null;
  if (isIndependentTtestRecord(raw)) return raw;
  const nested = raw.result;
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    const inner = nested as Record<string, unknown>;
    if (isIndependentTtestRecord(inner)) return inner;
  }
  return isIndependentTtestRecord(raw) ? raw : null;
}

function effectsFromRecord(record: Record<string, unknown>): Array<[string, number]> {
  const d = asNumber(record.cohens_d);
  return d == null ? [] : [['d', d]];
}

function groupsFromRecord(record: Record<string, unknown>): WriteUpFigures['groups'] {
  const labels = Array.isArray(record.group_labels)
    ? record.group_labels.map(item => String(item ?? ''))
    : Array.isArray(record.group_names)
      ? record.group_names.map(item => String(item ?? ''))
      : [];
  const means = Array.isArray(record.group_means) ? record.group_means : [];
  const sds = Array.isArray(record.group_sds) ? record.group_sds : [];
  const sizes = Array.isArray(record.group_sizes) ? record.group_sizes : [];
  return labels.map((label, index) => ({
    label,
    n: asNumber(sizes[index]),
    mean: asNumber(means[index]),
    sd: asNumber(sds[index]),
  }));
}

/** Build write-up figures from the raw result when the stored write_up is missing. */
export function writeUpFiguresFromTtestRecord(
  record: Record<string, unknown>
): WriteUpFigures | null {
  const chosen = chosenIndependentTtest(record);
  if (chosen.tStatistic == null || chosen.pValue == null) return null;
  return {
    kind: 'comparison',
    test: chosen.useWelch ? 'Welch t test' : 'independent-samples t test',
    outcome: typeof record.outcome === 'string' ? record.outcome : '',
    grouping: typeof record.grouping === 'string' ? record.grouping : '',
    statistic: {
      symbol: 't',
      value: chosen.tStatistic,
      df: chosen.degreesOfFreedom == null ? [] : [chosen.degreesOfFreedom],
      p: chosen.pValue,
      effects: effectsFromRecord(record),
      n: null,
    },
    groups: groupsFromRecord(record),
    weighted: false,
  };
}

/**
 * Results sentence for the Open page / Copy: built from write-up figures after
 * syncing to the Levene-chosen row, then formatted in the project style (L5, L27).
 */
export function reportedIndependentTtestLead(args: {
  style: OutputStyleId | string | null | undefined;
  decimals?: number | null;
  writeUp?: WriteUpFigures | WriteUpLike | null;
  metrics?: Array<{ label: string; value: string }>;
  record: Record<string, unknown> | null | undefined;
}): string {
  const record = unwrapTtestRecord(args.record) || args.record;
  if (!record || !isIndependentTtestRecord(record)) return '';
  const fromStored = args.writeUp
    ? writeUpWithChosenTtest(args.writeUp as WriteUpFigures, record)
    : null;
  const figures =
    (fromStored && fromStored.statistic?.value != null ? (fromStored as WriteUpFigures) : null) ||
    writeUpFiguresFromTtestRecord(record) ||
    parseWriteUp(record.write_up);
  if (figures?.statistic) {
    const synced = writeUpWithChosenTtest(figures, record) || figures;
    return writeUpSentence(args.style, synced as WriteUpFigures, {
      decimals: args.decimals,
      markup: 'plain',
    });
  }
  const metrics = metricsWithChosenTtest(args.metrics, record) || args.metrics;
  return reportedResultFromMetrics(metrics, args.style, { decimals: args.decimals }) || '';
}

type TableLike = { id?: string; title: string; columns: string[]; rows: string[][] };

function isLeveneTitle(title: string): boolean {
  return /levene/i.test(title);
}

function isBareAssumptionTest(table: TableLike): boolean {
  if (!/^test$/i.test(table.title.trim())) return false;
  const headers = table.columns.map(column => column.trim().toLowerCase());
  return (
    headers.some(column => /stat/i.test(column)) && headers.some(column => /p|sig/i.test(column))
  );
}

/** Keep one Levene table; drop a bare "Test" that only repeats Levene's F and p. */
export function dedupeLeveneTables<T extends TableLike>(tables: T[]): T[] {
  const hasLevene = tables.some(table => isLeveneTitle(table.title));
  if (!hasLevene) return tables;
  const seenLevene = new Set<string>();
  return tables.filter(table => {
    if (isBareAssumptionTest(table)) return false;
    if (!isLeveneTitle(table.title)) return true;
    const key = table.rows.map(row => row.join('|')).join(';');
    if (seenLevene.has(key)) return false;
    seenLevene.add(key);
    return true;
  });
}
