/** TEN-161 C8: clicking two answer cells keeps both for Filter. */

import { fireEvent, render, screen } from '@testing-library/react';
import { BannerGrid } from '@/components/flow/survey-screens';
import {
  clearSelectedCategories,
  getSelectedCategories,
  rememberSelectedCategory,
} from '@/lib/filter-from-selected-categories';

const book = {
  stubs: [{ column: 'sat', label: 'Satisfaction' }],
  banner_columns: [{ id: 'total', label: 'Total' }],
  rows: [
    {
      id: 'sat-4',
      kind: 'value',
      label: 'Satisfied',
      column: 'sat',
      cells: [{ banner_id: 'total', percent: 40, unweighted_n: 40 }],
    },
    {
      id: 'sat-5',
      kind: 'value',
      label: 'Very satisfied',
      column: 'sat',
      cells: [{ banner_id: 'total', percent: 30, unweighted_n: 30 }],
    },
  ],
};

describe('Tables cell selection (TEN-161 C8)', () => {
  beforeEach(() => clearSelectedCategories());

  it('keeps both answer cells when two cells are clicked', () => {
    render(
      <BannerGrid
        book={book}
        onSelectCell={cell =>
          rememberSelectedCategory({
            column: String(cell.textColumn || 'sat'),
            label: String(cell.label || ''),
          })
        }
      />
    );
    const cells = screen.getAllByRole('button');
    fireEvent.click(cells.find(node => (node.textContent || '').includes('40')) || cells[0]);
    fireEvent.click(cells.find(node => (node.textContent || '').includes('30')) || cells[1]);
    expect(getSelectedCategories().map(cell => cell.label)).toEqual([
      'Satisfied',
      'Very satisfied',
    ]);
  });
});
