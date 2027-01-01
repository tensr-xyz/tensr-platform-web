import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TableBars } from '@/components/flow/table-bars';
import { chartSeriesFromBook, type BannerChartSeries } from '@/lib/flow-survey';
import { withRecordedDistributions } from '@/lib/recorded-distribution.test';
import { measureTextWidth } from '@/lib/text-fit';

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
    [['North region', 'South region', 'East region'], 'South region'],
    [['18-34', '35-54', '55+'], '55+'],
  ])('starts ranked charts on the project answer in %j', (labels, answer) => {
    const { unmount } = render(<TableBars series={seriesFor(labels)} projectHighlight={answer} />);
    const shown = highlightShown().toLowerCase();
    expect(shown).toContain(answer.toLowerCase());
    unmount();
  });

  it('leaves the chart unmatched when this table does not have the project answer', () => {
    const { container } = render(
      <TableBars series={seriesFor(['Alpha', 'Beta'])} projectHighlight="Not here" />
    );
    pick('Ranked');
    expect(
      container.querySelector('svg[data-chart-kind]')?.getAttribute('data-chart-highlight')
    ).toBeNull();
    expect(highlightShown()).not.toContain('Alpha');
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
    ).toBeNull();
  });
});

describe('TableBars text and colour styling', () => {
  const shapes = [
    {
      name: 'three answers',
      title: 'Awareness',
      series: single([
        ['Alpha', 71],
        ['Beta', 58],
        ['Gamma', 42],
      ]),
    },
    {
      name: 'two answers',
      title: 'Likelihood to switch',
      series: single([
        ['Yes', 20],
        ['No', 80],
      ]),
    },
    {
      name: 'two columns',
      title: 'Usage by age',
      series: banner(
        [
          ['Daily', [30, 40]],
          ['Weekly', [50, 20]],
        ],
        ['Under 35', '35 and over']
      ),
    },
  ];

  it.each(shapes)('shows and edits the title ($name)', ({ series, title }) => {
    const { container } = render(<TableBars series={series} title={title} axisLabel="Question" />);
    const input = screen.getByRole('textbox', { name: 'Chart title' }) as HTMLInputElement;
    expect(input.value).toBe(title);
    expect(container.textContent).toContain(title);
    fireEvent.change(input, { target: { value: 'My own title' } });
    expect(container.textContent).toContain('My own title');
    expect(container.textContent).not.toContain(title);
  });

  it.each(shapes)('edits both axis titles ($name)', ({ series, title }) => {
    const { container } = render(<TableBars series={series} title={title} axisLabel="Question" />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Answers axis title' }), {
      target: { value: 'Answer names' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Values axis title' }), {
      target: { value: 'Share of people' },
    });
    expect(container.textContent).toContain('Answer names');
    expect(container.textContent).toContain('Share of people');
  });

  it.each(shapes)('has no axis title fields on a pie ($name)', ({ series, title }) => {
    render(<TableBars series={series} title={title} />);
    pick('Pie');
    expect(screen.queryByRole('textbox', { name: 'Answers axis title' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Values axis title' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Chart title' })).toBeTruthy();
  });

  it.each(shapes)('changes the type size with the text size buttons ($name)', ({ series }) => {
    const { container } = render(<TableBars series={series} axisLabel="Question" />);
    const sizeOf = () =>
      Number(
        (
          Array.from(container.querySelectorAll('svg[data-chart-kind] text')).find(node =>
            /Question|Under 35|Alpha|Yes/.test(node.textContent || '')
          ) as SVGTextElement | undefined
        )?.style.fontSize.replace('px', '') || 0
      );
    const base = sizeOf();
    expect(base).toBeGreaterThan(0);
    pick('Large');
    expect(sizeOf()).toBeGreaterThan(base);
    pick('Small');
    expect(sizeOf()).toBeLessThan(base);
    pick('Default');
    expect(sizeOf()).toBe(base);
  });

  it.each(shapes)('paints bars in the custom colours ($name)', ({ series }) => {
    const { container } = render(<TableBars series={series} />);
    pick('Custom');
    const first = screen.getByLabelText('Colour 1');
    fireEvent.change(first, { target: { value: '#123456' } });
    const fills = Array.from(container.querySelectorAll('svg[data-chart-kind] rect')).map(rect =>
      (rect.getAttribute('fill') || '').toLowerCase()
    );
    expect(fills).toContain('#123456');
    pick('Add colour');
    expect(screen.getAllByLabelText(/^Colour \d+$/)).toHaveLength(4);
    pick('Remove last colour');
    expect(screen.getAllByLabelText(/^Colour \d+$/)).toHaveLength(3);
  });

  it('keeps the custom colours out of a ranked chart', () => {
    render(<TableBars series={shapes[0]!.series} />);
    pick('Custom');
    pick('Ranked');
    expect(screen.queryByLabelText('Colour 1')).toBeNull();
  });
});

describe('TableBars hover text', () => {
  const tips = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('svg[data-chart-kind] title')).map(
      node => node.textContent || ''
    );

  it.each([
    [
      'one column',
      single([
        ['Alpha', 71],
        ['Beta', 58.5],
        ['Gamma', 42],
      ]),
      ['Alpha: 71%', 'Beta: 58.5%', 'Gamma: 42%'],
    ],
    [
      'two answers',
      single([
        ['Yes', 20],
        ['No', 80],
      ]),
      ['Yes: 20%', 'No: 80%'],
    ],
  ])('names the answer and value on every bar and point (%s)', (_name, series, expected) => {
    for (const kind of ['Bar', 'Horizontal', 'Line']) {
      const { container, unmount } = render(<TableBars series={series} />);
      pick(kind);
      expect(tips(container)).toEqual(expect.arrayContaining(expected));
      unmount();
    }
  });

  it('adds the column name when there are several columns', () => {
    const series = banner(
      [
        ['Daily', [30, 40]],
        ['Weekly', [50, 20]],
      ],
      ['Under 35', '35 and over']
    );
    for (const kind of ['Bar', 'Stacked', 'Horizontal']) {
      const { container, unmount } = render(<TableBars series={series} />);
      pick(kind);
      const found = tips(container);
      expect(found.some(text => /·/.test(text) && text.includes('Under 35'))).toBe(true);
      expect(found.some(text => /·/.test(text) && text.includes('35 and over'))).toBe(true);
      unmount();
    }
  });
});

