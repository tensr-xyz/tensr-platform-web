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

/** Columns the builder offers: the dataset's column names, labelled from the loaded sheet when it has one. */
export function builderColumns(
  names: string[],
  loaded: ReadonlyArray<{ id: string; header?: string }> | undefined
): BuilderColumn[] {
  const headers = new Map((loaded ?? []).map(column => [column.id, column.header || column.id]));
  return names.map(id => ({ id, header: headers.get(id) || id }));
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
 * Venn charts compare two yes/no columns, so flag-like columns come first. Without loaded rows
 * (the dataset schema only) every column is offered in its original order.
 */
export function orderColumnsForChart(
  kind: PaletteChartKind | undefined,
  columns: BuilderColumn[],
  rows: ReadonlyArray<Record<string, unknown>> | undefined
): BuilderColumn[] {
  if (kind !== 'venn' || !rows?.length) return columns;
  const sample = rows.slice(0, 500);
  const flags: BuilderColumn[] = [];
  const rest: BuilderColumn[] = [];
  for (const column of columns) {
    (looksLikeYesNo(sample.map(row => row[column.id])) ? flags : rest).push(column);
  }
  return flags.length ? [...flags, ...rest] : columns;
}

/**
 * The weight the builder starts on: the project's active weight when there is one, otherwise
 * none. The active weight is offered even when it is a hidden helper column.
 */
export function defaultChartWeight(activeWeight: string | null | undefined): string {
  const active = typeof activeWeight === 'string' ? activeWeight.trim() : '';
  return active || '__none__';
}
