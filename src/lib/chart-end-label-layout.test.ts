import { stackEndLabelYs } from './chart-end-label-layout';

describe('stackEndLabelYs', () => {
  it.each([
    {
      name: 'three zeros',
      items: [
        { index: 0, y: 100, label: 'A 0%' },
        { index: 1, y: 100, label: 'B 0%' },
        { index: 2, y: 100, label: 'C 0%' },
      ],
      gap: 12,
      ys: [100, 112, 124],
    },
    {
      name: 'near collision',
      items: [
        { index: 0, y: 40, label: 'High 80%' },
        { index: 1, y: 45, label: 'Mid 25%' },
        { index: 2, y: 90, label: 'Low 0%' },
      ],
      gap: 14,
      ys: [40, 54, 90],
    },
    {
      name: 'already spaced',
      items: [
        { index: 2, y: 20, label: 'Top' },
        { index: 0, y: 60, label: 'Mid' },
        { index: 1, y: 100, label: 'Bottom' },
      ],
      gap: 10,
      ys: [60, 100, 20],
    },
  ])('nudges colliding end labels for $name', ({ items, gap, ys }) => {
    const placed = stackEndLabelYs(items, gap);
    expect(placed.map(item => item.y)).toEqual(ys);
    expect(new Set(placed.map(item => item.index)).size).toBe(items.length);
  });
});
