/**
 * Refresh live-text bindings on a published report after a group pick (TEN-152 C2).
 * Bindings ship on the public payload; numbers come from the refiltered run books.
 */

import { bannerBookFromPublicRun } from '@/lib/public-share-banner-book';
import { cellValueText, sampleSizeDescriptionText, type TextBinding } from '@/lib/report-document';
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

function bookForRun(
  runs: Record<string, Record<string, unknown>>,
  key: string | null | undefined
): Record<string, unknown> | null {
  const id = String(key || '').trim();
  if (!id) return null;
  return bannerBookFromPublicRun(runs[id]);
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
    const book = bookForRun(runs, key);
    if (book) return book;
  }
  // QA 17 Dec: published live values store only table_spec_id. Public runs are
  // keyed by the page table's run_id, so follow that table's book.
  const specId = String(binding.tableSpecId || '').trim();
  if (specId) {
    const matched = objects.find(
      obj => obj.kind === 'table' && String(obj.table_spec_id || '').trim() === specId
    );
    const matchedBook = bookForRun(runs, matched?.run_id);
    if (matchedBook) return matchedBook;
    // Older published payloads omitted table_spec_id on the table. One pinned
    // table on the page is the Reach overview shape QA opened.
    const tableRunIds = [
      ...new Set(
        objects
          .filter(obj => obj.kind === 'table')
          .map(obj => String(obj.run_id || '').trim())
          .filter(Boolean)
      ),
    ];
    if (tableRunIds.length === 1) {
      const onlyBook = bookForRun(runs, tableRunIds[0]);
      if (onlyBook) return onlyBook;
    }
  }
  return null;
}

function resolveBindingText(
  binding: TextBinding,
  objects: PublicSharePageObject[],
  runs: Record<string, Record<string, unknown>>
): string {
  if (binding.kind === 'sample_size') {
    const book = bookForBinding(binding, objects, runs);
    const line = sampleSizeDescriptionText(book);
    if (line) return line;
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
