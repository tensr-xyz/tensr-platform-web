import {
  bookHasMeanRows,
  meanSeriesLabel,
  meansAxisTitle,
  meansShareKindsBlockedReason,
  seriesIsMeansMetric,
} from './chart-banner-means';
import { chartFromBannerSeries, chartSeriesFromBook, type BannerChartSeries } from './flow-survey';
import {
  densityFromBannerSeries,
  densityKindsBlockedReason,
  mapKindsBlockedReason,
  pieKindsBlockedReason,
  shareKindsBlockedReason,
} from './chart-banner-special';
import { mapFromBannerSeries } from './chart-banner-map';

function meansBook(opts: {
  label: string;
  means: { id: string; name: string; mean: number; sd?: number; n: number }[];
  second?: { label: string; means: { id: string; mean: number; n: number }[] };
}) {
  const columns = opts.means.map(item => ({ id: item.id, label: item.name }));
  const meanCells = opts.means.map(item => ({
    banner_id: item.id,
    mean: item.mean,
    sd: item.sd ?? item.mean * 0.4,
    unweighted_n: item.n,
    column_unweighted_n: item.n,
  }));
  const sdCells = opts.means.map(item => ({
    banner_id: item.id,
    mean: item.mean,
    sd: item.sd ?? item.mean * 0.4,
    unweighted_n: item.n,
    column_unweighted_n: item.n,
  }));
  const rows: Record<string, unknown>[] = [
    {
      id: 'spend:mean',
      label: opts.label.includes(',') ? opts.label : 'Mean',
      kind: 'mean',
      column: 'spend',
      cells: meanCells,
    },
    {
      id: 'spend:sd',
      label: opts.label.includes(',')
        ? opts.label.replace(/,?\s*mean$/i, ', standard deviation')
        : 'Standard deviation',
      kind: 'sd',
      column: 'spend',
      cells: sdCells,
    },
  ];
  if (opts.second) {
    rows.push(
      {
        id: 'log:mean',
        label: `${opts.second.label}, mean`,
        kind: 'mean',
        column: 'log_spend',
        cells: opts.second.means.map(item => ({
          banner_id: item.id,
          mean: item.mean,
          unweighted_n: item.n,
          column_unweighted_n: item.n,
        })),
      },
      {
        id: 'log:sd',
        label: `${opts.second.label}, standard deviation`,
        kind: 'sd',
        column: 'log_spend',
        cells: opts.second.means.map(item => ({
          banner_id: item.id,
          mean: item.mean,
          sd: 1,
          unweighted_n: item.n,
          column_unweighted_n: item.n,
        })),
      }
    );
  }
  return { banner_columns: columns, rows };
}

const CASES = [
  {
    name: 'spend by region',
    label: 'Mean',
    means: [
      { id: 'north', name: 'North', mean: 33.7, sd: 12, n: 154 },
      { id: 'midlands', name: 'Midlands', mean: 31.6, sd: 11, n: 131 },
      { id: 'london', name: 'London', mean: 40.2, sd: 14, n: 249 },
    ],
  },
  {
    name: 'score by age',
    label: 'Satisfaction score, mean',
    means: [
      { id: 'young', name: '18-34', mean: 3.2, sd: 0.9, n: 80 },
      { id: 'mid', name: '35-54', mean: 3.8, sd: 1.1, n: 120 },
      { id: 'older', name: '55+', mean: 4.1, sd: 0.8, n: 90 },
    ],
  },
  {
    name: 'weighted currency',
    label: 'Mean',
    means: [
      { id: 'a', name: 'Group A', mean: 12.5, sd: 3, n: 40 },
      { id: 'b', name: 'Group B', mean: 18.0, sd: 4, n: 55 },
      { id: 'c', name: 'Group C', mean: 9.1, sd: 2.5, n: 33 },
    ],
  },
] as const;

