import { filterAnalysisItems, getAllAnalysisItems } from './utils';

const names = (query: string) =>
  filterAnalysisItems(getAllAnalysisItems(), query).map(item => item.name);

describe('TEN-95 factor and mapping search', () => {
  it.each([
    ['efa', 'Exploratory Factor Analysis'],
    ['factor analysis', 'Exploratory Factor Analysis'],
    ['cfa', 'Confirmatory Factor Analysis (CFA)'],
    ['sem', 'Structural Equation Modelling (SEM)'],
    ['mapping', 'Correspondence Analysis'],
    ['perceptual map', 'Correspondence Analysis'],
    ['mapping', 'Multidimensional Scaling (MDS)'],
    ['mds', 'Multidimensional Scaling (MDS)'],
  ])('"%s" finds %s', (query, name) => {
    expect(names(query)).toContain(name);
  });

  it('does not treat the text Map as a perceptual map', () => {
    expect(names('mapping')).not.toContain('Map');
  });
});
