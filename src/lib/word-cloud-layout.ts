/**
 * Deterministic word-cloud placement for coded open-end / theme tables.
 * Larger values get larger type; words spiral out from the centre without overlap.
 */

export type WordCloudItem = {
  label: string;
  value: number;
  n?: number;
  letter?: string;
};

export type PlacedWord = WordCloudItem & {
  x: number;
  y: number;
  fontSize: number;
  width: number;
  height: number;
  colorIndex: number;
};

const MIN_FONT = 11;
const MAX_FONT = 42;
const CHAR_WIDTH = 0.58;
const LINE_HEIGHT = 1.05;
const PAD = 3;

function estimateBox(label: string, fontSize: number): { width: number; height: number } {
  const text = String(label || '').trim() || '·';
  return {
    width: Math.max(8, text.length * fontSize * CHAR_WIDTH) + PAD * 2,
    height: fontSize * LINE_HEIGHT + PAD * 2,
  };
}

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): boolean {
  return !(
    a.x + a.width / 2 + PAD < b.x - b.width / 2 ||
    a.x - a.width / 2 - PAD > b.x + b.width / 2 ||
    a.y + a.height / 2 + PAD < b.y - b.height / 2 ||
    a.y - a.height / 2 - PAD > b.y + b.height / 2
  );
}

function fontForValue(value: number, lo: number, hi: number): number {
  if (!(hi > lo)) return (MIN_FONT + MAX_FONT) / 2;
  const t = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
  return MIN_FONT + t * (MAX_FONT - MIN_FONT);
}

/**
 * Place words by weight: largest first at the centre, then a spiral that skips
 * collisions. Returns positions in chart coordinates (origin at top-left).
 */
export function layoutWordCloud(
  words: WordCloudItem[],
  width: number,
  height: number
): PlacedWord[] {
  if (!words.length || width <= 0 || height <= 0) return [];
  const ranked = [...words]
    .map((word, index) => ({ word, index }))
    .sort((a, b) => b.word.value - a.word.value || a.index - b.index);
  const values = ranked.map(item => item.word.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const cx = width / 2;
  const cy = height / 2;
  const placed: PlacedWord[] = [];
  const maxR = Math.hypot(width, height);

  ranked.forEach(({ word, index }, order) => {
    const fontSize = fontForValue(word.value, lo, hi);
    const box = estimateBox(word.label, fontSize);
    let x = cx;
    let y = cy;
    if (order > 0) {
      let found = false;
      for (let r = 8; r < maxR && !found; r += 6) {
        const steps = Math.max(8, Math.floor((Math.PI * 2 * r) / 10));
        for (let step = 0; step < steps; step += 1) {
          const angle = (step / steps) * Math.PI * 2 + order * 0.35;
          const candidate = {
            x: cx + Math.cos(angle) * r,
            y: cy + Math.sin(angle) * r * 0.72,
            width: box.width,
            height: box.height,
          };
          const inside =
            candidate.x - box.width / 2 >= 4 &&
            candidate.x + box.width / 2 <= width - 4 &&
            candidate.y - box.height / 2 >= 4 &&
            candidate.y + box.height / 2 <= height - 4;
          if (!inside) continue;
          if (placed.every(other => !overlaps(candidate, other))) {
            x = candidate.x;
            y = candidate.y;
            found = true;
            break;
          }
        }
      }
      if (!found) {
        // Keep a readable size even when the cloud is crowded.
        x = cx + ((order % 5) - 2) * 28;
        y = cy + (Math.floor(order / 5) - 1) * 22;
      }
    }
    placed.push({
      ...word,
      x,
      y,
      fontSize,
      width: box.width,
      height: box.height,
      colorIndex: index,
    });
  });
  return placed;
}
