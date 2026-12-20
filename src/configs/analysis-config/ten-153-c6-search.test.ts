import { PRODUCTION_MENU_ITEMS } from './production-menu';
import { isDialogMenuItem } from './menu-registry';
import { filterAnalysisItems, getAllAnalysisItems } from './utils';

describe('TEN-153 C6 table of differences and table of means', () => {
  const items = getAllAnalysisItems();

  it.each(['table of differences', 'differences', 'wave vs wave'])(
    'finds Table of differences for %s',
    query => {
      const hits = filterAnalysisItems(items, query);
      expect(hits.some(item => item.name === 'Table of differences')).toBe(true);
    }
  );

  it.each(['table of means', 'means'])('finds Table of means for %s', query => {
    const hits = filterAnalysisItems(items, query);
    expect(hits.some(item => item.name === 'Table of means')).toBe(true);
  });

  it('puts both tables on Analyze → Tables as dialogs', () => {
    const tables = PRODUCTION_MENU_ITEMS.analyze.sections['Tables'];
    expect(tables).toEqual(expect.arrayContaining(['Table of differences', 'Table of means']));
    expect(isDialogMenuItem('Table of differences')).toBe(true);
    expect(isDialogMenuItem('Table of means')).toBe(true);
  });
});
