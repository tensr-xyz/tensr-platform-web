/** Pure helpers for the source strip on Responses (Paper "TEN-257 · Responses · Merged source"). */
import { valueLabel, type ColumnValues, type FlowFilter } from './filters-panel-logic';

export type SourceColumnInfo = { name: string; label?: string | null };

export type SourceChip = {
  value: string;
  label: string;
  count: number;
  active: boolean;
};

const SOURCE_NAME = /^source_wave(?:_\w+)?$/i;
const SOURCE_LABEL = /^source(?: file| wave)?$/i;

/** The column a stack or join adds so each row keeps its source file, or null for a single source. */
export function findSourceColumn(columns: SourceColumnInfo[]): string | null {
  const byName = columns.find(column => SOURCE_NAME.test(column.name));
  if (byName) return byName.name;
  const byLabel = columns.find(column => SOURCE_LABEL.test(String(column.label || '').trim()));
  return byLabel ? byLabel.name : null;
}

/** Values the current filters keep for this column ("is any of" only; empty means all sources). */
export function activeSources(filters: FlowFilter[], column: string): string[] {
  return filters
    .filter(filter => filter.column === column && filter.op === 'is_any_of')
    .flatMap(filter => filter.values);
}

/** One chip per source, in the order the file lists them. Null when fewer than two sources exist. */
export function sourceChips(
  info: ColumnValues | null | undefined,
  filters: FlowFilter[],
  column: string
): SourceChip[] | null {
  if (!info) return null;
  const values = (info.values || []).filter(value => (info.counts?.[value] || 0) > 0);
  if (values.length < 2) return null;
  const active = new Set(activeSources(filters, column));
  return values.map(value => ({
    value,
    label: valueLabel(value, info.value_labels),
    count: info.counts[value] || 0,
    active: active.has(value),
  }));
}

/** Click a chip: add or drop that source, keeping every other filter. */
export function toggleSourceFilter(
  filters: FlowFilter[],
  column: string,
  value: string
): FlowFilter[] {
  const others = filters.filter(filter => filter.column !== column);
  const current = activeSources(filters, column);
  const next = current.includes(value)
    ? current.filter(item => item !== value)
    : [...current, value];
  return next.length ? [...others, { column, op: 'is_any_of', values: next }] : others;
}

/** "All sources": drop whatever narrows the source column. */
export function clearSourceFilter(filters: FlowFilter[], column: string): FlowFilter[] {
  return filters.filter(filter => filter.column !== column);
}

/** "300 + 300 + 300 = 900", so the sources visibly add up to the file. */
export function sourceSumText(chips: SourceChip[]): string {
  const total = chips.reduce((sum, chip) => sum + chip.count, 0);
  return `${chips.map(chip => chip.count.toLocaleString('en-US')).join(' + ')} = ${total.toLocaleString('en-US')}`;
}

/** "300 of 900 rows" when some sources are picked, else the sum text. */
export function sourceCaption(chips: SourceChip[]): string {
  const picked = chips.filter(chip => chip.active);
  const total = chips.reduce((sum, chip) => sum + chip.count, 0);
  if (!picked.length) return sourceSumText(chips);
  const shown = picked.reduce((sum, chip) => sum + chip.count, 0);
  return `${shown.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} rows`;
}
