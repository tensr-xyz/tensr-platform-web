/**
 * Deterministic word-cloud placement for coded open-end / theme tables.
 * Larger values get larger type; words spiral out from the centre without overlap.
 */

import { measureTextWidth } from '@/lib/text-fit';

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
const LINE_HEIGHT = 1.05;
const PAD = 3;
const MARGIN = 4;

function estimateBox(label: string, fontSize: number): { width: number; height: number } {
  const text = String(label || '').trim() || '·';
  // Match the painted SVG: semibold/bold from 18px, otherwise medium.
  const bold = fontSize >= 18;
  return {
    width: Math.max(8, measureTextWidth(text, fontSize, bold)) + PAD * 2,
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

function capFont(label: string, fontSize: number, width: number, height: number): number {
  let size = Math.min(MAX_FONT, Math.max(MIN_FONT, fontSize));
  while (size > MIN_FONT) {
    const box = estimateBox(label, size);
    if (box.width <= width - MARGIN * 2 && box.height <= height - MARGIN * 2) return size;
    size -= 1;
  }
  return MIN_FONT;
}

function inside(
  candidate: { x: number; y: number; width: number; height: number },
  width: number,
  height: number
): boolean {
  return (
    candidate.x - candidate.width / 2 >= MARGIN &&
    candidate.x + candidate.width / 2 <= width - MARGIN &&
    candidate.y - candidate.height / 2 >= MARGIN &&
    candidate.y + candidate.height / 2 <= height - MARGIN
  );
}

function findSpot(
  box: { width: number; height: number },
  width: number,
  height: number,
  placed: PlacedWord[],
  order: number,
  preferCentre: boolean
): { x: number; y: number } | null {
  const cx = width / 2;
  const cy = height / 2;
  if (preferCentre) {
    const centre = { x: cx, y: cy, width: box.width, height: box.height };
    if (inside(centre, width, height) && placed.every(other => !overlaps(centre, other))) {
      return { x: cx, y: cy };
    }
  }
  const maxR = Math.hypot(width, height);
  for (let r = 4; r < maxR; r += 3) {
    const steps = Math.max(12, Math.floor((Math.PI * 2 * r) / 6));
    for (let step = 0; step < steps; step += 1) {
      const angle = (step / steps) * Math.PI * 2 + order * 0.35;
      const candidate = {
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r * 0.72,
        width: box.width,
        height: box.height,
      };
      if (!inside(candidate, width, height)) continue;
      if (placed.every(other => !overlaps(candidate, other))) {
        return { x: candidate.x, y: candidate.y };
      }
    }
  }
  return null;
}

function placeAtScale(
  ranked: { word: WordCloudItem; index: number }[],
  lo: number,
  hi: number,
  width: number,
  height: number,
  scale: number
): PlacedWord[] | null {
  const placed: PlacedWord[] = [];
  for (let order = 0; order < ranked.length; order += 1) {
    const { word, index } = ranked[order]!;
    const target = Math.max(MIN_FONT, fontForValue(word.value, lo, hi) * scale);
    let fontSize = capFont(word.label, target, width, height);
    let spot: { x: number; y: number } | null = null;
    while (fontSize >= MIN_FONT) {
      const box = estimateBox(word.label, fontSize);
      spot = findSpot(box, width, height, placed, order, order === 0);
      if (spot) {
        placed.push({
          ...word,
          x: spot.x,
          y: spot.y,
          fontSize,
          width: box.width,
          height: box.height,
          colorIndex: index,
        });
        break;
      }
      if (fontSize <= MIN_FONT) break;
      fontSize -= 1;
    }
    if (!spot) return null;
  }
  return placed;
}

/**
 * Place words by weight: largest first at the centre, then a spiral that skips
 * collisions. Fonts shrink together when the cloud is crowded, so a label is
 * never dropped on top of another. Returns positions in chart coordinates
 * (origin at top-left).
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

  for (let step = 0; step <= 12; step += 1) {
    const scale = 1 - step * 0.07;
    const placed = placeAtScale(ranked, lo, hi, width, height, Math.max(0.35, scale));
    if (placed) return placed;
  }

  // Last pass at the minimum size. If the canvas still cannot hold every word,
  // keep the non-overlapping set rather than stacking labels.
  return placeAtScale(ranked, lo, hi, width, height, 0) ?? [];
}
