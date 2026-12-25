/** Place a new object in free space so Adds never stack on top of each other. */

import type { ReportFrame, ReportObject, ReportPage } from '@/lib/report-document';

function overlaps(a: ReportFrame, b: ReportFrame, pad = 0.01): boolean {
  return (
    a.x < b.x + b.w - pad && a.x + a.w > b.x + pad && a.y < b.y + b.h - pad && a.y + a.h > b.y + pad
  );
}

function area(frame: ReportFrame): number {
  return Math.max(0, frame.w) * Math.max(0, frame.h);
}

function overlapRatio(a: ReportFrame, b: ReportFrame): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  if (inter <= 0) return 0;
  const smaller = Math.min(area(a), area(b));
  return smaller > 0 ? inter / smaller : 0;
}

function clampFrame(frame: ReportFrame): ReportFrame {
  const w = Math.max(0.05, Math.min(1, frame.w));
  const h = Math.max(0.05, Math.min(1, frame.h));
  return {
    x: Math.max(0, Math.min(1 - w, frame.x)),
    y: Math.max(0, Math.min(1 - h, frame.y)),
    w,
    h,
  };
}

function topObject(objects: ReportObject[]): ReportObject {
  return objects.reduce((best, obj) =>
    obj.zIndex > best.zIndex || (obj.zIndex === best.zIndex && obj.id > best.id) ? obj : best
  );
}

/** Title-slot or bold top text — a new box must not land on this headline. */
function isHeadline(obj: ReportObject): boolean {
  if (obj.slotId === 'title') return true;
  return obj.kind === 'text' && Boolean(obj.textStyle?.bold) && obj.frame.y < 0.2;
}

function hitsAny(frame: ReportFrame, objects: ReportObject[]): boolean {
  return objects.some(obj => overlaps(frame, obj.frame));
}

function hitsHeadline(frame: ReportFrame, objects: ReportObject[]): boolean {
  return objects.some(obj => isHeadline(obj) && overlaps(frame, obj.frame));
}

function maxOverlap(frame: ReportFrame, objects: ReportObject[]): number {
  return objects.reduce((worst, obj) => Math.max(worst, overlapRatio(frame, obj.frame)), 0);
}

function scanClear(
  objects: ReportObject[],
  size: { w: number; h: number },
  step = 0.02
): ReportFrame | null {
  const maxX = Math.max(0, 1 - size.w);
  const maxY = Math.max(0, 1 - size.h);
  for (let y = 0.04; y <= maxY + 1e-9; y += step) {
    for (let x = 0.04; x <= maxX + 1e-9; x += step) {
      const candidate = clampFrame({ x, y, w: size.w, h: size.h });
      if (!hitsAny(candidate, objects)) return candidate;
    }
  }
  return null;
}

/**
 * Frame for a newly inserted object. Starts at `preferred` (or a default upper
 * band), then walks down / across for clear space. When the page is too full
 * for a non-overlapping fit (large tables), cascades from the most recently
 * placed object so Add / Insert never stacks exactly on top of another.
 * Cascade never lands on the slide headline. A small text box shrinks into a
 * remaining gap when every full-size cascade would cover the headline or raise
 * the Objects overlap banner.
 */
