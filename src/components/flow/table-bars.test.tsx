import { fireEvent, render, screen } from '@testing-library/react';
import { TableBars } from '@/components/flow/table-bars';
import type { BannerChartSeries } from '@/lib/flow-survey';


jest.mock('@/components/flow/table-chart-panel', () => ({
  TableChartPanel: () => <div data-testid="chart" />,
}));

function seriesFor(labels: string[]): BannerChartSeries[] {
  return labels.map((label, index) => ({
    label,
    values: [
      { name: 'Total', value: 50 - index * 5 },
      { name: 'Audience', value: 60 - index * 7 },
    ],
  })) as BannerChartSeries[];
}

function highlightShown(): string {
  fireEvent.click(screen.getByRole('button', { name: /Ranked/ }));
  return screen.getByRole('combobox', { name: 'Highlighted answer' }).textContent || '';
}

describe('TableBars project highlight', () => {
  it.each([
    [['Alpha', 'Beta', 'Gamma'], 'Gamma'],
    [['North region', 'South region', 'East region'], 'south'],
    [['18-34', '35-54', '55+'], '55+'],
  ])('starts ranked charts on the project answer in %j', (labels, answer) => {
    const { unmount } = render(<TableBars series={seriesFor(labels)} projectHighlight={answer} />);
    const shown = highlightShown().toLowerCase();
    expect(shown).toContain(answer.toLowerCase());
    unmount();
  });

  it('keeps the top answer when this table does not have the project answer', () => {
    render(<TableBars series={seriesFor(['Alpha', 'Beta'])} projectHighlight="Not here" />);
    expect(highlightShown()).toContain('Alpha');
  });

  it('lets a table-level highlight beat the project one', () => {
    render(
      <TableBars
        series={seriesFor(['Alpha', 'Beta', 'Gamma'])}
        highlightAnswer="Beta"
        projectHighlight="Gamma"
      />
    );
    expect(highlightShown()).toContain('Beta');
  });
});

const single = (rows: [string, number][], column = 'Total') =>
  rows.map(([label, value]) => ({ label, values: [{ name: column, value }] }));

const banner = (rows: [string, number[]][], columns: string[]) =>
  rows.map(([label, values]) => ({
    label,
    values: columns.map((name, index) => ({ name, value: values[index] ?? 0 })),
  }));

const pick = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('TableBars styling', () => {
  const shapes: { name: string; series: ReturnType<typeof single> }[] = [
    {
      name: 'three answers',
      series: single([
        ['Alpha', 71],
        ['Beta', 58],
        ['Gamma', 42],
      ]),
    },
    {
      name: 'two answers, other column name',
      series: single(
        [
          ['Yes', 12.5],
          ['No', 87.5],
        ],
        'All respondents'
      ),
    },
    {
      name: 'nine answers',
      series: single(
        Array.from({ length: 9 }, (_, i) => [`Option ${i + 1}`, (i + 1) * 4] as [string, number])
      ),
    },
  ];

  it.each(shapes)('draws a value on every bar when data labels are on ($name)', ({ series }) => {
    for (const kind of ['Bar', 'Horizontal', 'Line']) {
      const { container, unmount } = render(<TableBars series={series} />);
      pick(kind);
      pick('Data labels');
      const labels = Array.from(container.querySelectorAll('[data-chart-data-label]'));
      expect(labels).toHaveLength(series.length);
      for (const label of labels) expect(label.textContent).toMatch(/^\d+(\.\d)?%$/);
      unmount();
    }
  });

  it.each(shapes)(
    'labels the stacked segments and pie slices that are big enough ($name)',
    ({ series }) => {
      const { container } = render(<TableBars series={series} />);
      pick('Stacked');
      pick('Data labels');
      const count = container.querySelectorAll('[data-chart-data-label]').length;
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThanOrEqual(series.length);
    }
  );

  it.each(shapes)('uses one colour and no legend for one column ($name)', ({ series }) => {
    for (const kind of ['Bar', 'Horizontal']) {
      const { container, unmount } = render(
        <TableBars series={series} axisLabel="Brand awareness" />
      );
      pick(kind);
      const fills = new Set(
        Array.from(container.querySelectorAll('svg[data-chart-kind] rect'))
          .map(rect => rect.getAttribute('fill'))
          .filter(Boolean)
      );
      expect(fills.size).toBe(1);
      expect(container.querySelector('[data-chart-legend]')).toBeNull();
      expect(container.textContent).toContain('Brand awareness');
      unmount();
    }
  });

  it('keeps one colour per column and a legend when there are several columns', () => {
    const series = banner(
      [
        ['A', [10, 20, 30]],
        ['B', [40, 50, 60]],
      ],
      ['North', 'South', 'East']
    );
    const { container } = render(<TableBars series={series} />);
    expect(container.querySelector('[data-chart-legend="series"]')).not.toBeNull();
  });

  const orders: [string, number][][] = [
    [
      ['Low', 10],
      ['Mid', 30],
      ['High', 60],
    ],
    [
      ['High', 60],
      ['Low', 10],
      ['Mid', 30],
    ],
    [
      ['E', 5],
      ['D', 15],
      ['C', 25],
      ['B', 20],
      ['A', 35],
    ],
  ];

  it.each(orders)(
    'highlights the largest bar by default, whatever the table order (%#)',
    (...rows) => {
      const { container } = render(<TableBars series={single(rows)} />);
      pick('Ranked');
      const top = [...rows].sort((a, b) => b[1] - a[1])[0]![0];
      expect(
        container.querySelector('svg[data-chart-kind]')?.getAttribute('data-chart-highlight')
      ).toBe(top);
    }
  );

  it('keeps a picked highlight and ignores one that is not an answer', () => {
    const rows = orders[0]!;
    const picked = render(<TableBars series={single(rows)} highlightAnswer="Mid" />);
    pick('Ranked');
    expect(
      picked.container.querySelector('svg[data-chart-kind]')?.getAttribute('data-chart-highlight')
    ).toBe('Mid');
    picked.unmount();
    const stale = render(<TableBars series={single(rows)} highlightAnswer="Not an answer" />);
    pick('Ranked');
    expect(
      stale.container.querySelector('svg[data-chart-kind]')?.getAttribute('data-chart-highlight')
    ).toBe('High');
  });
});
