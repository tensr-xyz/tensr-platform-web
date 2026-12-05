import { placeLabels, type LabelTarget, type PlacedLabel } from './chart-labels';

const bounds = { left: 40, top: 20, right: 560, bottom: 340 };

function overlaps(a: PlacedLabel, b: PlacedLabel): boolean {
  return a.box.x0 < b.box.x1 && a.box.x1 > b.box.x0 && a.box.y0 < b.box.y1 && a.box.y1 > b.box.y0;
}

function expectClean(targets: LabelTarget[], placed: (PlacedLabel | null)[]) {
  const shown = placed.filter((item): item is PlacedLabel => item !== null);
  for (let i = 0; i < shown.length; i++) {
    for (let j = i + 1; j < shown.length; j++) {
      expect(overlaps(shown[i]!, shown[j]!)).toBe(false);
    }
  }
  placed.forEach((label, index) => {
    if (!label) return;
    expect(label.box.x0).toBeGreaterThanOrEqual(bounds.left);
    expect(label.box.x1).toBeLessThanOrEqual(bounds.right);
    expect(label.box.y0).toBeGreaterThanOrEqual(bounds.top);
    expect(label.box.y1).toBeLessThanOrEqual(bounds.bottom);
    targets.forEach(target => {
      const nearestX = Math.max(label.box.x0, Math.min(target.x, label.box.x1));
      const nearestY = Math.max(label.box.y0, Math.min(target.y, label.box.y1));
      expect(Math.hypot(nearestX - target.x, nearestY - target.y)).toBeGreaterThanOrEqual(target.r);
    });
    expect(index).toBeGreaterThanOrEqual(0);
  });
}

describe('placeLabels', () => {
  it('labels well spread points next to them', () => {
    const targets: LabelTarget[] = [
      { x: 100, y: 100, r: 3, text: 'Alpha' },
      { x: 300, y: 200, r: 3, text: 'Beta' },
      { x: 450, y: 300, r: 3, text: 'Gamma' },
    ];
    const placed = placeLabels(targets, bounds, 11);
    expect(placed.every(item => item !== null)).toBe(true);
    expectClean(targets, placed);
  });

  it('never overlaps labels when points sit almost on top of each other', () => {
    const targets: LabelTarget[] = Array.from({ length: 14 }, (_, i) => ({
      x: 300 + (i % 4) * 7,
      y: 180 + Math.floor(i / 4) * 6,
      r: 3,
      text: `Brand ${i + 1}`,
    }));
    const placed = placeLabels(targets, bounds, 10);
    expect(placed.some(item => item !== null)).toBe(true);
    expectClean(targets, placed);
  });

  it('keeps labels of big bubbles off the bubbles and gives larger bubbles first pick', () => {
    const targets: LabelTarget[] = [
      { x: 200, y: 150, r: 24, text: 'Large bubble' },
      { x: 232, y: 150, r: 6, text: 'Small neighbour' },
      { x: 400, y: 250, r: 14, text: 'Medium' },
    ];
    const placed = placeLabels(targets, bounds, 11);
    expect(placed[0]).not.toBeNull();
    expectClean(targets, placed);
  });

  it('keeps labels inside the plot at the edges and skips blank labels', () => {
    const targets: LabelTarget[] = [
      { x: 548, y: 30, r: 3, text: 'A long label near the corner' },
      { x: 45, y: 335, r: 3, text: 'Bottom left' },
      { x: 300, y: 180, r: 3, text: '   ' },
    ];
    const placed = placeLabels(targets, bounds, 11);
    expect(placed[2]).toBeNull();
    expectClean(targets, placed);
  });

  it('leaves a label out rather than draw it over another when there is no room', () => {
    const tight = { left: 0, top: 0, right: 60, bottom: 24 };
    const targets: LabelTarget[] = [
      { x: 30, y: 12, r: 3, text: 'First label' },
      { x: 31, y: 12, r: 3, text: 'Second label' },
    ];
    const placed = placeLabels(targets, tight, 11);
    expect(placed.filter(item => item !== null).length).toBeLessThan(2);
  });

  it.each([
    { count: 12, spread: 5, size: 10 },
    { count: 20, spread: 3, size: 11 },
    { count: 6, spread: 0, size: 12 },
  ])(
    'always names a must-label point and keeps it off other labels ($count points, spread $spread)',
    ({ count, spread, size }) => {
      const targets: LabelTarget[] = Array.from({ length: count }, (_, i) => ({
        x: 300 + (i % 4) * spread,
        y: 180 + Math.floor(i / 4) * spread,
        r: 3,
        text: `Option ${i + 1}`,
        must: i % 3 === 0,
      }));
      const placed = placeLabels(targets, bounds, size);
      targets.forEach((target, index) => {
        if (target.must) expect(placed[index]).not.toBeNull();
      });
      const shown = placed.filter((item): item is PlacedLabel => item !== null);
      for (let i = 0; i < shown.length; i++) {
        for (let j = i + 1; j < shown.length; j++) {
          expect(overlaps(shown[i]!, shown[j]!)).toBe(false);
        }
      }
      shown.forEach(label => {
        expect(label.box.x0).toBeGreaterThanOrEqual(bounds.left);
        expect(label.box.x1).toBeLessThanOrEqual(bounds.right);
        expect(label.box.y0).toBeGreaterThanOrEqual(bounds.top);
        expect(label.box.y1).toBeLessThanOrEqual(bounds.bottom);
      });
    }
  );

  it('gives a must-label point the room before a larger ordinary point', () => {
    const tight = { left: 0, top: 0, right: 80, bottom: 26 };
    const targets: LabelTarget[] = [
      { x: 40, y: 13, r: 8, text: 'Big', must: false },
      { x: 41, y: 13, r: 2, text: 'Row group', must: true },
    ];
    const placed = placeLabels(targets, tight, 11);
    expect(placed[1]).not.toBeNull();
  });

  it('still names a must-label point when the plot is crowded on every side', () => {
    const tight = { left: 0, top: 0, right: 70, bottom: 22 };
    const targets: LabelTarget[] = [
      { x: 35, y: 11, r: 3, text: 'Ordinary one' },
      { x: 36, y: 11, r: 3, text: 'Ordinary two' },
      { x: 34, y: 11, r: 3, text: 'Row group', must: true },
    ];
    const placed = placeLabels(targets, tight, 11);
    expect(placed[2]).not.toBeNull();
    const box = placed[2]!.box;
    expect(box.x0).toBeGreaterThanOrEqual(tight.left);
    expect(box.x1).toBeLessThanOrEqual(tight.right);
  });
});
