import type { PaletteChartKind } from '@/lib/agent-chart-from-dataset';

export type BuilderColumn = { id: string; header: string };

const YES_WORDS = new Set([
  '1',
  'yes',
  'y',
  'true',
  't',
  'selected',
  'checked',
  'ticked',
  'mentioned',
  'x',
]);
const NO_WORDS = new Set([
  '0',
  'no',
  'n',
  'false',
  'f',
  'not selected',
  'unchecked',
  'not mentioned',
]);

/** What the dataset metadata says about its columns: labels, answer labels and weight choices. */
export type ChartMetadata = {
  active_weight_column?: string | null;
  weight_columns?: string[] | null;
  columns?: ReadonlyArray<{
    name: string;
    label?: string | null;
    value_labels?: Record<string, unknown> | null;
    binary_dichotomy?: boolean | null;
    missing_count?: number | null;
    n_unique?: number | null;
    n_rows?: number | null;
    role?: string | null;
    column_kind?: string | null;
    column_type?: string | null;
    type?: string | null;
    open_end?: boolean | null;
  }> | null;
  multiple_response_sets?: ReadonlyArray<{
    type?: string | null;
    columns?: ReadonlyArray<string | { column?: string | null }> | null;
  }> | null;
};

/**
 * Columns the builder offers, named by question label. The label comes from the dataset schema,
 * then the metadata, then the loaded sheet's header; the column name is the last resort.
 */
export function builderColumns(
  names: string[],
  loaded: ReadonlyArray<{ id: string; header?: string }> | undefined,
  labels: ReadonlyMap<string, string> | undefined = undefined
): BuilderColumn[] {
  const headers = new Map((loaded ?? []).map(column => [column.id, column.header || column.id]));
  return names.map(id => {
    const own = labels?.get(id)?.trim();
    const header = own && own !== id ? own : headers.get(id) || id;
    return { id, header };
  });
}

/** Labels the metadata stores for columns, keyed by column name (empty labels are skipped). */
export function metadataLabels(meta: ChartMetadata | null | undefined): Map<string, string> {
  const labels = new Map<string, string>();
  for (const column of meta?.columns ?? []) {
    const label = typeof column.label === 'string' ? column.label.trim() : '';
    if (column.name && label) labels.set(column.name, label);
  }
  return labels;
}

function answerWordsAreYesNo(labels: Record<string, unknown>): boolean {
  const entries = Object.entries(labels).filter(([, label]) => String(label ?? '').trim());
  if (!entries.length || entries.length > 2) return false;
  const words = entries.map(([, label]) => String(label).trim().toLowerCase());
  return (
    words.some(word => YES_WORDS.has(word)) && words.every(w => YES_WORDS.has(w) || NO_WORDS.has(w))
  );
}

function answerCodesAreFlag(labels: Record<string, unknown>): boolean {
  const codes = Object.keys(labels).map(key => key.trim());
  return (
    codes.length > 0 &&
    codes.length <= 2 &&
    codes.includes('1') &&
    codes.every(c => c === '0' || c === '1')
  );
}

/**
 * Columns the metadata marks as a yes/no flag: answer labels that read yes/no, a 0/1 coding,
 * a flagged dichotomy, or a member of a select-all set.
 */
export function yesNoColumnsFromMetadata(meta: ChartMetadata | null | undefined): Set<string> {
  const flagged = new Set<string>();
  for (const column of meta?.columns ?? []) {
    if (!column?.name) continue;
    const labels = column.value_labels;
    const hasLabels = labels && typeof labels === 'object' && Object.keys(labels).length > 0;
    if (
      column.binary_dichotomy === true ||
      (hasLabels && (answerWordsAreYesNo(labels) || answerCodesAreFlag(labels)))
    ) {
      flagged.add(column.name);
    }
  }
  for (const set of meta?.multiple_response_sets ?? []) {
    if (String(set?.type ?? '').toLowerCase() !== 'dichotomy') continue;
    for (const entry of set.columns ?? []) {
      const name = typeof entry === 'string' ? entry : String(entry?.column ?? '');
      if (name) flagged.add(name);
    }
  }
  return flagged;
}

/**
 * Whether the values are a yes/no flag: at least one "yes" and every non-empty value is a
 * recognised yes or no word (or a 0/1 number).
 */