export function nextFreeFrame(
  page: ReportPage | null | undefined,
  size: { w: number; h: number },
  preferred?: Partial<ReportFrame> | null
): ReportFrame {
  const base = clampFrame({
    x: preferred?.x ?? 0.08,
    y: preferred?.y ?? 0.22,
    w: size.w,
    h: size.h,
  });
  const objects = (page?.objects || []).filter(obj => !obj.hidden);
  if (!objects.length) return base;

  const stepX = 0.06;
  const stepY = 0.08;
  let candidate = { ...base };
  for (let guard = 0; guard < 48; guard++) {
    if (!hitsAny(candidate, objects)) return clampFrame(candidate);
    const nextY = candidate.y + stepY;
    if (nextY + candidate.h <= 0.98) {
      candidate = { ...candidate, y: nextY };
      continue;
    }
    const nextX = candidate.x + stepX;
    if (nextX + candidate.w <= 0.98) {
      candidate = { ...candidate, x: nextX, y: base.y };
      continue;
    }
    break;
  }

  const scanned = scanClear(objects, { w: base.w, h: base.h });
  if (scanned) return scanned;

  // A small text box that cannot sit clear must not cover a chart or table.
  // Large tables and images keep the cascade below; shrinking them hides the object.
  if (base.h <= 0.28 && base.w <= 0.7) {
    for (let h = base.h - 0.02; h >= 0.06 - 1e-9; h -= 0.02) {
      const shrunk = scanClear(objects, { w: base.w, h });
      if (shrunk) return shrunk;
    }
    for (let w = base.w - 0.04; w >= 0.16 - 1e-9; w -= 0.04) {
      const shrunk = scanClear(objects, { w, h: Math.min(base.h, 0.12) });
      if (shrunk) return shrunk;
    }
  }

  // Page is too full for a clear fit — cascade from the latest object. Wrap
  // inside the page so clamping at the edge cannot pile every Add on one corner.
  const last = topObject(objects);
  const maxX = Math.max(0.01, 1 - base.w);
  const maxY = Math.max(0.01, 1 - base.h);
  const wrap = (value: number, max: number) => {
    const mod = value % max;
    return mod < 0 ? mod + max : mod;
  };
  const headlines = objects.filter(isHeadline);
  const cascade: ReportFrame[] = [];
  for (let i = 1; i <= 24; i++) {
    cascade.push(
      clampFrame({
        x: wrap(last.frame.x + stepX * i, maxX),
        y: wrap(last.frame.y + stepY * i, maxY),
        w: base.w,
        h: base.h,
      })
    );
  }
  const notStacked = (frame: ReportFrame) =>
    !objects.some(obj => framesStackExactly(frame, obj.frame));

  if (!headlines.length) {
    for (const frame of cascade) {
      if (notStacked(frame)) return frame;
    }
  } else {
    for (const frame of cascade) {
      if (!notStacked(frame)) continue;
      if (hitsHeadline(frame, objects)) continue;
      if (maxOverlap(frame, objects) > 0.5) continue;
      return frame;
    }
    // Full-size text cannot sit clear of the headline and the content. Shrink
    // into a remaining gap (often under the base line) instead of covering copy.
    if (base.h <= 0.28) {
      for (let h = base.h - 0.01; h >= 0.06 - 1e-9; h -= 0.01) {
        const shrunk = scanClear(objects, { w: base.w, h });
        if (shrunk && !hitsHeadline(shrunk, objects)) return shrunk;
      }
    }
    const offHeadline = cascade.filter(frame => notStacked(frame) && !hitsHeadline(frame, objects));
    if (offHeadline.length) {
      return offHeadline.reduce((best, frame) =>
        maxOverlap(frame, objects) < maxOverlap(best, objects) ? frame : best
      );
    }
  }

  // Last resort: shrink slightly and offset so the origin still moves.
  return clampFrame({
    x: wrap(last.frame.x + stepX, maxX),
    y: wrap(last.frame.y + stepY, maxY),
    w: Math.max(0.2, base.w * 0.92),
    h: Math.max(0.15, base.h * 0.92),
  });
}

/** True when two frames sit on the same spot (within a small tolerance). */
export function framesStackExactly(a: ReportFrame, b: ReportFrame, tol = 0.005): boolean {
  return (
    Math.abs(a.x - b.x) <= tol &&
    Math.abs(a.y - b.y) <= tol &&
    Math.abs(a.w - b.w) <= tol &&
    Math.abs(a.h - b.h) <= tol
  );
}

export function objectFrames(page: ReportPage | null | undefined): ReportFrame[] {
  return (page?.objects || []).filter((obj: ReportObject) => !obj.hidden).map(obj => obj.frame);
}
