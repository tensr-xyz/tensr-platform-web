/** Choose which report pages a published link shows (TEN-151, Paper 6p). */
import {
  groupReportExportPages,
  isAppendixExportPage,
  isExportableReportPage,
  isSummaryExportPage,
  type ReportExportPage,
  type ReportPageGroup,
} from '@/lib/office-deck-job';

export type SharePickerPage = ReportExportPage & {
  /** False for section dividers: they follow the pages around them. */
  pickable: boolean;
  /** True when the page currently appears on the published link. */
  shared: boolean;
};

export type SharePickerQuickPick = 'all' | 'no_appendix' | 'summary';

export const SHARE_QUICK_PICKS: { key: SharePickerQuickPick; label: string }[] = [
  { key: 'all', label: 'All pages' },
  { key: 'no_appendix', label: 'Everything but the appendix' },
  { key: 'summary', label: 'Summary only' },
];

/** Every page in document order, with its current published state. */
export function sharePickerPages(
  document: { pages?: unknown } | null | undefined
): SharePickerPage[] {
  const pages = Array.isArray(document?.pages) ? document.pages : [];
  const out: SharePickerPage[] = [];
  pages.forEach((page, index) => {
    if (!page || typeof page !== 'object') return;
    const record = page as Record<string, unknown>;
    const id = String(record.id || `page-${index + 1}`).trim() || `page-${index + 1}`;
    const title = String(record.title || '').trim() || `Page ${index + 1}`;
    const section = String(record.section || '').trim();
    let tableSpecId = '';
    const objects = Array.isArray(record.objects) ? record.objects : [];
    for (const obj of objects) {
      if (!obj || typeof obj !== 'object') continue;
      const row = obj as Record<string, unknown>;
      const specId = String(row.table_spec_id || row.tableSpecId || '').trim();
      if (specId) {
        tableSpecId = specId;
        break;
      }
    }
    const base: ReportExportPage = { id, title, section, ...(tableSpecId ? { tableSpecId } : {}) };
    out.push({
      ...base,
      pickable: isExportableReportPage(base),
      shared: !(record.hide_from_publish ?? record.hideFromPublish),
    });
  });
  return out;
}

/** Ids of the pages the user can tick (dividers are not listed). */
export function pickablePages(pages: SharePickerPage[]): SharePickerPage[] {
  return pages.filter(page => page.pickable);
}

export function pickerGroups(pages: SharePickerPage[]): ReportPageGroup[] {
  return groupReportExportPages(pickablePages(pages));
}

/** Pick set for a quick pick. Pages in no summary / appendix group count as "other". */
export function quickPickIds(pages: SharePickerPage[], pick: SharePickerQuickPick): string[] {
  const candidates = pickablePages(pages);
  if (pick === 'all') return candidates.map(page => page.id);
  if (pick === 'summary')
    return candidates.filter(page => isSummaryExportPage(page)).map(page => page.id);
  return candidates.filter(page => !isAppendixExportPage(page)).map(page => page.id);
}

/**
 * Page ids to send to the API. A divider stays on the link only when a page
 * after it (before the next divider) is shared, so hiding the whole appendix
 * does not leave an empty "Appendix" page behind.
 */
export function sharedPageIdsWithDividers(
  pages: SharePickerPage[],
  pickedIds: ReadonlySet<string>
): string[] {
  const out: string[] = [];
  pages.forEach((page, index) => {
    if (page.pickable) {
      if (pickedIds.has(page.id)) out.push(page.id);
      return;
    }
    for (let next = index + 1; next < pages.length; next += 1) {
      const following = pages[next];
      if (!following.pickable) break;
      if (pickedIds.has(following.id)) {
        out.push(page.id);
        return;
      }
    }
  });
  return out;
}

export function pickedIdsFromPages(pages: SharePickerPage[]): Set<string> {
  return new Set(
    pickablePages(pages)
      .filter(page => page.shared)
      .map(page => page.id)
  );
}

/** "5 of 29 pages shared" */
export function pagesSharedLabel(shared: number, total: number): string {
  const count = Math.max(0, Math.floor(shared));
  const all = Math.max(0, Math.floor(total));
  return `${count} of ${all} ${all === 1 ? 'page' : 'pages'} shared`;
}

/** The published link needs at least one page. */
export function canSavePagePick(pickedCount: number): boolean {
  return pickedCount > 0;
}
