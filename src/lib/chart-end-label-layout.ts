/**
 * Stack colliding line end-labels so zeros don't overprint (TEN-146 C12).
 */

export type EndLabelPlacement = {
  index: number;
  y: number;
  label: string;
};

/** Nudge labels that share (nearly) the same y so each stays readable. */
export function stackEndLabelYs(
  items: { index: number; y: number; label: string }[],
  minGap: number
): EndLabelPlacement[] {
  if (!items.length) return [];
  const sorted = [...items].sort((a, b) => a.y - b.y || a.index - b.index);
  const placed: EndLabelPlacement[] = [];
  for (const item of sorted) {
    let y = item.y;
    const prev = placed[placed.length - 1];
    if (prev && y - prev.y < minGap) y = prev.y + minGap;
    placed.push({ index: item.index, y, label: item.label });
  }
  return placed.sort((a, b) => a.index - b.index);
}
