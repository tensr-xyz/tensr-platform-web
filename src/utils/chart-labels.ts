/** Label placement for scatter and bubble charts: no label sits on another label or on a point. */

export type LabelTarget = {
  x: number;
  y: number;
  /** Radius of the point the label belongs to. */
  r: number;
  text: string;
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

/**
 * Place one label per target. Larger points are labelled first. A label that has no free slot
 * within reach is left out (null) rather than drawn on top of something else.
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
    .sort((a, b) => b.target.r - a.target.r || a.index - b.index);
  const placed: Box[] = [];
  const height = fontSize * 1.1;

  for (const { target, index } of order) {
    const width = target.text.length * fontSize * charWidth;
    let chosen: PlacedLabel | null = null;
    for (const gapScale of [1, 2.2]) {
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
      for (const candidate of candidates) {
        const x0 =
          candidate.anchor === 'start'
            ? candidate.x
            : candidate.anchor === 'end'
              ? candidate.x - width
              : candidate.x - width / 2;
        const box: Box = {
          x0,
          x1: x0 + width,
          y0: candidate.y - height * 0.85,
          y1: candidate.y + height * 0.15,
        };
        if (
          box.x0 < bounds.left ||
          box.x1 > bounds.right ||
          box.y0 < bounds.top ||
          box.y1 > bounds.bottom
        ) {
          continue;
        }
        if (placed.some(other => boxesOverlap(box, other))) continue;
        if (targets.some(point => boxHitsCircle(box, point.x, point.y, point.r + 1))) continue;
        chosen = { ...candidate, box };
        break;
      }
      if (chosen) break;
    }
    if (chosen) {
      placed.push(chosen.box);
      result[index] = chosen;
    }
  }
  return result;
}
