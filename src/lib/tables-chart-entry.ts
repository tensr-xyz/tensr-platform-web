/**
 * Tables → Chart entry path (TEN-146).
 * Banner tables must open TableBars, never the raw scatter builder with an ID axis.
 */

import { columnKind, type ColumnKindRecord } from '@/lib/column-kind';
import { chartSeriesFromBook } from '@/lib/flow-survey';

/**
 * True when Chart should stay on the banner-table chart (type picker), not scatter.
 * Any open stub, saved-table id, or book with cells keeps the researcher on that path
 * — including while a rail open is still loading (book briefly null).
 */
export function tablesChartUsesBanner(opts: {
  book?: Record<string, unknown> | null;
  stub?: string | null;
  /** Saved table id currently open or opening (TEN-146 Chart entry). */
  openSpecId?: string | null;
  /** Chart view pinned the open table's series (TEN-146 C13). */
  chartFrozen?: boolean;
}): boolean {
  if (opts.chartFrozen) return true;
  if (String(opts.openSpecId || '').trim()) return true;
  if (String(opts.stub || '').trim()) return true;
  if (chartSeriesFromBook(opts.book ?? null).length > 0) return true;
  const rows = opts.book && Array.isArray(opts.book.rows) ? opts.book.rows : [];
  return rows.length > 0;
}

/** Axis picks for the legacy respondent-level chart: never default to an ID column. */
export function pickNonIdChartAxes(
  columns: Array<{ name: string; label?: string } & ColumnKindRecord>
): {
  x: string;
  y: string;
} {
  const usable = columns.filter(column => columnKind(column) !== 'id');
  const pool = usable.length ? usable : columns;
  return {
    x: pool[0]?.name || '',
    y: pool[1]?.name || pool[0]?.name || '',
  };
}
