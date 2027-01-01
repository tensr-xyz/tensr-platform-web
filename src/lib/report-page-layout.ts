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
/** Full content slot under the title (matches a fresh Add table). */
export const FULL_TABLE_WIDTH = 0.88;
export const CONTENT_X = 0.06;
/** Prior tidy left the primary at ~0.58 with notes in a side column. */
export const SQUEEZED_TABLE_MIN_W = 0.45;
export const SQUEEZED_TABLE_MAX_W = 0.65;
export const SIDE_NOTE_MIN_X = 0.64;
/**
 * Max gap between a table's bottom and its sample-size line before the base is
 * treated as detached (QA: table ~63%, sample size ~92%). Inclusive so a gap of
 * exactly 0.04 on float-rounded frames still snaps.
 */
export const BASE_ATTACH_MAX_GAP = 0.03;
/** Mid-slide primaries need more height than the absolute shrink floor. */
export const READABLE_TABLE_HEIGHT = 0.35;
export const MIDSLIDE_TABLE_Y = 0.45;
export const FOOTER_BASE_Y = 0.85;
/** Text boxes thinner than this read as a vertical letter strip (QA: Left 96% / Width 4%). */
export const MIN_TEXT_FRAME_WIDTH = 0.2;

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
 * Prior tidy left a ~0.58-wide primary with notes in a side column. That keeps
 * cells unreadably small; GET must re-tidy even when overlap is gone.
 */
export function pageHasSqueezedPrimaryTable(page: ReportPage | null | undefined): boolean {
  const visible = (page?.objects || []).filter(obj => !obj.hidden);
  const tables = visible.filter(obj => obj.kind === 'table' || obj.kind === 'chart');
  if (!tables.length) return false;
  const primary = tables.reduce((best, obj) => (area(obj.frame) > area(best.frame) ? obj : best));
  const w = primary.frame.w;
  if (w < SQUEEZED_TABLE_MIN_W || w > SQUEEZED_TABLE_MAX_W) return false;
  return visible.some(
    obj =>
      obj.id !== primary.id &&
      obj.kind !== 'table' &&
      obj.kind !== 'chart' &&
      !isBaseLine(obj) &&
      obj.frame.x >= SIDE_NOTE_MIN_X
  );
}

/**
 * Primary table is a thin strip (tiny height) even when full width.
 * QA class: table mid-slide (~60%) with h≈0.12 — cells unreadable; width detectors miss it.
 * Also catches prior tidies that left h just above the absolute floor mid-slide.
 */
export function pageHasUndersizedPrimaryTable(page: ReportPage | null | undefined): boolean {
  const visible = (page?.objects || []).filter(obj => !obj.hidden);
  const tables = visible.filter(obj => obj.kind === 'table' || obj.kind === 'chart');
  if (!tables.length) return false;
  const primary = tables.reduce((best, obj) => (area(obj.frame) > area(best.frame) ? obj : best));
  if (primary.frame.h < MIN_TABLE_HEIGHT) return true;
  if (primary.frame.y >= MIDSLIDE_TABLE_Y && primary.frame.h < READABLE_TABLE_HEIGHT) return true;
  // QA 24 Dec: a short table near the top, with the rest of the slide empty,
  // is still unreadable. Height under the readable floor is enough.
  if (
    primary.frame.h < READABLE_TABLE_HEIGHT &&
    PAGE_BOTTOM - (primary.frame.y + primary.frame.h) > 0.25
  ) {
    return true;
  }
  return false;
}

function textLooksGlued(raw: string): boolean {
  const text = String(raw || '');
  if (!text.trim()) return false;
  const letters = (text.match(/[A-Za-z]/g) || []).length;
  if (letters < 8) return false;
  // Ordinary copy keeps its spaces ("Second box"). Glued live text lost them.
  return !/\s/.test(text);
}

