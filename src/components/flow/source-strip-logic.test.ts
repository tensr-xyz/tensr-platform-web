import type { ColumnValues, FlowFilter } from './filters-panel-logic';
import {
  activeSources,
  clearSourceFilter,
  findSourceColumn,
  sourceCaption,
  sourceChips,
  sourceSumText,
  toggleSourceFilter,
} from './source-strip-logic';

function info(counts: Record<string, number>, labels?: Record<string, string>): ColumnValues {
  const values = Object.keys(counts);
  return {
    column: 'source_wave',
    values,
    counts,
    missing: 0,
    n: values.reduce((sum, value) => sum + counts[value], 0),
    value_labels: labels,
  };
}

describe('findSourceColumn', () => {
  it.each([
    [[{ name: 'id' }, { name: 'source_wave' }], 'source_wave'],
    [[{ name: 'age' }, { name: 'source_wave_2' }], 'source_wave_2'],
    [[{ name: 'q1' }, { name: 'file_tag', label: 'Source file' }], 'file_tag'],
    [[{ name: 'q1', label: 'Source of income' }], null],
    [[], null],
  ])('finds the column a merge adds (%#)', (columns, expected) => {
    expect(findSourceColumn(columns)).toBe(expected);
  });
});

describe('sourceChips', () => {
  it('lists every source with its rows, in file order', () => {
    const chips = sourceChips(info({ a: 300, b: 200, c: 100 }), [], 'source_wave');
    expect(chips?.map(chip => [chip.label, chip.count, chip.active])).toEqual([
      ['a', 300, false],
      ['b', 200, false],
      ['c', 100, false],
    ]);
  });

  it('uses value labels, never the raw code', () => {
    const chips = sourceChips(
      info({ '1': 40, '2': 60 }, { '1': 'Wave one', '2': 'Wave two' }),
      [],
      'w'
    );
    expect(chips?.map(chip => chip.label)).toEqual(['Wave one', 'Wave two']);
  });

  it('is null for a single source, an empty file or no lookup yet', () => {
    expect(sourceChips(info({ only: 10 }), [], 'w')).toBeNull();
    expect(sourceChips(info({ a: 0, b: 5 }), [], 'w')).toBeNull();
    expect(sourceChips(null, [], 'w')).toBeNull();
  });

  it('marks the sources the filters keep', () => {
    const filters: FlowFilter[] = [{ column: 'w', op: 'is_any_of', values: ['b'] }];
    const chips = sourceChips(info({ a: 1, b: 2 }), filters, 'w');
    expect(chips?.map(chip => chip.active)).toEqual([false, true]);
  });
});

describe('toggleSourceFilter', () => {
  const other: FlowFilter = { column: 'region', op: 'is_none_of', values: ['North'] };

  it('adds a source and keeps other filters', () => {
    expect(toggleSourceFilter([other], 'w', 'a')).toEqual([
      other,
      { column: 'w', op: 'is_any_of', values: ['a'] },
    ]);
  });

  it('adds a second source to the same condition', () => {
    const one = toggleSourceFilter([], 'w', 'a');
    expect(toggleSourceFilter(one, 'w', 'b')).toEqual([
      { column: 'w', op: 'is_any_of', values: ['a', 'b'] },
    ]);
  });

  it('removes the condition when the last source is unticked', () => {
    const one = toggleSourceFilter([other], 'w', 'a');
    expect(toggleSourceFilter(one, 'w', 'a')).toEqual([other]);
  });

  it('replaces an "is none of" condition on the source column', () => {
    const notA: FlowFilter = { column: 'w', op: 'is_none_of', values: ['a'] };
    expect(toggleSourceFilter([notA], 'w', 'b')).toEqual([
      { column: 'w', op: 'is_any_of', values: ['b'] },
    ]);
  });

  it('All sources clears only the source condition', () => {
    const picked = toggleSourceFilter([other], 'w', 'a');
    expect(clearSourceFilter(picked, 'w')).toEqual([other]);
    expect(activeSources(picked, 'w')).toEqual(['a']);
  });
});

describe('captions', () => {
  it('shows the sources adding up to the file', () => {
    const chips = sourceChips(info({ a: 3000, b: 2400 }), [], 'w')!;
    expect(sourceSumText(chips)).toBe('3,000 + 2,400 = 5,400');
    expect(sourceCaption(chips)).toBe('3,000 + 2,400 = 5,400');
  });

  it('says how many rows the picked sources keep', () => {
    const filters: FlowFilter[] = [{ column: 'w', op: 'is_any_of', values: ['a', 'c'] }];
    const chips = sourceChips(info({ a: 10, b: 20, c: 5 }), filters, 'w')!;
    expect(sourceCaption(chips)).toBe('15 of 35 rows');
  });
});
