import { columnMenuBox } from './column-menu';

describe('column menu placement', () => {
  it('keeps a tall menu inside a short window and caps its height', () => {
    const box = columnMenuBox(40, 520, { width: 900, height: 560 });
    expect(box.top).toBeGreaterThanOrEqual(8);
    expect(box.top + box.maxHeight).toBeLessThanOrEqual(560 - 8);
    expect(box.maxHeight).toBeGreaterThanOrEqual(120);
  });

  it('leaves a menu opened near the top where the click was', () => {
    const box = columnMenuBox(24, 40, { width: 1200, height: 800 });
    expect(box.left).toBe(24);
    expect(box.top).toBe(40);
    expect(box.maxHeight).toBeLessThanOrEqual(800 - 40 - 8);
  });
});
