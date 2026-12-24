import { filterAnalysisItems, getAllAnalysisItems } from './utils';

const names = (query: string) =>
  filterAnalysisItems(getAllAnalysisItems(), query).map(item => item.name);

describe('TEN-168 mapping search', () => {
  it.each([
    ['mapping', 'Correspondence Analysis'],
    ['perceptual map', 'Correspondence Analysis'],
    ['mapping', 'Multiple Correspondence Analysis'],
    ['perceptual map', 'Multiple Correspondence Analysis'],
    ['mapping', 't-SNE'],
    ['perceptual map', 't-SNE'],
    ['moonplot', 'Correspondence Analysis'],
  ])('"%s" finds %s', (query, name) => {
    expect(names(query)).toContain(name);
  });

  it('does not treat the text Map as a perceptual map', () => {
    expect(names('mapping')).not.toContain('Map');
    expect(names('perceptual map')).not.toContain('Map');
  });

  it('still finds the segment catalogue', () => {
    expect(names('segment')).toEqual(
      expect.arrayContaining(['Segment Comparison Table', 'Segment Typing Tool'])
    );
  });
});
