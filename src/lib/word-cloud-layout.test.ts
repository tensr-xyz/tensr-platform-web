import { layoutWordCloud } from '@/lib/word-cloud-layout';
import { measureTextWidth } from '@/lib/text-fit';
import { computeLayout } from '@/utils/chart-axis';

/**
 * Theme labels from the Coffee word cloud on “Why did you give that satisfaction
 * score?”. Values keep the live size order; the table percents were not copied.
 */
const SATISFACTION_REASON_THEMES = [
  { label: 'Nice place to sit and work', value: 18.2 },
  { label: 'Quick service in the morning', value: 16.4 },
  { label: 'Consistent quality', value: 14.1 },
  { label: 'Convenient location near work', value: 12.8 },
  { label: 'Good loyalty app', value: 11.0 },
  { label: 'Decent oat milk options', value: 9.6 },
  { label: 'Friendly staff', value: 9.1 },
  { label: 'Coffee is always good', value: 8.4 },
  { label: 'Milk alternatives cost extra', value: 7.7 },
  { label: 'App keeps crashing', value: 7.2 },
  { label: 'Prices went up again', value: 6.8 },
  { label: 'Too expensive for what it is', value: 6.1 },
  { label: 'Queues are too long', value: 5.4 },
  { label: 'Coffee often lukewarm', value: 4.8 },
  { label: 'Not enough seating', value: 4.2 },
  { label: 'Staff seem rushed', value: 3.6 },
];

function paintedBox(word: { label: string; x: number; y: number; fontSize: number }) {
  const bold = word.fontSize >= 18;
  return {
    label: word.label,
    x: word.x,
    y: word.y,
    width: measureTextWidth(word.label, word.fontSize, bold),
    height: word.fontSize * 1.05,
  };
}

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
) {
  return !(
    a.x + a.width / 2 <= b.x - b.width / 2 ||
    a.x - a.width / 2 >= b.x + b.width / 2 ||
    a.y + a.height / 2 <= b.y - b.height / 2 ||
    a.y - a.height / 2 >= b.y + b.height / 2
  );
}

describe('layoutWordCloud', () => {
  it('keeps satisfaction-reason word cloud labels from overlapping', () => {
    // Tables chart width with the side columns open.
    const layout = computeLayout('comfortable', 720);
    const cloudW = layout.width - layout.padL - layout.padR;
    const cloudTop = layout.padT + 4;
    const cloudH = Math.max(160, layout.height - cloudTop - 8);
    const placed = layoutWordCloud(SATISFACTION_REASON_THEMES, cloudW, cloudH);
    expect(placed.map(word => word.label).sort()).toEqual(
      SATISFACTION_REASON_THEMES.map(word => word.label).sort()
    );
    const boxes = placed.map(paintedBox);
    for (const box of boxes) {
      expect(box.x - box.width / 2).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width / 2).toBeLessThanOrEqual(cloudW);
      expect(box.y - box.height / 2).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height / 2).toBeLessThanOrEqual(cloudH);
    }
    const hits: string[] = [];
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        if (boxesOverlap(boxes[i]!, boxes[j]!)) {
          hits.push(`${boxes[i]!.label} / ${boxes[j]!.label}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it.each([
    {
      name: 'few coded themes',
      words: [
        { label: 'Taste', value: 42 },
        { label: 'Staff', value: 28 },
        { label: 'Price', value: 11 },
      ],
      width: 420,
      height: 240,
    },
    {
      name: 'many short phrases',
      words: [
        { label: 'Friendly', value: 30, n: 150 },
        { label: 'Slow', value: 22, n: 110 },
        { label: 'Expensive', value: 18, n: 90 },
        { label: 'Cosy', value: 14, n: 70 },
        { label: 'Noisy', value: 9, n: 45 },
        { label: 'Clean', value: 7, n: 35 },
      ],
      width: 560,
      height: 300,
    },
    {
      name: 'weighted equal shares',
      words: [
        { label: 'Theme A', value: 25 },
        { label: 'Theme B', value: 25 },
        { label: 'Theme C', value: 25 },
        { label: 'Theme D', value: 25 },
      ],
      width: 360,
      height: 200,
    },
  ])('places every word and sizes the largest ones bigger ($name)', ({ words, width, height }) => {
    const placed = layoutWordCloud(words, width, height);
    expect(placed).toHaveLength(words.length);
    expect(new Set(placed.map(word => word.label)).size).toBe(words.length);
    const byLabel = Object.fromEntries(placed.map(word => [word.label, word]));
    const ranked = [...words].sort((a, b) => b.value - a.value);
    const top = byLabel[ranked[0]!.label]!;
    const bottom = byLabel[ranked[ranked.length - 1]!.label]!;
    if (ranked[0]!.value > ranked[ranked.length - 1]!.value) {
      expect(top.fontSize).toBeGreaterThanOrEqual(bottom.fontSize);
    }
    for (const word of placed) {
      expect(word.x).toBeGreaterThan(0);
      expect(word.y).toBeGreaterThan(0);
      expect(word.x).toBeLessThan(width);
      expect(word.y).toBeLessThan(height);
      expect(word.fontSize).toBeGreaterThanOrEqual(11);
      expect(word.fontSize).toBeLessThanOrEqual(42);
    }
  });
});
