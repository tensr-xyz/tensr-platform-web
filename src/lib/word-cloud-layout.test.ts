import { layoutWordCloud } from '@/lib/word-cloud-layout';

describe('layoutWordCloud', () => {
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
