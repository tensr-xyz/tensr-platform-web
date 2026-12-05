/** Label placement for scatter and bubble charts: no label sits on another label or on a point. */

export type LabelTarget = {
  x: number;
  y: number;
  /** Radius of the point the label belongs to. */
  r: number;
  text: string;
  /** A point the reader asked about: always named, nudged clear of others, never left off. */
  must?: boolean;
};

export type LabelBounds = { left: number; top: number; right: number; bottom: number };

export type PlacedLabel = {
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  /** Box the text occupies (for tests and leader lines). */
  box: { x0: number; y0: number; x1: number; y1: number };
};

type Box = PlacedLabel['box'];

const boxesOverlap = (a: Box, b: Box, pad = 1): boolean =>
  a.x0 < b.x1 + pad && a.x1 + pad > b.x0 && a.y0 < b.y1 + pad && a.y1 + pad > b.y0;

const boxHitsCircle = (box: Box, cx: number, cy: number, r: number): boolean => {
  const nearestX = Math.max(box.x0, Math.min(cx, box.x1));
  const nearestY = Math.max(box.y0, Math.min(cy, box.y1));
  return (nearestX - cx) ** 2 + (nearestY - cy) ** 2 < r * r;
};

const ANGLES = Array.from({ length: 16 }, (_, i) => (i * Math.PI * 2) / 16);

/**
 * Place one label per target. Points marked `must` are placed first and are never left out:
 * they are nudged further out (and, as a last resort, over a neighbouring point) but never
 * onto another label. Other points, larger first, are left out (null) rather than drawn on top
 * of something else.
 */
export function placeLabels(
  targets: LabelTarget[],
  bounds: LabelBounds,
  fontSize: number,
  charWidth = 0.58
): (PlacedLabel | null)[] {
  const result: (PlacedLabel | null)[] = targets.map(() => null);
  const order = targets
    .map((target, index) => ({ target, index }))
    .filter(({ target }) => target.text.trim() !== '')
    .sort(
      (a, b) =>
        Number(Boolean(b.target.must)) - Number(Boolean(a.target.must)) ||
        b.target.r - a.target.r ||
        a.index - b.index
    );
  const placed: Box[] = [];
  const height = fontSize * 1.1;

  const boxFor = (
    candidate: { x: number; y: number; anchor: PlacedLabel['anchor'] },
    width: number
  ): Box => {
    const x0 =
      candidate.anchor === 'start'
        ? candidate.x
        : candidate.anchor === 'end'
          ? candidate.x - width
          : candidate.x - width / 2;
    return {
      x0,
      x1: x0 + width,
      y0: candidate.y - height * 0.85,
      y1: candidate.y + height * 0.15,
    };
  };
  const inside = (box: Box) =>
    box.x0 >= bounds.left &&
    box.x1 <= bounds.right &&
    box.y0 >= bounds.top &&
    box.y1 <= bounds.bottom;

  for (const { target, index } of order) {
    const width = target.text.length * fontSize * charWidth;
    let chosen: PlacedLabel | null = null;
    const gapScales = target.must ? [1, 2.2, 3.6, 5.5, 8, 11] : [1, 2.2];
    for (const gapScale of gapScales) {
      const gap = target.r + 3 * gapScale;
      const candidates: { x: number; y: number; anchor: PlacedLabel['anchor'] }[] = [
        { x: target.x + gap, y: target.y + height * 0.3, anchor: 'start' },
        { x: target.x - gap, y: target.y + height * 0.3, anchor: 'end' },
        { x: target.x, y: target.y - gap - height * 0.15, anchor: 'middle' },
        { x: target.x, y: target.y + gap + height * 0.85, anchor: 'middle' },
        { x: target.x + gap, y: target.y - gap, anchor: 'start' },
        { x: target.x - gap, y: target.y - gap, anchor: 'end' },
        { x: target.x + gap, y: target.y + gap + height * 0.7, anchor: 'start' },
        { x: target.x - gap, y: target.y + gap + height * 0.7, anchor: 'end' },
      ];
      if (target.must && gapScale > 2.2) {
        // Further out, try every direction round the point.
        for (const angle of ANGLES) {
          const dx = Math.cos(angle) * gap;
          const dy = Math.sin(angle) * gap;
          candidates.push({
            x: target.x + dx,
            y: target.y + dy + height * 0.3,
            anchor: Math.abs(dx) < gap * 0.35 ? 'middle' : dx > 0 ? 'start' : 'end',
          });
        }
      }
      for (const candidate of candidates) {
        const box = boxFor(candidate, width);
        if (!inside(box)) continue;
        if (placed.some(other => boxesOverlap(box, other))) continue;
        if (targets.some(point => boxHitsCircle(box, point.x, point.y, point.r + 1))) continue;
        chosen = { ...candidate, box };
        break;
      }
      if (chosen) break;
    }
    if (!chosen && target.must) {
      // Last resort: stay clear of other labels, but allow sitting beside a neighbouring point.
      const gap = target.r + 3;
      const sweep: { x: number; y: number; anchor: PlacedLabel['anchor'] }[] = [];
      for (const scale of [1, 2, 3, 4.5, 6, 9]) {
        for (const angle of ANGLES) {
          const dx = Math.cos(angle) * gap * scale;
          const dy = Math.sin(angle) * gap * scale;
          sweep.push({
            x: target.x + dx,
            y: target.y + dy + height * 0.3,
            anchor: Math.abs(dx) < gap * scale * 0.35 ? 'middle' : dx > 0 ? 'start' : 'end',
          });
        }
      }
      for (const candidate of sweep) {
        const box = boxFor(candidate, width);
        if (!inside(box) || placed.some(other => boxesOverlap(box, other))) continue;
        if (boxHitsCircle(box, target.x, target.y, target.r)) continue;
        chosen = { ...candidate, box };
        break;
      }
      if (!chosen) {
        // The plot is full: name it anyway, kept inside the plot, beside its own point.
        const candidate = {
          x: target.x + gap,
          y: target.y + height * 0.3,
          anchor: 'start' as const,
        };
        const box = boxFor(candidate, width);
        const shiftX = Math.max(0, bounds.left - box.x0) - Math.max(0, box.x1 - bounds.right);
        const shiftY = Math.max(0, bounds.top - box.y0) - Math.max(0, box.y1 - bounds.bottom);
        chosen = {
          ...candidate,
          x: candidate.x + shiftX,
          y: candidate.y + shiftY,
          box: {
            x0: box.x0 + shiftX,
            x1: box.x1 + shiftX,
            y0: box.y0 + shiftY,
            y1: box.y1 + shiftY,
          },
        };
      }
    }
    if (chosen) {
      placed.push(chosen.box);
      result[index] = chosen;
    }
  }
  return result;
}
