import {
  bookHasExplodedContinuousValues,
  bookHasMeanRows,
  currencyUnitFromLabel,
  meanSeriesLabel,
  meansAxisTitle,
  meansSeriesFromExplodedContinuousBook,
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

/** Legacy book: one % row per distinct amount (no Mean/SD). */
function explodedContinuousBook(opts: {
  amounts: number[];
  columns: { id: string; name: string }[];
  /** Per-column percent shares aligned with amounts (sum ~100). */
  percents: number[][];
  /** Optional per-column respondent counts aligned with amounts. */
  ns?: number[][];
  kind?: string;
}) {
  const rows = opts.amounts.map((amount, index) => ({
    id: `v${index}`,
    label: String(amount),
    kind: opts.kind ?? 'value',
    column: 'metric',
    cells: opts.columns.map((column, colIndex) => ({
      banner_id: column.id,
      percent: opts.percents[colIndex]?.[index] ?? 0,
      unweighted_n:
        opts.ns?.[colIndex]?.[index] ?? Math.round((opts.percents[colIndex]?.[index] ?? 0) / 2),
      column_unweighted_n: 100,
    })),
  }));
  return {
    banner_columns: opts.columns.map(column => ({ id: column.id, label: column.name })),
    rows,
  };
}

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
  return {
    banner_columns: columns,
    rows,
    column_distributions: [
      {
        column: 'spend',
        banners: opts.means.map(item => {
          const low = Math.max(0, item.mean - 2);
          const values = [low, item.mean - 1, item.mean, item.mean + 1, item.mean + 3].map(value =>
            Math.max(0, value)
          );
          return {
            banner_id: item.id,
            label: item.name,
            n: item.n,
            bins: [
              { start: low, end: item.mean, count: 2 },
              { start: item.mean, end: item.mean + 3, count: 3 },
            ],
            box: {
              min: low,
              q1: Math.max(0, item.mean - 1),
              median: item.mean,
              q3: item.mean + 1,
              max: item.mean + 3,
              outliers: [],
            },
            density: [
              { x: low, y: 0.04 },
              { x: item.mean, y: 0.12 },
              { x: item.mean + 3, y: 0.03 },
            ],
            values,
          };
        }),
      },
    ],
  };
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
      if (/north|london|region/i.test(means.map(item => item.name).join(' '))) {
        expect(mapKindsBlockedReason(series)).toBeNull();
      } else {
        expect(mapKindsBlockedReason(series)).toMatch(/geography|places/i);
      }
      const bare = chartSeriesFromBook({
        banner_columns: means.map(item => ({ id: item.id, label: item.name })),
        rows: [
          {
            id: 'spend:mean',
            label: 'Mean',
            kind: 'mean',
            column: 'spend',
            cells: means.map(item => ({
              banner_id: item.id,
              mean: item.mean,
              unweighted_n: item.n,
            })),
          },
        ],
      });
      expect(densityKindsBlockedReason(bare)).toMatch(/answers/i);
      expect(densityFromBannerSeries(bare, { title: 'Dist' })).toBeNull();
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

  it.each([
    { label: 'Monthly spend on coffee out of home (GBP)', unit: '£' },
    { label: 'Household income (USD)', unit: '$' },
    { label: 'Ticket price (EUR)', unit: '€' },
    { label: 'Amount GBP per visit', unit: '£' },
    { label: '£12 average basket', unit: '£' },
    { label: 'Satisfaction score', unit: null },
  ])('reads currency unit from "$label"', ({ label, unit }) => {
    expect(currencyUnitFromLabel(label)).toBe(unit);
  });

  it.each([
    {
      name: 'GBP stub hint',
      seriesLabel: 'Mean',
      hint: 'Monthly spend on coffee out of home (GBP)',
      want: 'Mean (£)',
    },
    {
      name: 'USD series label',
      seriesLabel: 'Basket size (USD)',
      hint: undefined as string | undefined,
      want: 'Basket size ($)',
    },
    {
      name: 'no unit',
      seriesLabel: 'Mean',
      hint: 'Satisfaction score',
      want: 'Mean',
    },
  ])('means axis title includes unit for $name', ({ seriesLabel, hint, want }) => {
    expect(
      meansAxisTitle([{ label: seriesLabel, values: [], valueKind: 'mean' }], { unitHint: hint })
    ).toBe(want);
  });

  it.each([
    {
      name: 'spend with Total',
      means: [
        { id: 'total', name: 'Total', mean: 36.5, n: 800 },
        { id: 'north', name: 'North', mean: 33.7, n: 154 },
        { id: 'midlands', name: 'Midlands', mean: 31.6, n: 131 },
      ],
      hint: 'Monthly spend (GBP)',
    },
    {
      name: 'score with Total',
      means: [
        { id: 'total', name: 'Total', mean: 4.2, n: 400 },
        { id: 'a', name: 'Group A', mean: 3.8, n: 120 },
        { id: 'b', name: 'Group B', mean: 4.5, n: 280 },
      ],
      hint: 'NPS',
    },
    {
      name: 'EUR with Total',
      means: [
        { id: 'total', name: 'Total', mean: 22.0, n: 200 },
        { id: 'east', name: 'East', mean: 19.5, n: 90 },
        { id: 'west', name: 'West', mean: 24.1, n: 110 },
      ],
      hint: 'Fare (EUR)',
    },
  ])('charts Total bar and unit axis for $name', ({ means, hint }) => {
    const book = meansBook({ label: 'Mean', means: [...means] });
    const series = chartSeriesFromBook(book);
    expect(series[0]!.values.map(item => item.name)).toContain('Total');
    expect(series[0]!.values[0]!.name).toBe('Total');
    expect(series[0]!.values.map(item => item.value)).toEqual(means.map(item => item.mean));
    const chart = chartFromBannerSeries(series, 'bar', {
      title: 'Means',
      axisLabel: hint,
    });
    expect(chart).toMatchObject({
      kind: 'bar_grouped',
      categories: means.map(item => item.name),
      value_format: 'plain',
    });
    const y = chart && 'y_label' in chart ? String(chart.y_label) : '';
    expect(y).not.toMatch(/percent/i);
    const unit = currencyUnitFromLabel(hint);
    if (unit) expect(y).toContain(unit);
  });
});