describe('TEN-146 C15 means charts plot means never bases', () => {
  it.each(CASES)('charts mean values for $name (not column bases)', ({ label, means }) => {
    const book = meansBook({ label, means: [...means] });
    const series = chartSeriesFromBook(book);
    expect(series).toHaveLength(1);
    expect(seriesIsMeansMetric(series)).toBe(true);
    expect(series[0]!.label.toLowerCase()).not.toMatch(/standard deviation/);
    expect(series[0]!.values.map(item => item.value)).toEqual(means.map(item => item.mean));
    expect(series[0]!.values.map(item => item.value)).not.toEqual(means.map(item => item.n));
    const chart = chartFromBannerSeries(series, 'bar', { title: 'Spend' });
    expect(chart).toMatchObject({
      kind: 'bar_grouped',
      y_label: expect.not.stringMatching(/percent/i),
      value_format: 'plain',
    });
    expect(chart && 'series' in chart ? chart.series[0]!.values : []).toEqual(
      means.map(item => item.mean)
    );
  });

  it('ignores a second SD-only path and never draws bases as percent', () => {
    const book = meansBook({
      label: 'Mean',
      means: [
        { id: 'north', name: 'North', mean: 10, n: 200 },
        { id: 'south', name: 'South', mean: 20, n: 300 },
      ],
    });
    // Drop mean cells' mean to prove we do not fall back to n.
    for (const row of book.rows as { kind?: string; cells?: { mean?: number | null }[] }[]) {
      if (row.kind === 'sd') continue;
      for (const cell of row.cells || []) cell.mean = null;
    }
    const series = chartSeriesFromBook(book);
    expect(series[0]!.values.every(item => item.value === 0)).toBe(true);
  });

  it('keeps two mean stubs as two mean series when the table asked for both', () => {
    const book = {
      ...meansBook({
        label: 'Spend, mean',
        means: [
          { id: 'a', name: 'A', mean: 5, n: 10 },
          { id: 'b', name: 'B', mean: 8, n: 12 },
        ],
        second: {
          label: 'Log spend',
          means: [
            { id: 'a', mean: 1.2, n: 10 },
            { id: 'b', mean: 1.8, n: 12 },
          ],
        },
      }),
      spec: { stubs: [{ column: 'spend' }, { column: 'log_spend' }] },
    };
    const series = chartSeriesFromBook(book);
    expect(series).toHaveLength(2);
    expect(series.every(row => row.valueKind === 'mean')).toBe(true);
    expect(series.map(row => row.label).join(' ')).not.toMatch(/standard deviation/i);
  });

  it.each([
    {
      name: 'no stub list — only the first mean column',
      spec: undefined as { stubs: { column: string }[] } | undefined,
    },
    {
      name: 'single stub — drops a sibling log mean',
      spec: { stubs: [{ column: 'spend' }] },
    },
    {
      name: 'empty stubs array — first mean column only',
      spec: { stubs: [] as { column: string }[] },
    },
  ])('charts only the open stub’s mean for $name', ({ spec }) => {
    const book = {
      ...meansBook({
        label: 'Spend, mean',
        means: [
          { id: 'a', name: 'A', mean: 36.5, n: 160 },
          { id: 'b', name: 'B', mean: 33.7, n: 154 },
        ],
        second: {
          label: 'Log of monthly spend',
          means: [
            { id: 'a', mean: 3.5, n: 160 },
            { id: 'b', mean: 3.4, n: 154 },
          ],
        },
      }),
      ...(spec ? { spec } : {}),
    };
    const series = chartSeriesFromBook(book);
    expect(series).toHaveLength(1);
    expect(series[0]!.values.map(item => item.value)).toEqual([36.5, 33.7]);
    expect(series.map(row => row.label).join(' ')).not.toMatch(/log/i);
  });
});

