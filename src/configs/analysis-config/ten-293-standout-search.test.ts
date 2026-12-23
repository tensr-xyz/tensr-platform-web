import { filterAnalysisItems, getAllAnalysisItems } from './utils';
import { isDialogMenuItem } from './menu-registry';
import { PRODUCTION_MENU_ITEMS } from './production-menu';

describe('TEN-293 standout catalogue search', () => {
  const items = getAllAnalysisItems();

  it.each(['standout', 'standout stats', 'Standout'])('finds Standout stats for %s', query => {
    const hits = filterAnalysisItems(items, query);
    expect(hits.some(item => item.name === 'Standout stats')).toBe(true);
  });

  it('opens Standout stats as a dialog on Survey techniques', () => {
    expect(PRODUCTION_MENU_ITEMS.analyze.sections['Survey techniques']).toContain('Standout stats');
    expect(isDialogMenuItem('Standout stats')).toBe(true);
  });
});
