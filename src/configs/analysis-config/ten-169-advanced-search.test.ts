import { filterAnalysisItems, getAllAnalysisItems } from './utils';

describe('TEN-169 Text analysis · Advanced search', () => {
  const items = getAllAnalysisItems();

  it.each([
    ['co-occurrence', 'Map'],
    ['word map', 'Map'],
    ['text analysis', 'Map'],
    ['predictive tree', 'Predictive Tree'],
    ['term document', 'Term Document Matrix'],
    ['tidied', 'Tidied Text'],
    ['setup text', 'Setup Text Analysis'],
    ['text pca', 'Text PCA'],
  ])('finds %s → %s', (query, name) => {
    const hits = filterAnalysisItems(items, query);
    expect(hits.some(item => item.name === name)).toBe(true);
  });

  it.each([
    ['topic', 'Topic view'],
    ['entity', 'Entity extraction'],
    ['keyword', 'Keywords'],
    ['list of items', 'List of items'],
    ['across waves', 'Across waves'],
    ['first theme', 'First theme'],
  ])('finds %s → %s', (query, name) => {
    const hits = filterAnalysisItems(items, query);
    expect(hits.some(item => item.name === name)).toBe(true);
  });

  it('groups Advanced tools under Text analysis · Advanced', () => {
    const advanced = items.filter(item => item.section === 'Text analysis · Advanced');
    expect(advanced.map(item => item.name).sort()).toEqual(
      [
        'Map',
        'Predictive Tree',
        'Setup Text Analysis',
        'Term Document Matrix',
        'Text PCA',
        'Tidied Text',
      ].sort()
    );
  });
});