/** Stored live/commentary copy lost its spaces (glue bug). */
export function pageHasGluedLiveText(page: ReportPage | null | undefined): boolean {
  for (const obj of page?.objects || []) {
    if (obj.hidden || obj.kind !== 'text' || isBaseLine(obj) || isTitleLike(obj)) continue;
    if (textLooksGlued(String(obj.text || ''))) return true;
    for (const para of obj.paragraphs || []) {
      if (textLooksGlued(String(para.text || ''))) return true;
    }
    for (const run of obj.runs || []) {
      if (textLooksGlued(String(run.text || ''))) return true;
    }
  }
  return false;
}

/**
 * True when a sample-size line is not sitting directly under its linked table
 * (large gap below the table bottom, or the base overlapping / above the table).
 */
export function baseLineDetachedFromTable(base: ReportObject, table: ReportObject): boolean {
  if (!isBaseLine(base)) return false;
  const tableBottom = table.frame.y + table.frame.h;
  const gap = base.frame.y - tableBottom;
  // Expected: base starts just below the table (gap ≈ BASE_LINE_GAP).
  if (gap < -0.005) return true;
  if (gap >= BASE_ATTACH_MAX_GAP) return true;
  // Footer-strip base while the table ends clearly above it (QA: 92% vs ~63%).
  if (base.frame.y >= FOOTER_BASE_Y && tableBottom < base.frame.y - 0.02) return true;
  return false;
}

/** True when any sample-size object on the page is detached from its table. */
export function pageHasDetachedBaseLines(page: ReportPage | null | undefined): boolean {
  const visible = (page?.objects || []).filter(obj => !obj.hidden);
  const tables = visible.filter(obj => obj.kind === 'table' || obj.kind === 'chart');
  if (!tables.length) return false;
  for (const base of visible.filter(isBaseLine)) {
    const linked =
      (base.binding?.sourceObjectId
        ? tables.find(obj => obj.id === base.binding?.sourceObjectId)
        : null) || tables[0];
    if (!linked) continue;
    if (baseLineDetachedFromTable(base, linked)) return true;
  }
  return false;
}

export function pageNeedsLayoutRepair(page: ReportPage | null | undefined): boolean {
  return (
    pageHasFooterCollapse(page) ||
    pageHasSqueezedPrimaryTable(page) ||
    pageHasUndersizedPrimaryTable(page) ||
    pageHasGluedLiveText(page) ||
    pageHasDetachedBaseLines(page) ||
    pageHasDuplicateBaseLines(page) ||
    pageHasSqueezedTextFrame(page) ||
    pageHasSevereOverlap(page)
  );
}

/** True when frames or glued copy need a full reflow (not a base-only snap). */
export function pageNeedsFullTidy(page: ReportPage | null | undefined): boolean {
  return (
    pageHasFooterCollapse(page) ||
    pageHasSqueezedPrimaryTable(page) ||
    pageHasUndersizedPrimaryTable(page) ||
    pageHasGluedLiveText(page) ||
    pageHasDuplicateBaseLines(page) ||
    pageHasSqueezedTextFrame(page) ||
    pageHasSevereOverlap(page)
  );
}

/**
 * Re-place every sample-size line directly under its linked table. Shrinks the
 * table when there is no room. Does not reflow the rest of the page (C1).
 */
export function snapBaseLinesUnderTables(page: ReportPage): ReportPage {
  const objects = dropDuplicateBaseLines(
    page.objects.map(obj => ({ ...obj, frame: { ...obj.frame } }))
  );
  const tablesById = new Map(
    objects.filter(obj => obj.kind === 'table' || obj.kind === 'chart').map(obj => [obj.id, obj])
  );
  const primary =
    objects
      .filter(obj => obj.kind === 'table' || obj.kind === 'chart')
      .sort((a, b) => area(b.frame) - area(a.frame))[0] || null;

  for (const base of objects) {
    if (!isBaseLine(base) || base.hidden) continue;
    const table =
      (base.binding?.sourceObjectId ? tablesById.get(base.binding.sourceObjectId) : null) ||
      primary;
    if (!table) continue;
    const placed = placeBaseLineUnderTable(table.frame);
    table.frame = placed.tableFrame;
    base.frame = {
      ...placed.baseFrame,
      // Keep the base as wide as the table it follows.
      x: placed.tableFrame.x,
      w: placed.tableFrame.w,
    };
  }
  return { ...page, objects };
}

