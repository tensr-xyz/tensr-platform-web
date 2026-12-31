/**
 * TEN-170: Tables → Chart picker must list specialist kinds and build from
 * banner cells (same entry path QA uses). Synthetic shapes only.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { TableBars } from '@/components/flow/table-bars';
import {
  BANNER_CHART_KINDS,
  chartFromBannerSeries,
  type BannerChartSeries,
} from '@/lib/flow-survey';
import {
  SPECIALIST_BANNER_CHART_LABELS,
  collapseNestedBannerSeries,
  specialistKindsBlockedReason,
  vennFromBannerSeries,
  beanFromBannerSeries,
  pyramidFromBannerSeries,
  mekkoFromBannerSeries,
  histogram2dFromBannerSeries,
  palmFromBannerSeries,
  barCrosstabFromBannerSeries,
} from '@/lib/chart-banner-specialists';

jest.mock('@/components/flow/table-chart-panel', () => ({
  TableChartPanel: () => <div data-testid="chart" />,
}));

const crosstab = (rows: [string, number[]][], columns: string[]): BannerChartSeries[] =>
  rows.map(([label, values]) => ({
    label,
    values: columns.map((name, index) => ({
      name,
      value: values[index] ?? 0,
      n: Math.round((values[index] ?? 0) * 2),
    })),
  }));

const meansGrid = (rows: [string, number[]][], columns: string[]): BannerChartSeries[] =>
  rows.map(([label, values]) => ({
    label,
    valueKind: 'mean' as const,
    values: columns.map((name, index) => ({
      name,
      value: values[index] ?? 0,
      n: 40,
      sd: 1.2,
    })),
  }));

describe('TEN-170 Tables chart picker lists specialists', () => {
  it('exposes every specialist label on BANNER_CHART_KINDS', () => {
    const labels = BANNER_CHART_KINDS.map(item => item.label);
    for (const label of SPECIALIST_BANNER_CHART_LABELS) {
      expect(labels).toContain(label);
    }
  });

  it('renders specialist type buttons in TableBars (QA Tables → Chart path)', () => {
    const series = crosstab(
      [
        ['Weekly', [40, 25, 10]],
        ['Monthly', [20, 35, 15]],
        ['Rarely', [10, 15, 40]],
      ],
      ['Satisfied', 'Neutral', 'Dissatisfied']
    );
    render(<TableBars series={series} />);
    const group = screen.getByRole('group', { name: 'Chart type' });
    for (const label of SPECIALIST_BANNER_CHART_LABELS) {
      expect(
        group.querySelector(`[aria-pressed]`) && screen.getByRole('button', { name: label })
      ).toBeTruthy();
    }
  });

  it('lists every specialist on a Coffee T6-shaped banner (QA 13 Dec), disabling unsuitable ones', () => {
    // satisfaction × Region / Gender / Age band — categorical stub, multi-banner.
    const series = crosstab(
      [
        ['Very satisfied', [18, 22, 12, 20, 15, 19, 14, 16, 18]],
        ['Satisfied', [25, 20, 28, 22, 24, 21, 26, 23, 20]],
        ['Neutral', [15, 18, 14, 16, 17, 15, 13, 19, 16]],
        ['Dissatisfied', [8, 10, 9, 7, 11, 8, 10, 9, 12]],
        ['Very dissatisfied', [4, 5, 6, 3, 5, 4, 7, 5, 6]],
      ],
      ['North', 'South', 'London', 'Male', 'Female', '18-34', '35-54', '55+', 'Total']
    );
    render(<TableBars series={series} />);
    for (const label of SPECIALIST_BANNER_CHART_LABELS) {
      const button = screen.getByRole('button', { name: label });
      expect(button).toBeTruthy();
    }
    // Bean / 2D / categorised hist need numeric scale — still listed, disabled with reason.
    for (const label of ['Bean', '2D Histogram', 'Categorised Histogram'] as const) {
      const button = screen.getByRole('button', { name: label });
      expect(button).toBeDisabled();
      expect(button.getAttribute('title') || '').toMatch(/numeric|means/i);
    }
    // Crosstab-shaped specialists stay clickable on this table.
    for (const label of ['Sankey', 'Palm', 'Mekko', 'Labelled Scatter'] as const) {
      expect(screen.getByRole('button', { name: label })).not.toBeDisabled();
    }
  });

  it.each([
    ['Sankey', 'sankey'],
    ['Venn', 'venn'],
    ['Palm', 'palm'],
    ['Parallel Coordinates', 'parallel'],
    ['Stream', 'stream'],
    ['Sparklines', 'sparkline'],
    ['Bump', 'bump'],
    ['Time Window', 'time_window'],
    ['Pyramid', 'pyramid'],
    ['Mekko', 'mekko'],
    ['Bean', 'bean'],
    ['2D Histogram', 'histogram_2d'],
    ['Categorised Histogram', 'categorised_histogram'],
    ['Labelled Scatter', 'labelled_scatter'],
    ['Labelled Bubble', 'labelled_bubble'],
    ['Bar Race', 'bar_race'],
    ['Bar Crosstab', 'bar_crosstab'],
    ['Bar with Skews', 'bar_skews'],
  ] as const)('clicking %s builds a %s chart from the open table', (label, kind) => {
    const series =
      kind === 'palm' || kind === 'parallel'
        ? meansGrid(
            [
              ['Brew & Co', [4.2, 3.8, 4.0]],
              ['Daily Grind', [3.5, 4.1, 3.9]],
              ['Bean There', [3.1, 3.4, 3.6]],
            ],
            ['Quality', 'Value', 'Trust']
          )
        : kind === 'bean' || kind === 'histogram_2d' || kind === 'categorised_histogram'
          ? crosstab(
              [
                ['10', [12, 8]],
                ['20', [18, 14]],
                ['30', [9, 22]],
                ['40', [5, 11]],
              ],
              ['North', 'South']
            )
          : crosstab(
              [
                ['Wave 1', [40, 30, 20]],
                ['Wave 2', [35, 32, 28]],
                ['Wave 3', [28, 36, 30]],
              ],
              ['Alpha', 'Beta', 'Gamma']
            );
    // Flip for period×item kinds so columns are periods.
    const periodKinds = new Set(['stream', 'sparkline', 'bump', 'time_window', 'bar_race']);
    const data = periodKinds.has(kind)
      ? crosstab(
          [
            ['Alpha', [40, 35, 28]],
            ['Beta', [30, 32, 36]],
            ['Gamma', [20, 28, 30]],
          ],
          ['Wave 1', 'Wave 2', 'Wave 3']
        )
      : kind === 'venn'
        ? (
            [
              ['Heard of A', [1, 1, 1, 1, 0, 0]],
              ['Heard of B', [0, 0, 1, 1, 1, 0]],
            ] as [string, number[]][]
          ).map(([label, bits]) => {
            let value = 0;
            bits.forEach((on, index) => {
              if (on) value |= 1 << index;
            });
            const raw = Buffer.alloc(1);
            raw[0] = value;
            const n = bits.reduce((sum, bit) => sum + bit, 0);
            return {
              label,
              values: [
                {
                  name: 'Total',
                  value: (n / bits.length) * 100,
                  n,
                  columnBase: bits.length,
                  bitset: raw.toString('base64'),
                },
              ],
            };
          })
        : series;

    render(<TableBars series={data} />);
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(screen.getByRole('button', { name: label })).toHaveAttribute('data-active', 'true');
    const built = chartFromBannerSeries(data, kind, { title: 'T' });
    expect(built).not.toBeNull();
    expect(
      built!.kind === kind ||
        ((kind === 'labelled_scatter' || kind === 'labelled_bubble') && built!.kind === 'scatter')
    ).toBe(true);
  });
});

describe('specialistKindsBlockedReason', () => {
  it('blocks sankey on a single-column table', () => {
    const series = crosstab(
      [
        ['A', [10]],
        ['B', [20]],
      ],
      ['Total']
    );
    expect(specialistKindsBlockedReason(series, 'sankey')).toMatch(/two/i);
  });

  it('allows sankey on a routing crosstab', () => {
    const series = crosstab(
      [
        ['Asked', [80, 20]],
        ['Answered', [70, 30]],
      ],
      ['Yes', 'No']
    );
    expect(specialistKindsBlockedReason(series, 'sankey')).toBeNull();
  });

  it('blocks palm when fewer than two attribute columns', () => {
    const series = meansGrid(
      [
        ['Brand A', [4]],
        ['Brand B', [3]],
      ],
      ['Quality']
    );
    expect(specialistKindsBlockedReason(series, 'palm')).toMatch(/attribute/i);
  });

  it('blocks bean on categorical stubs', () => {
    const series = crosstab(
      [
        ['North', [40]],
        ['South', [35]],
      ],
      ['Total']
    );
    expect(specialistKindsBlockedReason(series, 'bean')).toMatch(/numeric/i);
  });
});

describe('chartFromBannerSeries specialist shapes', () => {
  it.each([
    {
      name: 'visit to satisfaction',
      series: crosstab(
        [
          ['Daily', [50, 20, 5]],
          ['Weekly', [30, 40, 10]],
          ['Rarely', [10, 25, 40]],
        ],
        ['Satisfied', 'Neutral', 'Dissatisfied']
      ),
      kind: 'sankey' as const,
      check: (chart: NonNullable<ReturnType<typeof chartFromBannerSeries>>) => {
        expect(chart.kind).toBe('sankey');
        if (chart.kind !== 'sankey') return;
        expect(chart.nodes.every(n => !/\d+\.\d+/.test(n.name))).toBe(true);
        expect(chart.links.length).toBeGreaterThan(0);
      },
    },
    {
      name: 'brand attribute means',
      series: meansGrid(
        [
          ['North', [4.1, 3.2, 3.8]],
          ['London', [3.9, 4.0, 3.5]],
          ['South', [3.4, 3.6, 4.2]],
        ],
        ['Quality', 'Value', 'Trust']
      ),
      kind: 'palm' as const,
      check: (chart: NonNullable<ReturnType<typeof chartFromBannerSeries>>) => {
        expect(chart.kind).toBe('palm');
        if (chart.kind !== 'palm') return;
        expect(chart.trees.map(t => t.name)).toEqual(['North', 'London', 'South']);
        expect(chart.attributes).toEqual(['Quality', 'Value', 'Trust']);
      },
    },
    {
      name: 'wave ranking',
      series: crosstab(
        [
          ['Alpha', [40, 35, 28]],
          ['Beta', [30, 32, 36]],
          ['Gamma', [20, 28, 30]],
        ],
        ['Wave 1', 'Wave 2', 'Wave 3']
      ),
      kind: 'bump' as const,
      check: (chart: NonNullable<ReturnType<typeof chartFromBannerSeries>>) => {
        expect(chart.kind).toBe('bump');
        if (chart.kind !== 'bump') return;
        expect(chart.periods).toEqual(['Wave 1', 'Wave 2', 'Wave 3']);
        expect(chart.series).toHaveLength(3);
      },
    },
  ])('builds $kind from $name without codes', ({ series, kind, check }) => {
    const chart = chartFromBannerSeries(series, kind, { title: 'Check' });
    expect(chart).not.toBeNull();
    check(chart!);
  });
});

describe('TEN-170 nested banner collapse (shared C3–C8)', () => {
  const nestedLikert = crosstab(
    [
      ['Very dissatisfied', [8, 6, 7, 9, 5, 4]],
      ['Dissatisfied', [12, 10, 11, 13, 9, 8]],
      ['Neither', [20, 18, 19, 17, 21, 22]],
      ['Satisfied', [35, 40, 38, 36, 34, 37]],
      ['Very satisfied', [25, 26, 25, 25, 31, 29]],
    ],
    [
      'North × Male × 18-34',
      'North × Male × 35-54',
      'North × Female × 18-34',
      'South × Male × 18-34',
      'South × Female × 35-54',
      'South × Female × 55+',
    ]
  );

  it('collapses crossed leaves to the first banner span', () => {
    const collapsed = collapseNestedBannerSeries(nestedLikert);
    const cols = collapsed[0]!.values.map(v => v.name);
    expect(cols).toEqual(['North', 'South']);
    expect(cols.every(name => !name.includes(' × '))).toBe(true);
  });

  it.each(['palm', 'mekko', 'bar_crosstab', 'pyramid'] as const)(
    '%s charts the first banner only (held-out nested grid)',
    kind => {
      const chart = chartFromBannerSeries(nestedLikert, kind);
      expect(chart).not.toBeNull();
      if (kind === 'palm' && chart?.kind === 'palm') {
        expect(chart.attributes.every(a => !a.includes(' × '))).toBe(true);
        expect(chart.attributes.length).toBeLessThanOrEqual(2);
      }
      if (kind === 'mekko' && chart?.kind === 'mekko') {
        expect(chart.columns.map(c => c.label)).toEqual(['North', 'South']);
      }
      if (kind === 'bar_crosstab' && chart?.kind === 'bar_crosstab') {
        expect(chart.series.map(s => s.name)).toEqual(['North', 'South']);
      }
      if (kind === 'pyramid' && chart?.kind === 'pyramid') {
        expect(chart.bands.every(b => b.value > 0)).toBe(true);
      }
    }
  );

  it('leaves sibling (non-crossed) banners alone', () => {
    const sibling = crosstab(
      [
        ['Yes', [40, 35, 20]],
        ['No', [60, 65, 80]],
      ],
      ['North', 'South', 'London']
    );
    expect(collapseNestedBannerSeries(sibling)).toEqual(sibling);
  });
});

describe('TEN-170 C2 Venn exclusive regions (3 sets)', () => {
  it.each([
    {
      name: 'three brand awareness rows',
      rows: [
        ['Brand Alpha', [480], 480],
        ['Brand Beta', [360], 360],
        ['Brand Gamma', [400], 400],
      ] as [string, number[], number][],
      base: 800,
    },
    {
      name: 'weighted tea brands (held-out)',
      rows: [
        ['Leaf & Co', [220.5], 220.5],
        ['Steep Daily', [310], 310],
        ['Pot Luck', [150], 150],
      ] as [string, number[], number][],
      base: 500,
    },
    {
      name: 'two-set overlap still works',
      rows: [
        ['Set A', [300], 300],
        ['Set B', [250], 250],
      ] as [string, number[], number][],
      base: 600,
    },
  ])('$name: circles match sets and regions sum to base with Neither', ({ rows, base }) => {
    // Membership bits: set i includes respondent j when (j + i) % 3 !== 0, clipped to the set size.
    const series: BannerChartSeries[] = rows.map(([label, values, n], setIndex) => {
      const bits = Array.from({ length: base }, (_, respondent) =>
        respondent < n && (respondent + setIndex) % 3 !== 0 ? 1 : 0
      );
      // Keep the published set size even when the stride would drop members.
      let kept = bits.reduce((sum, bit) => sum + bit, 0);
      for (let respondent = 0; kept < n && respondent < base; respondent += 1) {
        if (!bits[respondent]) {
          bits[respondent] = 1;
          kept += 1;
        }
      }
      let value = 0;
      const bytes = Math.max(1, Math.ceil(base / 8));
      const raw = Buffer.alloc(bytes);
      bits.forEach((on, index) => {
        if (on) raw[index >> 3] |= 1 << (index & 7);
      });
      return {
        label,
        values: [
          {
            name: 'Total',
            value: values[0]!,
            n,
            columnBase: base,
            bitset: raw.toString('base64'),
          },
        ],
      };
    });
    const chart = vennFromBannerSeries(series);
    expect(chart).not.toBeNull();
    expect(chart!.kind).toBe('venn');
    if (chart!.kind !== 'venn') return;
    expect(chart.sets).toHaveLength(rows.length);
    expect(chart.sets.map(s => s.label)).toEqual(rows.map(r => r[0]));
    const r = chart.regions;
    const exclusive =
      rows.length >= 3
        ? (r.only_a || 0) +
          (r.only_b || 0) +
          (r.only_c || 0) +
          (r.only_ab || 0) +
          (r.only_ac || 0) +
          (r.only_bc || 0) +
          (r.abc || 0) +
          (r.neither || 0)
        : (r.only_a || 0) + (r.both || 0) + (r.only_b || 0) + (r.neither || 0);
    expect(exclusive).toBeCloseTo(base, 5);
    expect(r.neither).toBeGreaterThan(0);
    // Set sizes preserved: |A| = only_a + intersections involving A.
    const sizeA =
      rows.length >= 3
        ? (r.only_a || 0) + (r.only_ab || 0) + (r.only_ac || 0) + (r.abc || 0)
        : (r.only_a || 0) + (r.both || 0);
    expect(sizeA).toBeGreaterThan(0);
  });
});

describe('TEN-170 C5/C6 nested specialists', () => {
  const nestedSpend = crosstab(
    [
      ['10', [12, 8, 5, 9, 7, 6]],
      ['25', [18, 14, 11, 15, 13, 12]],
      ['40', [9, 22, 16, 10, 14, 18]],
      ['60', [5, 11, 8, 7, 9, 10]],
    ],
    [
      'North × Male × 18-34',
      'North × Female × 35-54',
      'North × Male × 55+',
      'Midlands × Male × 18-34',
      'Midlands × Female × 35-54',
      'Midlands × Female × 55+',
    ]
  );

  it('bean collapses nested banners and draws a density per first-banner group', () => {
    const chart = beanFromBannerSeries(collapseNestedBannerSeries(nestedSpend));
    expect(chart?.kind).toBe('bean');
    if (chart?.kind !== 'bean') return;
    expect(chart.groups.map(g => g.label)).toEqual(['North', 'Midlands']);
    expect(chart.groups.every(g => g.points.length > 1)).toBe(true);
    expect(chart.groups.every(g => g.density.length > 1)).toBe(true);
  });

  it('2D histogram renders after nested collapse (held-out NPS-like scale)', () => {
    const nps = crosstab(
      [
        ['0', [4, 3, 2, 5]],
        ['5', [10, 12, 9, 11]],
        ['10', [20, 18, 22, 19]],
      ],
      ['East × Young', 'East × Old', 'West × Young', 'West × Old']
    );
    const chart = histogram2dFromBannerSeries(collapseNestedBannerSeries(nps));
    expect(chart?.kind).toBe('histogram_2d');
    if (chart?.kind !== 'histogram_2d') return;
    expect(chart.counts.length).toBeGreaterThanOrEqual(2);
    expect(chart.counts[0]!.length).toBe(2);
  });

  it('pyramid bands stay non-zero on a nested Likert (held-out trust-shaped)', () => {
    const trust = crosstab(
      [
        ['Distrust a lot', [5, 4, 6, 3]],
        ['Distrust', [10, 9, 11, 8]],
        ['Neither', [20, 22, 18, 21]],
        ['Trust', [40, 38, 42, 39]],
        ['Trust a lot', [25, 27, 23, 29]],
      ],
      [
        'Coast × Male × Under 40',
        'Coast × Female × Under 40',
        'Inland × Male × 40+',
        'Inland × Female × 40+',
      ]
    );
    const chart = pyramidFromBannerSeries(collapseNestedBannerSeries(trust));
    expect(chart?.kind).toBe('pyramid');
    if (chart?.kind !== 'pyramid') return;
    expect(chart.bands.every(b => b.value > 0)).toBe(true);
  });

  it('mekko after collapse has few readable columns', () => {
    const chart = mekkoFromBannerSeries(collapseNestedBannerSeries(nestedLikert()));
    expect(chart?.kind).toBe('mekko');
    if (chart?.kind !== 'mekko') return;
    expect(chart.columns.length).toBeLessThanOrEqual(4);
    expect(chart.columns.every(c => !c.label.includes(' × '))).toBe(true);
  });

  function nestedLikert() {
    return crosstab(
      [
        ['Very dissatisfied', [8, 6, 7, 9]],
        ['Dissatisfied', [12, 10, 11, 13]],
        ['Neither', [20, 18, 19, 17]],
        ['Satisfied', [35, 40, 38, 36]],
        ['Very satisfied', [25, 26, 25, 25]],
      ],
      [
        'North × Male × 18-34',
        'North × Female × 35-54',
        'South × Male × 18-34',
        'South × Female × 55+',
      ]
    );
  }

  it('palm and bar crosstab use first banner on nested grid', () => {
    const grid = nestedLikert();
    const palm = palmFromBannerSeries(collapseNestedBannerSeries(grid));
    const bars = barCrosstabFromBannerSeries(collapseNestedBannerSeries(grid));
    expect(palm?.kind).toBe('palm');
    expect(bars?.kind).toBe('bar_crosstab');
    if (palm?.kind === 'palm') {
      expect(palm.attributes).toEqual(['North', 'South']);
    }
    if (bars?.kind === 'bar_crosstab') {
      expect(bars.series.map(s => s.name)).toEqual(['North', 'South']);
    }
  });

  it('means-only bean uses the recorded answers and stays off without them', () => {
    const means = meansGrid([['Monthly spend', [42, 38, 55]]], ['North', 'South', 'London']);
    expect(means[0]?.valueKind).toBe('mean');
    expect(beanFromBannerSeries(means)).toBeNull();
    const ready = means.map(row => ({
      ...row,
      distributions: row.values.map(cell => ({
        name: cell.name,
        n: 5,
        bins: [{ start: cell.value - 2, end: cell.value + 2, count: 5 }],
        box: {
          min: cell.value - 2,
          q1: cell.value - 1,
          median: cell.value,
          q3: cell.value + 1,
          max: cell.value + 2,
        },
        density: [
          { x: cell.value - 2, y: 0.1 },
          { x: cell.value, y: 0.3 },
          { x: cell.value + 2, y: 0.1 },
        ],
        values: [cell.value - 2, cell.value - 1, cell.value, cell.value + 1, cell.value + 2],
      })),
    }));
    const chart = beanFromBannerSeries(ready);
    expect(chart?.kind).toBe('bean');
    if (chart?.kind !== 'bean') return;
    expect(chart.groups).toHaveLength(3);
    expect(chart.groups[0]!.points).toEqual([40, 41, 42, 43, 44]);
    expect(chart.groups[0]!.median).toBe(42);
  });

  it('means-only 2D histogram stays off', () => {
    const means = meansGrid([['NPS', [7.2, 6.8, 8.1]]], ['A', 'B', 'C']);
    expect(means[0]?.valueKind).toBe('mean');
    expect(histogram2dFromBannerSeries(means)).toBeNull();
  });
});
