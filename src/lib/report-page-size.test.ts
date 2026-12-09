import {
  normalizePageSize,
  pageAspectRatio,
  pageSizeLabel,
  PAGE_SIZE_OPTIONS,
} from './report-page-size';

describe('report page size (TEN-144 C3)', () => {
  it.each([
    ['16:9', '16:9', 13.333, 7.5],
    ['4:3', '4:3', 10, 7.5],
    ['widescreen', '16:9', 13.333, 7.5],
    ['standard', '4:3', 10, 7.5],
    ['16/9', '16:9', 13.333, 7.5],
    ['4/3', '4:3', 10, 7.5],
    ['', '16:9', 13.333, 7.5],
    ['unknown', '16:9', 13.333, 7.5],
  ])('normalizePageSize(%j) → %s', (raw, aspect, widthIn, heightIn) => {
    expect(normalizePageSize(raw)).toEqual({
      aspect,
      pageWidthIn: widthIn,
      pageHeightIn: heightIn,
    });
  });

  it.each([
    [{ aspect: '4:3' }, '4:3'],
    [{ page_aspect: '4:3' }, '4:3'],
    [{ pageAspect: '16:9' }, '16:9'],
    [{ aspect: 'Standard' }, '4:3'],
  ])('reads aspect from document-shaped %j', (raw, aspect) => {
    expect(normalizePageSize(raw).aspect).toBe(aspect);
  });

  it('lists both page sizes for the Page / Report theme panel', () => {
    expect(PAGE_SIZE_OPTIONS.map(option => option.label)).toEqual([
      'Widescreen (16:9)',
      'Standard (4:3)',
    ]);
  });

  it('aspect ratio matches width / height for each option', () => {
    for (const option of PAGE_SIZE_OPTIONS) {
      expect(pageAspectRatio(option.id)).toBeCloseTo(option.widthIn / option.heightIn, 4);
      expect(pageSizeLabel(option.id)).toBe(option.label);
    }
  });
});