/** High-frequency English tokens for residual lowercase glue (no brand/fixture labels). */
const GLUE_WORDS = [
  'weighted',
  'readers',
  'markets',
  'percent',
  'sample',
  'reader',
  'market',
  'among',
  'share',
  'leads',
  'total',
  'under',
  'base',
  'lead',
  'size',
  'with',
  'from',
  'into',
  'two',
  'top',
  'box',
  'and',
  'the',
  'for',
  'are',
  'is',
  'of',
  'on',
  'to',
  'by',
  'or',
  'as',
  'at',
  'an',
  'a',
].sort((a, b) => b.length - a.length);

function segmentGluedLetters(token: string): string {
  const lower = token.toLowerCase();
  if (lower.length < 6) return token;
  const out: string[] = [];
  let i = 0;
  while (i < lower.length) {
    let matched: string | null = null;
    for (const word of GLUE_WORDS) {
      if (!lower.startsWith(word, i)) continue;
      const rest = lower.slice(i + word.length);
      if (!rest || GLUE_WORDS.some(w => rest.startsWith(w)) || rest.length <= 3) {
        matched = word;
        break;
      }
    }
    if (!matched) {
      out.push(token.slice(i));
      break;
    }
    out.push(matched);
    i += matched.length;
  }
  if (out.length <= 1) return token;
  if (token[0] && /[A-Z]/.test(token[0]) && out[0]) {
    out[0] = out[0]!.charAt(0).toUpperCase() + out[0]!.slice(1);
  }
  return out.join(' ');
}

/**
 * Restore spaces in stored live-value copy left by the 8 Dec glue bug
 * ("Top14.2%twobox…"). Leaves already-spaced text alone.
 */
export function repairGluedLiveText(raw: string): string {
  let text = String(raw || '');
  if (!text) return text;
  const letters = (text.match(/[A-Za-z]/g) || []).length;
  const spaces = (text.match(/\s/g) || []).length;
  if (letters === 0 || spaces / Math.max(1, letters) >= 0.12) return text;
  text = text
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/(\d)([A-Za-z])/g, '$1 $2')
    .replace(/%([A-Za-z])/g, '% $1')
    .replace(/([a-z])([A-Z])/g, '$1 $2');
  text = text
    .split(/(\s+)/)
    .map(part => (/^[A-Za-z]{6,}$/.test(part) ? segmentGluedLetters(part) : part))
    .join('');
  return text.replace(/\s+/g, ' ').trim();
}

function applyGluedTextRepair(obj: ReportObject): ReportObject {
  if (obj.kind !== 'text') return obj;
  const text = repairGluedLiveText(String(obj.text || ''));
  const paragraphs = (obj.paragraphs || []).map(para => ({
    ...para,
    text: repairGluedLiveText(String(para.text || '')),
  }));
  const runs = (obj.runs || []).map(run => ({
    ...run,
    text: repairGluedLiveText(String(run.text || '')),
  }));
  return { ...obj, text, paragraphs, runs };
}

function estimateTextBandHeight(text: string, widthFrac: number, fontSizePt: number): number {
  const cleaned = repairGluedLiveText(text);
  const explicitLines = cleaned.split(/\n/).filter(Boolean);
  const charsPerLine = Math.max(18, Math.floor(widthFrac * 95));
  let lines = 0;
  for (const line of explicitLines.length ? explicitLines : [cleaned]) {
    lines += Math.max(1, Math.ceil(line.length / charsPerLine));
  }
  const lineH = Math.max(0.032, fontSizePt / 240);
  return Math.min(0.22, Math.max(0.08, lines * lineH + 0.015));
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
  // Titles are bold and sit in the top band. Bold mid-page live headlines are commentary.
  if (!obj.textStyle?.bold) return false;
  return obj.frame.y < 0.15;
}

