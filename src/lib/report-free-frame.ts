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

/**
 * Frame for a newly inserted object. Starts at `preferred` (or a default upper
 * band), then walks down / across until it does not overlap any visible object,
 * so Add / Insert never stacks exactly on top of what is already there.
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

  const stepX = 0.04;
  const stepY = 0.05;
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
    // Last resort: offset from the most recently placed object.
    const last = objects.reduce((best, obj) =>
      obj.zIndex > best.zIndex || (obj.zIndex === best.zIndex && obj.id > best.id) ? obj : best
    );
    return clampFrame({
      x: last.frame.x + stepX,
      y: last.frame.y + stepY,
      w: base.w,
      h: base.h,
    });
  }
  return clampFrame({
    x: base.x + stepX,
    y: base.y + stepY,
    w: base.w,
    h: base.h,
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
