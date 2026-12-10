import { filterAnalysisItems, getAllAnalysisItems } from './utils';

describe('TEN-169 Text analysis · Sentiment / Classifier search', () => {
  const items = getAllAnalysisItems();

  it.each([
    ['sentiment', 'Sentiment'],
    ['score answers', 'Sentiment'],
    ['text analysis', 'Sentiment'],
    ['positive neutral negative', 'Sentiment'],
    ['classifier', 'Classifier'],
    ['custom labels', 'Classifier'],
    ['emotion intent', 'Classifier'],
  ])('finds %s → %s', (query, name) => {
    const hits = filterAnalysisItems(items, query);
    expect(hits.some(item => item.name === name)).toBe(true);
  });

  it('groups Sentiment and Classifier under Text analysis', () => {
    const text = items.filter(item => item.section === 'Text analysis');
    expect(text.map(item => item.name).sort()).toEqual(['Classifier', 'Sentiment']);
  });
});