function isBaseLine(obj: ReportObject): boolean {
  if (obj.binding?.kind === 'sample_size') return true;
  // Legacy / author-placed labels without a binding still sit under tables.
  if (obj.kind !== 'text') return false;
  const text = String(obj.text || '')
    .trim()
    .toLowerCase();
  // Muse QA: identical "Base" objects (no colon) stacked in the footer strip.
  return (
    text.startsWith('sample size') ||
    text === 'base' ||
    text.startsWith('base:') ||
    text.startsWith('base ')
  );
}

/**
 * Keep at most one base line per table (and one unbound base for a lone table).
 * Muse QA: slide with 256 identical Base objects near the bottom.
 */
export function dropDuplicateBaseLines(objects: ReportObject[]): ReportObject[] {
  const tables = objects.filter(
    obj => !obj.hidden && (obj.kind === 'table' || obj.kind === 'chart')
  );
  const tableIds = new Set(tables.map(obj => obj.id));
  const kept: ReportObject[] = [];
  const keptForTable = new Set<string>();
  let unboundKept = false;

  for (const obj of objects) {
    if (obj.hidden || !isBaseLine(obj)) {
      kept.push(obj);
      continue;
    }
    const sourceId = obj.binding?.sourceObjectId || '';
    if (sourceId && tableIds.has(sourceId)) {
      if (keptForTable.has(sourceId)) continue;
      keptForTable.add(sourceId);
      kept.push(obj);
      continue;
    }
    // Unbound / orphan base: keep one when there is a single table to attach to.
    if (tables.length === 1) {
      const onlyId = tables[0]!.id;
      if (keptForTable.has(onlyId) || unboundKept) continue;
      keptForTable.add(onlyId);
      unboundKept = true;
      kept.push(obj);
      continue;
    }
    if (unboundKept) continue;
    unboundKept = true;
    kept.push(obj);
  }
  return kept;
}

/** True when more base lines exist than tables can own (Muse: 256 Bases). */
export function pageHasDuplicateBaseLines(page: ReportPage | null | undefined): boolean {
  const visible = (page?.objects || []).filter(obj => !obj.hidden);
  const tables = visible.filter(obj => obj.kind === 'table' || obj.kind === 'chart');
  const bases = visible.filter(isBaseLine);
  if (bases.length <= 1) return false;
  return bases.length > Math.max(1, tables.length);
}

/**
 * True when a visible text box is crushed into a thin vertical strip
 * (TEN-294 / TEN-299 Muse: subtitle Left 96% Width 4%).
 */
export function pageHasSqueezedTextFrame(page: ReportPage | null | undefined): boolean {
  for (const obj of page?.objects || []) {
    if (obj.hidden || obj.kind !== 'text' || isBaseLine(obj)) continue;
    if (obj.frame.w + 1e-9 < MIN_TEXT_FRAME_WIDTH) return true;
  }
  return false;
}

/**
 * Expand thin text frames so copy is readable. Prefer growing left when the box
 * sits on the right edge (fitSpanOnPage had shrunk w to 1−x).
 */
