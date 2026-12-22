export type WeightCode = {
  code: string;
  count: number;
  percentage: number;
};

export type WeightMargin = {
  column: string;
  level: string;
  achieved: number;
};

export function shareLabel(percentage: number): string {
  if (!Number.isFinite(percentage)) return '';
  return `${(percentage * 100).toFixed(1)}%`;
}

/** Unweighted category share from row counts. The frequency percentage follows the active weight. */
export function unweightedShare(count: number, answered: number): number {
  if (!Number.isFinite(count) || !Number.isFinite(answered) || answered <= 0) return Number.NaN;
  return count / answered;
}

export function countsFromPercents(
  codes: { code: string; percent: string }[],
  base: number
): Record<string, number> {
  const counts: Record<string, number> = {};
  if (!Number.isFinite(base) || base <= 0) return counts;
  for (const row of codes) {
    const percent = Number(row.percent);
    if (!row.code || row.percent.trim() === '' || !Number.isFinite(percent)) continue;
    counts[row.code] = (percent / 100) * base;
  }
  return counts;
}

/** The percent values the user typed. Same encoding the agent sends for rake. */
export function targetPercents(codes: { code: string; percent: string }[]): Record<string, number> {
  const percents: Record<string, number> = {};
  for (const row of codes) {
    const percent = Number(row.percent);
    if (!row.code || row.percent.trim() === '' || !Number.isFinite(percent)) continue;
    percents[row.code] = percent;
  }
  return percents;
}

export function achievedShare(achieved: number, base: number): string {
  if (!Number.isFinite(achieved) || !Number.isFinite(base) || base <= 0) return '';
  return `${((achieved / base) * 100).toFixed(1)}%`;
}

export function categoryMeanWeight(achieved: number, count: number): string {
  if (!Number.isFinite(achieved) || !Number.isFinite(count) || count <= 0) return '';
  return (achieved / count).toFixed(2);
}

/** Kish / effective base shown on the weighting screen — always a whole count. */
export function formatEffectiveBase(value: unknown): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  return Math.round(number).toLocaleString('en-GB');
}

/** A category code without stray spaces or a trailing ".0", so "2", "2.0" and " 2 " match. */
export function normaliseLevel(code: string): string {
  return String(code ?? '')
    .trim()
    .replace(/\.0+$/, '');
}

/** The code a level belongs to, matching "1" and "1.0"; the level itself when nothing matches. */
export function resolveCode(codes: string[], level: string): string {
  if (codes.includes(level)) return level;
  const key = normaliseLevel(level);
  return codes.find(code => normaliseLevel(code) === key) ?? level;
}

export function marginFor(
  margins: WeightMargin[] | undefined,
  column: string,
  code: string
): WeightMargin | undefined {
  const key = normaliseLevel(code);
  return (margins || []).find(row => row.column === column && normaliseLevel(row.level) === key);
}

export type CoverageItem = {
  column: string;
  missing_rows?: number;
  untargeted?: Record<string, number>;
};

/**
 * One plain line per variable for rows the targets do not cover: the categories that have no
 * target and the blank answers, with counts. Variables with nothing uncovered are left out.
 */
export function describeUncoveredRows(
  items: CoverageItem[],
  nameOf: (column: string) => string,
  levelOf: (column: string, code: string) => string
): string[] {
  const lines: string[] = [];
  for (const item of items) {
    const parts: string[] = [];
    const uncovered = Object.entries(item.untargeted || {}).sort(
      (a, b) => Number(b[1]) - Number(a[1])
    );
    for (const [code, count] of uncovered) {
      if (Number(count) > 0) {
        parts.push(`${Number(count).toLocaleString('en-GB')} in ${levelOf(item.column, code)}`);
      }
    }
    if (Number(item.missing_rows) > 0) {
      parts.push(`${Number(item.missing_rows).toLocaleString('en-GB')} blank`);
    }
    if (parts.length) lines.push(`${nameOf(item.column)}: ${parts.join(', ')}`);
  }
  return lines;
}

/** Start-from choice on the weighting screen. Empty = equal weights of 1. */
export const PREVIOUS_WEIGHT = '__previous__';

/** How the weighted sample size is chosen on Limits & total (Paper 9c). */
export type WeightedTotalMode = 'sample' | 'people' | 'thousands' | 'custom';

/**
 * Resolve the number posted as weighted_total.
 * sample = leave the rake sum alone (undefined).
 * thousands = typed figure × 1000 (population in thousands).
 */
export function resolveWeightedTotal(mode: WeightedTotalMode, custom: string): number | undefined {
  if (mode === 'sample') return undefined;
  const n = Number(custom);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return mode === 'thousands' ? n * 1000 : n;
}

export function buildCombineWeightsBody(
  columns: string[],
  options: { total?: number; weightLabel?: string } = {}
): { columns: string[]; total?: number; weight_label?: string } | null {
  const names = columns.map(name => name.trim()).filter(Boolean);
  if (names.length < 2) return null;
  return {
    columns: names,
    ...(options.total != null && options.total > 0 ? { total: options.total } : {}),
    ...(options.weightLabel ? { weight_label: options.weightLabel } : {}),
  };
}

