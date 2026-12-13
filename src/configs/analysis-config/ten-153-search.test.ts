import { filterAnalysisItems, getAllAnalysisItems } from './utils';

describe('TEN-153 palette search', () => {
  const items = getAllAnalysisItems();

  it.each(['summary tables', 'summary', 'Summary tables'])('finds Summary tables for %s', query => {
    const hits = filterAnalysisItems(items, query);
    expect(hits.some(item => item.name === 'Summary tables')).toBe(true);
  });

  it.each(['interesting', 'interesting tables', 'Identify interesting'])(
    'finds Interesting tables for %s',
    query => {
      const hits = filterAnalysisItems(items, query);
      expect(hits.some(item => item.name === 'Interesting tables')).toBe(true);
    }
  );
});
