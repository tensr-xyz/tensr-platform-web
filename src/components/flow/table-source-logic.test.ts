import type { TableBannerRef } from './table-banner-refs';
import {
  defaultBannersForStacked,
  isSideBySide,
  mergedChipLabel,
  tableFilterSources,
  tableSourceCaption,
  tableSourceOptions,
  toggleSideBySide,
  toggleTableSource,
  withTableSources,
  type TableFilterState,
} from './table-source-logic';

const info = (counts: Record<string, number>, labels?: Record<string, string>) => ({
  values: Object.keys(counts),
  counts,
  value_labels: labels,
});

const other = { column: 'region', op: 'not_in', value: ['North'] };

describe('table source filter', () => {
  it.each([
    [null, 'a', ['a']],
    [{ filters: [other] }, 'b', ['b']],
    [{ filters: [{ column: 'w', op: 'in', value: ['a'] }] }, 'b', ['a', 'b']],
    [{ filters: [{ column: 'w', op: 'in', value: 'a' }] }, 'c', ['a', 'c']],
  ] as [TableFilterState, string, string[]][])('adds a source (%#)', (start, value, expected) => {
    const next = toggleTableSource(start, 'w', value);
    expect(tableFilterSources(next, 'w')).toEqual(expected);
  });

  it('side by side drops the wave filter so every source is in the table', () => {
    const wave = withTableSources(null, 'source_wave', ['wave 1']);
    expect(tableFilterSources(wave, 'source_wave')).toEqual(['wave 1']);
    const banners = toggleSideBySide([], 'source_wave', 'sat');
    expect(isSideBySide(banners, 'source_wave')).toBe(true);
    expect(tableFilterSources(withTableSources(wave, 'source_wave', []), 'source_wave')).toEqual(
      []
    );
  });

  it('keeps other conditions and drops the filter once nothing is left', () => {
    const one = toggleTableSource({ filters: [other] }, 'w', 'a');
    expect(one?.filters).toContainEqual(other);
    expect(toggleTableSource(one, 'w', 'a')).toEqual({ filters: [other] });
    expect(toggleTableSource(toggleTableSource(null, 'w', 'a'), 'w', 'a')).toBeNull();
  });

  it('All merged clears only the source condition', () => {
    const start = withTableSources({ filters: [other] }, 'w', ['a', 'b']);
    expect(withTableSources(start, 'w', [])).toEqual({ filters: [other] });
  });
});

describe('side by side', () => {
  const region: TableBannerRef = { kind: 'column', column: 'region' };

  it('adds the source column as a banner and takes it away again', () => {
    const on = toggleSideBySide([region], 'w', 'q1');
    expect(on).toEqual([{ kind: 'column', column: 'w' }, region]);
    expect(isSideBySide(on, 'w')).toBe(true);
    expect(toggleSideBySide(on, 'w', 'q1')).toEqual([region]);
  });

  it('never banners the stub by itself, and keeps audience banners', () => {
    expect(toggleSideBySide([], 'w', 'w')).toEqual([]);
    const audience: TableBannerRef = { kind: 'audience', name: 'a', label: 'A' };
    expect(toggleSideBySide([audience], 'w', 'q1')).toHaveLength(2);
  });

  it.each([
    [[], 'source_wave', 'q1', 2, [{ kind: 'column', column: 'source_wave' }]],
    [[], 'source_wave', 'q1', 3, [{ kind: 'column', column: 'source_wave' }]],
    [
      [{ kind: 'column', column: 'region' }],
      'source_wave',
      'q1',
      2,
      [{ kind: 'column', column: 'region' }],
    ],
    [[], 'source_wave', 'source_wave', 2, []],
    [[], 'source_wave', 'q1', 1, []],
    [[], null, 'q1', 2, []],
  ] as [TableBannerRef[], string | null, string, number, TableBannerRef[]][])(
    'offers by-source by default on a new stacked table (%#)',
    (banners, column, stub, count, expected) => {
      expect(defaultBannersForStacked(banners, column, stub, count)).toEqual(expected);
    }
  );
});

describe('options and caption', () => {
  it.each([
    [{ a: 300, b: 300, c: 300 }, 'All 3 merged', 'All 3 sources in one table (900 rows)'],
    [{ x: 10, y: 5 }, 'All 2 merged', 'All 2 sources in one table (15 rows)'],
    [{ a: 1, b: 2, c: 3, d: 4, e: 5 }, 'All 5 merged', 'All 5 sources in one table (15 rows)'],
  ])('names the merged file and its rows (%#)', (counts, chip, caption) => {
    const options = tableSourceOptions(info(counts), null, 'w')!;
    expect(mergedChipLabel(options)).toBe(chip);
    expect(tableSourceCaption(options, false)).toBe(caption);
  });

  it('says which sources were used, with value labels', () => {
    const filter = { filters: [{ column: 'w', op: 'in', value: ['1', '2'] }] };
    const options = tableSourceOptions(
      info(
        { '1': 300, '2': 200, '3': 100 },
        { '1': 'Wave one', '2': 'Wave two', '3': 'Wave three' }
      ),
      filter,
      'w'
    )!;
    expect(options.map(option => option.label)).toEqual(['Wave one', 'Wave two', 'Wave three']);
    expect(tableSourceCaption(options, false)).toBe('Rows from Wave one and Wave two (500 of 600)');
    expect(tableSourceCaption(options, true)).toBe(
      'Rows from Wave one and Wave two (500 of 600), side by side'
    );
    const single = tableSourceOptions(
      info({ a: 4, b: 6 }),
      { filters: [{ column: 'w', op: 'in', value: ['b'] }] },
      'w'
    )!;
    expect(tableSourceCaption(single, false)).toBe('Rows from b (6 of 10)');
  });

  it('is null for one source, empty sources or no lookup', () => {
    expect(tableSourceOptions(info({ only: 5 }), null, 'w')).toBeNull();
    expect(tableSourceOptions(info({ a: 0, b: 3 }), null, 'w')).toBeNull();
    expect(tableSourceOptions(null, null, 'w')).toBeNull();
  });
});