export type ScreenRakeOptions = {
  missingHandling?: '' | 'keep_unweighted' | 'missing_target' | 'exclude';
  missingTargets?: Record<string, string>;
  /** Lower weight bound. Blank or non-positive = no floor. */
  floor?: string;
  /** Upper weight bound. Blank or non-positive = no cap. */
  cap?: string;
  /**
   * Design weight: empty = equal 1, PREVIOUS_WEIGHT = keep the current weight,
   * otherwise a column name.
   */
  startFrom?: string;
  /** After raking, rescale so sum(w) matches this total. */
  weightedTotal?: number;
  /** The typed targets are head counts for the whole population, not shares. */
  targetsAreCounts?: boolean;
  /** Scale each variable's shares so they add up to 100%. */
  forceTo100?: boolean;
  /** Numeric variables to weight to a total, for example spend. */
  numericTargets?: NumericTargetRow[];
  /** Rake separately inside each level of this column (per wave, per sub-sample). */
  recomputeBy?: string;
  /** Different targets for some groups: group level, then variable, then category code. */
  groupTargets?: Record<string, Record<string, Record<string, string>>>;
  preview?: boolean;
};

/** Per-group targets as the API takes them: only groups and variables with a typed number. */
export function groupTargetsBody(
  groupTargets: Record<string, Record<string, Record<string, string>>> | undefined
): Record<string, Record<string, Record<string, number>>> {
  const out: Record<string, Record<string, Record<string, number>>> = {};
  for (const [level, columns] of Object.entries(groupTargets || {})) {
    for (const [column, codes] of Object.entries(columns || {})) {
      const typed = targetPercents(
        Object.entries(codes || {}).map(([code, percent]) => ({ code, percent }))
      );
      if (!Object.keys(typed).length) continue;
      out[level] = { ...(out[level] || {}), [column]: typed };
    }
  }
  return out;
}

export type NumericTargetRow = { column: string; target: string };

/** Numeric targets as the API takes them: only rows with a column and a finite number. */
export function numericTargetsBody(rows: NumericTargetRow[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    const column = row.column.trim();
    const text = row.target.trim().replace(/,/g, '');
    const value = Number(text);
    if (!column || !text || !Number.isFinite(value)) continue;
    out[column] = value;
  }
  return out;
}

/** What the typed targets for one variable add up to, or null when none are filled in. */
export function targetSum(codes: { code: string; percent: string }[]): number | null {
  const values = Object.values(targetPercents(codes));
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0);
}

/** True when shares are off 100 enough to be misread as head counts by the API. */
export function sharesMissHundred(sum: number | null): boolean {
  return sum != null && sum > 1.01 && Math.abs(sum - 100) > 1;
}

/** Body the weighting screen posts to /weights/rake (percents, caps, design weight). */
export function buildScreenRakeBody(
  groups: { column: string; codes: { code: string; percent: string }[] }[],
  options: ScreenRakeOptions = {}
): Record<string, unknown> | null {
  const categorical: Record<string, Record<string, number>> = {};
  for (const group of groups) {
    const targets = targetPercents(group.codes);
    if (Object.keys(targets).length) categorical[group.column] = targets;
  }
  const numeric = numericTargetsBody(options.numericTargets || []);
  const recomputeBy = (options.recomputeBy || '').trim();
  const perGroup = recomputeBy ? groupTargetsBody(options.groupTargets) : {};
  const hasGroupTargets = Object.keys(perGroup).length > 0;
  if (!Object.keys(categorical).length && !Object.keys(numeric).length && !hasGroupTargets) {
    return null;
  }

  const handling = options.missingHandling || '';
  const missingTargets = Object.fromEntries(
    Object.entries(options.missingTargets || {})
      .filter(
        ([column, value]) => categorical[column] && Number.isFinite(Number(value)) && value.trim()
      )
      .map(([column, value]) => [column, Number(value)])
  );
  const lower = Number(options.floor);
  const upper = Number(options.cap);
  const startFrom = (options.startFrom || '').trim();
  const weightedTotal = options.weightedTotal;

  return {
    categorical_targets: categorical,
    ...(handling ? { missing_handling: handling } : {}),
    ...(handling === 'missing_target' ? { missing_targets: missingTargets } : {}),
    ...(Number.isFinite(lower) && lower > 0 ? { lower } : {}),
    ...(Number.isFinite(upper) && upper > 0 ? { upper } : {}),
    ...(startFrom === PREVIOUS_WEIGHT
      ? { use_existing_weight: true }
      : startFrom
        ? { design_weight_column: startFrom }
        : {}),
    ...(weightedTotal != null && weightedTotal > 0 ? { weighted_total: weightedTotal } : {}),
    ...(Object.keys(numeric).length ? { numeric_targets: numeric } : {}),
    ...(options.targetsAreCounts && Object.keys(categorical).length
      ? { targets_are_counts: true }
      : {}),
    ...(options.forceTo100 && !options.targetsAreCounts && Object.keys(categorical).length
      ? { force_targets_to_100: true }
      : {}),
    ...(recomputeBy && (Object.keys(categorical).length || hasGroupTargets)
      ? { recompute_by: recomputeBy }
      : {}),
    ...(hasGroupTargets ? { group_targets: perGroup } : {}),
    ...(options.preview ? { preview: true } : {}),
  };
}

