import { filterAnalysisItems, getAllAnalysisItems, rankAnalysisItems } from './utils';
import { getDialogInitialBody, isDialogMenuItem } from './menu-registry';

const names = (q: string) =>
  rankAnalysisItems(filterAnalysisItems(getAllAnalysisItems(), q), q).map(i => i.name);

/** TEN-166 C6/C7/C9/C10: QA finds these by typing their names in ⌘K Search analyses. */
describe('TEN-166 C6 C7 C9 C10 ⌘K menu entries', () => {
  it.each([
    ['shapley', 'Shapley Drivers'],
    ['pls', 'PLS Drivers'],
    ['ridge', 'Ridge Drivers'],
    ['jaccard', 'Jaccard Drivers'],
    ['hb', 'Hierarchical Bayes Drivers'],
    ['hierarchical bayes', 'Hierarchical Bayes Drivers'],
  ])('"%s" finds %s', (query, expected) => {
    expect(names(query)).toContain(expected);
  });

  it.each(['survival', 'kaplan', 'kaplan meier', 'survival analysis', 'survival curve', 'km'])(
    '"%s" finds Kaplan–Meier',
    query => {
      expect(names(query)).toContain('Kaplan–Meier');
    }
  );

  it('driver method entries open the Driver Analysis dialog with method preset', () => {
    for (const [label, method] of [
      ['Shapley Drivers', 'shapley'],
      ['PLS Drivers', 'pls'],
      ['Ridge Drivers', 'ridge'],
      ['Random Forest Drivers', 'random_forest'],
      ['Jaccard Drivers', 'jaccard'],
      ['Hierarchical Bayes Drivers', 'hb'],
    ] as const) {
      expect(isDialogMenuItem(label)).toBe(true);
      expect(getDialogInitialBody(label)).toEqual({ method });
    }
  });

  it('lists every C6 ML palette entry besides driver methods', () => {
    const all = getAllAnalysisItems().map(i => i.name);
    expect(all).toEqual(
      expect.arrayContaining([
        'Random Forest Classification',
        'Random Forest Regression',
        'Gradient Boosting (Classification)',
        'Support Vector Machines (Classification)',
        'Neural Network MLP (Classification)',
        'Shapley Drivers',
        'Kaplan–Meier',
      ])
    );
  });
});
