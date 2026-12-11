/**
 * TEN-299: place base lines under their tables without clamping a page into one
 * strip, detect severe overlap, and tidy a collapsed page into a readable stack.
 */

import type { ReportDocument, ReportFrame, ReportObject, ReportPage } from '@/lib/report-document';

export const BASE_LINE_HEIGHT = 0.055;
export const BASE_LINE_GAP = 0.01;
export const PAGE_BOTTOM = 0.98;
export const MIN_TABLE_HEIGHT = 0.2;
export const MIN_TEXT_HEIGHT = 0.04;
export const OVERLAP_TIDY_THRESHOLD = 0.5;

function area(frame: ReportFrame): number {
  return Math.max(0, frame.w) * Math.max(0, frame.h);
}

/** Fraction of the smaller frame covered by the intersection (0–1). */
export function frameOverlapRatio(a: ReportFrame, b: ReportFrame): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  if (inter <= 0) return 0;
  const smaller = Math.min(area(a), area(b));
  return smaller > 0 ? inter / smaller : 0;
}

/** True when any two visible objects overlap by more than `threshold` of the smaller. */
export function pageHasSevereOverlap(
  page: ReportPage | null | undefined,
  threshold = OVERLAP_TIDY_THRESHOLD
): boolean {
  const objects = (page?.objects || []).filter(obj => !obj.hidden);
  for (let i = 0; i < objects.length; i += 1) {
    for (let j = i + 1; j < objects.length; j += 1) {
      if (frameOverlapRatio(objects[i]!.frame, objects[j]!.frame) > threshold) return true;
    }
  }
  return false;
}

/**
 * Frame for a base line directly under a table. Shrinks the table when the page
 * has no room; never clamps the base line (or other objects) into a shared strip.
 */
export function placeBaseLineUnderTable(tableFrame: ReportFrame): {
  baseFrame: ReportFrame;
  tableFrame: ReportFrame;
  overflow: boolean;
} {
  const table = {
    x: tableFrame.x,
    y: tableFrame.y,
    w: tableFrame.w,
    h: tableFrame.h,
  };
  const needed = BASE_LINE_HEIGHT + BASE_LINE_GAP;
  let baseY = table.y + table.h + BASE_LINE_GAP;
  let overflow = false;

  if (baseY + BASE_LINE_HEIGHT > PAGE_BOTTOM) {
    const maxTableBottom = PAGE_BOTTOM - needed;
    const minBottom = table.y + MIN_TABLE_HEIGHT;
    if (maxTableBottom >= minBottom) {
      table.h = maxTableBottom - table.y;
      baseY = table.y + table.h + BASE_LINE_GAP;
    } else {
      // Page cannot hold a readable table and a base line — keep the table, flag.
      overflow = true;
      baseY = Math.max(table.y + table.h * 0.5, PAGE_BOTTOM - BASE_LINE_HEIGHT);
    }
  }

  return {
    tableFrame: table,
    baseFrame: {
      x: table.x,
      y: baseY,
      w: table.w,
      h: BASE_LINE_HEIGHT,
    },
    overflow,
  };
}

function tableSourceKey(obj: ReportObject): string {
  return (
    String(obj.tableSpecId || '').trim() ||
    String(obj.runId || '').trim() ||
    String(obj.pinId || '').trim() ||
    obj.id
  );
}

function isTitleLike(obj: ReportObject): boolean {
  if (obj.kind !== 'text' || obj.hidden || obj.binding) return false;
  const size = Number(obj.textStyle?.fontSizePt) || 14;
  return Boolean(obj.textStyle?.bold) || size >= 18;
}

function isBaseLine(obj: ReportObject): boolean {
  return obj.binding?.kind === 'sample_size';
}

function isCalloutOrNote(obj: ReportObject): boolean {
  if (obj.kind === 'shape') return true;
  if (obj.kind !== 'text' || obj.hidden || isBaseLine(obj) || isTitleLike(obj)) return false;
  return true;
}

/**
 * Drop exact duplicate tables (same source key and near-identical frames), keep one.
 */
export function dropDuplicateTables(objects: ReportObject[]): ReportObject[] {
  const kept: ReportObject[] = [];
  const seen = new Map<string, ReportObject>();
  for (const obj of objects) {
    if (obj.kind !== 'table' && obj.kind !== 'chart') {
      kept.push(obj);
      continue;
    }
    const key = tableSourceKey(obj);
    const prior = seen.get(key);
    if (!prior) {
      seen.set(key, obj);
      kept.push(obj);
      continue;
    }
    const sameSpot =
      Math.abs(prior.frame.x - obj.frame.x) <= 0.02 &&
      Math.abs(prior.frame.y - obj.frame.y) <= 0.02 &&
      Math.abs(prior.frame.w - obj.frame.w) <= 0.05 &&
      Math.abs(prior.frame.h - obj.frame.h) <= 0.05;
    const bothCollapsed = prior.frame.y >= 0.85 && obj.frame.y >= 0.85;
    if (sameSpot || bothCollapsed) {
      // Prefer the larger frame when both were crushed into the footer strip.
      if (area(obj.frame) > area(prior.frame) + 0.01) {
        const idx = kept.findIndex(item => item.id === prior.id);
        if (idx >= 0) kept[idx] = obj;
        seen.set(key, obj);
      }
      continue;
    }
    kept.push(obj);
  }
  return kept;
}