/** The other ways to build a weight, each posted to its own route. */
export type OtherWeightMethod = 'ess' | 'frequency' | 'panel' | 'span' | 'file';

export type FileWeightChoices = {
  otherId: string;
  weightColumn: string;
  /** Pairs of (column here, column in the other file) that identify the same case. */
  keys: { here: string; other: string }[];
  unmatched?: 'exclude' | 'neutral';
  total?: string;
};

/** The request for a weight that lives in another file; null until every choice is made. */
export function buildFileWeightBody(options: FileWeightChoices): Record<string, unknown> | null {
  const otherId = options.otherId.trim();
  const weightColumn = options.weightColumn.trim();
  const keys = options.keys
    .map(pair => ({ here: pair.here.trim(), other: pair.other.trim() }))
    .filter(pair => pair.here && pair.other);
  if (!otherId || !weightColumn || !keys.length) return null;
  const total = Number((options.total || '').replace(/,/g, ''));
  return {
    other_dataset_id: otherId,
    keys,
    weight_column: weightColumn,
    unmatched: options.unmatched || 'exclude',
    ...(Number.isFinite(total) && total > 0 ? { total } : {}),
  };
}

export type FileMatchReport = {
  n_rows?: number;
  matched?: number;
  unmatched?: number;
  unmatched_sample?: string[];
  other_unused?: number;
  other_file?: string;
  unmatched_handling?: string;
  efficiency?: number;
  kish_ess?: number;
  min_weight?: number;
  max_weight?: number;
};

/** The lines under "Match check": how many cases matched and what happens to the rest. */
export function fileMatchLines(report: FileMatchReport | null | undefined): string[] {
  if (!report || report.matched == null || report.n_rows == null) return [];
  const group = (value: number) => value.toLocaleString('en-GB');
  const lines = [`${group(report.matched)} of ${group(report.n_rows)} cases matched`];
  const missing = report.unmatched || 0;
  if (missing) {
    const what =
      report.unmatched_handling === 'neutral'
        ? 'get weight 1'
        : 'are left out of the weighted base';
    const sample = (report.unmatched_sample || []).filter(Boolean);
    lines.push(
      `${group(missing)} had no match and ${what}.${sample.length ? ` For example ${sample.join(', ')}.` : ''}`
    );
  }
  const unused = report.other_unused || 0;
  if (unused) {
    const file = report.other_file || 'the other file';
    lines.push(
      `${group(unused)} ${unused === 1 ? 'case' : 'cases'} in ${file} matched no one here.`
    );
  }
  return lines;
}

export function buildCalibrateEssBody(options: {
  stratum?: string;
  designWeight?: string;
}): Record<string, string> {
  const stratum = (options.stratum || '').trim();
  const design = (options.designWeight || '').trim();
  return {
    ...(stratum ? { stratum_column: stratum } : {}),
    ...(design ? { design_weight_column: design } : {}),
  };
}

export function buildFrequencyBody(options: {
  column: string;
  roundCounts?: boolean;
}): { column: string; round_counts?: boolean } | null {
  const column = options.column.trim();
  if (!column) return null;
  return { column, ...(options.roundCounts ? { round_counts: true } : {}) };
}

export type PanelMode = 'per_respondent' | 'consistent';

export function buildPanelBody(options: {
  respondent: string;
  weightColumn?: string;
  mode?: PanelMode;
  total?: string;
}): Record<string, unknown> | null {
  const respondent = options.respondent.trim();
  if (!respondent) return null;
  const weightColumn = (options.weightColumn || '').trim();
  const total = Number((options.total || '').replace(/,/g, ''));
  return {
    respondent_column: respondent,
    mode: options.mode || 'per_respondent',
    ...(weightColumn ? { weight_column: weightColumn } : {}),
    ...(Number.isFinite(total) && total > 0 ? { total } : {}),
  };
}

export function buildSpanBody(options: {
  column: string;
  levels?: string[];
  minimum?: string;
  maximum?: string;
  weightColumn?: string;
  outside?: 'neutral' | 'exclude';
}): Record<string, unknown> | null {
  const column = options.column.trim();
  if (!column) return null;
  const levels = (options.levels || []).filter(Boolean);
  const minimum = options.minimum?.trim() ? Number(options.minimum) : NaN;
  const maximum = options.maximum?.trim() ? Number(options.maximum) : NaN;
  const hasRange = Number.isFinite(minimum) || Number.isFinite(maximum);
  if (!levels.length && !hasRange) return null;
  const weightColumn = (options.weightColumn || '').trim();
  return {
    column,
    ...(levels.length ? { levels } : {}),
    ...(!levels.length && Number.isFinite(minimum) ? { minimum } : {}),
    ...(!levels.length && Number.isFinite(maximum) ? { maximum } : {}),
    ...(weightColumn ? { weight_column: weightColumn } : {}),
    outside: options.outside || 'neutral',
  };
}
