import {
  MAX_STORED_IMAGE_CHARS,
  frameForPicture,
  isAcceptedImageType,
  isStorablePicture,
  planImageEncodings,
} from '@/lib/report-image-file';

describe('picture files for slides', () => {
  it.each([
    ['image/png', true],
    ['image/JPEG', true],
    ['image/webp', true],
    ['image/gif', true],
    ['image/svg+xml', false],
    ['application/pdf', false],
    ['text/html', false],
    ['', false],
  ])('accepts %s: %s', (type, expected) => {
    expect(isAcceptedImageType(type)).toBe(expected);
  });

  it.each([
    [4000, 3000, 'image/jpeg', 1600, 1200],
    [800, 600, 'image/png', 800, 600],
    [300, 4000, 'image/webp', 120, 1600],
  ])('plans %sx%s %s from full size down, never enlarging', (w, h, type, fitW, fitH) => {
    const plan = planImageEncodings(w, h, type);
    expect(plan[0]).toMatchObject({ width: fitW, height: fitH });
    for (const step of plan) {
      expect(step.width).toBeLessThanOrEqual(w);
      expect(step.height).toBeLessThanOrEqual(h);
    }
    // Each later step is no bigger than the one before it.
    for (let i = 1; i < plan.length; i += 1) {
      expect(plan[i].width * plan[i].height).toBeLessThanOrEqual(
        plan[i - 1].width * plan[i - 1].height
      );
    }
    expect(plan[plan.length - 1].mime).toBe('image/jpeg');
  });

  it('keeps see-through formats as PNG first and sends photos straight to JPEG', () => {
    expect(planImageEncodings(500, 500, 'image/png')[0].mime).toBe('image/png');
    expect(planImageEncodings(500, 500, 'image/webp')[0].mime).toBe('image/png');
    expect(planImageEncodings(500, 500, 'image/jpeg')[0].mime).toBe('image/jpeg');
  });

  it('only stores small inline pictures', () => {
    expect(isStorablePicture('data:image/png;base64,AAAA')).toBe(true);
    expect(isStorablePicture('data:image/jpeg;base64,/9j/4AAQ==')).toBe(true);
    expect(isStorablePicture('data:image/svg+xml;base64,AAAA')).toBe(false);
    expect(isStorablePicture('data:text/html;base64,AAAA')).toBe(false);
    expect(isStorablePicture('https://example.com/a.png')).toBe(false);
    expect(isStorablePicture(`data:image/png;base64,${'A'.repeat(MAX_STORED_IMAGE_CHARS)}`)).toBe(
      false
    );
  });

  it.each([
    [1600, 900, 'wide'],
    [900, 1600, 'tall'],
    [500, 500, 'square'],
    [100, 1000, 'very tall'],
    [4000, 100, 'very wide'],
  ])('sizes a %sx%s (%s) picture to its own shape and keeps it on the page', (w, h) => {
    const pageAspect = 16 / 9;
    const frame = frameForPicture(w, h);
    expect(frame.x).toBeGreaterThanOrEqual(0);
    expect(frame.y).toBeGreaterThanOrEqual(0);
    expect(frame.x + frame.w).toBeLessThanOrEqual(1.001);
    expect(frame.y + frame.h).toBeLessThanOrEqual(1.001);
    expect(frame.w).toBeLessThanOrEqual(0.601);
    expect(frame.h).toBeLessThanOrEqual(0.701);
    // Shape on the page matches the picture's shape.
    expect((frame.w * pageAspect) / frame.h / (w / h)).toBeCloseTo(1, 1);
    // Centred.
    expect(frame.x + frame.w / 2).toBeCloseTo(0.5, 2);
    expect(frame.y + frame.h / 2).toBeCloseTo(0.5, 2);
  });

  it('falls back to a page-shaped frame when the size is unknown', () => {
    const frame = frameForPicture(0, 0);
    expect(frame.w).toBeGreaterThan(0);
    expect(frame.h).toBeGreaterThan(0);
  });
});
