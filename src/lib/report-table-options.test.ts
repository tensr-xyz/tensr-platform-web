import {
  savedTableListPlaceholder,
  savedTableOptions,
  tableListPath,
} from '@/lib/report-table-options';

describe('savedTableOptions', () => {
  it('lists each table once, from the first version that holds it', () => {
    const options = savedTableOptions([
      { spec_id: 'a', label: 'Own copy', table_number: 1 },
      { spec_id: 'b', label: 'Only earlier', table_number: 2 },
      { spec_id: 'a', label: 'Earlier copy', table_number: 1 },
    ]);
    expect(options).toEqual([
      { value: 'a', label: 'T1 · Own copy' },
      { value: 'b', label: 'T2 · Only earlier' },
    ]);
  });

  it.each([
    [[{ spec_id: 'x', label: 'Hidden', hidden: true }], 0],
    [
      [
        { spec_id: 'x', label: 'Parked', parked: true },
        { spec_id: 'y', label: 'Kept' },
      ],
      1,
    ],
    [[null, undefined, {}, { spec_id: '  ' }], 0],
    [[], 0],
  ])('leaves out hidden, parked and empty rows (%#)', (specs, count) => {
    expect(savedTableOptions(specs as never)).toHaveLength(count);
  });

  it.each([
    [{ id: 'k', name: 'Fallback name', number: 12 }, 'T12 · Fallback name'],
    [{ spec_id: 'k' }, 'Untitled table'],
    [{ spec_id: 'k', label: 'No number', table_number: 0 }, 'No number'],
  ])('labels with the number and name, never the id (%#)', (spec, label) => {
    expect(savedTableOptions([spec])[0]?.label).toBe(label);
  });

  it('handles a missing list', () => {
    expect(savedTableOptions(undefined)).toEqual([]);
    expect(savedTableOptions(null)).toEqual([]);
  });
});

describe('tableListPath', () => {
  it.each([
    ['ds1', false, '/datasets/ds1/tables'],
    ['ds1', true, '/datasets/ds1/tables?across_versions=true'],
    ['abc-123', undefined, '/datasets/abc-123/tables'],
  ])('%s across=%s', (id, across, path) => {
    expect(tableListPath(id, across as boolean | undefined)).toBe(path);
  });

  it('names the project files so the list does not scan the account (TEN-287 C4)', () => {
    expect(tableListPath('child', true, ['child', 'sibling'])).toBe(
      '/datasets/child/tables?across_versions=true&dataset_ids=child%2Csibling'
    );
  });
});

describe('saved table list copy (TEN-287 C4)', () => {
  it('never says there are no tables while the list is loading or failed', () => {
    expect(savedTableListPlaceholder({ pending: true, failed: false, count: 0 })).toBe(
      'Loading saved tables'
    );
    expect(savedTableListPlaceholder({ pending: false, failed: true, count: 0 })).toBe(
      'Could not load saved tables'
    );
    expect(savedTableListPlaceholder({ pending: false, failed: false, count: 0 })).toBe(
      'No saved tables yet'
    );
    expect(savedTableListPlaceholder({ pending: false, failed: false, count: 21 })).toBe(
      'Choose a saved table'
    );
  });
});
