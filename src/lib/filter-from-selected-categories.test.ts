import {
  answersFromSelectedCategories,
  clearSelectedCategories,
  getSelectedCategories,
  rememberSelectedCategory,
} from './filter-from-selected-categories';

describe('filter from selected categories (TEN-161 C8)', () => {
  beforeEach(() => clearSelectedCategories());

  it('collects labels from one stub across three selections', () => {
    expect(
      answersFromSelectedCategories([
        { column: 'sat', label: 'Satisfied' },
        { column: 'sat', label: 'Very satisfied' },
        { column: 'sat', label: 'Satisfied' },
      ])
    ).toEqual({ column: 'sat', answers: ['Satisfied', 'Very satisfied'] });
  });

  it('rejects mixed stubs or empty labels', () => {
    expect(
      answersFromSelectedCategories([
        { column: 'sat', label: 'Satisfied' },
        { column: 'age', label: '18-34' },
      ])
    ).toBeNull();
    expect(answersFromSelectedCategories([{ column: 'sat', label: '' }])).toBeNull();
    expect(answersFromSelectedCategories([])).toBeNull();
  });

  it('keeps labels as typed for three question shapes', () => {
    for (const column of ['q1', 'brand_hear', 'visit']) {
      expect(
        answersFromSelectedCategories([
          { column, label: 'Yes' },
          { column, label: 'No' },
        ])
      ).toEqual({ column, answers: ['Yes', 'No'] });
    }
  });

  it('accumulates same-stub clicks and resets on a new stub', () => {
    rememberSelectedCategory({ column: 'sat', label: 'Satisfied' });
    rememberSelectedCategory({ column: 'sat', label: 'Very satisfied' });
    expect(getSelectedCategories().map(c => c.label)).toEqual(['Satisfied', 'Very satisfied']);
    rememberSelectedCategory({ column: 'age', label: '18-34' });
    expect(getSelectedCategories()).toEqual([{ column: 'age', label: '18-34' }]);
  });
});
