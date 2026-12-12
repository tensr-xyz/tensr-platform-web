/**
 * Source row on the Tables screen for a merged file (Paper "TEN-257 · Tables · Source picker"):
 * one source, the merged file, or every source side by side in one table.
 */
import { tableBannerKey, type TableBannerRef } from './table-banner-refs';

export type TableFilterValue = { column: string; op: string; value: string | string[] };
export type TableFilterState = { filters: TableFilterValue[] } | null;

const asList = (value: string | string[]): string[] => (Array.isArray(value) ? value : [value]);

/** Sources the table's filter keeps ("is" conditions on the source column; empty means all). */
export function tableFilterSources(filter: TableFilterState, column: string): string[] {
  return (filter?.filters || [])
    .filter(item => item.column === column && item.op === 'in')
    .flatMap(item => asList(item.value));
}

/** Replace what narrows the source column, keeping every other condition. */
export function withTableSources(
  filter: TableFilterState,
  column: string,
  values: string[]
): TableFilterState {
  const others = (filter?.filters || []).filter(item => item.column !== column);
  const next = values.length ? [...others, { column, op: 'in', value: values }] : others;
  return next.length ? { filters: next } : null;
}

/** Click a source: add or drop it from the set the table runs on. */
export function toggleTableSource(
  filter: TableFilterState,
  column: string,
  value: string
): TableFilterState {
  const current = tableFilterSources(filter, column);
  return withTableSources(
    filter,
    column,
    current.includes(value) ? current.filter(item => item !== value) : [...current, value]
  );
}

/** True when the source column already splits the table into one column per source. */
export function isSideBySide(banners: TableBannerRef[], column: string): boolean {
  return banners.some(ref => ref.kind === 'column' && ref.column === column);
}

/** Add or drop the source column as a banner. The stub itself is never used as its own banner. */
export function toggleSideBySide(
  banners: TableBannerRef[],
  column: string,
  stub: string
): TableBannerRef[] {
  if (isSideBySide(banners, column)) {
    const key = tableBannerKey({ kind: 'column', column });
    return banners.filter(ref => tableBannerKey(ref) !== key);
  }
  if (column === stub) return banners;
  return [{ kind: 'column', column }, ...banners];
}

export type TableSourceOption = { value: string; label: string; count: number; active: boolean };

/** One option per source with its rows, from the column's value counts. Null for one source. */
export function tableSourceOptions(
  info: {
    values?: string[];
    counts?: Record<string, number>;
    value_labels?: Record<string, string>;
  } | null,
  filter: TableFilterState,
  column: string
): TableSourceOption[] | null {
  if (!info) return null;
  const values = (info.values || []).filter(value => (info.counts?.[value] || 0) > 0);
  if (values.length < 2) return null;
  const active = new Set(tableFilterSources(filter, column));
  return values.map(value => ({
    value,
    label: (info.value_labels?.[value] || value).trim() || value,
    count: info.counts?.[value] || 0,
    active: active.has(value),
  }));
}

/** "All 3 merged", or the sources the table is limited to. */
export function mergedChipLabel(options: TableSourceOption[]): string {
  return `All ${options.length} merged`;
}

/**
 * Tables offer a by-source (Side by side) banner by default on a stacked file
 * (TEN-257 C4 / Paper "TEN-257 · Tables · Source picker"): when the file has
 * 2+ sources and the new table has no banners yet, put the source column first.
 */
export function defaultBannersForStacked(
  banners: TableBannerRef[],
  sourceColumn: string | null | undefined,
  stub: string,
  sourceCount: number
): TableBannerRef[] {
  if (banners.length || !sourceColumn || sourceColumn === stub || sourceCount < 2) {
    return banners;
  }
  return [{ kind: 'column', column: sourceColumn }];
}

/** What the table ran on, in words: "Rows from cars_EN and cars_DE (600 of 900)". */
export function tableSourceCaption(options: TableSourceOption[], sideBySide: boolean): string {
  const picked = options.filter(option => option.active);
  const total = options.reduce((sum, option) => sum + option.count, 0);
  const fmt = (value: number) => value.toLocaleString('en-US');
  if (!picked.length) {
    return sideBySide
      ? `Each source in its own column (${fmt(total)} rows)`
      : `All ${options.length} sources in one table (${fmt(total)} rows)`;
  }
  const names =
    picked.length === 1
      ? picked[0].label
      : `${picked
          .slice(0, -1)
          .map(option => option.label)
          .join(', ')} and ${picked[picked.length - 1].label}`;
  const shown = picked.reduce((sum, option) => sum + option.count, 0);
  const tail = sideBySide ? ', side by side' : '';
  return `Rows from ${names} (${fmt(shown)} of ${fmt(total)})${tail}`;
}