export function looksLikeYesNo(values: ReadonlyArray<unknown>): boolean {
  let yes = 0;
  let seen = 0;
  for (const value of values) {
    if (value === null || value === undefined) continue;
    const text = String(value).trim().toLowerCase();
    if (!text) continue;
    seen += 1;
    if (YES_WORDS.has(text)) yes += 1;
    else if (!NO_WORDS.has(text)) return false;
  }
  return seen > 0 && yes > 0;
}

/**
 * Venn charts compare two yes/no questions, so only those are offered, in file order: the first
 * two are the defaults. A column counts as yes/no when the metadata flags it or the loaded rows
 * read that way. With fewer than two found (nothing loaded to tell, or a file without answer
 * labels) every column stays offered, flags first, so the dialog never ends up empty.
 *
 * Palm / parallel use a brand/case column plus numeric attributes. Brand/case columns stay first
 * (non-numeric when we know types), then numeric/rating columns so the first attribute never
 * defaults to a categorical like Gender.
 */
export function orderColumnsForChart(
  kind: PaletteChartKind | undefined,
  columns: BuilderColumn[],
  rows: ReadonlyArray<Record<string, unknown>> | undefined,
  flagged: ReadonlySet<string> | undefined = undefined,
  numericIds: ReadonlySet<string> | undefined = undefined
): BuilderColumn[] {
  if (kind === 'palm' || kind === 'parallel') {
    return orderColumnsForMultivariate(columns, numericIds);
  }
  if (kind !== 'venn') return columns;
  const sample = rows?.slice(0, 500) ?? [];
  const flags: BuilderColumn[] = [];
  const rest: BuilderColumn[] = [];
  for (const column of columns) {
    const isFlag =
      Boolean(flagged?.has(column.id)) ||
      (sample.length > 0 && looksLikeYesNo(sample.map(row => row[column.id])));
    (isFlag ? flags : rest).push(column);
  }
  if (flags.length >= 2) return flags;
  return flags.length ? [...flags, ...rest] : columns;
}

/** Brand/case first (non-numeric when known), then numeric attributes for palm / parallel. */
export function orderColumnsForMultivariate(
  columns: BuilderColumn[],
  numericIds: ReadonlySet<string> | undefined = undefined
): BuilderColumn[] {
  if (!numericIds || numericIds.size === 0) return columns;
  const cases: BuilderColumn[] = [];
  const attrs: BuilderColumn[] = [];
  const other: BuilderColumn[] = [];
  for (const column of columns) {
    if (numericIds.has(column.id)) attrs.push(column);
    else cases.push(column);
  }
  if (!attrs.length) return columns;
  return [...cases, ...attrs, ...other];
}

type SankeyColumnStat = {
  missing: number | null;
  unique: number | null;
  labelled: boolean;
  weight: boolean;
  openEnd: boolean;
};

function sankeyStats(
  columns: BuilderColumn[],
  meta: ChartMetadata | null | undefined,
  rows: ReadonlyArray<Record<string, unknown>> | undefined
): Map<string, SankeyColumnStat> {
  const byName = new Map((meta?.columns ?? []).map(column => [column.name, column]));
  const weights = new Set<string>(meta?.weight_columns ?? []);
  const active =
    typeof meta?.active_weight_column === 'string' ? meta.active_weight_column.trim() : '';
  if (active) weights.add(active);
  const sample = rows?.slice(0, 800) ?? [];
  const stats = new Map<string, SankeyColumnStat>();
  for (const column of columns) {
    const info = byName.get(column.id);
    const role = String(info?.role || info?.column_kind || info?.column_type || info?.type || '')
      .trim()
      .toLowerCase();
    let missing =
      typeof info?.missing_count === 'number' && Number.isFinite(info.missing_count)
        ? info.missing_count
        : null;
    let unique =
      typeof info?.n_unique === 'number' && Number.isFinite(info.n_unique) ? info.n_unique : null;
    if (sample.length && (missing === null || unique === null)) {
      const seen = new Set<string>();
      let blank = 0;
      for (const row of sample) {
        const value = row[column.id];
        if (value === null || value === undefined || String(value).trim() === '') blank += 1;
        else seen.add(String(value));
      }
      if (missing === null) missing = blank;
      if (unique === null) unique = seen.size;
    }
    const labels = info?.value_labels;
    stats.set(column.id, {
      missing,
      unique,
      labelled: Boolean(labels && typeof labels === 'object' && Object.keys(labels).length > 0),
      weight: weights.has(column.id) || role === 'weight',
      openEnd: info?.open_end === true || role === 'open_end',
    });
  }
  return stats;
}

