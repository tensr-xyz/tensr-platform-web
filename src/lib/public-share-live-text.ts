/**
 * Refresh live-text bindings on a published report after a group pick (TEN-152 C2).
 * Bindings ship on the public payload; numbers come from the refiltered run books.
 */

import { bannerBookFromPublicRun } from '@/lib/public-share-banner-book';
import { cellValueText, type TextBinding } from '@/lib/report-document';
import type { PublicSharePageObject, PublicShareReportPage } from '@/lib/public-share';

function asBinding(raw: unknown): TextBinding | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const kind = String(row.kind || '').trim();
  if (kind !== 'cell' && kind !== 'sample_size') return null;
  return {
    kind: kind as TextBinding['kind'],
    sourceObjectId: String(row.source_object_id || row.sourceObjectId || '').trim() || null,
    runId: String(row.run_id || row.runId || '').trim() || null,
    pinId: String(row.pin_id || row.pinId || '').trim() || null,
    tableSpecId: String(row.table_spec_id || row.tableSpecId || '').trim() || null,
    rowKey: String(row.row_key || row.rowKey || '').trim() || null,
    colKey: String(row.col_key || row.colKey || '').trim() || null,
    stat: String(row.stat || 'percent').trim() || 'percent',
    template: String(row.template || '').trim() || null,
    prefix: String(row.prefix || '').trim() || null,
    suffix: String(row.suffix || '').trim() || null,
    stale: false,
    reason: null,
    auto: false,
    fingerprint: null,
  };
}

function bookForBinding(
  binding: TextBinding,
  objects: PublicSharePageObject[],
  runs: Record<string, Record<string, unknown>>
): Record<string, unknown> | null {
  const keys = [binding.runId, binding.pinId, binding.tableSpecId].filter(Boolean) as string[];
  if (binding.sourceObjectId) {
    const linked = objects.find(obj => obj.id === binding.sourceObjectId);
    const runId = String(linked?.run_id || '').trim();
    if (runId) keys.unshift(runId);
  }
  for (const key of keys) {
    const book = bannerBookFromPublicRun(runs[key]);
    if (book) return book;
  }
  return null;
}

function resolveBindingText(
  binding: TextBinding,
  objects: PublicSharePageObject[],
  runs: Record<string, Record<string, unknown>>
): string {
  if (binding.kind === 'sample_size') {
    for (const key of [binding.runId, binding.pinId, binding.tableSpecId].filter(
      Boolean
    ) as string[]) {
      const run = runs[key];
      const filter = run?.viewer_filter;
      if (filter && typeof filter === 'object') {
        const base = Number((filter as { base_n?: unknown }).base_n);
        if (Number.isFinite(base) && base > 0) return String(Math.round(base));
      }
      const book = bannerBookFromPublicRun(run);
      const total = (
        book?.banner_columns as { id?: string; bases?: { unweighted_n?: number } }[] | undefined
      )?.find(col => String(col.id || '') === 'total');
      const n = total?.bases?.unweighted_n;
      if (typeof n === 'number' && n > 0) return String(Math.round(n));
    }
    return '';
  }
  if (binding.kind !== 'cell') return '';
  const book = bookForBinding(binding, objects, runs);
  if (!book) return '';
  const value = cellValueText(book, {
    rowKey: binding.rowKey,
    colKey: binding.colKey,
    stat: binding.stat || 'percent',
  });
  if (!value) return '';
  return `${binding.prefix || ''}${value}${binding.suffix || ''}`;
}

function refreshObject(
  obj: PublicSharePageObject,
  objects: PublicSharePageObject[],
  runs: Record<string, Record<string, unknown>>
): PublicSharePageObject {
  const binding = asBinding(obj.binding);
  let text = obj.text;
  if (binding) {
    const next = resolveBindingText(binding, objects, runs);
    if (next) text = next;
  }
  const runsIn = Array.isArray(obj.runs) ? obj.runs : [];
  if (!runsIn.length) {
    return binding && text !== obj.text ? { ...obj, text } : obj;
  }
  let changed = Boolean(binding && text !== obj.text);
  const nextRuns = runsIn.map(run => {
    const runBinding = asBinding(run.binding);
    if (!runBinding) return run;
    const next = resolveBindingText(runBinding, objects, runs);
    if (!next || next === run.text) return run;
    changed = true;
    return { ...run, text: next };
  });
  if (!changed) return obj;
  const joined = nextRuns.map(run => String(run.text || '')).join('');
  return {
    ...obj,
    text: joined.trim() || text || obj.text,
    runs: nextRuns,
  };
}

/** Re-resolve every live-text binding on the published pages from the current runs. */
export function refreshPublicReportLiveText(
  pages: PublicShareReportPage[] | undefined,
  runs: Record<string, Record<string, unknown>>
): PublicShareReportPage[] {
  if (!pages?.length) return pages || [];
  return pages.map(page => {
    const objects = page.objects || [];
    return {
      ...page,
      objects: objects.map(obj => refreshObject(obj, objects, runs)),
    };
  });
}
