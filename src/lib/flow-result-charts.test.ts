import {
  chartFromBannerBook,
  chartFromFrequencyTables,
  chartsFromToolPayloads,
  dedupeSameFigures,
} from '@/lib/flow-result-charts';

describe('flow result charts', () => {
  it('builds a side-by-side yes% chart from several awareness frequency tables', () => {
    const chart = chartFromFrequencyTables(
      [
        {
          title: 'Frequency Table: BrewCo',
          columns: ['', 'Frequency', 'Percent', 'Valid Percent', 'Cumulative Percent'],
          rows: [
            ['No', '30', '30', '30', '30'],
            ['Yes', '70', '70', '70', '100'],
            ['Total', '100', '100', '100', ''],
          ],
        },
        {
          title: 'Frequency Table: BeanHouse',
          columns: ['', 'Frequency', 'Percent', 'Valid Percent', 'Cumulative Percent'],
          rows: [
            ['No', '45', '45', '45', '45'],
            ['Yes', '55', '55', '55', '100'],
            ['Total', '100', '100', '100', ''],
          ],
        },
        {
          title: 'Frequency Table: Cuppa',
          columns: ['', 'Frequency', 'Percent', 'Valid Percent', 'Cumulative Percent'],
          rows: [
            ['No', '33', '33', '33', '33'],
            ['Yes', '67', '67', '67', '100'],
            ['Total', '100', '100', '100', ''],
          ],
        },
      ],
      'weighted'
    );
    expect(chart).toMatchObject({
      kind: 'bar_grouped',
      categories: ['BrewCo', 'BeanHouse', 'Cuppa'],
      series: [{ name: 'Yes', values: [70, 55, 67] }],
      weighting: 'weighted',
    });
  });

  it('reads a chart from a stored analysis report on the tool result', () => {
    const charts = chartsFromToolPayloads([
      {
        ok: true,
        procedure: 'frequencies',
        result: {
          ok: true,
          report: {
            chart: {
              kind: 'bar_grouped',
              title: 'Region',
              x_label: 'Region',
              y_label: 'Valid percent',
              categories: ['North', 'South'],
              series: [{ name: 'Valid percent', values: [40, 60] }],
            },
          },
        },
      },
    ]);
    expect(charts).toHaveLength(1);
    expect(charts[0].title).toBe('Region');
  });

  it('TEN-93: keeps one boxplot when Weighted and plain titles both land', () => {
    const charts = chartsFromToolPayloads([
      {
        report: {
          charts: [
            {
              kind: 'boxplot',
              title: 'Trust in brand by Gender',
              y_label: 'Trust in brand',
              groups: [{ label: 'Male' }, { label: 'Female' }],
            },
            {
              kind: 'boxplot',
              title: 'Weighted Trust in brand by Gender',
              y_label: 'Trust in brand',
              groups: [{ label: 'Male' }, { label: 'Female' }],
            },
          ],
        },
      },
    ]);
    expect(charts).toHaveLength(1);
    expect(charts[0].title).toBe('Weighted Trust in brand by Gender');
  });

  it('derives a chart from frequency_tables when the report has none', () => {
    const charts = chartsFromToolPayloads({
      result: {
        frequency_tables: [
          {
            title: 'Frequency Table: Region',
            columns: ['Label', 'Count', '%', 'Valid %', 'Cumulative %'],
            rows: [
              ['North', '2', '40', '40', '40'],
              ['South', '3', '60', '60', '100'],
              ['Missing', '1', '20', '', ''],
              ['Total', '6', '100', '', ''],
            ],
          },
        ],
      },
    });
    expect(charts[0]).toMatchObject({
      kind: 'bar_grouped',
      title: 'Region',
      categories: ['North', 'South'],
      series: [{ values: [40, 60] }],
    });
    expect(charts[0].categories).not.toContain('Total');
    expect(charts[0].categories).not.toContain('Missing');
  });

  it('omits Total respondents from multi-select frequency charts', () => {
    const charts = chartsFromToolPayloads({
      result: {
        frequency_tables: [
          {
            title: 'Frequency Table: Topics',
            columns: ['Label', 'Count', '% of respondents'],
            multiple_response: true,
            mr_base: 'percent_of_respondents',
            rows: [
              ['General health', '5', '62.5'],
              ['Nutrition', '4', '50'],
              ['Total respondents', '8', '100'],
            ],
          },
        ],
      },
    });
    expect(charts[0].categories).toEqual(['General health', 'Nutrition']);
    expect(charts[0].categories).not.toContain('Total respondents');
    expect(charts[0].y_label).toBe('Percent of respondents');
    expect(charts[0].series?.[0]?.values).toEqual([62.5, 50]);
  });

  it('omits Base from multi-select frequency charts', () => {
    const charts = chartsFromToolPayloads({
      result: {
        frequency_tables: [
          {
            title: 'Frequency Table: Topics',
            columns: ['Label', 'Count', '% of respondents'],
            multiple_response: true,
            mr_base: 'percent_of_respondents',
            rows: [
              ['General health', '5', '62.5'],
              ['Nutrition', '4', '50'],
              ['Base', '8', '100'],
            ],
          },
        ],
      },
    });
    expect(charts[0].categories).toEqual(['General health', 'Nutrition']);
    expect(charts[0].categories).not.toContain('Base');
  });

  it('derives a side-by-side yes% chart from a brand-grid banner book', () => {
    const book = {
      title: 'Brand awareness',
      weight: { column: 'w', weight_aware: true },
      column_metadata: {
        aware_a: { label: 'BrewCo', value_labels: { '0': 'No', '1': 'Yes' } },
        aware_b: { label: 'BeanHouse', value_labels: { '0': 'No', '1': 'Yes' } },
        aware_c: { label: 'Cuppa', value_labels: { '0': 'No', '1': 'Yes' } },
      },
      banner_columns: [{ id: 'total', label: 'Total' }],
      rows: [
        {
          id: 'aware_a:0',
          column: 'aware_a',
          label: '0',
          kind: 'value',
          cells: [{ banner_id: 'total', percent: 30 }],
        },
        {
          id: 'aware_a:1',
          column: 'aware_a',
          label: '1',
          kind: 'value',
          cells: [{ banner_id: 'total', percent: 70 }],
        },
        {
          id: 'aware_b:0',
          column: 'aware_b',
          label: '0',
          kind: 'value',
          cells: [{ banner_id: 'total', percent: 48.3 }],
        },
        {
          id: 'aware_b:1',
          column: 'aware_b',
          label: '1',
          kind: 'value',
          cells: [{ banner_id: 'total', percent: 51.7 }],
        },
        {
          id: 'aware_c:0',
          column: 'aware_c',
          label: '0',
          kind: 'value',
          cells: [{ banner_id: 'total', percent: 33.3 }],
        },
        {
          id: 'aware_c:1',
          column: 'aware_c',
          label: '1',
          kind: 'value',
          cells: [{ banner_id: 'total', percent: 66.7 }],
        },
      ],
    };
    expect(chartFromBannerBook(book, 'weighted')).toMatchObject({
      kind: 'bar_grouped',
      categories: ['BrewCo', 'BeanHouse', 'Cuppa'],
      series: [{ name: 'Yes', values: [70, 51.7, 66.7] }],
      weighting: 'weighted',
    });
    const charts = chartsFromToolPayloads({ result: book });
    expect(charts[0]?.categories).toEqual(['BrewCo', 'BeanHouse', 'Cuppa']);
    expect(charts[0]?.categories).not.toContain('aware_a');
  });

  it('charts index values in ranked order when the book was ranked by index (TEN-192 C1)', () => {
    // Reach order (Delta > Beta > Alpha) differs from index order (Alpha > Gamma > Beta).
    const book = {
      title: 'Titles by index',
      ranked_by: { statistic: 'index', direction: 'desc', column_id: 'aud' },
      column_metadata: {
        read_alpha: { label: 'Aurora Herald' },
        read_beta: { label: 'Beacon Wire' },
        read_gamma: { label: 'Cedar Tribune' },
        read_delta: { label: 'Delta Journal' },
      },
      banner_columns: [
        { id: 'total', label: 'Northland' },
        { id: 'aud', label: 'Northland, US$10m+' },
      ],
      rows: [
        {
          column: 'read_delta',
          label: '1',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 40, index: 100 },
            { banner_id: 'aud', percent: 55, index: 140 },
          ],
        },
        {
          column: 'read_beta',
          label: '1',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 35, index: 100 },
            { banner_id: 'aud', percent: 48, index: 180 },
          ],
        },
        {
          column: 'read_alpha',
          label: '1',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 12, index: 100 },
            { banner_id: 'aud', percent: 42, index: 350 },
          ],
        },
        {
          column: 'read_gamma',
          label: '1',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 20, index: 100 },
            { banner_id: 'aud', percent: 44, index: 220 },
          ],
        },
      ],
    };
    const chart = chartFromBannerBook(book, 'weighted');
    expect(chart).toMatchObject({
      kind: 'bar_grouped',
      y_label: 'Index',
      categories: ['Aurora Herald', 'Cedar Tribune', 'Beacon Wire', 'Delta Journal'],
      series: [{ name: 'Index', values: [350, 220, 180, 140] }],
      weighting: 'weighted',
    });
    // Must not follow reach order (Delta first).
    expect(chart?.categories?.[0]).not.toBe('Delta Journal');
  });

  it('derives grouped bars by demographic host for a brand-grid banner', () => {
    const book = {
      title: 'Brand awareness by gender',
      weight: { column: 'w', weight_aware: true },
      column_metadata: {
        aware_a: { label: 'BrewCo', value_labels: { '0': 'No', '1': 'Yes' } },
        aware_b: { label: 'BeanHouse', value_labels: { '0': 'No', '1': 'Yes' } },
        aware_c: { label: 'Cuppa', value_labels: { '0': 'No', '1': 'Yes' } },
      },
      banner_columns: [
        { id: 'total', label: 'Total' },
        { id: 'gender=Men', label: 'Men' },
        { id: 'gender=Women', label: 'Women' },
      ],
      rows: [
        {
          column: 'aware_a',
          label: '1',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 71.1 },
            { banner_id: 'gender=Men', percent: 69.3 },
            { banner_id: 'gender=Women', percent: 72.9 },
          ],
        },
        {
          column: 'aware_a',
          label: '0',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 28.9 },
            { banner_id: 'gender=Men', percent: 30.7 },
            { banner_id: 'gender=Women', percent: 27.1 },
          ],
        },
        {
          column: 'aware_b',
          label: '1',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 50 },
            { banner_id: 'gender=Men', percent: 48 },
            { banner_id: 'gender=Women', percent: 52 },
          ],
        },
        {
          column: 'aware_b',
          label: '0',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 50 },
            { banner_id: 'gender=Men', percent: 52 },
            { banner_id: 'gender=Women', percent: 48 },
          ],
        },
        {
          column: 'aware_c',
          label: '1',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 40 },
            { banner_id: 'gender=Men', percent: 35 },
            { banner_id: 'gender=Women', percent: 45 },
          ],
        },
        {
          column: 'aware_c',
          label: '0',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 60 },
            { banner_id: 'gender=Men', percent: 65 },
            { banner_id: 'gender=Women', percent: 55 },
          ],
        },
      ],
    };
    expect(chartFromBannerBook(book, 'weighted')).toMatchObject({
      kind: 'bar_grouped',
      categories: ['BrewCo', 'BeanHouse', 'Cuppa'],
      series: [
        { name: 'Men', values: [69.3, 48, 35] },
        { name: 'Women', values: [72.9, 52, 45] },
      ],
      weighting: 'weighted',
    });
  });

  it.each([
    ['Boxplot of spend by age group', 'Spend by age group'],
    ['Weighted boxplot of score by region', 'Score by region'],
    ['A', 'B'],
  ])('draws the same figures once when two copies title themselves %s and %s', (first, second) => {
    const boxes = [
      { label: 'x', min: 1, q1: 2, median: 3, q3: 4, max: 5 },
      { label: 'y', min: 2, q1: 3, median: 4, q3: 5, max: 6 },
    ];
    const charts = chartsFromToolPayloads([
      { chart: { kind: 'boxplot', title: first, y_label: 'Score', groups: boxes } },
      { result: { chart: { kind: 'boxplot', title: second, y_label: 'Value', groups: boxes } } },
    ]);
    expect(charts).toHaveLength(1);
  });

  it('keeps two charts that draw different figures', () => {
    const one = [{ label: 'x', min: 1, q1: 2, median: 3, q3: 4, max: 5 }];
    const two = [{ label: 'x', min: 1, q1: 2, median: 3.5, q3: 4, max: 5 }];
    const charts = chartsFromToolPayloads([
      { chart: { kind: 'boxplot', title: 'One', y_label: 'S', groups: one } },
      { chart: { kind: 'boxplot', title: 'Two', y_label: 'S', groups: two } },
    ]);
    expect(charts).toHaveLength(2);
  });

  it.each([
    [['Happy', 'Unhappy'], 'Dim 1', 'Dim 2', 30],
    [['Big spenders', 'Light buyers', 'Switchers'], 'Component 1', 'Component 2', 12],
    [['A', 'B', 'C', 'D'], 'Dimension 1', 'Dimension 2', 80],
  ])(
    'draws one segment map when the run and its stored copy round points differently (%j)',
    (groups, xLabel, yLabel, size) => {
      const points = (shift: number) =>
        Array.from({ length: size }, (_, index) => ({
          x: index + shift,
          y: index * 2 + shift,
          group: groups[index % groups.length],
        }));
      const charts = chartsFromToolPayloads([
        {
          report: {
            chart: {
              kind: 'scatter',
              title: 'Cluster scatter (first two dimensions)',
              x_label: xLabel,
              y_label: yLabel,
              points: points(0.001),
            },
          },
        },
        {
          result: {
            report: {
              chart: {
                kind: 'scatter',
                title: 'Segments',
                x_label: xLabel,
                y_label: yLabel,
                points: points(0.0012),
              },
            },
          },
        },
      ]);
      expect(charts).toHaveLength(1);
    }
  );

  it.each([
    {
      title: 'Cluster scatter (first two dimensions)',
      groups: ['Value-led convinced', 'Happy', 'Unconvinced unhappy'],
      size: 24,
    },
    {
      title: 'DBSCAN clusters',
      groups: ['Noise', 'Engaged frequent', 'Lapsed light spenders'],
      size: 18,
    },
    {
      title: 'Latent class map',
      groups: ['Promoters', 'Sceptics', 'At-risk loyalists', 'Aware non-intenders'],
      size: 40,
    },
  ])(
    'draws one map when a report lists the same scatter as chart and charts ($title)',
    ({ title, groups, size }) => {
      const points = Array.from({ length: size }, (_, index) => ({
        x: index * 0.1,
        y: (index % 5) - 2,
        group: groups[index % groups.length],
      }));
      const scatter = {
        kind: 'scatter' as const,
        title,
        x_label: 'Dim 1',
        y_label: 'Dim 2',
        points,
      };
      const charts = chartsFromToolPayloads({
        result: {
          report: {
            chart: scatter,
            charts: [scatter],
          },
        },
      });
      expect(charts).toHaveLength(1);
      expect(charts[0]?.kind).toBe('scatter');
      expect(charts[0] && 'title' in charts[0] ? charts[0].title : '').toBe(title);
    }
  );

  it('keeps two maps of different dimensions or different segments', () => {
    const base = (x: string, group: string, shift = 0) => ({
      kind: 'scatter' as const,
      title: `Map ${x}`,
      x_label: x,
      y_label: 'Dim 2',
      points: [
        { x: 1 + shift, y: 1, group },
        { x: 2 + shift, y: 3, group },
      ],
    });
    expect(
      chartsFromToolPayloads([{ chart: base('Dim 1', 'A') }, { chart: base('Dim 3', 'A', 4) }])
    ).toHaveLength(2);
    expect(
      chartsFromToolPayloads([
        { chart: { ...base('Dim 1', 'A'), title: 'One', points: [{ x: 1, y: 1, group: 'A' }] } },
        { chart: { ...base('Dim 1', 'B'), title: 'Two', points: [{ x: 5, y: 9, group: 'B' }] } },
      ])
    ).toHaveLength(2);
  });

  it.each([
    { rows: ['North', 'South', 'East'], cols: ['Price', 'Taste'], axis: '(84% of inertia)' },
    { rows: ['A', 'B'], cols: ['Fast', 'Cheap', 'Near', 'Friendly'], axis: '(61% of inertia)' },
    { rows: ['Under 35', '35-54', '55+', 'All'], cols: ['Stores'], axis: '(100% of inertia)' },
  ])(
    'a correspondence map reaching the report twice is drawn once ($rows.length rows)',
    ({ rows, cols, axis }) => {
      const map = (title: string, jitter: number) => ({
        kind: 'scatter' as const,
        title,
        x_label: `Dimension 1 ${axis}`,
        y_label: 'Dimension 2',
        label_points: true,
        points: [
          ...rows.map((label, i) => ({
            x: i + jitter,
            y: 1 - i,
            label,
            group: 'Rows',
            always_label: true,
          })),
          ...cols.map((label, i) => ({ x: -i - 1 + jitter, y: i, label, group: 'Columns' })),
        ],
      });
      const once = dedupeSameFigures([map('Correspondence map', 0)]);
      expect(once).toHaveLength(1);
      expect(
        dedupeSameFigures([map('Correspondence map', 0), map('Correspondence map', 0)])
      ).toHaveLength(1);
      expect(
        dedupeSameFigures([map('Correspondence map', 0), map('Map of the answers', 0.0004)])
      ).toHaveLength(1);
    }
  );

  it('keeps both missing-data charts when one sits on the report and one on the envelope', () => {
    const patterns = {
      kind: 'bar' as const,
      title: 'Missing patterns',
      categories: ['None', 'Q2 only'],
      values: [70, 30],
    };
    const byCase = {
      kind: 'bar' as const,
      title: 'Blank questions per respondent',
      categories: ['0', '1', '2'],
      values: [40, 35, 25],
    };
    const charts = chartsFromToolPayloads({
      report: { charts: [patterns] },
      charts: [patterns, byCase],
      chart: patterns,
    });
    expect(charts.map(chart => ('title' in chart ? chart.title : ''))).toEqual([
      'Missing patterns',
      'Blank questions per respondent',
    ]);
  });

  it('keeps different charts when deduping the same figures', () => {
    const bar = {
      kind: 'bar' as const,
      title: 'Share',
      x_label: 'Group',
      y_label: 'Percent',
      categories: ['A', 'B'],
      values: [1, 2],
    };
    const other = { ...bar, title: 'Other share', categories: ['C', 'D'], values: [3, 4] };
    expect(dedupeSameFigures([bar as never, other as never])).toHaveLength(2);
  });
});
