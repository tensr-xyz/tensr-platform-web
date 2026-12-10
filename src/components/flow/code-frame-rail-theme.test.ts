import { cellHasTheme, rowsFromFileCounts } from './code-frame-rail';

describe('rowsFromFileCounts', () => {
  it('keeps stored code ids so Merge and See all hit the cells', () => {
    const { codes } = rowsFromFileCounts(
      { coffee_positive: 19, coffee_negative: 6, price: 12 },
      {
        coffee_positive: 'Coffee: positive',
        coffee_negative: 'Coffee: negative',
        price: 'High prices: negative',
      }
    );
    expect(codes.map(row => row.id)).toEqual(['coffee_positive', 'price', 'coffee_negative']);
    expect(codes[0]?.label).toBe('Coffee: positive');
  });
});

describe('cellHasTheme', () => {
  it.each([
    {
      cell: 'coffee_negative',
      theme: { id: 'coffee_negative', label: 'Coffee: negative' },
      expect: true,
    },
    {
      cell: 'coffee_positive|price',
      theme: { id: 'price', label: 'High prices: negative' },
      expect: true,
    },
    {
      cell: 'Coffee: negative|other',
      theme: { id: 'coffee_negative', label: 'Coffee: negative' },
      expect: true,
    },
    {
      cell: 'coffee_positive',
      theme: { id: 'coffee_negative', label: 'Coffee: negative' },
      expect: false,
    },
  ])('matches pipe-joined cells by id or label: $cell', ({ cell, theme, expect: wanted }) => {
    expect(cellHasTheme(cell, theme)).toBe(wanted);
  });
});
