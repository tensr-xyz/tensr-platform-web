/**
 * Provenance for a live value: which table/cell it reads, and which report
 * filter / segment last produced the painted number (TEN-149 C3 two-fail rule).
 * Kept beside the document model so the inspector can show the binding without
 * writing filtered numbers into the saved report.
 */

import { isReportFilterActive, reportFilterSummary, type ReportFilter } from '@/lib/report-filter';
import type { TextBinding } from '@/lib/report-document';

export type LiveValueBindingMeta = {
  tableLabel: string;
  cellLabel: string;
  filterLabel: string;
  segmentLabel: string;
  computedAt: string;
};

/** Human "Everyone" / filter summary for the Live value panel. */
export function liveValueFilterLabel(filter: ReportFilter | null | undefined): string {
  if (!filter || !isReportFilterActive(filter)) return 'Everyone';
  return reportFilterSummary(filter) || 'Everyone';
}

/** Segment line: the banner leaf name when Segments wrote the filter, else All. */
export function liveValueSegmentLabel(segmentLabel: string | null | undefined): string {
  const text = String(segmentLabel || '').trim();
  return text || 'All segments';
}

/** Cell line from the binding (labels only). */
export function liveValueCellLabel(binding: TextBinding | null | undefined): string {
  if (!binding || binding.kind === 'page_number') return '';
  if (binding.kind === 'sample_size') return 'Base';
  if (binding.kind === 'commentary') return 'Commentary';
  const row = String(binding.rowKey || '').trim();
  const col = String(binding.colKey || '').trim() || 'Total';
  if (!row) return col;
  return `${row} · ${col}`;
}

/** Stamp after a successful refresh under the current audience. */
export function stampLiveValueBindingMeta(options: {
  tableLabel: string;
  binding: TextBinding | null | undefined;
  filter: ReportFilter | null | undefined;
  segmentLabel?: string | null;
  now?: Date;
}): LiveValueBindingMeta {
  const when = options.now || new Date();
  return {
    tableLabel: String(options.tableLabel || '').trim() || 'Table',
    cellLabel: liveValueCellLabel(options.binding),
    filterLabel: liveValueFilterLabel(options.filter),
    segmentLabel: liveValueSegmentLabel(options.segmentLabel),
    computedAt: when.toISOString(),
  };
}

/** Short clock for the panel ("14:32" or "just now" within a minute). */
export function liveValueComputedWhenLabel(
  iso: string | null | undefined,
  now: Date = new Date()
): string {
  const raw = String(iso || '').trim();
  if (!raw) return 'Not computed yet';
  const then = Date.parse(raw);
  if (!Number.isFinite(then)) return 'Not computed yet';
  const deltaMs = now.getTime() - then;
  if (deltaMs >= 0 && deltaMs < 60_000) return 'Just now';
  try {
    return new Date(then).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return raw;
  }
}
