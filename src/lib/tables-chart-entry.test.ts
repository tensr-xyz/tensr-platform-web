import { pickNonIdChartAxes, tablesChartUsesBanner } from './tables-chart-entry';

describe('tablesChartUsesBanner', () => {
  it.each([
    {
      name: 'stub selected with no book yet',
      opts: { stub: 'satisfaction', book: null },
      want: true,
    },
    {
      name: 'banner book with answer rows',
      opts: {
        stub: '',
        book: {
          rows: [
            {
              id: 'r1',
              label: 'Satisfied',
              kind: 'code',
              cells: [{ banner_id: 'north', percent: 40, unweighted_n: 32 }],
            },
          ],
          columns: [{ id: 'north', label: 'North' }],
        },
      },
      want: true,
    },
    {
      name: 'frequency table with Total only',
      opts: {
        stub: 'theme',
        book: {
          rows: [
            {
              id: 't1',
              label: 'Price',
              kind: 'code',
              cells: [{ banner_id: 'total', percent: 22, unweighted_n: 44 }],
            },
          ],
          columns: [{ id: 'total', label: 'Total' }],
        },
      },
      want: true,
    },
    {
      name: 'saved table opening with book cleared',
      opts: { stub: '', book: null, openSpecId: 'spec-t6' },
      want: true,
    },
    {
      name: 'saved means table id while rows still loading',
      opts: { stub: '  ', book: { rows: [] }, openSpecId: 'spec-spend' },
      want: true,
    },
    {
      name: 'nested banner book id with empty stub during switch',
      opts: { stub: null, book: null, openSpecId: 'table:region-gender-age' },
      want: true,
    },
    {
      name: 'stub removed while the chart series stay frozen',
      opts: { stub: '', book: null, openSpecId: '', chartFrozen: true },
      want: true,
    },
  ])('keeps Chart on the banner path for $name', ({ opts, want }) => {
    expect(tablesChartUsesBanner(opts)).toBe(want);
  });

  it('only allows the scatter fallback when there is no table context', () => {
    expect(tablesChartUsesBanner({ stub: '', book: null })).toBe(false);
    expect(tablesChartUsesBanner({ stub: '  ', book: { rows: [] } })).toBe(false);
    expect(tablesChartUsesBanner({ stub: '', book: null, openSpecId: '' })).toBe(false);
    expect(tablesChartUsesBanner({ stub: '', book: null, openSpecId: '  ' })).toBe(false);
  });
});

describe('pickNonIdChartAxes', () => {
  it.each([
    {
      name: 'resp_id first',
      columns: [
        { name: 'resp_id', label: 'Respondent ID', column_kind: 'id' },
        { name: 'region', label: 'Region' },
        { name: 'score', label: 'Score' },
      ],
      x: 'region',
      y: 'score',
    },
    {
      name: 'id then brand',
      columns: [
        { name: 'id', label: 'ID', column_kind: 'id' },
        { name: 'brand', label: 'Brand' },
        { name: 'visits', label: 'Visits' },
      ],
      x: 'brand',
      y: 'visits',
    },
    {
      name: 'serial_no only with a measure',
      columns: [
        { name: 'serial_no', label: 'Serial', column_kind: 'id' },
        { name: 'nps', label: 'NPS' },
      ],
      x: 'nps',
      y: 'nps',
    },
  ])('skips ID columns for $name', ({ columns, x, y }) => {
    expect(pickNonIdChartAxes(columns)).toEqual({ x, y });
  });
});