function sankeyEligible(stat: SankeyColumnStat | undefined, nRows: number | undefined): boolean {
  if (!stat || stat.weight || stat.openEnd) return false;
  const rows = nRows && nRows > 0 ? nRows : 0;
  if (stat.unique !== null && rows > 0 && stat.unique >= Math.max(20, Math.floor(rows * 0.5))) {
    return false;
  }
  if (stat.unique !== null && stat.unique > 20 && !stat.labelled) return false;
  if (stat.unique !== null && stat.unique < 2) return false;
  return true;
}

/**
 * Sankey starts on a routed pair: the source was asked of some respondents, and the
 * target was asked of fewer of them. Coffee visit frequency then satisfaction is that
 * pair. Demographics and the respondent id stay out. With no missing counts, the first
 * two columns stay the fallback.
 */
export function defaultSankeyColumns(
  columns: BuilderColumn[],
  meta: ChartMetadata | null | undefined,
  nRows?: number,
  rows?: ReadonlyArray<Record<string, unknown>>
): { x: string; y: string } {
  const fallback = {
    x: columns[0]?.id || '',
    y: columns[1]?.id || columns[0]?.id || '',
  };
  const stats = sankeyStats(columns, meta, rows);
  const known = [...stats.values()].some(stat => stat.missing !== null);
  if (!known) return fallback;
  const rowCount =
    nRows ??
    meta?.columns?.find(column => typeof column.n_rows === 'number')?.n_rows ??
    rows?.length;
  const eligible = columns.filter(column =>
    sankeyEligible(stats.get(column.id), rowCount ?? undefined)
  );
  for (let i = 0; i < eligible.length; i += 1) {
    const source = stats.get(eligible[i]!.id);
    if (!source || source.missing === null || source.missing <= 0) continue;
    for (let j = i + 1; j < eligible.length; j += 1) {
      const target = stats.get(eligible[j]!.id);
      if (!target || target.missing === null) continue;
      if (target.missing > source.missing) {
        return { x: eligible[i]!.id, y: eligible[j]!.id };
      }
    }
  }
  for (let i = 0; i < eligible.length; i += 1) {
    const source = stats.get(eligible[i]!.id);
    if (!source || source.missing === null) continue;
    for (let j = i + 1; j < eligible.length; j += 1) {
      const target = stats.get(eligible[j]!.id);
      if (!target || target.missing === null) continue;
      if (target.missing > source.missing) {
        return { x: eligible[i]!.id, y: eligible[j]!.id };
      }
    }
  }
  if (eligible.length >= 2) return { x: eligible[0]!.id, y: eligible[1]!.id };
  return fallback;
}

/** Default brand/case and first attribute for palm / parallel (numeric attribute when known). */
export function defaultMultivariateColumns(
  columns: BuilderColumn[],
  numericIds: ReadonlySet<string> | undefined = undefined
): { x: string; y: string } {
  const ordered = orderColumnsForMultivariate(columns, numericIds);
  const x = ordered[0]?.id || '';
  if (!numericIds || numericIds.size === 0) {
    return { x, y: ordered[1]?.id || ordered[0]?.id || '' };
  }
  const firstAttr = ordered.find(column => numericIds.has(column.id) && column.id !== x);
  return { x, y: firstAttr?.id || ordered[1]?.id || ordered[0]?.id || '' };
}

/**
 * The weights the builder offers, by label: the file's weight columns and the active weight.
 * Before the metadata has loaded (or if it fails) every column is offered, as before.
 */
export function weightChoicesFor(
  columns: BuilderColumn[],
  meta: ChartMetadata | null | undefined,
  active: string | null | undefined,
  labels: ReadonlyMap<string, string> | undefined = undefined
): BuilderColumn[] {
  if (!meta) return columns;
  const wanted = new Set<string>(meta.weight_columns ?? []);
  const activeName = typeof active === 'string' ? active.trim() : '';
  if (activeName) wanted.add(activeName);
  const byId = new Map(columns.map(column => [column.id, column]));
  return [...wanted].map(id => {
    const known = byId.get(id);
    const own = labels?.get(id)?.trim();
    return { id, header: own && own !== id ? own : known?.header || id };
  });
}

/**
 * The weight the builder starts on: the project's active weight when there is one, otherwise
 * none. The active weight is offered even when it is a hidden helper column.
 */
export function defaultChartWeight(activeWeight: string | null | undefined): string {
  const active = typeof activeWeight === 'string' ? activeWeight.trim() : '';
  return active || '__none__';
}
