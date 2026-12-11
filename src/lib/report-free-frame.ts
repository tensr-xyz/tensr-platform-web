/** Place a new object in free space so Adds never stack on top of each other. */

import type { ReportFrame, ReportObject, ReportPage } from '@/lib/report-document';

function overlaps(a: ReportFrame, b: ReportFrame, pad = 0.01): boolean {
  return (
    a.x < b.x + b.w - pad && a.x + a.w > b.x + pad && a.y < b.y + b.h - pad && a.y + a.h > b.y + pad
  );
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

/**
 * Frame for a newly inserted object. Starts at `preferred` (or a default upper
 * band), then walks down / across for clear space. When the page is too full
 * for a non-overlapping fit (large tables), cascades from the most recently
 * placed object so Add / Insert never stacks exactly on top of another.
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
    const hits = objects.some(obj => overlaps(candidate, obj.frame));
    if (!hits) return clampFrame(candidate);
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

  // Page is too full for a clear fit — cascade from the latest object. Wrap
  // inside the page so clamping at the edge cannot pile every Add on one corner.
  const last = topObject(objects);
  const maxX = Math.max(0.01, 1 - base.w);
  const maxY = Math.max(0.01, 1 - base.h);
  const wrap = (value: number, max: number) => {
    const mod = value % max;
    return mod < 0 ? mod + max : mod;
  };
  for (let i = 1; i <= 24; i++) {
    const offset = clampFrame({
      x: wrap(last.frame.x + stepX * i, maxX),
      y: wrap(last.frame.y + stepY * i, maxY),
      w: base.w,
      h: base.h,
    });
    if (!objects.some(obj => framesStackExactly(offset, obj.frame))) return offset;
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
