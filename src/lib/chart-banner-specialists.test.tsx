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
  specialistKindsBlockedReason,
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
    values: columns.map((name, index) => ({
      name,
      value: values[index] ?? 0,
      kind: 'mean' as const,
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
        ? crosstab(
            [
              ['Heard of A', [55, 20]],
              ['Heard of B', [40, 25]],
            ],
            ['Yes', 'No']
          )
        : series;

    render(<TableBars series={data} />);
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(screen.getByRole('button', { name: label })).toHaveAttribute('data-active', 'true');
    const built = chartFromBannerSeries(data, kind, { title: 'T' });
    expect(built).not.toBeNull();
    expect(built!.kind === kind || (kind === 'labelled_scatter' && built!.kind === 'scatter')).toBe(
      true
    );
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
