import { ANALYSIS_SEARCH_ALIASES, filterAnalysisItems, getAllAnalysisItems } from './utils';

const names = (query: string) =>
  filterAnalysisItems(getAllAnalysisItems(), query).map(item => item.name);

describe('Search analyses finds every catalogue entry', () => {
  const items = getAllAnalysisItems();

  it('finds each analysis by its own name', () => {
    expect(items.length).toBeGreaterThan(20);
    const missing = items
      .filter(item => !names(item.name).includes(item.name))
      .map(item => item.name);
    expect(missing).toEqual([]);
  });

  it('finds each analysis by every alias stored for its type', () => {
    const missing: string[] = [];
    for (const item of items) {
      if (!item.analysisKey) continue;
      for (const alias of ANALYSIS_SEARCH_ALIASES[item.analysisKey] ?? []) {
        if (!names(alias).includes(item.name)) missing.push(`${alias} -> ${item.name}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('finds each analysis by its registry id, spaced id and hyphenated id', () => {
    const missing: string[] = [];
    for (const item of items) {
      if (!item.analysisKey) continue;
      const queries = [
        item.analysisKey,
        item.analysisKey.replace(/_/g, ' '),
        item.analysisKey.replace(/_/g, '-'),
      ];
      for (const query of queries) {
        if (!names(query).includes(item.name)) missing.push(`${query} -> ${item.name}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it.each(['standout', 'perceptual map', 'moonplot', 't-sne'])('finds a result for %s', query => {
    expect(names(query).length).toBeGreaterThan(0);
  });
});
