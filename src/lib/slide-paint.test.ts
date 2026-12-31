import { slideFontPx } from './slide-paint';

describe('slide paint size', () => {
  it('draws 14 pt at the slide scale, not at CSS 96 dpi', () => {
    const px = slideFontPx(14, 1);
    expect(px).toBeCloseTo((14 * 820) / 13.333 / 72, 5);
    expect(px).toBeLessThan(14 * (96 / 72));
  });

  it('scales with zoom', () => {
    expect(slideFontPx(14, 2)).toBeCloseTo(slideFontPx(14, 1) * 2, 5);
  });
});