describe('TEN-146 C15 legacy exploded continuous books', () => {
  const SHAPES = [
    {
      name: 'decimal spend amounts',
      amounts: [1.7, 2.56, 2.69, 2.93, 5.1, 8.2, 10.5, 12, 14.25, 18, 22.5, 30, 40],
      columns: [
        { id: 'north', name: 'North' },
        { id: 'midlands', name: 'Midlands' },
        { id: 'london', name: 'London' },
      ],
      // Equal shares → mean equals average of amounts.
      percents: [Array(13).fill(100 / 13), Array(13).fill(100 / 13), Array(13).fill(100 / 13)],
    },
    {
      name: 'currency ticks with £ labels',
      amounts: [4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60],
      columns: [
        { id: 'a', name: 'Group A' },
        { id: 'b', name: 'Group B' },
      ],
      percents: [Array(15).fill(100 / 15), Array(15).fill(100 / 15)],
      labelPrefix: '£' as const,
    },
    {
      name: 'weighted integer scores',
      amounts: [10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32],
      columns: [
        { id: 'wave1', name: 'Wave 1' },
        { id: 'wave2', name: 'Wave 2' },
      ],
      // Heavier weight on higher amounts in wave2.
      percents: [
        [20, 15, 15, 10, 10, 8, 6, 5, 4, 3, 2, 2],
        [2, 2, 3, 4, 5, 6, 8, 10, 10, 15, 15, 20],
      ],
      ns: [
        [20, 15, 15, 10, 10, 8, 6, 5, 4, 3, 2, 2],
        [2, 2, 3, 4, 5, 6, 8, 10, 10, 15, 15, 20],
      ],
    },
  ] as const;

  function bookFor(shape: (typeof SHAPES)[number]) {
    const amounts =
      'labelPrefix' in shape && shape.labelPrefix
        ? shape.amounts.map(amount => Number(String(amount)))
        : [...shape.amounts];
    const book = explodedContinuousBook({
      amounts,
      columns: [...shape.columns],
      percents: shape.percents.map(row => [...row]),
      ns: 'ns' in shape && shape.ns ? shape.ns.map(row => [...row]) : undefined,
    });
    if ('labelPrefix' in shape && shape.labelPrefix) {
      for (let i = 0; i < book.rows.length; i += 1) {
        book.rows[i]!.label = `${shape.labelPrefix}${shape.amounts[i]}`;
      }
    }
    return book;
  }

  function expectedMeans(shape: (typeof SHAPES)[number]): number[] {
    return shape.columns.map((_, colIndex) => {
      const weights = 'ns' in shape && shape.ns ? shape.ns[colIndex]! : shape.percents[colIndex]!;
      let weighted = 0;
      let weight = 0;
      for (let i = 0; i < shape.amounts.length; i += 1) {
        const w = weights[i] ?? 0;
        weighted += shape.amounts[i]! * w;
        weight += w;
      }
      return weight > 0 ? weighted / weight : 0;
    });
  }

  it.each(SHAPES)('detects exploded continuous $name', shape => {
    expect(bookHasExplodedContinuousValues(bookFor(shape))).toBe(true);
  });

  it.each([
    {
      name: 'short numeric likert',
      book: {
        banner_columns: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ],
        rows: [1, 2, 3, 4, 5].map(code => ({
          id: `c${code}`,
          label: String(code),
          kind: 'value',
          cells: [
            { banner_id: 'a', percent: 20, unweighted_n: 10 },
            { banner_id: 'b', percent: 20, unweighted_n: 12 },
          ],
        })),
      },
    },
    {
      name: 'labelled categories',
      book: {
        banner_columns: [{ id: 'a', label: 'A' }],
        rows: ['North', 'Midlands', 'South', 'London', 'Scotland'].map((label, i) => ({
          id: `r${i}`,
          label,
          kind: 'value',
          cells: [{ banner_id: 'a', percent: 20, unweighted_n: 10 }],
        })),
      },
    },
    {
      name: 'already mean/sd',
      book: meansBook({
        label: 'Mean',
        means: [
          { id: 'a', name: 'A', mean: 12, n: 40 },
          { id: 'b', name: 'B', mean: 15, n: 50 },
        ],
      }),
    },
  ])('category value books are not exploded continuous ($name)', ({ book }) => {
    expect(bookHasExplodedContinuousValues(book)).toBe(false);
    expect(meansSeriesFromExplodedContinuousBook(book)).toEqual([]);
  });

  it.each(SHAPES)('collapses $name to one mean series (not value frequencies or bases)', shape => {
    const book = bookFor(shape);
    const series = chartSeriesFromBook(book);
    expect(series).toHaveLength(1);
    expect(seriesIsMeansMetric(series)).toBe(true);
    expect(series[0]!.label.toLowerCase()).not.toMatch(/standard deviation|percent/);
    const got = series[0]!.values.map(item => item.value);
    const want = expectedMeans(shape);
    expect(got.map(v => Number(v.toFixed(4)))).toEqual(want.map(v => Number(v.toFixed(4))));
    // Never the column base (~100 in the fixture).
    expect(got.every(v => v !== 100)).toBe(true);
    const chart = chartFromBannerSeries(series, 'bar', { title: 'Metric' });
    expect(chart).toMatchObject({
      kind: 'bar_grouped',
      y_label: expect.not.stringMatching(/percent/i),
      value_format: 'plain',
    });
    const map = mapFromBannerSeries(series, { title: 'By place' });
    expect(map?.kind).toBe('map');
    expect(map && 'format' in map ? map.format : '').toBe('plain');
    expect(map && 'regions' in map ? map.regions.map(r => Number(r.value.toFixed(4))) : []).toEqual(
      want.map(v => Number(v.toFixed(4)))
    );
  });
});
