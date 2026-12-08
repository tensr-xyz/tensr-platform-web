import {
  normalizeSlidesChartPalette,
  normalizeSlidesChartType,
  slidesChartPaletteMode,
  SLIDES_COLOURBLIND_PALETTE,
} from './slides-chart-settings';

describe('slides chart settings (TEN-154 C6)', () => {
  it.each([
    ['Bar', 'bar'],
    ['COLUMN', 'column'],
    ['ranked', 'sorted_bar'],
    ['stacked-bar', 'stacked_bar'],
    ['pyramid', 'pyramid'],
    ['data pyramid', 'pyramid'],
    ['population-pyramid', 'pyramid'],
    ['auto', null],
    ['', null],
  ])('normalises chart type %s → %s', (raw, expected) => {
    expect(normalizeSlidesChartType(raw)).toBe(expected);
  });

  it.each([
    [
      ['#1e6b58', 'C45C26'],
      ['#1E6B58', '#C45C26'],
    ],
    [['#gg0000', 12], null],
    [[], null],
  ])('normalises palette %j', (raw, expected) => {
    expect(normalizeSlidesChartPalette(raw)).toEqual(expected);
  });

  it('detects colourblind vs theme vs custom modes', () => {
    expect(slidesChartPaletteMode(null)).toBe('theme');
    expect(slidesChartPaletteMode([...SLIDES_COLOURBLIND_PALETTE])).toBe('colourblind');
    expect(slidesChartPaletteMode(['#112233', '#445566'])).toBe('custom');
  });
});
