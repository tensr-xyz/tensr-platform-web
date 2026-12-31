/** Slide canvas paint size. CSS pt assumes 96px per inch; the slide is 13.333in on 820px. */

import { BASE_PAGE_PX } from '@/lib/report-canvas';
import { PAGE_WIDTH_IN } from '@/lib/report-document';

/** Point size drawn on the slide, in CSS pixels, at the given page zoom. */
export function slideFontPx(fontSizePt: number, scale = 1): number {
  const pagePx = BASE_PAGE_PX * (Number.isFinite(scale) ? scale : 1);
  return (fontSizePt * pagePx) / PAGE_WIDTH_IN / 72;
}
