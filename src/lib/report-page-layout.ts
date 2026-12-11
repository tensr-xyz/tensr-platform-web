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
/** Objects crushed into the footer strip from the clamp bug (y≈0.88 / h≈0.12). */
export const FOOTER_COLLAPSE_Y = 0.85;
export const FOOTER_COLLAPSE_MAX_H = 0.15;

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

function isFooterCrushed(frame: ReportFrame): boolean {
  return frame.y >= FOOTER_COLLAPSE_Y && frame.h <= FOOTER_COLLAPSE_MAX_H;
}

/**
 * True when the page shows the clamp-bug pattern: several objects crushed into the
 * footer strip and overlapping each other. Used to auto-repair stored pages (C2).
 */
export function pageHasFooterCollapse(page: ReportPage | null | undefined): boolean {
  const visible = (page?.objects || []).filter(obj => !obj.hidden);
  const crushed = visible.filter(obj => isFooterCrushed(obj.frame));
  return crushed.length >= 2 && pageHasSevereOverlap(page);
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

/**
 * Drop exact duplicate tables (same source key and near-identical frames), and
 * tables that the footer-clamp bug stacked on top of each other even when their
 * source keys differ (QA: two banner specs both at y≈0.88).
 */
export function dropDuplicateTables(objects: ReportObject[]): ReportObject[] {
  const kept: ReportObject[] = [];
  const seenByKey = new Map<string, ReportObject>();
  let collapseKeeper: ReportObject | null = null;

  for (const obj of objects) {
    if (obj.kind !== 'table' && obj.kind !== 'chart') {
      kept.push(obj);
      continue;
    }
    const key = tableSourceKey(obj);
    const prior = seenByKey.get(key);
    if (prior) {
      const sameSpot =
        Math.abs(prior.frame.x - obj.frame.x) <= 0.02 &&
        Math.abs(prior.frame.y - obj.frame.y) <= 0.02 &&
        Math.abs(prior.frame.w - obj.frame.w) <= 0.05 &&
        Math.abs(prior.frame.h - obj.frame.h) <= 0.05;
      const bothCollapsed = isFooterCrushed(prior.frame) && isFooterCrushed(obj.frame);
      if (sameSpot || bothCollapsed) {
        if (area(obj.frame) > area(prior.frame) + 0.01) {
          const idx = kept.findIndex(item => item.id === prior.id);
          if (idx >= 0) kept[idx] = obj;
          seenByKey.set(key, obj);
          if (collapseKeeper?.id === prior.id) collapseKeeper = obj;
        }
        continue;
      }
    }

    // Distinct source keys crushed into the same footer strip: keep one (the first /
    // largest). Leaving both forces notes onto the base and the overlap banner stays.
    if (isFooterCrushed(obj.frame) && collapseKeeper && isFooterCrushed(collapseKeeper.frame)) {
      if (frameOverlapRatio(collapseKeeper.frame, obj.frame) > OVERLAP_TIDY_THRESHOLD) {
        if (area(obj.frame) > area(collapseKeeper.frame) + 0.01) {
          const idx = kept.findIndex(item => item.id === collapseKeeper!.id);
          if (idx >= 0) kept[idx] = obj;
          seenByKey.delete(tableSourceKey(collapseKeeper));
          seenByKey.set(key, obj);
          collapseKeeper = obj;
        }
        continue;
      }
    }

    seenByKey.set(key, obj);
    kept.push(obj);
    if (isFooterCrushed(obj.frame) && !collapseKeeper) collapseKeeper = obj;
  }
  return kept;
}

function framesOverlap(a: ReportFrame, b: ReportFrame, pad = 0.005): boolean {
  return (
    a.x < b.x + b.w - pad && a.x + a.w > b.x + pad && a.y < b.y + b.h - pad && a.y + a.h > b.y + pad
  );
}

/**
 * Re-flow a page: title at top, primary table full size, its base under it,
 * remaining text / notes in free space. Removes duplicate table copies.
 * After tidy, pageHasSevereOverlap must be false (L24).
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
    const h = Math.max(MIN_TEXT_HEIGHT, Math.min(0.12, title.frame.h || 0.1));
    objects.push({
      ...title,
      frame: { x: 0.06, y: cursorY, w: Math.min(0.88, title.frame.w || 0.88), h },
    });
    cursorY += h + 0.02;
  }

  const primary = tables[0];
  // Side column whenever notes exist: stacking them under a full-height table is what
  // clamped the callout onto the base line (QA 11 Dec).
  const sideNotes = notes.slice(0, 3);
  const hasSide = sideNotes.length > 0;
  const tableX = 0.06;
  const tableW = hasSide ? 0.58 : 0.88;
  const roomForBase = BASE_LINE_HEIGHT + BASE_LINE_GAP + 0.02;
  const tableTop = cursorY;
  // Leave a readable primary table; side notes free us from reserving a bottom band.
  const tableH = Math.max(
    MIN_TABLE_HEIGHT,
    Math.min(0.62, PAGE_BOTTOM - tableTop - roomForBase - 0.02)
  );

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
      if (cursorY + h > PAGE_BOTTOM - 0.02) continue;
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
      const h = Math.max(MIN_TEXT_HEIGHT, Math.min(0.2, note.frame.h || 0.12));
      // Keep notes in the side column and above the page bottom — never onto the base.
      const maxY = PAGE_BOTTOM - h;
      if (noteY > maxY) noteY = Math.max(tableTop, maxY);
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
        // Skip rather than clamp onto the base strip — overflow is better than overlap.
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

  // Preserve leftover images / shapes that were not part of the tidy groups — but only
  // when they do not land on top of a placed object (collapse leftovers stay dropped).
  for (const obj of visible) {
    if (handled.has(obj.id)) continue;
    if (isFooterCrushed(obj.frame)) continue;
    if (objects.some(placed => framesOverlap(placed.frame, obj.frame))) continue;
    objects.push(obj);
  }

  const tidied: ReportPage = { ...page, objects };
  // L24: auto-fix must leave the state its own check accepts.
  if (pageHasSevereOverlap(tidied)) {
    return resolveResidualOverlap(tidied);
  }
  return tidied;
}

/** Last-resort nudge: shrink or shift later objects so no pair stays >50% overlapped. */
function resolveResidualOverlap(page: ReportPage): ReportPage {
  const objects = page.objects.map(obj => ({ ...obj, frame: { ...obj.frame } }));
  for (let pass = 0; pass < 8; pass += 1) {
    let moved = false;
    for (let i = 0; i < objects.length; i += 1) {
      for (let j = i + 1; j < objects.length; j += 1) {
        const a = objects[i]!;
        const b = objects[j]!;
        if (frameOverlapRatio(a.frame, b.frame) <= OVERLAP_TIDY_THRESHOLD) continue;
        // Prefer moving the later / smaller object down or into the side gutter.
        const mover = area(a.frame) <= area(b.frame) ? a : b;
        const other = mover === a ? b : a;
        const nextY = other.frame.y + other.frame.h + 0.02;
        if (nextY + mover.frame.h <= PAGE_BOTTOM) {
          mover.frame = { ...mover.frame, y: nextY };
        } else if (mover.frame.x < 0.6) {
          mover.frame = {
            ...mover.frame,
            x: 0.68,
            w: Math.min(0.26, mover.frame.w),
            y: Math.min(mover.frame.y, PAGE_BOTTOM - mover.frame.h),
          };
        } else {
          mover.frame = {
            ...mover.frame,
            h: Math.max(MIN_TEXT_HEIGHT, mover.frame.h * 0.7),
            y: Math.min(mover.frame.y, PAGE_BOTTOM - MIN_TEXT_HEIGHT),
          };
        }
        moved = true;
      }
    }
    if (!moved) break;
  }
  return { ...page, objects };
}

export function tidyDocumentPage(document: ReportDocument, pageId: string): ReportDocument {
  return {
    ...document,
    pages: document.pages.map(page => (page.id === String(pageId) ? tidyPageLayout(page) : page)),
  };
}

/**
 * Repair every page that still shows the footer-clamp collapse. Returns which page
 * ids changed so the editor can persist once (C2: stored page, not only the banner).
 */
export function repairCollapsedDocument(document: ReportDocument): {
  document: ReportDocument;
  repairedPageIds: string[];
} {
  const repairedPageIds: string[] = [];
  const pages = document.pages.map(page => {
    if (!pageHasFooterCollapse(page)) return page;
    const tidied = tidyPageLayout(page);
    if (pageHasFooterCollapse(tidied) || pageHasSevereOverlap(tidied)) {
      // Still broken after tidy — keep the attempt; caller still persists it.
      repairedPageIds.push(page.id);
      return tidied;
    }
    repairedPageIds.push(page.id);
    return tidied;
  });
  if (!repairedPageIds.length) return { document, repairedPageIds };
  return { document: { ...document, pages }, repairedPageIds };
}
