import { filterAnalysisItems, getAllAnalysisItems } from './utils';

const names = (query: string) =>
  filterAnalysisItems(getAllAnalysisItems(), query).map(item => item.name);

describe('TEN-166 C6 deep learning menu search', () => {
  it('finds the neural network entries when the query is deep learning', () => {
    const found = names('deep learning');
    expect(found).toEqual(
      expect.arrayContaining([
        'Neural Network MLP (Classification)',
        'Neural Network MLP (Regression)',
      ])
    );
  });
});