export function repairSqueezedTextFrames(page: ReportPage): ReportPage {
  let changed = false;
  const objects = page.objects.map(obj => {
    if (obj.hidden || obj.kind !== 'text' || isBaseLine(obj)) return obj;
    if (obj.frame.w + 1e-9 >= MIN_TEXT_FRAME_WIDTH) return obj;
    changed = true;
    const need = MIN_TEXT_FRAME_WIDTH - obj.frame.w;
    const leftGrow = Math.min(need, Math.max(0, obj.frame.x - CONTENT_X));
    let x = Math.max(CONTENT_X, obj.frame.x - leftGrow);
    let w = Math.max(MIN_TEXT_FRAME_WIDTH, obj.frame.w + (obj.frame.x - x));
    if (x + w > 0.98) {
      w = Math.max(MIN_TEXT_FRAME_WIDTH, 0.98 - x);
    }
    if (w < MIN_TEXT_FRAME_WIDTH) {
      x = CONTENT_X;
      w = Math.min(FULL_TABLE_WIDTH, Math.max(MIN_TEXT_FRAME_WIDTH, 0.98 - x));
    }
    return { ...obj, frame: { ...obj.frame, x, w } };
  });
  return changed ? { ...page, objects } : page;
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
      const bothCollapsed =
        isFooterCrushed(prior.frame) &&
        isFooterCrushed(obj.frame) &&
        frameOverlapRatio(prior.frame, obj.frame) > OVERLAP_TIDY_THRESHOLD;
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

/** Distinct frames that stay on the slide. A cascade that piles objects on one spot is dropped on the next tidy. */
function gridFrames(count: number, top: number, bottom: number, cols: number): ReportFrame[] {
  if (count <= 0) return [];
  const gap = 0.02;
  const columns = Math.max(1, Math.min(cols, count));
  const rows = Math.ceil(count / columns);
  const span = Math.max(0.06, bottom - top);
  // Shrink every row so the last one stays on the slide. A minimum height that
  // does not fit piles later objects onto the same footer cell.
  const rowH = Math.max(0.02, (span - gap * (rows - 1)) / rows);
  const colW = (FULL_TABLE_WIDTH - gap * (columns - 1)) / columns;
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const col = index % columns;
    const y = Math.min(bottom - rowH, top + row * (rowH + gap));
    return {
      x: CONTENT_X + col * (colW + gap),
      y: Math.max(0.04, y),
      w: colW,
      h: rowH,
    };
  });
}

/**
 * Re-flow a page: title at top, commentary/callout in a band under it, then a
 * full-width primary table with its base underneath. Removes duplicate table copies.
 * After tidy, pageHasSevereOverlap must be false (L24).
 */
