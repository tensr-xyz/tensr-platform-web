import { resultViewFromToolResults } from '@/components/flow/result-tables';

const BRANDS = [
  ['Financial Times', 18.5, 559],
  ['The New York Times', 53.6, 1619],
  ['The Wall Street Journal', 50.3, 1519],
  ['Bloomberg (Digital, Markets, Businessweek)', 34.7, 1048],
  ['The Economist', 25.3, 765],
] as const;

function book(title: string, brands: typeof BRANDS) {
  return {
    title,
    banner_columns: [
      {
        id: 'total',
        label: 'Total',
        bases: { column: { unweighted_n: 1197, weighted_n: 3020038 } },
      },
    ],
    rows: brands.map(([label, percent, thousands]) => ({
      label,
      kind: 'value',
      cells: [
        {
          banner_id: 'total',
          percent,
          projected_thousands: thousands,
          index: 100,
          unweighted_n: 200,
        },
      ],
    })),
    spec: { statistics: ['column_proportion', 'projected_thousands', 'index'] },
    weight: { column: 'weight_pop', is_projection: true, unweighted_n: 1197 },
    unweighted_n: 1197,
  };
}

function reportTwin(title: string, brands: typeof BRANDS) {
  return {
    title,
    columns: ['Stub', 'Total'],
    rows: [
      ...brands.map(([label, percent], index) => [
        `${label} (${String.fromCharCode(65 + index)})`,
        `${percent}% idx 100`,
      ]),
      ['Weighted base (000s)', '3,020'],
      ['Unweighted base', '1,197'],
      ['Effective base (Kish)', '1,038'],
      ['DEFF', '1.15'],
    ],
  };
}

function reopenPayload(title: string, reportTitle: string, brands: typeof BRANDS) {
  return [
    {
      procedure: 'banner_table',
      summary: {
        title,
        line: `${brands[1][0]} leads at ${brands[1][1]}%.`,
      },
      result: book(title, brands),
      report: { tables: [reportTwin(reportTitle, brands)] },
    },
  ];
}

describe('reach table after reopen', () => {
  it.each([
    ['Past 30 days reach', 'PAST 30 DAYS Reach', BRANDS],
    [
      'Weekday paper reach',
      'WEEKDAY PAPER REACH',
      [
        ['Harbour Press', 41.2, 880],
        ['Canal Daily', 36.4, 740],
        ['Quay Ledger', 28.1, 510],
      ] as unknown as typeof BRANDS,
    ],
  ])('shows %s once and keeps the count columns', (title, reportTitle, brands) => {
    const view = resultViewFromToolResults(reopenPayload(title, reportTitle, brands));
    const shown = view.tables.filter(table =>
      table.rows.some(row => (row[0] || '').toLowerCase().includes(brands[0][0].toLowerCase()))
    );
    expect(shown).toHaveLength(1);
    expect(shown[0]?.columns.length).toBeGreaterThan(2);
    expect(
      shown[0]?.rows.some(row => row.includes(String(brands[1][2].toLocaleString('en-GB'))))
    ).toBe(true);
    expect(shown[0]?.rows.some(row => (row[0] || '') === 'DEFF')).toBe(false);
  });
});
