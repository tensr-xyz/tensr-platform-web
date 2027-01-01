/**
 * TEN-294 C2: every slide layout keeps 60+ character title and body text
 * inside its canvas frame. The same strings are the ones the PPTX export fits.
 */
import { PAGE_LAYOUT_MASTERS } from '@/lib/report-theme';
import { PAGE_HEIGHT_IN, PAGE_WIDTH_IN, normalizeReportDocument } from '@/lib/report-document';
import { fitText, frameToPt, measureTextWidth } from '@/lib/text-fit';

const LONG_TITLE =
  'Alpha preference for weekday morning beverage occasions among urban adults aged 18-34';
const LONG_BODY = [
  'Beta consideration set for premium ready-to-drink coffee among remote knowledge workers',
  'Gamma household decision driver for plant-based dairy alternatives in weekly grocery trips',
  'Delta regional split across thirteen banner columns with extended category wording',
].join('\n');

describe('TEN-294 canvas text fit', () => {
  it('keeps long title and body text inside every slide layout frame', () => {
    expect(LONG_TITLE.length).toBeGreaterThanOrEqual(60);
    for (const layout of PAGE_LAYOUT_MASTERS) {
      const slots = layout.slots.length
        ? layout.slots
        : [
            { id: 'title', label: 'Title' },
            { id: 'body', label: 'Body' },
          ];
      const document = normalizeReportDocument({
        pages: [
          {
            id: `page-${layout.id}`,
            title: LONG_TITLE,
            layout_id: layout.id,
            objects: slots.map((slot, index) => ({
              id: `${layout.id}-${slot.id}`,
              kind: 'text',
              slot_id: slot.id,
              text: slot.id.includes('title') ? LONG_TITLE : LONG_BODY,
              frame: {
                x: 0.06,
                y: 0.06 + index * 0.28,
                w: 0.88,
                h: 0.24,
              },
              text_style: {
                font_size_pt: slot.id.includes('title') ? 28 : 16,
                bold: slot.id.includes('title'),
              },
            })),
          },
        ],
      });
      const page = document.pages[0];
      expect(page?.objects.length).toBeGreaterThan(0);
      for (const object of page?.objects || []) {
        if (object.kind !== 'text') continue;
        const { widthPt, heightPt } = frameToPt(object.frame, {
          pageWidthIn: PAGE_WIDTH_IN,
          pageHeightIn: PAGE_HEIGHT_IN,
          padPt: 18,
        });
        const fitted = fitText(object.text, {
          widthPt,
          heightPt,
          maxFontPt: object.textStyle.fontSizePt,
          minFontPt: Math.min(8, object.textStyle.fontSizePt),
          lineSpacing: object.textStyle.lineSpacing,
          bold: object.textStyle.bold,
        });
        expect(fitted.lines.length * fitted.fontSizePt * 1.2).toBeLessThanOrEqual(
          heightPt + fitted.fontSizePt
        );
        for (const line of fitted.lines) {
          expect(
            measureTextWidth(line, fitted.fontSizePt, object.textStyle.bold)
          ).toBeLessThanOrEqual(widthPt + 0.5);
        }
        if (fitted.truncated) expect(fitted.overflow).toBe(object.text);
      }
    }
  });
});