export function tidyPageLayout(page: ReportPage): ReportPage {
  const prepared = repairSqueezedTextFrames({
    ...page,
    objects: page.objects.map(obj => {
      const next = { ...obj, frame: { ...obj.frame } };
      return obj.kind === 'text' ? applyGluedTextRepair(next) : next;
    }),
  });
  const visible = dropDuplicateBaseLines(dropDuplicateTables(prepared.objects));
  const titles = visible.filter(isTitleLike);
  const tables = visible.filter(obj => obj.kind === 'table' || obj.kind === 'chart');
  const bases = visible.filter(isBaseLine);
  const notes = visible.filter(
    obj => !titles.includes(obj) && !tables.includes(obj) && !bases.includes(obj)
  );

  const objects: ReportObject[] = [];
  let cursorY = 0.06;
  const handled = new Set<string>();

  for (const title of titles) {
    const h = Math.max(MIN_TEXT_HEIGHT, Math.min(0.12, title.frame.h || 0.1));
    objects.push({
      ...title,
      frame: {
        x: CONTENT_X,
        y: cursorY,
        w: Math.min(FULL_TABLE_WIDTH, title.frame.w || FULL_TABLE_WIDTH),
        h,
      },
    });
    handled.add(title.id);
    cursorY += h + 0.02;
  }

  // Commentary band above the table: live text left, callout on the right of the band.
  // Keeps the primary full width (QA: ~0.58 side-column squeeze made cells ~3px).
  // Keep every note. Dropping the third text box on reload is data loss (TEN-144 C12).
  const liveNotes = notes.filter(obj => obj.kind === 'text');
  const callouts = notes.filter(obj => obj.kind !== 'text');
  const hasCallout = callouts.length > 0;
  const liveWidth = hasCallout ? 0.58 : FULL_TABLE_WIDTH;

  if (liveNotes.length || callouts.length) {
    let bandH = 0.08;
    for (const live of liveNotes) {
      const fontPt = Number(live.textStyle?.fontSizePt) || 14;
      bandH = Math.max(bandH, estimateTextBandHeight(String(live.text || ''), liveWidth, fontPt));
    }
    const calloutHeights = callouts.map(callout =>
      Math.min(0.16, Math.max(0.08, callout.frame.h || 0.1))
    );
    if (calloutHeights.length) {
      // Two shapes (arrow + Add a note) stack. The band must fit the stack
      // or the lower shape lands on the table (QA 21 Dec slides 2 and 5).
      const stackH =
        calloutHeights.reduce((sum, h) => sum + h, 0) + 0.01 * (calloutHeights.length - 1);
      bandH = Math.max(bandH, stackH);
    }
    const bandTop = cursorY;
    // One note keeps the commentary width. Several notes share the band so none
    // walks off the slide (TEN-144 C12 keeps every text box).
    const noteCols = liveNotes.length <= 1 ? 1 : Math.min(liveNotes.length, hasCallout ? 2 : 4);
    const noteGap = 0.02;
    const noteRows = Math.max(1, Math.ceil(liveNotes.length / Math.max(1, noteCols)));
    const noteW =
      liveNotes.length <= 1 ? liveWidth : (liveWidth - noteGap * (noteCols - 1)) / noteCols;
    const noteH = Math.max(0.08, bandH);
    if (liveNotes.length > 1) {
      bandH = Math.max(bandH, noteRows * noteH + (noteRows - 1) * noteGap);
    }
    liveNotes.forEach((live, index) => {
      handled.add(live.id);
      const col = index % noteCols;
      const row = Math.floor(index / noteCols);
      objects.push({
        ...live,
        frame: {
          x: CONTENT_X + col * (noteW + noteGap),
          y: bandTop + row * (noteH + noteGap),
          w: noteW,
          h: liveNotes.length <= 1 ? bandH : noteH,
        },
      });
    });
    let calloutY = bandTop;
    for (const callout of callouts) {
      handled.add(callout.id);
      const h = Math.min(bandH, Math.max(0.08, callout.frame.h || 0.1));
      objects.push({
        ...callout,
        frame: { x: 0.68, y: calloutY, w: 0.26, h },
      });
      calloutY += h + 0.01;
    }
    cursorY = bandTop + bandH + 0.02;
  }

  const primary = tables[0];
  const extras = tables.slice(1);
  const extraCols = extras.length <= 1 ? 1 : 2;
  const extraRows = extras.length ? Math.ceil(extras.length / extraCols) : 0;
  const extraBand = extraRows ? extraRows * 0.1 + Math.max(0, extraRows - 1) * 0.02 + 0.02 : 0;
  const roomForBase = BASE_LINE_HEIGHT + BASE_LINE_GAP + 0.02;
  const tableTop = cursorY;
  const tableH = Math.max(
    MIN_TABLE_HEIGHT,
    Math.min(0.62, PAGE_BOTTOM - tableTop - roomForBase - extraBand - 0.02)
  );

  if (primary) {
    const placed = placeBaseLineUnderTable({
      x: CONTENT_X,
      y: tableTop,
      w: FULL_TABLE_WIDTH,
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
    cursorY = placed.baseFrame.y + placed.baseFrame.h + 0.02;

    const extraFrames = gridFrames(extras.length, cursorY, PAGE_BOTTOM - 0.02, extraCols);
    extras.forEach((extra, index) => {
      handled.add(extra.id);
      objects.push({ ...extra, frame: extraFrames[index]! });
    });
    if (extraFrames.length) {
      const last = extraFrames[extraFrames.length - 1]!;
      cursorY = last.y + last.h + 0.02;
    }
    for (const base of bases) {
      if (handled.has(base.id)) continue;
      handled.add(base.id);
      const table = objects.find(obj => obj.id === base.binding?.sourceObjectId);
      objects.push({
        ...base,
        frame: table
          ? placeBaseLineUnderTable(table.frame).baseFrame
          : { x: CONTENT_X, y: Math.min(0.9, cursorY), w: FULL_TABLE_WIDTH, h: BASE_LINE_HEIGHT },
      });
    }
  } else {
    for (const base of bases) {
      handled.add(base.id);
      objects.push({
        ...base,
        frame: {
          x: CONTENT_X,
          y: Math.min(0.9, cursorY),
          w: FULL_TABLE_WIDTH,
          h: BASE_LINE_HEIGHT,
        },
      });
      cursorY += BASE_LINE_HEIGHT + 0.02;
    }
  }

  // Every object that was on the page stays on the page. A leftover that would
  // cover something already placed moves into free space instead of being dropped.
  const leftovers = visible.filter(obj => !handled.has(obj.id));
  const leftoverFrames = gridFrames(
    leftovers.length,
    Math.min(cursorY, 0.7),
    PAGE_BOTTOM - 0.02,
    leftovers.length <= 1 ? 1 : 2
  );
  leftovers.forEach((obj, index) => {
    const clear = !objects.some(placed => framesOverlap(placed.frame, obj.frame));
    const onPage = obj.frame.x >= 0 && obj.frame.x + obj.frame.w <= 1.001;
    objects.push({ ...obj, frame: clear && onPage ? obj.frame : leftoverFrames[index]! });
  });

  let tidied: ReportPage = { ...page, objects };
  // L24: auto-fix must leave the state its own check accepts.
  if (pageHasSevereOverlap(tidied)) {
    tidied = resolveResidualOverlap(tidied);
  }
  if (pageHasSevereOverlap(tidied)) {
    const ordered = [...tidied.objects].sort(
      (a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id)
    );
    const cols = ordered.length <= 4 ? 1 : ordered.length <= 12 ? 2 : 3;
    const frames = gridFrames(ordered.length, 0.06, PAGE_BOTTOM - 0.02, cols);
    tidied = {
      ...tidied,
      objects: ordered.map((obj, index) => ({ ...obj, frame: frames[index]! })),
    };
  }
  // C1: after any reflow, every sample-size line sits under its table — never left
  // at a footer Y while the table ends higher up (QA: 92% vs 63%).
  tidied = snapBaseLinesUnderTables(tidied);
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

function pageTitleKey(page: ReportPage): string {
  // A section keeps same-titled pages apart (standout profile slides).
  const title = String(page.title || '')
    .trim()
    .toLowerCase();
  if (!title) return '';
  const section = String(page.section || '')
    .trim()
    .toLowerCase();
  return section ? `${title}\n${section}` : title;
}

function primaryTableArea(page: ReportPage): number {
  const tables = page.objects.filter(
    obj => !obj.hidden && (obj.kind === 'table' || obj.kind === 'chart')
  );
  if (!tables.length) return 0;
  const primary = tables.reduce((best, obj) => (area(obj.frame) > area(best.frame) ? obj : best));
  return area(primary.frame);
}

function pageKeepScore(page: ReportPage): [number, number] {
  const objects = page.objects.filter(obj => !obj.hidden);
  let richness = objects.length;
  for (const obj of objects) {
    if (isBaseLine(obj)) richness += 3;
    else if (obj.kind === 'text' && !isTitleLike(obj)) richness += 2;
    else if (obj.kind === 'shape') richness += 1.5;
  }
  return [richness, primaryTableArea(page)];
}

function keepScoreBeats(a: [number, number], b: [number, number]): boolean {
  if (a[0] !== b[0]) return a[0] > b[0];
  return a[1] > b[1];
}

/**
 * Keep one visible page per title; hide later copies (QA: multiple Reach overview).
 * Prefers the richer page (live text / base / notes), then the largest primary table.
 */
export function dropDuplicateTitledPages(document: ReportDocument): {
  document: ReportDocument;
  hiddenPageIds: string[];
} {
  const bestByTitle = new Map<string, number>();
  document.pages.forEach((page, index) => {
    if (page.hideFromExport && page.hideFromPublish) return;
    const key = pageTitleKey(page);
    if (!key) return;
    const prior = bestByTitle.get(key);
    if (prior === undefined) {
      bestByTitle.set(key, index);
      return;
    }
    if (keepScoreBeats(pageKeepScore(page), pageKeepScore(document.pages[prior]!))) {
      bestByTitle.set(key, index);
    }
  });

  const hiddenPageIds: string[] = [];
  const pages = document.pages.map((page, index) => {
    const key = pageTitleKey(page);
    const keepIndex = bestByTitle.get(key);
    if (
      key &&
      keepIndex !== undefined &&
      index !== keepIndex &&
      !(page.hideFromExport && page.hideFromPublish)
    ) {
      hiddenPageIds.push(page.id);
      return { ...page, hideFromExport: true, hideFromPublish: true };
    }
    return page;
  });
  if (!hiddenPageIds.length) return { document, hiddenPageIds };
  return { document: { ...document, pages }, hiddenPageIds };
}

/**
 * Repair crushed / undersized / glued pages; snap detached bases alone (C1).
 * Hides duplicate-titled pages before tidy so a sparse twin cannot win on area.
 */
export function repairCollapsedDocument(document: ReportDocument): {
  document: ReportDocument;
  repairedPageIds: string[];
} {
  const { document: deduped, hiddenPageIds } = dropDuplicateTitledPages(document);
  const repairedPageIds: string[] = [...hiddenPageIds];
  const pages = deduped.pages.map(page => {
    if (page.hideFromExport && page.hideFromPublish) return page;
    if (!pageNeedsLayoutRepair(page)) return page;
    const next = pageNeedsFullTidy(page) ? tidyPageLayout(page) : snapBaseLinesUnderTables(page);
    if (!repairedPageIds.includes(page.id)) repairedPageIds.push(page.id);
    return next;
  });
  if (!repairedPageIds.length) return { document, repairedPageIds };
  return { document: { ...deduped, pages }, repairedPageIds };
}

/**
 * Slides open. A page whose objects overlap stays as stored so the banner can
 * offer Tidy layout. A narrow table stays at the frame the author set, so a
 * table that still cannot fit keeps its overflow note. A full-width banner
 * table that was stored short, glued live text, and a detached base still repair.
 */
export function repairDocumentForOpen(document: ReportDocument): ReportDocument {
  const { document: repaired } = repairCollapsedDocument(document);
  const pages = document.pages.map((page, index) => {
    const next = repaired.pages[index];
    if (!next || page.hideFromExport) return next || page;
    if (pageHasSevereOverlap(page)) return page;
    const tables = (page.objects || []).filter(
      obj => !obj.hidden && (obj.kind === 'table' || obj.kind === 'chart')
    );
    const primary = tables.reduce<(typeof tables)[number] | null>(
      (best, obj) => (!best || area(obj.frame) > area(best.frame) ? obj : best),
      null
    );
    const narrow = Boolean(primary && primary.frame.w < 0.75);
    const onlyShortFrame =
      narrow &&
      !pageHasUndersizedPrimaryTable(page) &&
      !pageHasGluedLiveText(page) &&
      !pageHasDetachedBaseLines(page) &&
      !pageHasDuplicateBaseLines(page) &&
      !pageHasSqueezedTextFrame(page);
    return onlyShortFrame ? page : next;
  });
  return { ...repaired, pages };
}