describe('TableBars hover text on slices, stages and long labels', () => {
  const tips = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('svg[data-chart-kind] title')).map(
      node => node.textContent || ''
    );

  const withCounts = (rows: [string, number, number][], column = 'Total'): BannerChartSeries[] =>
    rows.map(([label, value, n]) => ({ label, values: [{ name: column, value, n }] }));

  it.each([
    [
      'Pie',
      [
        ['Alpha', 60],
        ['Beta', 40],
      ] as [string, number][],
    ],
    [
      'Donut',
      [
        ['North', 10],
        ['South', 30],
        ['East', 60],
      ] as [string, number][],
    ],
    [
      'Pie',
      [
        ['Yes', 55],
        ['No', 25],
        ['Unsure', 15],
        ['Refused', 5],
      ] as [string, number][],
    ],
  ])('names the answer and value on every %s slice', (kind, rows) => {
    const { container } = render(<TableBars series={single(rows)} />);
    pick(kind);
    const found = tips(container);
    for (const [label, value] of rows) {
      expect(found).toContain(`${label}: ${value}%`);
    }
  });

  it.each([
    [
      'Pie',
      [
        ['Satisfied', 45.2, 91],
        ['Neutral', 30, 60],
        ['Dissatisfied', 24.8, 49],
      ] as [string, number, number][],
    ],
    [
      'Donut',
      [
        ['Weekly', 12.5, 25],
        ['Monthly', 37.5, 75],
        ['Rarely', 50, 100],
      ] as [string, number, number][],
    ],
    [
      'Pie',
      [
        ['Brand A', 71.1, 1422],
        ['Brand B', 18.9, 378],
      ] as [string, number, number][],
      'Audience',
    ],
  ])('shows label, percent and n on every %s slice hover', (kind, rows, column = 'Total') => {
    const { container } = render(<TableBars series={withCounts(rows, column)} />);
    pick(kind);
    const found = tips(container);
    for (const [label, value, n] of rows) {
      const pct =
        Math.abs(value - Math.round(value)) < 0.05
          ? `${Math.round(value)}%`
          : `${value.toFixed(1)}%`;
      const expected = `${label}: ${pct} · n ${n.toLocaleString('en-GB')}`;
      expect(found).toContain(expected);
    }
  });

  it.each([
    [
      [
        ['Aware', 80],
        ['Consider', 50],
        ['Buy', 20],
      ] as [string, number][],
      ['Consider', '62.5%'],
    ],
    [
      [
        ['Seen', 40],
        ['Tried', 40],
      ] as [string, number][],
      ['Tried', '100%'],
    ],
    [
      [
        ['One', 10],
        ['Two', 5],
        ['Three', 1],
        ['Four', 1],
      ] as [string, number][],
      ['Three', '20%'],
    ],
  ])(
    'gives each funnel stage its value and its rate from the step before',
    (rows, [stage, rate]) => {
      const { container } = render(<TableBars series={single(rows)} />);
      pick('Funnel');
      const found = tips(container);
      for (const [label, value] of rows) {
        expect(found.some(text => text.startsWith(`${label}: ${value}%`))).toBe(true);
      }
      expect(
        found.some(text => text.startsWith(`${stage}:`) && text.includes(`${rate} of the step`))
      ).toBe(true);
    }
  );

  it.each([
    [
      [
        ['Aware', 80, 400],
        ['Consider', 50, 250],
        ['Buy', 20, 100],
      ] as [string, number, number][],
      ['Consider', '62.5%'],
    ],
    [
      [
        ['Opened', 100, 1000],
        ['Clicked', 40, 400],
      ] as [string, number, number][],
      ['Clicked', '40%'],
    ],
    [
      [
        ['Stage A', 90, 9],
        ['Stage B', 45, 4],
        ['Stage C', 15, 1],
        ['Stage D', 5, 0],
      ] as [string, number, number][],
      ['Stage C', '33.3%'],
    ],
  ])('shows label, percent and n on every funnel stage hover', (rows, [stage, rate]) => {
    const { container } = render(<TableBars series={withCounts(rows)} />);
    pick('Funnel');
    const found = tips(container);
    for (const [label, value, n] of rows) {
      const expected = `${label}: ${value}% · n ${n.toLocaleString('en-GB')}`;
      expect(found.some(text => text.startsWith(expected))).toBe(true);
    }
    expect(
      found.some(text => text.startsWith(`${stage}:`) && text.includes(`${rate} of the step`))
    ).toBe(true);
  });

  it.each([
    ['A very long answer label that cannot fit on the axis of a small chart'],
    ['Strongly agree with the statement about the brand being good value for money'],
    ['Somewhat dissatisfied with the delivery speed, packaging and the returns process'],
  ])('keeps the whole label one hover away when it is cut: %s', label => {
    for (const kind of ['Horizontal', 'Pie', 'Funnel']) {
      const { container, unmount } = render(
        <TableBars
          series={single([
            [label, 70],
            ['Short', 30],
          ])}
        />
      );
      pick(kind);
      const cut = Array.from(container.querySelectorAll('svg[data-chart-kind] text')).filter(node =>
        (node.textContent || '').includes('…')
      );
      expect(cut.length).toBeGreaterThan(0);
      expect(cut.some(node => node.querySelector('title')?.textContent === label)).toBe(true);
      expect(tips(container).length).toBeGreaterThan(0);
      unmount();
    }
  });

  it('adds no hover text to a label that fits', () => {
    const { container } = render(
      <TableBars
        series={single([
          ['Short', 70],
          ['Tiny', 30],
        ])}
      />
    );
    pick('Horizontal');
    const labels = Array.from(container.querySelectorAll('svg[data-chart-kind] text')).filter(
      node => node.textContent === 'Short'
    );
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.every(node => !node.querySelector('title'))).toBe(true);
  });

  it.each([
    {
      name: 'coded themes',
      rows: [
        ['Taste', 41],
        ['Staff', 27],
        ['Price', 18],
        ['Queue', 9],
      ] as [string, number][],
    },
    {
      name: 'open-end phrases',
      rows: [
        ['Friendly barista', 33],
        ['Too expensive', 21],
        ['Slow service', 14],
      ] as [string, number][],
    },
    {
      name: 'short labels',
      rows: [
        ['Clean', 12],
        ['Noisy', 8],
        ['Cosy', 22],
        ['Busy', 11],
        ['Bright', 17],
      ] as [string, number][],
    },
  ])('shows a Word cloud with every theme label ($name)', ({ rows }) => {
    const { container } = render(<TableBars series={single(rows)} />);
    pick('Word cloud');
    expect(container.querySelector('[data-chart-kind="word_cloud"]')).toBeTruthy();
    const marks = Array.from(container.querySelectorAll('[data-word-cloud-word]'));
    expect(marks).toHaveLength(rows.length);
    const labels = marks.map(node => node.getAttribute('data-word-label') || '');
    for (const [label] of rows) {
      expect(labels).toContain(label);
    }
    const found = tips(container);
    for (const [label, value] of rows) {
      expect(found.some(text => text.startsWith(`${label}: ${value}%`))).toBe(true);
    }
  });

  it.each([
    {
      name: 'satisfaction × region',
      series: banner(
        [
          ['Very dissatisfied', [8, 10, 9]],
          ['Dissatisfied', [12, 14, 11]],
          ['Neutral', [18, 20, 22]],
          ['Satisfied', [32, 28, 30]],
          ['Very satisfied', [30, 28, 28]],
        ],
        ['London', 'North', 'South']
      ),
    },
    {
      name: 'frequency × wave',
      series: banner(
        [
          ['Daily', [40, 36]],
          ['Weekly', [28, 30]],
          ['Monthly', [20, 22]],
          ['Rarely', [12, 12]],
        ],
        ['Wave 1', 'Wave 2']
      ),
    },
    {
      name: 'brand set',
      series: banner(
        [
          ['Brand A', [70, 55, 40]],
          ['Brand B', [55, 48, 30]],
          ['Brand C', [40, 35, 22]],
          ['Brand D', [22, 18, 12]],
        ],
        ['Aware', 'Consider', 'Prefer']
      ),
    },
  ])('shows bubble, radar and clustered pie from a categorical banner ($name)', ({ series }) => {
    const { container, unmount } = render(<TableBars series={series} />);
    pick('Bubble');
    expect(container.querySelector('[data-chart-kind="scatter"]')).toBeTruthy();
    expect(
      container.querySelector('[data-chart-kind="scatter"]')?.getAttribute('data-point-size')
    ).toBe('weight');
    pick('Radar');
    expect(container.querySelector('[data-chart-kind="radar"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-radar-axis]').length).toBe(series.length);
    // Density / violin need a numeric scale — blocked for categorical stubs.
    expect(screen.getByRole('button', { name: 'Density' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Violin' })).toBeDisabled();
    pick('Clustered pie');
    expect(container.querySelector('[data-chart-kind="pie_clustered"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-clustered-pie]').length).toBe(
      series[0]!.values.length
    );
    expect(container.querySelector('[data-chart-legend="categories"]')).toBeTruthy();
    // Pie still available beside clustered pie.
    pick('Pie');
    expect(container.querySelector('[data-chart-kind="pie"]')).toBeTruthy();
    unmount();
  });

  it.each([
    {
      name: 'score × region',
      series: banner([['Customer score', [42, 18, -6]]], ['London', 'North', 'South']),
      labels: ['London', 'North', 'South'],
    },
    {
      name: 'index × wave',
      series: banner([['Brand index', [12, -4, 28]]], ['Wave 1', 'Wave 2', 'Wave 3']),
      labels: ['Wave 1', 'Wave 2', 'Wave 3'],
    },
    {
      name: 'promoter shares',
      series: single([
        ['Promoters', 48],
        ['Passives', 22],
        ['Detractors', 30],
      ]),
      labels: ['Promoters', 'Passives', 'Detractors'],
    },
  ])('shows Number tile and Gauge for every figure ($name)', ({ series, labels }) => {
    const { container, unmount } = render(<TableBars series={series} />);
    pick('Number tile');
    expect(container.querySelector('[data-chart-kind="number_tile"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-number-tile]')).toHaveLength(labels.length);
    for (const label of labels) {
      expect(container.querySelector(`[data-number-tile="${label}"]`)).toBeTruthy();
    }
    pick('Gauge');
    expect(container.querySelector('[data-chart-kind="gauge"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-gauge]')).toHaveLength(labels.length);
    expect(container.querySelectorAll('[data-gauge-needle]')).toHaveLength(labels.length);
    unmount();
  });

  it.each([
    {
      name: 'UK region frequency',
      series: single([
        ['London', 28],
        ['South East', 22],
        ['North West', 16],
        ['Scotland', 11],
      ]),
      matched: ['London', 'South East', 'North West', 'Scotland'],
    },
    {
      name: 'score × region stub',
      series: banner([['Brand score', [12, -4, 8]]], ['Yorkshire', 'Wales', 'Northern Ireland']),
      matched: ['Yorkshire', 'Wales', 'Northern Ireland'],
    },
    {
      name: 'custom metros with one UK place',
      series: single([
        ['London', 31],
        ['Bay Area', 18],
        ['Twin Cities', 9],
      ]),
      matched: ['London'],
      custom: ['Bay Area', 'Twin Cities'],
    },
  ])('shows a Map choropleth for every place ($name)', ({ series, matched, custom }) => {
    const { container, unmount } = render(<TableBars series={series} />);
    pick('Map');
    expect(container.querySelector('[data-chart-kind="map"]')).toBeTruthy();
    expect(container.querySelector('[data-map-outline="uk"]')).toBeTruthy();
    for (const label of matched) {
      const mark = container.querySelector(`[data-map-region="${label}"]`);
      expect(mark).toBeTruthy();
      expect(mark?.getAttribute('data-map-matched')).toBe('1');
    }
    if (custom?.length) {
      expect(container.querySelector('[data-map-legend="1"]')).toBeTruthy();
      for (const label of custom) {
        expect(container.querySelector(`[data-map-legend-item="${label}"]`)).toBeTruthy();
      }
    }
    unmount();
  });

  it('groups two map regions into one shaded place', async () => {
    const series = single([
      ['London', 28],
      ['South East', 22],
      ['North West', 16],
      ['Scotland', 11],
    ]);
    const { container, unmount } = render(<TableBars series={series} />);
    pick('Map');
    fireEvent.click(screen.getByRole('checkbox', { name: 'London' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'South East' }));
    pick('Group regions');
    expect(container.querySelector('[data-map-region="London"]')).toBeNull();
    expect(container.querySelector('[data-map-region="South East"]')).toBeNull();
    const london = container.querySelector('[data-map-region-id="london"]');
    const south = container.querySelector('[data-map-region-id="south_east"]');
    expect(london?.getAttribute('data-map-region')).toBe('London + South East');
    expect(south?.getAttribute('data-map-region')).toBe('London + South East');
    expect(london?.getAttribute('data-map-value')).toBe(south?.getAttribute('data-map-value'));
    expect(container.querySelector('[data-map-region="North West"]')).toBeTruthy();
    unmount();
  });
});

describe('TableBars small multiples', () => {
  const shapes: { name: string; series: BannerChartSeries[]; groups: string[] }[] = [
    {
      name: 'satisfaction × region',
      groups: ['London', 'Manchester', 'Leeds'],
      series: banner(
        [
          ['Dissatisfied', [18, 22, 15]],
          ['Neutral', [24, 20, 28]],
          ['Satisfied', [58, 58, 57]],
        ],
        ['London', 'Manchester', 'Leeds']
      ),
    },
    {
      name: 'yes/no × age',
      groups: ['Under 35', '35 to 54', '55+'],
      series: banner(
        [
          ['Yes', [44, 38, 31]],
          ['No', [56, 62, 69]],
        ],
        ['Under 35', '35 to 54', '55+']
      ),
    },
    {
      name: 'brand × wave',
      groups: ['W1', 'W2', 'W3', 'W4'],
      series: banner(
        [
          ['Brew & Co', [71, 68, 65, 62]],
          ['Bean Street', [58, 55, 52, 49]],
          ['Daily Grind', [42, 45, 47, 50]],
          ['Other', [20, 22, 24, 26]],
        ],
        ['W1', 'W2', 'W3', 'W4']
      ),
    },
  ];

  it.each(shapes)(
    'shows one panel per banner column for bar, column and line ($name)',
    ({ series, groups }) => {
      for (const kind of ['Bar', 'Horizontal', 'Line'] as const) {
        const { container, unmount } = render(<TableBars series={series} />);
        pick(kind);
        pick('Small multiples');
        const grid = container.querySelector('[data-small-multiples]');
        expect(grid).not.toBeNull();
        expect(grid?.getAttribute('data-small-multiples')).toBe(String(groups.length));
        const charts = Array.from(container.querySelectorAll('svg[data-chart-kind]'));
        expect(charts).toHaveLength(groups.length);
        const titles = charts.flatMap(svg =>
          Array.from(svg.querySelectorAll('text')).map(node => node.textContent || '')
        );
        for (const group of groups) {
          expect(titles.some(text => text.includes(group))).toBe(true);
        }
        unmount();
      }
    }
  );

  it.each([
    ['London', 'South East', 'North West', 'Scotland'],
    ['North', 'Midlands', 'South', 'London'],
    ['Yorkshire', 'Wales', 'Northern Ireland'],
  ])('draws the whole UK on each map panel (%s)', (...groups) => {
    const series = banner(
      [
        ['Satisfied', groups.map((_, index) => 40 + index)],
        ['Dissatisfied', groups.map((_, index) => 20 + index)],
      ],
      groups
    );
    const { container, unmount } = render(<TableBars series={series} />);
    pick('Map');
    pick('Small multiples');
    const panels = Array.from(container.querySelectorAll('svg[data-chart-kind="map"]'));
    expect(panels).toHaveLength(groups.length);
    for (const panel of panels) {
      expect(panel.querySelectorAll('[data-map-region]').length).toBeGreaterThan(1);
    }
    unmount();
  });

  it('keeps Small multiples off until there are two groups (single-row means can split)', () => {
    const { unmount } = render(
      <TableBars series={banner([['Only', [10, 20]]], ['East', 'West'])} />
    );
    // One metric × two banner columns (means-table shape) can split (TEN-146 C14).
    expect(screen.getByRole('button', { name: 'Small multiples' })).not.toBeDisabled();
    unmount();

    const oneCol = render(
      <TableBars
        series={banner(
          [
            ['A', [10]],
            ['B', [20]],
          ],
          ['Only']
        )}
      />
    );
    expect(screen.getByRole('button', { name: 'Small multiples' })).toBeDisabled();
    oneCol.unmount();

    render(
      <TableBars
        series={banner(
          [
            ['A', [10, 20]],
            ['B', [30, 40]],
          ],
          ['East', 'West']
        )}
      />
    );
    const toggle = screen.getByRole('button', { name: 'Small multiples' });
    expect(toggle).not.toBeDisabled();
    pick('Small multiples');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('TableBars data labels and annotations persist', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  const cases = [
    {
      key: 'run-north',
      series: single([
        ['North', 41.2],
        ['South', 33.8],
      ]),
      note: 'North is ahead.',
      labelDecimals: 2 as const,
      labelPosition: 'inside' as const,
      positionLabel: 'Inside',
    },
    {
      key: 'table:likert-1',
      series: single([
        ['Disagree', 12],
        ['Neutral', 20],
        ['Agree', 68],
      ]),
      note: 'Most agree.',
      labelDecimals: 0 as const,
      labelPosition: 'centre' as const,
      positionLabel: 'Centre',
    },
    {
      key: 'run-funnel-aware',
      series: single([
        ['Aware', 80.55],
        ['Tried', 44.1],
        ['Buy', 18.2],
      ]),
      note: 'Funnel note.',
      labelDecimals: 1 as const,
      labelPosition: 'outside' as const,
      positionLabel: 'Outside',
    },
  ];

  it.each(cases)(
    'restores data labels, position, decimals and annotation after remount ($key)',
    async ({ key, series, note, labelDecimals, labelPosition, positionLabel }) => {
      const { saveChartViewSettings } = await import('@/lib/chart-view-settings');
      saveChartViewSettings(key, {
        dataLabels: true,
        labelPosition,
        labelDecimals,
        annotation: note,
      });
      const { container, unmount } = render(<TableBars series={series} settingsKey={key} />);
      expect(await screen.findByDisplayValue(note)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Data labels' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(screen.getByRole('combobox', { name: 'Data label position' }).textContent).toContain(
        positionLabel
      );
      expect(screen.getByRole('combobox', { name: 'Data label decimals' }).textContent).toContain(
        String(labelDecimals)
      );
      expect(container.querySelector('[data-chart-annotation]')?.textContent).toBe(note);
      expect(
        container.querySelector('svg[data-chart-kind]')?.getAttribute('data-label-decimals')
      ).toBe(String(labelDecimals));
      unmount();
    }
  );

  it('writes annotation and data-label choices so a later mount can reload them', async () => {
    const key = 'run-write-back';
    const series = single([
      ['One', 25],
      ['Two', 75],
    ]);
    const { container, unmount } = render(<TableBars series={series} settingsKey={key} />);
    pick('Data labels');
    fireEvent.change(screen.getByRole('textbox', { name: 'Chart annotation' }), {
      target: { value: 'Saved for the next visit.' },
    });
    expect(container.querySelector('[data-chart-annotation]')?.textContent).toBe(
      'Saved for the next visit.'
    );
    await screen.findByDisplayValue('Saved for the next visit.');
    unmount();
    const { loadChartViewSettings } = await import('@/lib/chart-view-settings');
    expect(loadChartViewSettings(key)).toMatchObject({
      dataLabels: true,
      annotation: 'Saved for the next visit.',
      labelPosition: 'outside',
      labelDecimals: 1,
    });
  });
});

describe('TableBars error bars and trend line', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  const withStats = (rows: [string, number, number][], column = 'Total'): BannerChartSeries[] =>
    rows.map(([label, value, n]) => ({
      label,
      values: [{ name: column, value, n, ciLow: value - 5, ciHigh: value + 5 }],
    }));

  it.each([
    {
      name: 'three brands',
      key: 'run-ci-brands',
      series: withStats([
        ['Alpha', 71, 200],
        ['Beta', 58, 180],
        ['Gamma', 42, 160],
      ]),
    },
    {
      name: 'yes no',
      key: 'run-ci-yesno',
      series: withStats([
        ['Yes', 33, 90],
        ['No', 67, 90],
      ]),
    },
    {
      name: 'likert',
      key: 'run-ci-likert',
      series: withStats([
        ['Disagree', 12, 110],
        ['Neutral', 20, 110],
        ['Agree', 68, 110],
      ]),
    },
  ])('shows CI whiskers on bars when Error bars is 95% CI ($name)', async ({ key, series }) => {
    const { saveChartViewSettings } = await import('@/lib/chart-view-settings');
    saveChartViewSettings(key, { errorBars: 'ci' });
    const { container, unmount } = render(<TableBars series={series} settingsKey={key} />);
    expect(await screen.findByRole('combobox', { name: 'Error bars' })).toHaveTextContent('95% CI');
    await waitFor(() => {
      expect(container.querySelector('svg[data-chart-kind]')?.getAttribute('data-error-bars')).toBe(
        'on'
      );
    });
    expect(container.querySelectorAll('[data-chart-error-bar]').length).toBe(series.length);
    unmount();
  });

  it.each([
    {
      name: 'four waves',
      key: 'run-trend-waves',
      series: withStats([
        ['W1', 10, 80],
        ['W2', 20, 80],
        ['W3', 30, 80],
        ['W4', 40, 80],
      ]),
    },
    {
      name: 'three markets',
      key: 'run-trend-markets',
      series: withStats([
        ['UK', 40, 120],
        ['US', 45, 140],
        ['DE', 50, 100],
      ]),
    },
    {
      name: 'spiky',
      key: 'run-trend-spiky',
      series: withStats([
        ['A', 12, 60],
        ['B', 70, 60],
        ['C', 14, 60],
      ]),
    },
  ])('draws a linear trend on a line chart ($name)', async ({ key, series }) => {
    const { saveChartViewSettings } = await import('@/lib/chart-view-settings');
    saveChartViewSettings(key, { trendLine: 'linear' });
    const { container, unmount } = render(<TableBars series={series} settingsKey={key} />);
    pick('Line');
    expect(await screen.findByRole('combobox', { name: 'Trend test' })).toHaveTextContent('Linear');
    await waitFor(() => {
      expect(container.querySelector('svg[data-chart-kind]')?.getAttribute('data-trend-line')).toBe(
        'on'
      );
    });
    expect(container.querySelector('polyline[data-trend-line="linear"]')).toBeTruthy();
    unmount();
  });

  it('restores error bars and trend after remount', async () => {
    const key = 'run-error-trend';
    const { saveChartViewSettings } = await import('@/lib/chart-view-settings');
    saveChartViewSettings(key, { errorBars: 'ci', trendLine: 'ma' });
    const series = withStats([
      ['One', 20, 50],
      ['Two', 40, 50],
      ['Three', 60, 50],
    ]);
    const { container, unmount } = render(<TableBars series={series} settingsKey={key} />);
    expect(await screen.findByRole('combobox', { name: 'Error bars' })).toHaveTextContent('95% CI');
    await waitFor(() => {
      expect(container.querySelector('svg[data-chart-kind]')?.getAttribute('data-error-bars')).toBe(
        'on'
      );
    });
    pick('Line');
    expect(await screen.findByRole('combobox', { name: 'Trend test' })).toHaveTextContent(
      'Moving avg'
    );
    await waitFor(() => {
      expect(container.querySelector('polyline[data-trend-line="ma"]')).toBeTruthy();
    });
    unmount();
  });

  it('keeps Error bars off the control strip for pie charts', () => {
    const series = withStats([
      ['A', 40, 50],
      ['B', 60, 50],
    ]);
    render(<TableBars series={series} />);
    expect(screen.getByRole('combobox', { name: 'Error bars' })).toBeTruthy();
    pick('Pie');
    expect(screen.queryByRole('combobox', { name: 'Error bars' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Trend test' })).toBeNull();
  });

  it.each([
    {
      name: 'rare dissatisfaction by region',
      series: [
        {
          label: 'Very dissatisfied',
          values: [
            { name: 'North', value: 2, n: 2, columnBase: 80 },
            { name: 'South', value: 4, n: 3, columnBase: 85 },
          ],
        },
        {
          label: 'Satisfied',
          values: [
            { name: 'North', value: 55, n: 44, columnBase: 80 },
            { name: 'South', value: 50, n: 42, columnBase: 85 },
          ],
        },
      ] as BannerChartSeries[],
    },
    {
      name: 'low share theme by wave',
      series: [
        {
          label: 'Price',
          values: [
            { name: 'W1', value: 3, n: 2, columnBase: 90 },
            { name: 'W2', value: 5, n: 4, columnBase: 95 },
          ],
        },
        {
          label: 'Taste',
          values: [
            { name: 'W1', value: 40, n: 36, columnBase: 90 },
            { name: 'W2', value: 38, n: 36, columnBase: 95 },
          ],
        },
      ] as BannerChartSeries[],
    },
    {
      name: 'weighted effective base',
      series: [
        {
          label: 'Yes',
          values: [{ name: 'Total', value: 6, n: 2, columnBase: 70, effectiveBase: 55 }],
        },
        {
          label: 'No',
          values: [{ name: 'Total', value: 94, n: 66, columnBase: 70, effectiveBase: 55 }],
        },
      ] as BannerChartSeries[],
    },
  ])('CI whiskers stay on 0–100 using the column base ($name)', async ({ series }) => {
    const key = `run-ci-clamp-${series[0]?.label}`;
    const { saveChartViewSettings } = await import('@/lib/chart-view-settings');
    saveChartViewSettings(key, { errorBars: 'ci' });
    const { container, unmount } = render(<TableBars series={series} settingsKey={key} />);
    expect(await screen.findByRole('combobox', { name: 'Error bars' })).toHaveTextContent('95% CI');
    await waitFor(() => {
      expect(container.querySelector('svg[data-chart-kind]')?.getAttribute('data-error-bars')).toBe(
        'on'
      );
    });
    expect(container.querySelectorAll('[data-chart-error-bar]').length).toBeGreaterThan(0);
    // Axis must not open below 0 for a percent chart with a rare cell.
    const ticks = Array.from(container.querySelectorAll('text')).map(
      node => node.textContent || ''
    );
    expect(ticks.some(text => /^-/.test(text.trim()))).toBe(false);
    unmount();
  });
});

describe('TableBars pie names the column', () => {
  it.each([
    {
      name: 'satisfaction × region',
      title: 'Satisfaction',
      series: [
        {
          label: 'Satisfied',
          values: [
            { name: 'North', value: 40 },
            { name: 'London', value: 55 },
          ],
        },
        {
          label: 'Dissatisfied',
          values: [
            { name: 'North', value: 20 },
            { name: 'London', value: 12 },
          ],
        },
      ] as BannerChartSeries[],
      want: 'Satisfaction · North',
    },
    {
      name: 'awareness × wave',
      title: 'Awareness',
      series: [
        {
          label: 'Aware',
          values: [
            { name: 'Wave 1', value: 50 },
            { name: 'Wave 2', value: 54 },
          ],
        },
        {
          label: 'Unaware',
          values: [
            { name: 'Wave 1', value: 50 },
            { name: 'Wave 2', value: 46 },
          ],
        },
      ] as BannerChartSeries[],
      want: 'Awareness · Wave 1',
    },
    {
      name: 'prefer × gender',
      title: 'Preference',
      series: [
        {
          label: 'Yes',
          values: [
            { name: 'Men', value: 48 },
            { name: 'Women', value: 52 },
          ],
        },
        {
          label: 'No',
          values: [
            { name: 'Men', value: 52 },
            { name: 'Women', value: 48 },
          ],
        },
      ] as BannerChartSeries[],
      want: 'Preference · Men',
    },
  ])('shows $want on a single pie ($name)', ({ title, series, want }) => {
    const { container } = render(<TableBars series={series} title={title} />);
    pick('Pie');
    expect(container.querySelector('[data-chart-kind="pie"]')).toBeTruthy();
    expect(container.textContent).toContain(want);
  });
});

describe('TableBars secondary Y, end labels and conditional colour', () => {
  const multiGroup = (rows: [string, ...number[]][], cols: string[]): BannerChartSeries[] =>
    rows.map(([label, ...vals]) => ({
      label,
      values: cols.map((name, index) => ({
        name,
        value: vals[index] ?? 0,
        n: 80 + index * 5,
      })),
    }));

  it.each([
    {
      name: 'two regions',
      key: 'run-sec-y-regions',
      series: multiGroup(
        [
          ['Aware', 50, 55, 60],
          ['Mean', 2.5, 2.8, 3.1],
        ],
        ['W1', 'W2', 'W3']
      ),
    },
    {
      name: 'three brands',
      key: 'run-sec-y-brands',
      series: multiGroup(
        [
          ['Alpha', 40, 42],
          ['Beta', 10, 12],
          ['Gamma', 1, 2],
        ],
        ['North', 'South']
      ),
    },
    {
      name: 'share vs index',
      key: 'run-sec-y-index',
      series: multiGroup(
        [
          ['Share', 20, 30, 25, 35],
          ['Index', 90, 110, 95, 120],
        ],
        ['Q1', 'Q2', 'Q3', 'Q4']
      ),
    },
  ])('shows secondary Y and end labels on a multi-series line ($name)', async ({ key, series }) => {
    const { saveChartViewSettings } = await import('@/lib/chart-view-settings');
    saveChartViewSettings(key, {
      secondaryY: true,
      endPointLabels: true,
      conditionalColour: 'above_mean',
    });
    const { container, unmount } = render(<TableBars series={series} settingsKey={key} />);
    pick('Line');
    expect(await screen.findByRole('button', { name: 'Secondary Y' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: 'End labels' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('combobox', { name: 'Conditional colour' })).toHaveTextContent(
      'Above mean'
    );
    await waitFor(() => {
      const svg = container.querySelector('svg[data-chart-kind]');
      expect(svg?.getAttribute('data-secondary-y')).toBe('on');
      expect(svg?.getAttribute('data-end-point-labels')).toBe('on');
      expect(svg?.getAttribute('data-conditional-colour')).toBe('above_mean');
    });
    expect(container.querySelectorAll('[data-chart-end-label]').length).toBe(series.length);
    unmount();
  });

  it('restores secondary Y, end labels and conditional colour after remount', async () => {
    const key = 'run-axis-settings';
    const { saveChartViewSettings } = await import('@/lib/chart-view-settings');
    saveChartViewSettings(key, {
      secondaryY: true,
      endPointLabels: true,
      conditionalColour: 'traffic',
    });
    const series = multiGroup(
      [
        ['East', 10, 20, 30],
        ['West', 40, 50, 60],
      ],
      ['A', 'B', 'C']
    );
    const { unmount } = render(<TableBars series={series} settingsKey={key} />);
    pick('Line');
    expect(await screen.findByRole('button', { name: 'Secondary Y' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('combobox', { name: 'Conditional colour' })).toHaveTextContent(
      'Traffic'
    );
    unmount();
  });

  it('keeps Secondary Y off the strip until the line has two series', () => {
    const series = multiGroup([['Only', 10, 20, 30]], ['W1', 'W2', 'W3']);
    render(<TableBars series={series} />);
    pick('Line');
    expect(screen.queryByRole('button', { name: 'Secondary Y' })).toBeNull();
    expect(screen.getByRole('button', { name: 'End labels' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Conditional colour' })).toBeTruthy();
  });
});

describe('TableBars density legend, pie block and map shade-by', () => {
  it.each([
    {
      name: 'spend × age',
      series: banner(
        [
          ['0', [8, 4, 2]],
          ['10', [12, 10, 6]],
          ['20', [18, 16, 10]],
          ['40', [14, 20, 18]],
        ],
        ['18-34', '35-54', '55+']
      ),
      groups: ['18-34', '35-54', '55+'],
    },
    {
      name: 'score × wave',
      series: banner(
        [
          ['1', [10, 8]],
          ['3', [20, 18]],
          ['5', [40, 36]],
          ['7', [18, 22]],
          ['9', [12, 16]],
        ],
        ['Wave 1', 'Wave 2']
      ),
      groups: ['Wave 1', 'Wave 2'],
    },
    {
      name: 'minutes × region',
      series: banner(
        [
          ['5', [22, 18, 14]],
          ['15', [30, 28, 24]],
          ['30', [28, 32, 30]],
          ['60', [20, 22, 32]],
        ],
        ['North', 'Midlands', 'South']
      ),
      groups: ['North', 'Midlands', 'South'],
    },
  ])('shows a density legend naming every group for $name', ({ series, groups }) => {
    const { container, unmount } = render(<TableBars series={series} />);
    pick('Density');
    expect(container.querySelector('[data-chart-kind="density"]')).toBeTruthy();
    expect(container.querySelector('[data-chart-legend="series"]')).toBeTruthy();
    for (const group of groups) {
      expect(container.querySelector(`[data-density-curve="${group}"]`)).toBeTruthy();
    }
    const legend = screen.getByRole('button', { name: 'Legend' });
    expect(legend).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(legend);
    expect(legend).toHaveAttribute('aria-pressed', 'false');
    expect(container.querySelector('[data-chart-legend="series"]')).toBeNull();
    unmount();
  });

  it.each([
    {
      name: 'twenty spend bins',
      series: banner(
        Array.from(
          { length: 20 },
          (_, i) => [String(i * 5), [2 + (i % 3), 3 + (i % 2)]] as [string, number[]]
        ),
        ['18-34', '35-54']
      ),
    },
    {
      name: 'currency amounts',
      series: banner(
        Array.from({ length: 15 }, (_, i) => [`£${(i + 1) * 4}`, [1, 2]] as [string, number[]]),
        ['Under 40', '40+']
      ),
    },
    {
      name: 'decimal scores',
      series: banner(
        Array.from(
          { length: 16 },
          (_, i) => [(1 + i * 0.5).toFixed(1), [4, 5, 3]] as [string, number[]]
        ),
        ['A', 'B', 'C']
      ),
    },
  ])('disables pie/funnel/word cloud/map for high-cardinality numeric $name', ({ series }) => {
    const { unmount } = render(<TableBars series={series} />);
    for (const name of [
      'Pie',
      'Donut',
      'Clustered pie',
      'Funnel',
      'Word cloud',
      'Map',
      '100%',
      '100% area',
    ]) {
      const button = screen.getByRole('button', { name });
      expect(button).toBeDisabled();
      expect(button.getAttribute('title') || '').toMatch(/numeric|places|categories/i);
    }
    expect(screen.getByRole('button', { name: 'Density' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bar' })).not.toBeDisabled();
    unmount();
  });

  it.each([
    {
      name: 'means spend by region',
      series: [
        {
          label: 'Monthly spend',
          valueKind: 'mean' as const,
          values: [
            { name: 'North', value: 33.7, sd: 12, n: 154 },
            { name: 'Midlands', value: 31.6, sd: 11, n: 131 },
            { name: 'London', value: 40.2, sd: 14, n: 249 },
          ],
        },
      ],
    },
    {
      name: 'score by age',
      series: [
        {
          label: 'Score',
          valueKind: 'mean' as const,
          values: [
            { name: '18-34', value: 3.2, sd: 0.9 },
            { name: '35-54', value: 3.8, sd: 1.1 },
            { name: '55+', value: 4.1, sd: 0.8 },
          ],
        },
      ],
    },
    {
      name: 'weighted currency',
      series: [
        {
          label: 'Spend',
          valueKind: 'mean' as const,
          values: [
            { name: 'A', value: 12.5, sd: 3 },
            { name: 'B', value: 18, sd: 4 },
            { name: 'C', value: 9.1, sd: 2.5 },
          ],
        },
      ],
    },
  ])(
    'means tables keep Map only for places and block funnel/word cloud for $name',
    ({ name, series }) => {
      const { container, unmount } = render(
        <TableBars series={withRecordedDistributions(series)} />
      );
      for (const kind of ['Funnel', 'Word cloud', 'Pie', 'Donut', '100%', '100% area']) {
        expect(screen.getByRole('button', { name: kind })).toBeDisabled();
      }
      if (name === 'means spend by region') {
        expect(screen.getByRole('button', { name: 'Map' })).not.toBeDisabled();
      } else {
        expect(screen.getByRole('button', { name: 'Map' })).toBeDisabled();
      }
      expect(screen.getByRole('button', { name: 'Density' })).not.toBeDisabled();
      expect(screen.getByRole('button', { name: 'Bar' })).not.toBeDisabled();
      // Default bar plots the means, never a fake percent axis.
      expect(container.querySelector('[data-chart-kind]')).toBeTruthy();
      const axisBits = Array.from(container.querySelectorAll('text')).map(
        node => node.textContent || ''
      );
      expect(axisBits.join(' ')).not.toMatch(/\bPercent\b/i);
      unmount();
    }
  );

  it.each([
    {
      name: 'GBP spend with Total',
      axisLabel: 'Monthly spend on coffee out of home (GBP)',
      series: [
        {
          label: 'Mean',
          valueKind: 'mean' as const,
          values: [
            { name: 'Total', value: 36.5, n: 800 },
            { name: 'North', value: 33.7, n: 154 },
            { name: 'Midlands', value: 31.6, n: 131 },
          ],
        },
      ],
      unit: '£',
    },
    {
      name: 'USD basket with Total',
      axisLabel: 'Average basket (USD)',
      series: [
        {
          label: 'Mean',
          valueKind: 'mean' as const,
          values: [
            { name: 'Total', value: 48.0, n: 400 },
            { name: 'East', value: 44.0, n: 180 },
            { name: 'West', value: 52.0, n: 220 },
          ],
        },
      ],
      unit: '$',
    },
    {
      name: 'EUR fare with Total',
      axisLabel: 'Ticket fare (EUR)',
      series: [
        {
          label: 'Mean',
          valueKind: 'mean' as const,
          values: [
            { name: 'Total', value: 22.0, n: 200 },
            { name: 'A', value: 19.5, n: 90 },
            { name: 'B', value: 24.1, n: 110 },
          ],
        },
      ],
      unit: '€',
    },
  ])(
    'Charts → Bar shows Total and unit axis for $name (TEN-146 C15)',
    ({ series, axisLabel, unit }) => {
      const { container, unmount } = render(
        <TableBars series={series} axisLabel={axisLabel} title="Means table" />
      );
      pick('Bar');
      const text = Array.from(container.querySelectorAll('text'))
        .map(node => node.textContent || '')
        .join(' ');
      expect(text).toContain('Total');
      expect(text).toContain(unit);
      expect(text).not.toMatch(/\bPercent\b/i);
      expect(text).not.toMatch(/standard deviation/i);
      unmount();
    }
  );

  it.each([
    {
      name: 'means nested Region × Gender × Age',
      series: [
        {
          label: 'Mean',
          valueKind: 'mean' as const,
          values: [
            { name: 'North × Male × 18-34', value: 38.5, n: 20 },
            { name: 'North × Male × 35-54', value: 30.0, n: 30 },
            { name: 'North × Female × 18-34', value: 28.0, n: 50 },
            { name: 'London × Male × 18-34', value: 51.2, n: 40 },
            { name: 'London × Female × 35-54', value: 40.0, n: 60 },
          ],
        },
      ],
      want: { North: 30.7, London: 44.48 },
      firstLeaf: { North: 38.5, London: 51.2 },
    },
    {
      name: 'means nested South / Wales',
      series: [
        {
          label: 'Mean',
          valueKind: 'mean' as const,
          values: [
            { name: 'South × Young', value: 10, n: 40 },
            { name: 'South × Older', value: 20, n: 60 },
            { name: 'Wales × Young', value: 6, n: 25 },
            { name: 'Wales × Older', value: 12, n: 25 },
          ],
        },
      ],
      want: { South: 16, Wales: 9 },
      firstLeaf: { South: 10, Wales: 6 },
    },
    {
      name: 'means nested Midlands cells',
      series: [
        {
          label: 'Mean',
          valueKind: 'mean' as const,
          values: [
            { name: 'Midlands × Male', value: 40, n: 50 },
            { name: 'Midlands × Female', value: 20, n: 50 },
            { name: 'Scotland & Wales × Male', value: 35, n: 30 },
            { name: 'Scotland & Wales × Female', value: 25, n: 70 },
          ],
        },
      ],
      want: { Midlands: 30, 'Scotland & Wales': 28 },
      firstLeaf: { Midlands: 40, 'Scotland & Wales': 35 },
    },
  ])(
    'Charts → Map uses region-level means for $name (TEN-146 C11)',
    ({ series, want, firstLeaf }) => {
      const { container, unmount } = render(<TableBars series={series} title="Nested means" />);
      pick('Map');
      expect(container.querySelector('[data-chart-kind="map"]')).toBeTruthy();
      for (const [region, value] of Object.entries(want)) {
        const mark = container.querySelector(`[data-map-region="${region}"]`);
        expect(mark).toBeTruthy();
        expect(Number(mark?.getAttribute('data-map-value'))).toBeCloseTo(value, 5);
        expect(Number(mark?.getAttribute('data-map-value'))).not.toBe(
          firstLeaf[region as keyof typeof firstLeaf]
        );
      }
      // Nested leaf labels must not appear as map regions.
      expect(container.querySelector('[data-map-region*="×"]')).toBeNull();
      unmount();
    }
  );

  it.each([
    {
      name: 'decimal spend amounts',
      amounts: [1.7, 2.56, 2.69, 2.93, 5.1, 8.2, 10.5, 12, 14.25, 18, 22.5, 30, 40],
      columns: [
        { id: 'north', name: 'North' },
        { id: 'midlands', name: 'Midlands' },
        { id: 'london', name: 'London' },
      ],
    },
    {
      name: 'currency ticks',
      amounts: [4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52],
      columns: [
        { id: 'a', name: 'Group A' },
        { id: 'b', name: 'Group B' },
      ],
      prefix: '£',
    },
    {
      name: 'integer scores',
      amounts: [10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32],
      columns: [
        { id: 'w1', name: 'Wave 1' },
        { id: 'w2', name: 'Wave 2' },
      ],
    },
  ])(
    'Charts → Bar from a legacy exploded $name book plots the mean',
    ({ amounts, columns, prefix }) => {
      const book = {
        banner_columns: columns.map(column => ({ id: column.id, label: column.name })),
        rows: amounts.map((amount, index) => ({
          id: `v${index}`,
          label: `${prefix || ''}${amount}`,
          kind: 'value',
          cells: columns.map(column => ({
            banner_id: column.id,
            percent: 100 / amounts.length,
            unweighted_n: 5,
            column_unweighted_n: 100,
          })),
        })),
      };
      const series = chartSeriesFromBook(book);
      expect(series).toHaveLength(1);
      expect(series[0]?.valueKind).toBe('mean');
      const want = amounts.reduce((a, b) => a + b, 0) / amounts.length;
      expect(series[0]!.values.every(item => Math.abs(item.value - want) < 1e-6)).toBe(true);
      expect(series[0]!.values.every(item => item.value !== 100)).toBe(true);

      const { container, unmount } = render(<TableBars series={series} />);
      pick('Bar');
      expect(container.querySelector('[data-chart-kind]')).toBeTruthy();
      const axisBits = Array.from(container.querySelectorAll('text')).map(
        node => node.textContent || ''
      );
      expect(axisBits.join(' ')).not.toMatch(/\bPercent\b/i);
      expect(screen.getByRole('button', { name: 'Pie' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Density' })).toBeDisabled();
      unmount();
    }
  );

  it.each([
    {
      name: 'UK regions',
      series: banner(
        [
          ['North', [22, 20]],
          ['Midlands', [18, 19]],
          ['South', [24, 23]],
          ['London', [20, 21]],
          ['Scotland & Wales', [16, 17]],
        ],
        ['Male', 'Female']
      ),
    },
    {
      name: 'satisfaction Likert',
      series: banner(
        [
          ['Very dissatisfied', [4, 5]],
          ['Dissatisfied', [10, 11]],
          ['Neutral', [20, 18]],
          ['Satisfied', [40, 38]],
          ['Very satisfied', [26, 28]],
        ],
        ['North', 'South']
      ),
    },
    {
      name: 'brand consideration',
      series: banner(
        [
          ['Brew & Co', [40, 35]],
          ['Bean Street', [30, 28]],
          ['Daily Grind', [20, 22]],
          ['Other', [10, 15]],
        ],
        ['Aware', 'Prefer']
      ),
    },
  ])('disables density and violin for categorical $name', ({ series }) => {
    const { unmount } = render(<TableBars series={series} />);
    for (const name of ['Density', 'Violin']) {
      const button = screen.getByRole('button', { name });
      expect(button).toBeDisabled();
      expect(button.getAttribute('title') || '').toMatch(/numeric|categorical/i);
    }
    expect(screen.getByRole('button', { name: 'Bar' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Radar' })).not.toBeDisabled();
    unmount();
  });

  it.each([
    {
      name: 'satisfaction × coarse UK',
      series: banner(
        [
          ['Very dissatisfied', [4, 5, 3, 2, 4]],
          ['Dissatisfied', [10, 12, 9, 8, 11]],
          ['Neutral', [20, 18, 22, 16, 19]],
          ['Satisfied', [40, 38, 42, 44, 36]],
          ['Very satisfied', [26, 27, 24, 30, 30]],
        ],
        ['North', 'Midlands', 'South', 'London', 'Scotland & Wales']
      ),
      focus: 'Satisfied',
      places: ['North', 'Midlands', 'South', 'London', 'Scotland & Wales'],
    },
    {
      name: 'yes/no × nations',
      series: banner(
        [
          ['Yes', [55, 48, 42]],
          ['No', [45, 52, 58]],
        ],
        ['London', 'North', 'South']
      ),
      focus: 'Yes',
      places: ['London', 'North', 'South'],
    },
    {
      name: 'NPS bands × markets',
      series: banner(
        [
          ['Promoters', [40, 35, 30]],
          ['Passives', [30, 32, 28]],
          ['Detractors', [30, 33, 42]],
        ],
        ['Midlands', 'Scotland & Wales', 'South']
      ),
      focus: 'Promoters',
      places: ['Midlands', 'Scotland & Wales', 'South'],
    },
  ])('shades map regions by Shade by answer for $name', async ({ series, focus, places }) => {
    Element.prototype.scrollIntoView = jest.fn();
    const { container, unmount } = render(<TableBars series={series} />);
    pick('Map');
    expect(container.querySelector('[data-chart-kind="map"]')).toBeTruthy();
    const shade = screen.getByRole('combobox', { name: 'Map shade answer' });
    expect(shade).toBeTruthy();
    fireEvent.click(shade);
    fireEvent.click(await screen.findByRole('option', { name: focus }));
    await waitFor(() => {
      expect(container.querySelector('[data-map-outline="uk"]')).toBeTruthy();
      for (const place of places) {
        expect(container.querySelector(`[data-map-legend-item="${place}"]`)).toBeTruthy();
      }
      expect(container.querySelectorAll('[data-map-matched="1"]').length).toBeGreaterThan(0);
    });
    unmount();
  });
});

describe('TableBars TEN-146 C14 families', () => {
  const meansByRegion: BannerChartSeries[] = [
    {
      label: 'Monthly spend',
      valueKind: 'mean',
      values: [
        { name: 'North', value: 33.7, sd: 12, n: 154 },
        { name: 'Midlands', value: 31.6, sd: 11, n: 131 },
        { name: 'London', value: 40.2, sd: 14, n: 249 },
      ],
    },
  ];

  const shareByGender: BannerChartSeries[] = [
    {
      label: 'Coffee quality',
      values: [
        { name: 'Women', value: 62, letter: 'A', n: 80 },
        { name: 'Men', value: 48, n: 70 },
      ],
    },
    {
      label: 'Friendly staff',
      values: [
        { name: 'Women', value: 55, n: 80 },
        { name: 'Men', value: 51, n: 70 },
      ],
    },
    {
      label: 'Value for money',
      values: [
        { name: 'Women', value: 41, n: 80 },
        { name: 'Men', value: 44, letter: 'B', n: 70 },
      ],
    },
  ];

  it.each([
    { name: 'means spend', series: meansByRegion },
    {
      name: 'score by age',
      series: [
        {
          label: 'Score',
          valueKind: 'mean' as const,
          values: [
            { name: '18-34', value: 3.2, sd: 0.9 },
            { name: '35-54', value: 3.8, sd: 1.1 },
            { name: '55+', value: 4.1, sd: 0.8 },
          ],
        },
      ],
    },
    {
      name: 'weighted currency',
      series: [
        {
          label: 'Spend',
          valueKind: 'mean' as const,
          values: [
            { name: 'A', value: 12.5, sd: 3 },
            { name: 'B', value: 18, sd: 4 },
          ],
        },
      ],
    },
  ])('offers Histogram and Box and splits small multiples for $name', ({ series }) => {
    const { container, unmount } = render(<TableBars series={withRecordedDistributions(series)} />);
    expect(screen.getByRole('button', { name: 'Histogram' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Box' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Pie' })).toBeDisabled();
    pick('Box');
    expect(container.querySelector('[data-chart-kind="boxplot"]')).toBeTruthy();
    const multiples = screen.getByRole('button', { name: 'Small multiples' });
    expect(multiples).not.toBeDisabled();
    fireEvent.click(multiples);
    expect(container.querySelector('[data-small-multiples]')).toBeTruthy();
    unmount();
  });

  it.each([
    { name: 'attributes by gender', series: shareByGender },
    {
      name: 'visit frequency',
      series: [
        {
          label: 'Weekly+',
          values: [
            { name: 'London', value: 62, letter: 'A' },
            { name: 'North', value: 41 },
          ],
        },
        {
          label: 'Monthly',
          values: [
            { name: 'London', value: 28 },
            { name: 'North', value: 35, letter: 'B' },
          ],
        },
      ],
    },
    {
      name: 'theme shares',
      series: [
        {
          label: 'Price',
          values: [
            { name: 'Yes', value: 22 },
            { name: 'No', value: 18 },
          ],
        },
        {
          label: 'Taste',
          values: [
            { name: 'Yes', value: 40 },
            { name: 'No', value: 33 },
          ],
        },
      ],
    },
  ])('offers Pictograph, Dot and Snake with tests for $name', async ({ series }) => {
    const { container, unmount } = render(<TableBars series={series} />);
    pick('Pictograph');
    expect(container.querySelector('[data-chart-kind="pictograph"]')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Pictograph style' })).toBeTruthy();
    pick('Dot');
    expect(container.querySelector('[data-chart-kind="dot"]')).toBeTruthy();
    pick('Snake');
    expect(container.querySelector('[data-chart-kind="snake"]')).toBeTruthy();
    unmount();
  });

  it('draws a cup for pictograph rows below the mean', () => {
    const series = single([
      ['Low', 10],
      ['High', 40],
    ]);
    const { container, unmount } = render(<TableBars series={series} />);
    pick('Pictograph');
    expect(container.querySelector('[data-pictograph-shape="cup"]')).toBeNull();
    pick('Icons follow the value');
    const low = container.querySelector('[data-pictograph-row="Low"]');
    const high = container.querySelector('[data-pictograph-row="High"]');
    expect(low?.querySelector('[data-pictograph-shape="cup"]')).toBeTruthy();
    expect(high?.querySelector('[data-pictograph-shape="cup"]')).toBeNull();
    unmount();
  });

  it('splits a means histogram into one panel per group', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'Hours',
        valueKind: 'mean',
        values: [
          { name: 'Early', value: 6.8, sd: 1.1 },
          { name: 'Late', value: 8.1, sd: 1.4 },
          { name: 'Night', value: 7.2, sd: 1.0 },
        ],
      },
    ];
    const { container, unmount } = render(<TableBars series={withRecordedDistributions(series)} />);
    pick('Histogram');
    fireEvent.click(screen.getByRole('button', { name: 'Small multiples' }));
    expect(
      container.querySelector('[data-small-multiples]')?.getAttribute('data-small-multiples')
    ).toBe('3');
    expect(container.querySelectorAll('[data-chart-kind="histogram"]')).toHaveLength(3);
    unmount();
  });

  it('blocks 100% stacked charts on a means table so the axis stays the mean', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'Monthly spend',
        valueKind: 'mean',
        values: [
          { name: 'North', value: 33.7, sd: 12, n: 154 },
          { name: 'Midlands', value: 31.6, sd: 11, n: 131 },
          { name: 'London', value: 40.2, sd: 14, n: 249 },
        ],
      },
    ];
    const { container, unmount } = render(
      <TableBars series={series} axisLabel="Monthly spend (GBP)" />
    );
    for (const kind of ['100%', '100% area']) {
      const button = screen.getByRole('button', { name: kind });
      expect(button).toBeDisabled();
      expect(button.getAttribute('title') || '').toMatch(/means/i);
    }
    const axisBits = Array.from(container.querySelectorAll('text')).map(
      node => node.textContent || ''
    );
    expect(axisBits.join(' ')).not.toMatch(/\bPercent\b/i);
    expect(axisBits.join(' ')).toMatch(/33\.7|Monthly spend/);
    unmount();
  });

  it('maps means without Total and keeps one decimal on the region label', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'Mean',
        valueKind: 'mean',
        values: [
          { name: 'Total', value: 36.5, sd: 12, n: 800 },
          { name: 'North', value: 33.7, sd: 11, n: 154 },
          { name: 'Midlands', value: 31.6, sd: 10, n: 131 },
          { name: 'London', value: 40.2, sd: 14, n: 249 },
        ],
      },
    ];
    const { container, unmount } = render(
      <TableBars
        series={series}
        title="Monthly spend by Region"
        axisLabel="Monthly spend on coffee out of home (GBP)"
      />
    );
    pick('Map');
    expect(container.querySelector('[data-map-legend-item="Total"]')).toBeNull();
    expect(container.querySelector('[data-map-label="North"]')?.textContent || '').toMatch(/33\.7/);
    expect(container.querySelector('[data-map-legend-item="North"]')?.textContent || '').toMatch(
      /33\.7/
    );
    expect(container.querySelector('[data-chart-kind="map"]')?.textContent || '').toMatch(
      /Mean \(£\)/
    );
    expect(container.querySelector('[data-chart-kind="map"]')?.textContent || '').not.toMatch(
      /North · 34/
    );
    unmount();
  });

  it('keeps the London and South map labels apart on the live Region and means maps', () => {
    const overlaps = (container: HTMLElement) => {
      const london = container.querySelector('[data-map-label="London"]');
      const south = container.querySelector('[data-map-label="South"]');
      expect(london).toBeTruthy();
      expect(south).toBeTruthy();
      const box = (node: Element) => {
        const stacked = node.getAttribute('data-map-label-lines') === '2';
        const lines = stacked
          ? Array.from(node.querySelectorAll('tspan')).map(part => part.textContent || '')
          : [
              Array.from(node.childNodes)
                .filter(child => child.nodeType === Node.TEXT_NODE)
                .map(child => child.textContent || '')
                .join(''),
            ];
        const font = Number.parseFloat(
          (node.getAttribute('style') || '').match(/font-size:\s*([\d.]+)/)?.[1] || '7.5'
        );
        const x = Number(node.getAttribute('x'));
        const y = Number(node.getAttribute('y'));
        const width = Math.max(...lines.map(line => line.length), 1) * font * 0.62;
        const half = stacked ? font * 1.05 : font / 2;
        return {
          left: x - width / 2,
          right: x + width / 2,
          top: y - half,
          bottom: y + half,
        };
      };
      const a = box(london!);
      const b = box(south!);
      return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    };

    const region: BannerChartSeries[] = [
      { label: 'North', values: [{ name: 'Total', value: 24.9, n: 154 }] },
      { label: 'Midlands', values: [{ name: 'Total', value: 25.6, n: 131 }] },
      { label: 'South', values: [{ name: 'Total', value: 22.7, n: 163 }] },
      { label: 'London', values: [{ name: 'Total', value: 14.3, n: 249 }] },
      { label: 'Scotland & Wales', values: [{ name: 'Total', value: 12.5, n: 103 }] },
    ];
    const regionView = render(<TableBars series={region} title="Region" />);
    pick('Map');
    expect(overlaps(regionView.container)).toBe(false);
    expect(
      regionView.container.querySelector('[data-chart-kind="map"]')?.textContent || ''
    ).toMatch(/Column %/);
    regionView.unmount();

    const means: BannerChartSeries[] = [
      {
        label: 'Mean',
        valueKind: 'mean',
        values: [
          { name: 'Total', value: 35.5, sd: 12, n: 800 },
          { name: 'North', value: 34.8, sd: 11, n: 154 },
          { name: 'Midlands', value: 31.8, sd: 10, n: 131 },
          { name: 'South', value: 35.9, sd: 11, n: 163 },
          { name: 'London', value: 43.2, sd: 12, n: 249 },
          { name: 'Scotland & Wales', value: 34.3, sd: 10, n: 103 },
        ],
      },
    ];
    const meansView = render(
      <TableBars
        series={means}
        title="Monthly spend on coffee out of home (GBP) by Region"
        axisLabel="Monthly spend on coffee out of home (GBP)"
      />
    );
    pick('Map');
    expect(overlaps(meansView.container)).toBe(false);
    meansView.unmount();
  });

  it('keeps Region frequency map labels readable and inside North and Midlands', () => {
    // Same Region · Column % shape as the live map: North 24.9, Midlands 25.6.
    const region: BannerChartSeries[] = [
      { label: 'North', values: [{ name: 'Total', value: 24.9, n: 154 }] },
      { label: 'Midlands', values: [{ name: 'Total', value: 25.6, n: 131 }] },
      { label: 'South', values: [{ name: 'Total', value: 22.7, n: 163 }] },
      { label: 'London', values: [{ name: 'Total', value: 14.3, n: 249 }] },
      { label: 'Scotland & Wales', values: [{ name: 'Total', value: 12.5, n: 103 }] },
    ];
    const { container, unmount } = render(<TableBars series={region} title="Region" />);
    pick('Map');
    expect(container.querySelector('[data-chart-kind="map"]')?.textContent || '').toMatch(
      /Column %/
    );

    const luminance = (hex: string) => {
      const raw = hex.replace('#', '');
      const channel = (start: number) => {
        const value = parseInt(raw.slice(start, start + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
    };
    const contrast = (a: string, b: string) => {
      const left = luminance(a);
      const right = luminance(b);
      const lighter = Math.max(left, right);
      const darker = Math.min(left, right);
      return (lighter + 0.05) / (darker + 0.05);
    };
    const pathPoints = (d: string) => {
      const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) || [];
      const points: Array<[number, number]> = [];
      for (let index = 0; index + 1 < nums.length; index += 2) {
        points.push([nums[index]!, nums[index + 1]!]);
      }
      return points;
    };
    const insidePolygon = (x: number, y: number, points: Array<[number, number]>) => {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i]!;
        const [xj, yj] = points[j]!;
        const crosses = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
        if (crosses) inside = !inside;
      }
      return inside;
    };

    for (const place of ['North', 'Midlands'] as const) {
      const label = container.querySelector(`[data-map-label="${place}"]`);
      expect(label).toBeTruthy();
      const text = Array.from(label!.childNodes)
        .filter(child => child.nodeType === Node.TEXT_NODE)
        .map(child => child.textContent || '')
        .join('');
      expect(text).toMatch(place === 'North' ? /North · 24\.9%/ : /Midlands · 25\.6%/);
      const ink = (label!.getAttribute('fill') || '').toUpperCase();
      const regions = Array.from(container.querySelectorAll(`[data-map-region="${place}"]`));
      expect(regions.length).toBeGreaterThan(0);
      for (const regionPath of regions) {
        const fill = (regionPath.getAttribute('fill') || '').toUpperCase();
        expect(contrast(ink, fill)).toBeGreaterThanOrEqual(4.5);
      }
      const polygons = regions.map(regionPath => pathPoints(regionPath.getAttribute('d') || ''));
      const x = Number(label!.getAttribute('x'));
      const y = Number(label!.getAttribute('y'));
      const font = 7.5;
      const width = Math.max(font, text.length * font * 0.62);
      const samples: Array<[number, number]> = [
        [x - width / 2, y - font / 2],
        [x + width / 2, y - font / 2],
        [x - width / 2, y + font / 2],
        [x + width / 2, y + font / 2],
        [x - width / 2, y],
        [x + width / 2, y],
        [x, y],
      ];
      for (const [sx, sy] of samples) {
        expect(polygons.some(points => insidePolygon(sx, sy, points))).toBe(true);
      }
    }
    unmount();
  });

  it('keeps the London map label readable on the Region and means maps', () => {
    // Same live maps: Region · Column % London 14.3, and monthly-spend means London 43.2.
    // London's outline is about 28 units wide, so "London · 14.3%" cannot sit on one line.
    const pathPoints = (d: string) => {
      const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) || [];
      const points: Array<[number, number]> = [];
      for (let index = 0; index + 1 < nums.length; index += 2) {
        points.push([nums[index]!, nums[index + 1]!]);
      }
      return points;
    };
    const insidePolygon = (x: number, y: number, points: Array<[number, number]>) => {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i]!;
        const [xj, yj] = points[j]!;
        const crosses = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
        if (crosses) inside = !inside;
      }
      return inside;
    };
    const luminance = (hex: string) => {
      const raw = hex.replace('#', '');
      const channel = (start: number) => {
        const value = parseInt(raw.slice(start, start + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
    };
    const contrast = (a: string, b: string) => {
      const left = luminance(a);
      const right = luminance(b);
      return (Math.max(left, right) + 0.05) / (Math.min(left, right) + 0.05);
    };
    const assertLondon = (container: HTMLElement, value: RegExp) => {
      const label = container.querySelector('[data-map-label="London"]');
      expect(label).toBeTruthy();
      const text = label!.textContent || '';
      expect(text).toMatch(value);
      const regions = Array.from(container.querySelectorAll('[data-map-region="London"]'));
      expect(regions.length).toBeGreaterThan(0);
      const polygons = regions.map(regionPath => pathPoints(regionPath.getAttribute('d') || ''));
      const fill = (regions[0]!.getAttribute('fill') || '').toUpperCase();
      const ink = (label!.getAttribute('fill') || '').toUpperCase();
      expect(contrast(ink, fill)).toBeGreaterThanOrEqual(4.5);
      const x = Number(label!.getAttribute('x'));
      const y = Number(label!.getAttribute('y'));
      expect(polygons.some(points => insidePolygon(x, y, points))).toBe(true);
      const stacked = label!.getAttribute('data-map-label-lines') === '2';
      const font = Number.parseFloat(
        (label!.getAttribute('style') || '').match(/font-size:\s*([\d.]+)/)?.[1] || '7.5'
      );
      const lines = stacked
        ? Array.from(label!.querySelectorAll('tspan')).map(part => part.textContent || '')
        : [text.replace(/\s+/g, ' ').trim()];
      const width = Math.max(...lines.map(line => line.length), 1) * font * 0.62;
      const half = stacked ? font * 1.05 : font / 2;
      const samples: Array<[number, number]> = [
        [x - width / 2, y - half],
        [x + width / 2, y - half],
        [x - width / 2, y + half],
        [x + width / 2, y + half],
        [x, y],
      ];
      for (const [sx, sy] of samples) {
        expect(polygons.some(points => insidePolygon(sx, sy, points))).toBe(true);
      }
    };

    const region: BannerChartSeries[] = [
      { label: 'North', values: [{ name: 'Total', value: 24.9, n: 154 }] },
      { label: 'Midlands', values: [{ name: 'Total', value: 25.6, n: 131 }] },
      { label: 'South', values: [{ name: 'Total', value: 22.7, n: 163 }] },
      { label: 'London', values: [{ name: 'Total', value: 14.3, n: 249 }] },
      { label: 'Scotland & Wales', values: [{ name: 'Total', value: 12.5, n: 103 }] },
    ];
    const regionView = render(<TableBars series={region} title="Region" />);
    pick('Map');
    assertLondon(regionView.container, /14\.3%/);
    regionView.unmount();

    const means: BannerChartSeries[] = [
      {
        label: 'Mean',
        valueKind: 'mean',
        values: [
          { name: 'Total', value: 35.5, sd: 12, n: 800 },
          { name: 'North', value: 34.8, sd: 11, n: 154 },
          { name: 'Midlands', value: 31.8, sd: 10, n: 131 },
          { name: 'South', value: 35.9, sd: 11, n: 163 },
          { name: 'London', value: 43.2, sd: 12, n: 249 },
          { name: 'Scotland & Wales', value: 34.3, sd: 10, n: 103 },
        ],
      },
    ];
    const meansView = render(
      <TableBars
        series={means}
        title="Monthly spend on coffee out of home (GBP) by Region"
        axisLabel="Monthly spend on coffee out of home (GBP)"
      />
    );
    pick('Map');
    assertLondon(meansView.container, /43\.2/);
    meansView.unmount();
  });

  it('keeps means units on ranked, heatmap, radar, bubble, dot and snake', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'Monthly spend',
        valueKind: 'mean',
        values: [
          { name: 'North', value: 33.7, sd: 12, n: 154 },
          { name: 'Midlands', value: 31.6, sd: 11, n: 131 },
          { name: 'London', value: 40.2, sd: 14, n: 249 },
        ],
      },
    ];
    const painted = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('text')).map(node => {
        const clone = node.cloneNode(true) as Element;
        clone.querySelectorAll('title').forEach(title => title.remove());
        return clone.textContent || '';
      });
    const hovers = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('title')).map(node => node.textContent || '');

    for (const kind of ['Ranked', 'Heatmap', 'Radar', 'Dot', 'Snake'] as const) {
      const { container, unmount } = render(
        <TableBars series={series} axisLabel="Monthly spend (GBP)" />
      );
      pick(kind);
      expect(hovers(container).join(' ')).not.toMatch(/%/);
      expect(painted(container).join(' ')).not.toMatch(/%/);
      expect(hovers(container).some(text => text.includes('33.7'))).toBe(true);
      unmount();
    }

    const bubble = render(<TableBars series={series} axisLabel="Monthly spend (GBP)" />);
    pick('Bubble');
    const bubbleText = painted(bubble.container).join(' ');
    expect(bubbleText).not.toMatch(/\bPercent\b/i);
    expect(bubbleText).toMatch(/£|Mean|Monthly spend/);
    bubble.unmount();
  });

  it('shows means without a percent sign on bar hovers, pictograph and dot', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'Hours',
        valueKind: 'mean',
        values: [
          { name: 'Total', value: 7.4, sd: 1.2 },
          { name: 'Early', value: 6.8, sd: 1.1 },
          { name: 'Late', value: 8.1, sd: 1.4 },
        ],
      },
    ];
    const { container, unmount } = render(<TableBars series={series} />);
    const hover = Array.from(container.querySelectorAll('title'))
      .map(node => node.textContent || '')
      .join(' ');
    expect(hover).toMatch(/7\.4/);
    expect(hover).not.toMatch(/%/);
    pick('Pictograph');
    const icons = container.textContent || '';
    expect(icons).toMatch(/7\.4/);
    expect(icons).not.toMatch(/7\.4%/);
    expect(icons).not.toMatch(/1 icon = [\d.]+%/);
    pick('Dot');
    const ticks = Array.from(container.querySelectorAll('text')).map(
      node => node.textContent || ''
    );
    expect(ticks.some(text => text.includes('%'))).toBe(false);
    expect(container.querySelectorAll('[data-dot-mark]').length).toBeGreaterThanOrEqual(3);
    unmount();
  });

  it('shows Trend test on a line chart', async () => {
    const { unmount } = render(<TableBars series={shareByGender} />);
    pick('Line');
    expect(await screen.findByRole('combobox', { name: 'Trend test' })).toBeTruthy();
    unmount();
  });
});

/** Coffee round 19, How satisfied are you with Brew & Co overall? × Region, Column %. */
const SATISFACTION_BY_REGION: BannerChartSeries[] = [
  {
    label: 'Very dissatisfied',
    values: [
      { name: 'North', value: 2.5, n: 154 },
      { name: 'Midlands', value: 0, n: 131 },
      { name: 'South', value: 1.5, n: 163 },
      { name: 'London', value: 2.2, n: 249, letter: 'B' },
      { name: 'Scotland & Wales', value: 0, n: 103 },
    ],
  },
  {
    label: 'Dissatisfied',
    values: [
      { name: 'North', value: 8.6, n: 154 },
      { name: 'Midlands', value: 4.3, n: 131 },
      { name: 'South', value: 12.4, n: 163 },
      { name: 'London', value: 17.4, n: 249, letter: 'Be' },
      { name: 'Scotland & Wales', value: 3.7, n: 103 },
    ],
  },
  {
    label: 'Neither',
    values: [
      { name: 'North', value: 21.7, n: 154 },
      { name: 'Midlands', value: 37.0, n: 131 },
      { name: 'South', value: 41.9, n: 163 },
      { name: 'London', value: 33.1, n: 249 },
      { name: 'Scotland & Wales', value: 24.5, n: 103, letter: 'cd' },
    ],
  },
  {
    label: 'Satisfied',
    values: [
      { name: 'North', value: 45.3, n: 154 },
      { name: 'Midlands', value: 41.2, n: 131 },
      { name: 'South', value: 34.6, n: 163 },
      { name: 'London', value: 37.0, n: 249, letter: 'a' },
      { name: 'Scotland & Wales', value: 50.2, n: 103, letter: 'd' },
    ],
  },
  {
    label: 'Very satisfied',
    values: [
      { name: 'North', value: 21.7, n: 154, letter: 'cd' },
      { name: 'Midlands', value: 17.5, n: 131 },
      { name: 'South', value: 9.6, n: 163 },
      { name: 'London', value: 10.3, n: 249 },
      { name: 'Scotland & Wales', value: 21.5, n: 103 },
    ],
  },
];

const SATISFACTION_FOOTNOTE =
  'Column proportions test at 95%. Lowercase letters mark a difference at 95%; uppercase at 99%. A letter marks a value significantly higher than that column.';

function paintedText(node: Element | null): string {
  if (!node) return '';
  return Array.from(node.childNodes)
    .filter(child => child.nodeType === Node.TEXT_NODE)
    .map(child => child.textContent || '')
    .join('')
    .trim();
}

describe('TEN-146 live chart layout', () => {
  it('keeps the satisfaction radar legend and footnote readable', () => {
    const { container, unmount } = render(
      <TableBars
        series={SATISFACTION_BY_REGION}
        title="How satisfied are you with Brew & Co overall? × Region"
        significanceNote={SATISFACTION_FOOTNOTE}
      />
    );
    pick('Radar');
    const svg = container.querySelector('[data-chart-kind="radar"]');
    expect(svg).toBeTruthy();
    const legend = svg?.querySelector('[data-chart-legend="series"]');
    const legendNames = Array.from(legend?.querySelectorAll('text') || []).map(paintedText);
    expect(legendNames).toContain('Scotland & Wales');
    unmount();
  });

  it('keeps the satisfaction radar footnote inside the chart', () => {
    const { container, unmount } = render(
      <TableBars
        series={SATISFACTION_BY_REGION}
        title="How satisfied are you with Brew & Co overall? × Region"
        significanceNote={SATISFACTION_FOOTNOTE}
      />
    );
    pick('Radar');
    const svg = container.querySelector('[data-chart-kind="radar"]');
    expect(svg).toBeTruthy();
    const viewBox = (svg?.getAttribute('viewBox') || '0 0 0 0').split(/\s+/).map(Number);
    const width = viewBox[2] || 0;
    const footnotes = Array.from(svg?.querySelectorAll('[data-chart-footnote]') || []);
    expect(footnotes.length).toBeGreaterThan(0);
    const painted = footnotes.map(node => paintedText(node)).join(' ');
    expect(painted).toContain('Column proportions test at 95%');
    for (const node of footnotes) {
      expect(measureTextWidth(paintedText(node), 12)).toBeLessThanOrEqual(width - 64);
    }
    unmount();
  });

  it('shows the full satisfaction secondary-axis title', async () => {
    const { container, unmount } = render(
      <TableBars
        series={SATISFACTION_BY_REGION}
        title="How satisfied are you with Brew & Co overall? × Region"
      />
    );
    pick('Line');
    fireEvent.click(await screen.findByRole('button', { name: 'Secondary Y' }));
    expect(paintedText(container.querySelector('[data-secondary-y-label]'))).toBe(
      'Dissatisfied, Neither, Satisfied, Very satisfied'
    );
    unmount();
  });

  it('keeps satisfaction line data labels from overprinting', async () => {
    const { container, unmount } = render(
      <TableBars
        series={SATISFACTION_BY_REGION}
        title="How satisfied are you with Brew & Co overall? × Region"
        significanceNote={SATISFACTION_FOOTNOTE}
      />
    );
    pick('Line');
    fireEvent.click(await screen.findByRole('button', { name: 'Secondary Y' }));
    pick('Data labels');
    const marks = Array.from(
      container.querySelectorAll('[data-chart-data-label], [data-chart-letter]')
    ).map(node => {
      const font = Number.parseFloat(
        (node.getAttribute('style') || '').match(/font-size:\s*([\d.]+)/)?.[1] || '11'
      );
      const text = paintedText(node);
      const x = Number(node.getAttribute('x') || 0);
      const y = Number(node.getAttribute('y') || 0);
      const width = Math.max(font, text.length * font * 0.62);
      // SVG text y is the baseline. The live North labels were 19px tall and 14px apart.
      return {
        text,
        left: x - width / 2,
        right: x + width / 2,
        top: y - font,
        bottom: y + font * 0.35,
      };
    });
    expect(marks.length).toBeGreaterThan(5);
    const hits: string[] = [];
    for (let i = 0; i < marks.length; i += 1) {
      for (let j = i + 1; j < marks.length; j += 1) {
        const a = marks[i]!;
        const b = marks[j]!;
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) {
          hits.push(`${a.text} / ${b.text}`);
        }
      }
    }
    expect(hits).toEqual([]);
    const categoryLabels = Array.from(container.querySelectorAll('[data-chart-kind="line"] text'))
      .filter(node => /^(North|Midlands|South|London|Scotland & Wales)$/.test(paintedText(node)))
      .map(node => ({
        text: paintedText(node),
        x: Number(node.getAttribute('x') || 0),
        y: Number(node.getAttribute('y') || 0),
      }));
    const axisHits: string[] = [];
    for (const mark of marks) {
      for (const category of categoryLabels) {
        // Rotated region names start just under the axis. A 0% label used to sit on them.
        if (Math.abs(mark.left + (mark.right - mark.left) / 2 - category.x) < 36) {
          if (mark.bottom > category.y - 8) axisHits.push(`${mark.text} / ${category.text}`);
        }
      }
    }
    expect(axisHits).toEqual([]);
    unmount();
  });

  it('keeps the satisfaction line footnote inside the chart', async () => {
    const { container, unmount } = render(
      <TableBars
        series={SATISFACTION_BY_REGION}
        title="How satisfied are you with Brew & Co overall? × Region"
        significanceNote={SATISFACTION_FOOTNOTE}
      />
    );
    pick('Line');
    fireEvent.click(await screen.findByRole('button', { name: 'Secondary Y' }));
    const svg = container.querySelector('[data-chart-kind="line"]');
    const viewBox = (svg?.getAttribute('viewBox') || '0 0 0 0').split(/\s+/).map(Number);
    const width = viewBox[2] || 0;
    const footnotes = Array.from(svg?.querySelectorAll('[data-chart-footnote]') || []);
    expect(footnotes.map(node => paintedText(node)).join(' ')).toContain(
      'significantly higher than that column'
    );
    for (const node of footnotes) {
      expect(measureTextWidth(paintedText(node), 12)).toBeLessThanOrEqual(width - 48);
    }
    unmount();
  });

  it('puts traffic thresholds on the satisfaction line key', async () => {
    const { saveChartViewSettings } = await import('@/lib/chart-view-settings');
    saveChartViewSettings('table:sat-traffic', { conditionalColour: 'traffic' });
    const { container, unmount } = render(
      <TableBars
        series={SATISFACTION_BY_REGION}
        title="How satisfied are you with Brew & Co overall? × Region"
        settingsKey="table:sat-traffic"
      />
    );
    pick('Line');
    await waitFor(() => {
      expect(container.querySelector('[data-conditional-key="traffic"]')).toBeTruthy();
    });
    const key = container.querySelector('[data-conditional-key="traffic"]')?.textContent || '';
    expect(key).toMatch(/Low/);
    expect(key).toMatch(/\d/);
    unmount();
  });

  it('titles each monthly-spend histogram panel with the spend unit', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'Mean',
        valueKind: 'mean',
        values: [
          { name: 'Total', value: 35.5, sd: 12, n: 800 },
          { name: 'North', value: 34.8, sd: 11, n: 154 },
          { name: 'Midlands', value: 31.8, sd: 11, n: 131 },
          { name: 'South', value: 35.9, sd: 12, n: 163 },
          { name: 'London', value: 43.2, sd: 14, n: 249 },
          { name: 'Scotland & Wales', value: 34.3, sd: 12, n: 103 },
        ],
      },
    ];
    const { container, unmount } = render(
      <TableBars
        series={withRecordedDistributions(series)}
        axisLabel="Monthly spend on coffee out of home (GBP)"
        title="Monthly spend on coffee out of home (GBP) × Region"
      />
    );
    pick('Histogram');
    fireEvent.click(screen.getByRole('button', { name: 'Small multiples' }));
    const panels = Array.from(container.querySelectorAll('[data-chart-kind="histogram"]'));
    expect(panels).toHaveLength(6);
    for (const panel of panels) {
      const texts = Array.from(panel.querySelectorAll('text')).map(node => node.textContent || '');
      expect(texts.some(text => /^Mean\b/.test(text))).toBe(false);
      expect(texts.some(text => /…|\.\.\./.test(text))).toBe(false);
      expect(texts.some(text => text === 'Spend (£)')).toBe(true);
    }
    unmount();
  });

  it('keeps a pinned note on its bar after a hide and a remount', async () => {
    Element.prototype.scrollIntoView = jest.fn();
    const series = single([
      ['Alpha', 40],
      ['Beta', 30],
      ['Gamma', 20],
    ]);
    const key = 'run-pin-note';
    const first = render(<TableBars series={series} settingsKey={key} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Bar to pin a note to' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Alpha' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Note to pin' }), {
      target: { value: 'Watch this bar' },
    });
    pick('Pin note');
    expect(first.container.querySelector('[data-chart-pin="Alpha"]')?.textContent).toContain(
      'Watch this bar'
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Hide a chart row' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Beta' }));
    expect(first.container.querySelector('[data-chart-pin="Alpha"]')?.textContent).toContain(
      'Watch this bar'
    );
    first.unmount();
    const second = render(<TableBars series={series} settingsKey={key} />);
    await waitFor(() => {
      expect(second.container.querySelector('[data-chart-pin="Alpha"]')?.textContent).toContain(
        'Watch this bar'
      );
    });
    second.unmount();
  });

  it('hides one chart row and leaves the table series unchanged', () => {
    const series = seriesFor(['Alpha', 'Beta', 'Gamma']);
    const before = series.map(row => row.label);
    const { container, unmount } = render(<TableBars series={series} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Hide a chart row' }));
    fireEvent.click(screen.getByRole('option', { name: 'Beta' }));
    const labels = Array.from(container.querySelectorAll('text')).map(
      node => node.textContent || ''
    );
    expect(labels.some(text => text.includes('Beta'))).toBe(false);
    expect(labels.some(text => text.includes('Alpha'))).toBe(true);
    expect(series.map(row => row.label)).toEqual(before);
    fireEvent.click(screen.getByRole('button', { name: 'Show hidden' }));
    const restored = Array.from(container.querySelectorAll('text')).map(
      node => node.textContent || ''
    );
    expect(restored.some(text => text.includes('Beta'))).toBe(true);
    unmount();
  });

  it('draws one bean in each small multiple and keeps the region name on hover', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'Monthly spend',
        valueKind: 'mean',
        values: [
          { name: 'North', value: 33.7, sd: 12, n: 154 },
          { name: 'Midlands', value: 31.6, sd: 11, n: 131 },
          { name: 'Scotland and Wales', value: 34.3, sd: 10, n: 103 },
        ],
      },
    ];
    const { container, unmount } = render(<TableBars series={withRecordedDistributions(series)} />);
    pick('Bean');
    fireEvent.click(screen.getByRole('button', { name: 'Small multiples' }));
    const panels = container.querySelectorAll('[data-chart-kind="bean"]');
    expect(panels).toHaveLength(3);
    for (const panel of panels) {
      expect(panel.getAttribute('viewBox')).toMatch(/^0 0 /);
      expect(panel.querySelectorAll('line').length).toBeGreaterThan(0);
      expect(panel.querySelector('title')?.textContent).toBeTruthy();
    }
    unmount();
  });

  it.each([
    {
      groups: ['East', 'West', 'South'],
      means: [12.4, 18.1, 9.6],
    },
    {
      groups: ['Total', 'North', 'Midlands', 'South', 'London'],
      means: [21.5, 19.2, 17.8, 22.4, 28.0],
    },
    {
      groups: ['Wave A', 'Wave B', 'Wave C', 'Wave D'],
      means: [4.2, 5.1, 4.8, 6.0],
    },
  ])('draws a radar panel for each means group ($groups)', ({ groups, means }) => {
    const series: BannerChartSeries[] = [
      {
        label: 'Mean',
        valueKind: 'mean',
        values: groups.map((name, index) => ({ name, value: means[index]!, n: 40 + index })),
      },
    ];
    const { container, unmount } = render(<TableBars series={series} axisLabel="Spend" />);
    pick('Radar');
    fireEvent.click(screen.getByRole('button', { name: 'Small multiples' }));
    const panels = Array.from(container.querySelectorAll('[data-chart-kind="radar"]'));
    expect(panels).toHaveLength(groups.length);
    for (const panel of panels) {
      const axes = Array.from(panel.querySelectorAll('[data-radar-axis]')).map(
        node => node.getAttribute('data-radar-axis') || ''
      );
      expect(axes).toEqual(groups);
      const hover = Array.from(panel.querySelectorAll('title'))
        .map(node => node.textContent || '')
        .join(' ');
      for (const mean of means) expect(hover).toContain(String(mean));
    }
    unmount();
  });

  it('keeps answer axes on each radar panel when the stub has several rows', () => {
    const rows: [string, number[]][] = [
      ['Low', [10, 20, 30, 15]],
      ['Mid', [40, 35, 25, 30]],
      ['High', [50, 45, 45, 55]],
    ];
    const groups = ['North', 'South', 'East', 'West'];
    const { container, unmount } = render(<TableBars series={banner(rows, groups)} />);
    pick('Radar');
    fireEvent.click(screen.getByRole('button', { name: 'Small multiples' }));
    const panels = Array.from(container.querySelectorAll('[data-chart-kind="radar"]'));
    expect(panels).toHaveLength(groups.length);
    for (const panel of panels) {
      const axes = Array.from(panel.querySelectorAll('[data-radar-axis]')).map(
        node => node.getAttribute('data-radar-axis') || ''
      );
      expect(axes).toEqual(rows.map(row => row[0]));
    }
    unmount();
  });

  it('uses a saved default style on the next chart', () => {
    window.localStorage.clear();
    const first = render(<TableBars series={seriesFor(['Alpha', 'Beta'])} />);
    pick('Horizontal');
    fireEvent.click(screen.getByRole('button', { name: 'Save default' }));
    first.unmount();
    const second = render(<TableBars series={seriesFor(['Alpha', 'Beta'])} />);
    expect(second.container.querySelector('[data-chart-kind="bar_horizontal"]')).toBeTruthy();
    second.unmount();
    window.localStorage.clear();
  });

  it('pins a note to the bar category, not the series name', async () => {
    Element.prototype.scrollIntoView = jest.fn();
    const series = banner(
      [
        ['Satisfied', [44, 51, 39]],
        ['Neutral', [30, 28, 33]],
      ],
      ['North', 'South', 'London']
    );
    const { container, unmount } = render(<TableBars series={series} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Bar to pin a note to' }));
    fireEvent.click(await screen.findByRole('option', { name: 'South' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Note to pin' }), {
      target: { value: 'Watch South' },
    });
    pick('Pin note');
    expect(container.querySelector('[data-chart-pin="South"]')?.textContent).toContain(
      'Watch South'
    );
    unmount();
  });

  it.each([
    {
      name: 'satisfaction by region',
      series: banner(
        [
          ['Satisfied', [44, 51]],
          ['Neutral', [30, 28]],
        ],
        ['North', 'South']
      ).map(row => ({
        ...row,
        values: row.values.map((cell, index) => ({ ...cell, n: 80 + index * 20 })),
      })),
    },
    {
      name: 'brand by wave',
      series: banner(
        [
          ['Aware', [60, 55]],
          ['Prefer', [22, 25]],
        ],
        ['Wave 1', 'Wave 2']
      ).map(row => ({
        ...row,
        values: row.values.map((cell, index) => ({ ...cell, n: 120 + index * 15 })),
      })),
    },
  ])('shows label, value and n on ranked and bubble hover ($name)', ({ series }) => {
    const ranked = render(<TableBars series={series} />);
    pick('Ranked');
    const rankedTips = Array.from(ranked.container.querySelectorAll('title')).map(
      node => node.textContent || ''
    );
    expect(rankedTips.some(tip => tip.includes(series[0]!.label) && /n \d/.test(tip))).toBe(true);
    ranked.unmount();

    const bubble = render(<TableBars series={series} />);
    pick('Bubble');
    const bubbleTips = Array.from(bubble.container.querySelectorAll('title')).map(
      node => node.textContent || ''
    );
    expect(
      bubbleTips.some(tip => tip.includes(series[0]!.label) && /: /.test(tip) && /n \d/.test(tip))
    ).toBe(true);
    bubble.unmount();
  });

  it.each([
    'How satisfied are you with the wait at the counter today?',
    'Which of these brands did you buy in the last four weeks?',
    'Please say how likely you are to recommend this shop to a friend',
  ])('keeps a 60-character label readable on hover (%s)', label => {
    const long = label.padEnd(60, '.').slice(0, 60);
    expect(long).toHaveLength(60);
    const { container, unmount } = render(
      <TableBars
        series={single([
          [long, 42],
          ['Short', 18],
        ])}
      />
    );
    const titles = Array.from(container.querySelectorAll('title')).map(
      node => node.textContent || ''
    );
    const shown = container.textContent || '';
    expect(shown.includes(long) || titles.includes(long)).toBe(true);
    unmount();
  });
});
