/**
 * @jest-environment node
 */
import {
  bannerBookRailLabel,
  tableLabelForBannerBook,
  uniqueBannerBookName,
} from '@/lib/tables-banner-books';

describe('tables-banner-books (TEN-273 C7)', () => {
  it.each([
    {
      name: 'uses the table title when present',
      args: { title: 'Reach × Country of residence', stubLabel: 'FT', bannerLabels: ['UK'] },
      expected: 'Reach × Country of residence',
    },
    {
      name: 'builds stub × banners when there is no title',
      args: {
        title: '',
        stubLabel: 'Financial Times (Brand)',
        bannerLabels: ['Country of residence'],
      },
      expected: 'Financial Times (Brand) × Country of residence',
    },
    {
      name: 'falls back to Banner book',
      args: { title: '  ', stubLabel: '', bannerLabels: [] },
      expected: 'Banner book',
    },
  ])('$name', ({ args, expected }) => {
    expect(tableLabelForBannerBook(args)).toBe(expected);
  });

  it.each([
    ['Brand reach', [], 'Brand reach'],
    ['Brand reach', ['Brand reach'], 'Brand reach (2)'],
    ['Brand reach', ['Brand reach', 'Brand reach (2)'], 'Brand reach (3)'],
    ['', ['Banner book'], 'Banner book (2)'],
  ])('uniqueBannerBookName(%j, %j) → %j', (preferred, existing, expected) => {
    expect(uniqueBannerBookName(preferred, existing)).toBe(expected);
  });

  it.each([
    ['W4 client book', 1, 'W4 client book · 1 table'],
    ['Reach × Country', 3, 'Reach × Country · 3 tables'],
    ['', 0, 'Banner book · 0 tables'],
    ['Named', null, 'Named'],
  ])('bannerBookRailLabel(%j, %j) → %j', (name, n, expected) => {
    expect(bannerBookRailLabel(name, n)).toBe(expected);
  });
});