describe('TEN-146 C13 suitability for means tables', () => {
  it.each(CASES)(
    'blocks pie/funnel/word cloud and allows density for $name',
    ({ label, means }) => {
      const series = chartSeriesFromBook(meansBook({ label, means: [...means] }));
      expect(pieKindsBlockedReason(series)).toMatch(/means/i);
      expect(shareKindsBlockedReason(series)).toMatch(/means/i);
      expect(meansShareKindsBlockedReason(series)).toMatch(/means/i);
      expect(mapKindsBlockedReason(series)).toBeNull();
      expect(densityKindsBlockedReason(series)).toBeNull();
      const density = densityFromBannerSeries(series, { title: 'Dist' });
      expect(density?.kind).toBe('density');
      expect(density && 'series' in density ? density.series.length : 0).toBe(means.length);
      const xs =
        density && 'series' in density
          ? density.series.flatMap(curve => curve.points.map(point => point.x))
          : [];
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    }
  );

  it.each([
    {
      name: 'twenty spend amounts',
      series: Array.from({ length: 20 }, (_, i) => ({
        label: String((i + 1) * 3.7),
        valueKind: 'percent' as const,
        values: [
          { name: 'North', value: 2 + (i % 3) },
          { name: 'London', value: 3 + (i % 2) },
        ],
      })),
    },
    {
      name: 'currency ticks',
      series: Array.from({ length: 15 }, (_, i) => ({
        label: `£${(i + 1) * 4}`,
        valueKind: 'percent' as const,
        values: [
          { name: 'A', value: 1 },
          { name: 'B', value: 2 },
        ],
      })),
    },
    {
      name: 'decimal scores',
      series: Array.from({ length: 16 }, (_, i) => ({
        label: (1 + i * 0.5).toFixed(1),
        valueKind: 'percent' as const,
        values: [
          { name: 'Wave 1', value: 4 },
          { name: 'Wave 2', value: 5 },
        ],
      })),
    },
  ])('blocks funnel/word cloud/map for high-cardinality numeric $name', ({ series }) => {
    expect(shareKindsBlockedReason(series)).toMatch(/numeric/i);
    expect(mapKindsBlockedReason(series)).toMatch(/numeric|places/i);
    expect(pieKindsBlockedReason(series)).toMatch(/numeric/i);
    expect(densityKindsBlockedReason(series)).toBeNull();
  });

  it('still blocks density for categorical crosstabs', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'North',
        values: [
          { name: 'Male', value: 40 },
          { name: 'Female', value: 45 },
        ],
      },
      {
        label: 'South',
        values: [
          { name: 'Male', value: 30 },
          { name: 'Female', value: 35 },
        ],
      },
    ];
    expect(densityKindsBlockedReason(series)).toMatch(/categorical|numeric/i);
    expect(pieKindsBlockedReason(series)).toBeNull();
  });
});

describe('TEN-146 C11 map of means', () => {
  it.each(CASES)('maps mean values with a plain format for $name', ({ label, means }) => {
    const series = chartSeriesFromBook(meansBook({ label, means: [...means] }));
    const chart = mapFromBannerSeries(series, { title: 'Spend by place' });
    expect(chart?.kind).toBe('map');
    expect(chart && 'format' in chart ? chart.format : '').toBe('plain');
    expect(chart && 'regions' in chart ? chart.regions.map(r => r.value) : []).toEqual(
      means.map(item => item.mean)
    );
    expect(String(chart?.title || '')).not.toMatch(/standard deviation/i);
  });
});

describe('mean label helpers', () => {
  it('strips , mean suffixes', () => {
    expect(meanSeriesLabel('Monthly spend, mean')).toBe('Monthly spend');
    expect(meanSeriesLabel('Mean')).toBe('Mean');
    expect(meanSeriesLabel('')).toBe('Mean');
  });

  it('detects mean rows on a book', () => {
    expect(bookHasMeanRows({ rows: [{ kind: 'mean', label: 'Mean' }] })).toBe(true);
    expect(bookHasMeanRows({ rows: [{ kind: 'value', label: 'Yes' }] })).toBe(false);
    expect(meansAxisTitle([{ label: 'Spend', values: [], valueKind: 'mean' }])).toBe('Spend');
  });
});
