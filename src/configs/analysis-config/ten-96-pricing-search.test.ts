import { filterAnalysisItems, getAllAnalysisItems } from './utils';

const names = (query: string) =>
  filterAnalysisItems(getAllAnalysisItems(), query).map(item => item.name);

describe('TEN-96 pricing search', () => {
  it.each(['pricing', 'price'])('"%s" finds Van Westendorp and Gabor-Granger', query => {
    expect(names(query)).toEqual(expect.arrayContaining(['Van Westendorp', 'Gabor-Granger']));
  });

  it.each(['psm', 'price sensitivity'])('"%s" finds Van Westendorp', query => {
    expect(names(query)).toContain('Van Westendorp');
  });

  it('still finds Van Westendorp by name', () => {
    expect(names('van westendorp')).toContain('Van Westendorp');
  });

  it('still finds Gabor-Granger by name', () => {
    expect(names('gabor')).toContain('Gabor-Granger');
  });
});
