import {
  ELLIPSIS,
  fitLabel,
  fitText,
  frameToPt,
  measureTextWidth,
  wrapTextLines,
} from './text-fit';

const LONG_A =
  'Alpha preference for weekday morning beverage occasions among urban adults aged 18-34';
const LONG_B =
  'Beta consideration set for premium ready-to-drink coffee among remote knowledge workers';
const LONG_C =
  'Gamma household decision driver for plant-based dairy alternatives in weekly grocery trips';

const LONG_13 = Array.from(
  { length: 13 },
  (_, i) =>
    `Banner column ${String(i + 1).padStart(2, '0')}: extended category wording for fit checks across regions and segments`
);

describe('text-fit (TEN-294)', () => {
  it.each([
    { name: 'long title', text: LONG_A, widthPt: 180, heightPt: 72, maxFontPt: 28 },
    {
      name: 'two paragraphs',
      text: `${LONG_B}\n${LONG_C}`,
      widthPt: 220,
      heightPt: 90,
      maxFontPt: 18,
    },
    { name: 'short', text: 'Short', widthPt: 400, heightPt: 40, maxFontPt: 24 },
    {
      name: 'many words',
      text: Array.from({ length: 80 }, () => 'word').join(' '),
      widthPt: 120,
      heightPt: 48,
      maxFontPt: 14,
    },
  ])('fitText never overflows the box ($name)', ({ text, widthPt, heightPt, maxFontPt }) => {
    const result = fitText(text, {
      widthPt,
      heightPt,
      maxFontPt,
      minFontPt: 8,
    });
    expect(result.fontSizePt).toBeGreaterThanOrEqual(8);
    expect(result.fontSizePt).toBeLessThanOrEqual(maxFontPt);
    for (const line of result.lines) {
      expect(measureTextWidth(line, result.fontSizePt)).toBeLessThanOrEqual(widthPt + 0.5);
    }
    const lineH = result.fontSizePt * 1.2;
    expect(result.lines.length * lineH).toBeLessThanOrEqual(heightPt + lineH * 0.05);
    if (result.truncated) {
      expect(result.overflow).toBe(text);
      expect(result.text.includes(ELLIPSIS) || result.text.endsWith('...')).toBe(true);
    } else {
      expect(result.overflow).toBe('');
    }
  });

  it.each([
    { label: LONG_A, widthPt: 140, fontPt: 12 },
    { label: LONG_13[0]!, widthPt: 100, fontPt: 10 },
    { label: 'OK', widthPt: 200, fontPt: 14 },
    {
      label: 'Weighted base footnote that must shrink on a narrow legend slot',
      widthPt: 80,
      fontPt: 11,
    },
  ])('fitLabel single-line pipeline ($label)', ({ label, widthPt, fontPt }) => {
    const result = fitLabel(label, { widthPt, fontPt, minFontPt: 8 });
    expect(result.lines).toHaveLength(1);
    expect(measureTextWidth(result.lines[0]!, result.fontSizePt)).toBeLessThanOrEqual(
      widthPt + 0.5
    );
  });

  it('wraps then shrinks before truncating', () => {
    const text = `${LONG_A} ${LONG_B}`;
    const wide = fitText(text, { widthPt: 400, heightPt: 200, maxFontPt: 20, minFontPt: 10 });
    expect(wide.truncated).toBe(false);
    const tight = fitText(text, { widthPt: 160, heightPt: 36, maxFontPt: 20, minFontPt: 10 });
    expect(tight.fontSizePt).toBeLessThan(20);
    expect(tight.truncated).toBe(true);
    expect(tight.overflow).toBe(text);
  });

  it('cuts an oversized token across lines', () => {
    const token = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.repeat(4);
    const lines = wrapTextLines(token, 12, 60);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    for (const line of lines) {
      expect(measureTextWidth(line, 12)).toBeLessThanOrEqual(60.5);
    }
  });

  it('frameToPt converts normalised slots', () => {
    const { widthPt, heightPt } = frameToPt({ w: 0.88, h: 0.12 });
    expect(widthPt).toBeGreaterThan(500);
    expect(heightPt).toBeGreaterThan(40);
    expect(heightPt).toBeLessThan(120);
  });

  it('fits every long banner label for chart kinds', () => {
    for (const label of LONG_13) {
      expect(label.length).toBeGreaterThanOrEqual(60);
      const result = fitLabel(label, { widthPt: 90, fontPt: 12, minFontPt: 8 });
      expect(measureTextWidth(result.lines[0]!, result.fontSizePt)).toBeLessThanOrEqual(90.5);
    }
  });
});