/**
 * Re-flow a page: title at top, primary table full size, its base under it,
 * remaining text / notes in free space. Removes duplicate table copies.
 */
export function tidyPageLayout(page: ReportPage): ReportPage {
  const visible = dropDuplicateTables(
    page.objects.map(obj => ({ ...obj, frame: { ...obj.frame } }))
  );
  const titles = visible.filter(isTitleLike);
  const tables = visible.filter(obj => obj.kind === 'table' || obj.kind === 'chart');
  const bases = visible.filter(isBaseLine);
  const notes = visible.filter(
    obj => !titles.includes(obj) && !tables.includes(obj) && !bases.includes(obj)
  );

  const objects: ReportObject[] = [];
  let cursorY = 0.06;

  for (const title of titles) {
    const h = Math.max(MIN_TEXT_HEIGHT, Math.min(0.16, title.frame.h || 0.1));
    objects.push({
      ...title,
      frame: { x: 0.06, y: cursorY, w: Math.min(0.88, title.frame.w || 0.88), h },
    });
    cursorY += h + 0.02;
  }

  const primary = tables[0];
  const sideNotes = notes.slice(0, 2);
  const hasSide = sideNotes.length > 0 && tables.length <= 1;
  const tableX = 0.06;
  const tableW = hasSide ? 0.58 : 0.88;
  const roomForBase = BASE_LINE_HEIGHT + BASE_LINE_GAP + 0.02;
  const tableTop = cursorY;
  const tableH = Math.max(MIN_TABLE_HEIGHT, PAGE_BOTTOM - tableTop - roomForBase - 0.02);

  const handled = new Set<string>();

  if (primary) {
    const placed = placeBaseLineUnderTable({
      x: tableX,
      y: tableTop,
      w: tableW,
      h: tableH,
    });
    objects.push({ ...primary, frame: placed.tableFrame });
    handled.add(primary.id);
    const linkedBase =
      bases.find(obj => obj.binding?.sourceObjectId === primary.id) || bases[0] || null;
    if (linkedBase) {
      objects.push({ ...linkedBase, frame: placed.baseFrame });
      handled.add(linkedBase.id);
    }
    // Extra auto bases for dropped duplicate tables are discarded with the copy.
    for (const base of bases) handled.add(base.id);
    cursorY = placed.baseFrame.y + placed.baseFrame.h + 0.02;

    for (let i = 1; i < tables.length; i += 1) {
      const extra = tables[i]!;
      handled.add(extra.id);
      const h = Math.max(0.18, Math.min(0.28, PAGE_BOTTOM - cursorY - 0.04));
      if (cursorY + h > PAGE_BOTTOM) continue;
      objects.push({
        ...extra,
        frame: { x: 0.06, y: cursorY, w: 0.88, h },
      });
      cursorY += h + 0.02;
    }
  } else {
    for (const base of bases) {
      handled.add(base.id);
      objects.push({
        ...base,
        frame: { x: 0.06, y: Math.min(0.9, cursorY), w: 0.88, h: BASE_LINE_HEIGHT },
      });
      cursorY += BASE_LINE_HEIGHT + 0.02;
    }
  }

  if (hasSide) {
    let noteY = tableTop;
    for (const note of sideNotes) {
      handled.add(note.id);
      const h = Math.max(MIN_TEXT_HEIGHT, Math.min(0.22, note.frame.h || 0.12));
      objects.push({
        ...note,
        frame: { x: 0.68, y: noteY, w: 0.26, h },
      });
      noteY += h + 0.02;
    }
    for (const note of notes) handled.add(note.id);
  } else {
    for (const note of notes) {
      handled.add(note.id);
      const h = Math.max(MIN_TEXT_HEIGHT, Math.min(0.14, note.frame.h || 0.1));
      if (cursorY + h > PAGE_BOTTOM) {
        objects.push({
          ...note,
          frame: { x: 0.06, y: Math.max(0.7, PAGE_BOTTOM - h), w: 0.88, h },
        });
        continue;
      }
      objects.push({
        ...note,
        frame: { x: 0.06, y: cursorY, w: Math.min(0.88, note.frame.w || 0.88), h },
      });
      cursorY += h + 0.02;
    }
  }

  for (const title of titles) handled.add(title.id);

  // Preserve leftover images / shapes that were not part of the tidy groups.
  for (const obj of visible) {
    if (handled.has(obj.id)) continue;
    objects.push(obj);
  }

  return { ...page, objects };
}

export function tidyDocumentPage(document: ReportDocument, pageId: string): ReportDocument {
  return {
    ...document,
    pages: document.pages.map(page => (page.id === String(pageId) ? tidyPageLayout(page) : page)),
  };
}
