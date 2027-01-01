import {
  bannerFootnote,
  bannerHeading,
  bannerRowStatText,
  chartAxisTitles,
  chartFromBannerSeries,
  chartSeriesFromBook,
  chartSignificanceNote,
  codedStub,
  concatenateLetters,
  efficiencyPercent,
  finishBannerChart,
  formatProjectedK,
  formatProjectedThousands,
  formatUniverseThousands,
  lettersFor,
  mediaCellLines,
  mediaCellText,
  selectionFromCell,
  smallMultipleSeries,
  stubRowHeading,
  styleBannerChart,
  type BannerChartSeries,
} from './flow-survey';
import { percentErrorEnds, wilsonPercentCi } from './chart-banner-overlays';

describe('flow survey grid', () => {
  it('quotes the standard deviation on an SD row and the mean on a mean row', () => {
    const cell = { banner_id: 'age=fare', mean: 42.5, sd: 11.25 };
    expect(bannerRowStatText(cell, 'mean', 1)).toBe('42.5');
    expect(bannerRowStatText(cell, 'sd', 1)).toBe('11.3');
    expect(bannerRowStatText(cell, 'sd', 1)).not.toBe(bannerRowStatText(cell, 'mean', 1));
  });

  it('prefers the value label over a stored banner code', () => {
    expect(
      bannerHeading({
        id: 'region=1',
        label: 'East',
        codes: [{ code: '1' }],
      })
    ).toBe('East');
    expect(bannerHeading({ id: 'region=1', codes: [{ code: '1' }] })).toBe('1');
  });

  it('treats a coded open end as a multi-response stub from the API record', () => {
    expect(codedStub('open_end_codes', { coded_multi: true })).toEqual({
      column: 'open_end_codes',
      multiple_response: true,
      value_delimiter: '|',
    });
    expect(codedStub('sat_reason_themes', { source_text_column: 'sat_reason' })).toEqual({
      column: 'sat_reason_themes',
      multiple_response: true,
      value_delimiter: '|',
    });
    expect(codedStub('custom_themes', { coded_multi: true, code_delimiter: '|' })).toEqual({
      column: 'custom_themes',
      multiple_response: true,
      value_delimiter: '|',
    });
    expect(codedStub('measure')).toEqual({ column: 'measure' });
    expect(codedStub('open_end_codes')).toEqual({ column: 'open_end_codes' });
    expect(codedStub('sat_reason_themes')).toEqual({ column: 'sat_reason_themes' });
  });

  it('keeps the cell percent, base, and n for the evidence drill', () => {
    const selected = selectionFromCell(
      { resolved_weight: 'weight', run_id: 'run-slim-1' },
      { id: 'row-1', label: 'Theme', source_text_column: 'open_end' },
      {
        banner_id: 'total',
        stub_row_id: 'row-1',
        percent: 25,
        unweighted_n: 4,
        column_unweighted_n: 12,
        provenance: { row_uid_bitset: 'bitset' },
      },
      'A'
    );
    expect(selected).toMatchObject({
      percent: '25.0%',
      n: '4',
      base: '12',
      weight: 'weight',
      textColumn: 'open_end',
      bitset: 'bitset',
      letter: 'A',
      runId: 'run-slim-1',
      stubRowId: 'row-1',
      bannerId: 'total',
    });
  });

  it('uses an origin bitset when the cell does not carry one of its own', () => {
    const selected = selectionFromCell(
      {},
      { id: 'row-1', label: 'Theme', column: 'open_end' },
      {
        banner_id: 'total',
        percent: 10,
        unweighted_n: 2,
        column_unweighted_n: 8,
        provenance: { origin_bitsets: { origin: { row_uid_bitset: 'abc' } } },
      }
    );
    expect(selected?.bitset).toBe('abc');
    expect(selected?.percent).toBe('10.0%');
  });

  it('keeps the cell claim when provenance says the bitset is unavailable', () => {
    const selected = selectionFromCell(
      {},
      { id: 'row-1', label: 'Theme', column: 'open_end' },
      {
        banner_id: 'total',
        percent: 10,
        unweighted_n: 2,
        column_unweighted_n: 8,
        provenance: {
          provenance_unavailable: 'unknown_row_uids',
          origin_bitsets: { origin: { row_uid_bitset: 'abc' } },
        },
      }
    );
    expect(selected?.bitset).toBe('');
    expect(selected?.n).toBe('2');
  });

  it('names a selected banner column by the variable label', () => {
    expect(
      bannerHeading({
        id: 'member=1',
        label: 'Selected',
        column_label: 'Member role',
        letter_slot: 'b',
      })
    ).toBe('Member role');
  });

  it('maps reach Selected / Not selected to reader labels and strips period stems', () => {
    expect(
      bannerHeading({
        id: 'econ=1',
        label: 'Selected',
        column_label: 'Aurora Daily (Brand) (Total Reach) ~ Past 30 days reach',
      })
    ).toBe('Aurora Daily readers');
    expect(
      bannerHeading({
        id: 'econ=0',
        label: 'Not selected',
        column_label: 'Aurora Daily (Brand) (Total Reach) ~ Past 30 days reach',
      })
    ).toBe('Non-readers');
    expect(
      bannerHeading({
        id: 'beta=1',
        label: 'Yes',
        column_label: 'Past 30 days reach, Beta Weekly (any platform)',
      })
    ).toBe('Beta Weekly readers');
    expect(
      bannerHeading({
        id: 'cedar=0',
        label: 'No',
        column_label: 'Cedar Press ~ Last 7 days reach',
      })
    ).toBe('Non-readers');
  });

  it('names a bare code-1 banner column by the variable label', () => {
    expect(
      bannerHeading({
        id: 'inv=1',
        label: '1',
        column_label: 'Institutional investor',
        letter_slot: 'A',
      })
    ).toBe('Institutional investor');
    expect(
      bannerHeading(
        {
          id: 'inv=1',
          label: '1.0',
          letter_slot: 'A',
        },
        'US institutional investors'
      )
    ).toBe('US institutional investors');
    // Audience wording wins over a column_label that is still the variable name.
    expect(
      bannerHeading(
        {
          id: 'inv=1',
          label: '1',
          column_label: 'inv_institutional',
          codes: [{ column: 'inv_institutional', code: '1' }],
          letter_slot: 'A',
        },
        'US institutional investors'
      )
    ).toBe('US institutional investors');
  });

  it('shows rake efficiency as a percent', () => {
    expect(efficiencyPercent(0.82)).toBe('82.0%');
  });

  it('concatenates column letters in A–Z order and drops McNemar when mixed', () => {
    expect(concatenateLetters(['C', 'a', 'A', 'B', 'e'])).toBe('ABCe');
    expect(
      lettersFor(
        [
          { stub_row_id: 'yes', banner_id: 'london', letter: 'A', comparison_type: 'column_pair' },
          { stub_row_id: 'yes', banner_id: 'london', letter: 'e', comparison_type: 'column_pair' },
          { stub_row_id: 'yes', banner_id: 'london', letter: 'B', comparison_type: 'paired_item' },
          { stub_row_id: 'yes', banner_id: 'london', letter: 'C', comparison_type: 'column_pair' },
        ],
        'yes',
        'london'
      )
    ).toBe('ACe');
  });

  it('formats projected thousands as whole 000s or compact k (TEN-245 / Paper 14b)', () => {
    expect(formatProjectedThousands(24497.6)).toBe('24,498');
    expect(formatProjectedThousands(19673.7)).toBe('19,674');
    expect(formatProjectedK(24497.6)).toBe('24,498k');
    expect(formatProjectedK(47.5)).toBe('47.5k');
    expect(formatUniverseThousands(105700.0)).toBe('105,700k');
  });

  it('shows projected thousands and index beside the column percent only when toggled on', () => {
    expect(
      mediaCellText({
        banner_id: 'total',
        percent: 39.4,
        projected_thousands: 102.6,
        index: 131.2,
      })
    ).toBe('39.4%');
    expect(
      mediaCellText(
        {
          banner_id: 'total',
          percent: 39.4,
          projected_thousands: 102.6,
          index: 131.2,
        },
        'percent',
        1,
        { includeProjected: true, includeIndex: true }
      )
    ).toBe('39.4% · 103k · idx 131');
    expect(
      mediaCellText(
        {
          banner_id: 'total',
          percent: 69.0,
          projected_thousands: 2678.957,
          index: 100,
        },
        'percent',
        1,
        { includeProjected: true, includeIndex: true }
      )
    ).toBe('69.0% · 2,679k · idx 100');
    expect(
      mediaCellText(
        {
          banner_id: 'total',
          percent: 69.0,
          projected_thousands: 2678.957,
          index: 100,
        },
        'percent',
        1,
        { includeProjected: false, includeIndex: false }
      )
    ).toBe('69.0%');
  });

  it('names the paired McNemar test when brands are compared inside a column', () => {
    expect(
      bannerFootnote({
        paired_within_items: true,
        letter_test: 'Paired McNemar test at 95%.',
        significance_display: 'column_letters',
        letters: [{ stub_row_id: 'a:1', banner_id: 'total', letter: 'B' }],
        base_footer: 'Paired McNemar test at 95%.',
      })
    ).toContain('Paired McNemar test at 95%');
  });

  it.each([
    {
      notes: ['Arrows use no multiple-comparison correction.'],
      display: 'none',
      expectIn: ['Arrows use no multiple-comparison correction.'],
      expectOut: [/Displayr/i],
    },
    {
      notes: [
        'Column letters use a Bonferroni correction across the column pairs tested; Displayr applies no correction to column comparisons by default.',
        'Arrows use no multiple-comparison correction.',
      ],
      display: 'column_letters',
      expectIn: ['Arrows use no multiple-comparison correction.'],
      expectOut: [/Displayr/i, /Bonferroni correction across/],
    },
    {
      notes: ['  ', 7, 'Arrows use no multiple-comparison correction.'],
      display: 'cell_comparisons',
      expectIn: ['Arrows use no multiple-comparison correction.'],
      expectOut: [/\b7\b/],
    },
  ])(
    'adds client-safe methods notes only ($display)',
    ({ notes, display, expectIn, expectOut }) => {
      const book = {
        significance_display: display,
        methods_notes: notes,
        answered_n: 10,
        base_footer: 'Arrows use no multiple-comparison correction.',
      };
      const line = bannerFootnote(book);
      for (const note of expectIn) {
        expect(line).toContain(note);
        expect(line.split(note).length).toBe(2);
      }
      for (const pattern of expectOut) {
        expect(line).not.toMatch(pattern);
      }
      expect(bannerFootnote({ answered_n: 10 })).not.toContain('Kish');
    }
  );

  it('still names Paired McNemar when no lettered cell survived and display is none', () => {
    expect(
      bannerFootnote({
        paired_within_items: true,
        letter_test: 'Paired McNemar test at 95%.',
        significance_display: 'none',
        letters: [],
        base_footer: 'Paired McNemar test at 95%.',
      })
    ).toContain('Paired McNemar test at 95%');
  });

  it.each([
    { labels: ['Alpha', 'Beta'], slots: ['A', 'B'] },
    { labels: ['North Daily', 'Capital Press', 'Ledger', 'Metro'], slots: ['A', 'B', 'C', 'D'] },
    {
      labels: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'],
      slots: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
    },
  ])(
    'letters paired stub rows and drops column slots on charts ($labels.length items)',
    ({ labels, slots }) => {
      for (let index = 0; index < labels.length; index += 1) {
        expect(
          stubRowHeading({ id: `r${index}`, label: labels[index], letter_slot: slots[index] })
        ).toBe(`${labels[index]} (${slots[index]})`);
      }
      const book = {
        paired_within_items: true,
        significance_display: 'column_letters',
        letter_test:
          'Paired McNemar test at 95%. A letter marks a value significantly higher than that row.',
        banner_columns: [
          { id: 'total', label: 'Total' },
          { id: 'audience', label: 'Named audience', letter_slot: 'A' },
        ],
        rows: labels.map((label, index) => ({
          id: `r${index}`,
          label,
          letter_slot: slots[index],
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 10 + index },
            { banner_id: 'audience', percent: 20 + index * 2 },
          ],
        })),
        letters: [
          { stub_row_id: 'r0', banner_id: 'audience', letter: 'B', comparison_type: 'paired_item' },
        ],
      };
      const series = chartSeriesFromBook(book);
      expect(series.map(item => item.label)).toEqual(
        labels.map((label, index) => `${label} (${slots[index]})`)
      );
      for (const row of series) {
        for (const value of row.values) {
          expect(value.name).not.toMatch(/\([A-H]\)$/);
        }
      }
    }
  );

  it('stacks reach cell lines like Paper 5d (percent, projected+index, n) when toggled', () => {
    expect(
      mediaCellLines(
        {
          banner_id: 'total',
          percent: 42.0,
          projected_thousands: 1014.2,
          index: 105,
          unweighted_n: 212,
        },
        1,
        { includeProjected: true, includeIndex: true, includeUnweighted: true }
      )
    ).toEqual({
      percent: '42.0%',
      detail: '1,014k · idx 105',
      base: 'n 212',
    });
    expect(
      mediaCellLines({
        banner_id: 'total',
        percent: 42.0,
        projected_thousands: 1014.2,
        index: 105,
        unweighted_n: 212,
      })
    ).toEqual({
      percent: '42.0%',
      detail: '',
      base: '',
    });
  });

  it('charts the same banner cells as grouped bars, and remaps to line or pie', () => {
    const book = {
      banner_columns: [
        { id: 'total', label: 'Total' },
        { id: 'east', label: 'East' },
        { id: 'north', label: 'North' },
      ],
      rows: [
        {
          id: 'yes',
          label: 'Yes',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 50 },
            { banner_id: 'east', percent: 60 },
            { banner_id: 'north', percent: 40 },
          ],
        },
        {
          id: 'no',
          label: 'No',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 50 },
            { banner_id: 'east', percent: 40 },
            { banner_id: 'north', percent: 60 },
          ],
        },
        {
          id: 'base',
          label: 'Base',
          kind: 'base',
          cells: [{ banner_id: 'east', unweighted_n: 100 }],
        },
      ],
    };
    const series = chartSeriesFromBook(book);
    expect(series).toEqual([
      {
        label: 'Yes',
        valueKind: 'percent',
        values: [
          { name: 'East', value: 60 },
          { name: 'North', value: 40 },
        ],
      },
      {
        label: 'No',
        valueKind: 'percent',
        values: [
          { name: 'East', value: 40 },
          { name: 'North', value: 60 },
        ],
      },
    ]);

    const bars = chartFromBannerSeries(series, 'bar', { title: 'Awareness' });
    expect(bars).toMatchObject({
      kind: 'bar_grouped',
      title: 'Awareness',
      categories: ['East', 'North'],
      series: [
        { name: 'Yes', values: [60, 40] },
        { name: 'No', values: [40, 60] },
      ],
    });

    expect(chartFromBannerSeries(series, 'line')?.kind).toBe('line');
    expect(chartFromBannerSeries(series, 'area')?.kind).toBe('area');

    expect(chartFromBannerSeries(series, 'stacked', { title: 'Awareness' })).toMatchObject({
      kind: 'bar_stacked',
      title: 'Awareness',
      categories: ['East', 'North'],
      series: [
        { name: 'Yes', values: [60, 40] },
        { name: 'No', values: [40, 60] },
      ],
    });
    expect(chartFromBannerSeries(series, 'stacked_100')).toMatchObject({
      kind: 'bar_stacked_100',
      y_label: 'Percent',
    });
    expect(chartFromBannerSeries(series, 'horizontal')).toMatchObject({
      kind: 'bar_horizontal',
      x_label: 'Percent',
      categories: ['East', 'North'],
    });

    const ranked = chartFromBannerSeries(series, 'ranked', {
      title: 'Reach',
      highlightAnswer: 'No',
      accent: '#1E6B58',
      muted: '#CFCFCB',
    });
    expect(ranked).toMatchObject({
      kind: 'bar_horizontal',
      title: 'Reach',
      data_labels: true,
      highlight_category: 'No',
      // Sorted by East % descending: Yes 60, No 40 — highlight stays on No.
      categories: ['Yes', 'No'],
      series: [{ name: 'East', values: [60, 40] }],
      category_fills: ['#CFCFCB', '#1E6B58'],
    });

    const counted = chartFromBannerSeries(
      series.map(row => ({
        ...row,
        values: row.values.map((cell, index) => ({ ...cell, n: 40 + index * 10 })),
      })),
      'ranked'
    );
    // Ranked reads the first banner column. Both rows carry that column's n.
    expect(counted && 'series' in counted ? counted.series[0]?.counts : undefined).toEqual([
      40, 40,
    ]);

    const pie = chartFromBannerSeries(series, 'pie', { title: 'Awareness' });
    expect(pie).toEqual({
      kind: 'pie',
      title: 'Awareness · East',
      categories: ['Yes', 'No'],
      values: [60, 40],
    });

    expect(chartFromBannerSeries(series, 'donut', { title: 'Awareness' })).toEqual({
      kind: 'donut',
      title: 'Awareness · East',
      categories: ['Yes', 'No'],
      values: [60, 40],
    });

    const single = chartFromBannerSeries([series[0]!], 'pie');
    expect(single).toEqual({
      kind: 'pie',
      title: '',
      categories: ['East', 'North'],
      values: [60, 40],
    });
  });

  it.each([
    {
      name: 'satisfaction answers under Total',
      banner_columns: [{ id: 'total', label: 'Total' }],
      rows: [
        {
          id: 'sat',
          label: 'Satisfied',
          kind: 'value',
          cells: [{ banner_id: 'total', percent: 45.2, unweighted_n: 91 }],
        },
        {
          id: 'neu',
          label: 'Neutral',
          kind: 'value',
          cells: [{ banner_id: 'total', percent: 30, unweighted_n: 60 }],
        },
        {
          id: 'dis',
          label: 'Dissatisfied',
          kind: 'value',
          cells: [{ banner_id: 'total', percent: 24.8, unweighted_n: 49 }],
        },
      ],
      pieCategories: ['Satisfied', 'Neutral', 'Dissatisfied'],
      pieValues: [45.2, 30, 24.8],
      pieCounts: [91, 60, 49],
      funnelStages: ['Satisfied', 'Neutral', 'Dissatisfied'],
    },
    {
      name: 'visit frequency under a named column',
      banner_columns: [{ id: 'aud', label: 'region=North' }],
      rows: [
        {
          id: 'w',
          label: 'Weekly',
          kind: 'value',
          cells: [{ banner_id: 'aud', percent: 12.5, unweighted_n: 25 }],
        },
        {
          id: 'm',
          label: 'Monthly',
          kind: 'value',
          cells: [{ banner_id: 'aud', percent: 37.5, weighted_n: 75.2 }],
        },
        {
          id: 'r',
          label: 'Rarely',
          kind: 'value',
          cells: [{ banner_id: 'aud', percent: 50, unweighted_n: 100 }],
        },
      ],
      pieCategories: ['Weekly', 'Monthly', 'Rarely'],
      pieValues: [12.5, 37.5, 50],
      pieCounts: [25, 75.2, 100],
      funnelStages: ['Weekly', 'Monthly', 'Rarely'],
    },
    {
      name: 'single stub row pie of banner columns',
      banner_columns: [
        { id: 'east', label: 'region=East' },
        { id: 'west', label: 'region=West' },
      ],
      rows: [
        {
          id: 'yes',
          label: 'Yes',
          kind: 'value',
          cells: [
            { banner_id: 'east', percent: 71.1, unweighted_n: 1422 },
            { banner_id: 'west', percent: 18.9, unweighted_n: 378 },
          ],
        },
      ],
      pieCategories: ['East', 'West'],
      pieValues: [71.1, 18.9],
      pieCounts: [1422, 378],
      funnelStages: ['East', 'West'],
      singleRowPie: true,
    },
  ])(
    'carries cell counts onto pie, donut and funnel charts ($name)',
    ({ banner_columns, rows, pieCategories, pieValues, pieCounts, funnelStages, singleRowPie }) => {
      const book = { banner_columns, rows };
      const series = chartSeriesFromBook(book);
      expect(series.flatMap(row => row.values.map(cell => cell.n))).toEqual(
        expect.arrayContaining(pieCounts)
      );

      const pieSource = singleRowPie ? [series[0]!] : series;
      for (const kind of ['pie', 'donut'] as const) {
        const chart = chartFromBannerSeries(pieSource, kind);
        expect(chart).toMatchObject({
          kind,
          categories: pieCategories,
          values: pieValues,
          counts: pieCounts,
        });
      }

      const bars = chartFromBannerSeries(series, 'bar');
      expect(bars && 'series' in bars ? bars.series[0]?.counts : undefined).toEqual(
        expect.arrayContaining(pieCounts)
      );

      const funnel = chartFromBannerSeries(pieSource, 'funnel');
      expect(funnel).toMatchObject({
        kind: 'funnel',
        stages: funnelStages,
        values: pieValues,
        counts: pieCounts,
      });

      const sorted = styleBannerChart(chartFromBannerSeries(pieSource, 'pie'), { sort: 'desc' });
      if (!sorted || sorted.kind !== 'pie') throw new Error('expected pie');
      const order = [...pieValues]
        .map((value, index) => ({ value, index }))
        .sort((a, b) => b.value - a.value)
        .map(item => item.index);
      expect(sorted.counts).toEqual(order.map(index => pieCounts[index]));
    }
  );

  it('carries the same column letters onto bar, stacked, horizontal, line, area, pie and donut charts', () => {
    const book = {
      significance_display: 'letters',
      letter_test: 'Column proportions test at 95%',
      banner_columns: [
        { id: 'total', label: 'Total' },
        { id: 'east', label: 'region=East', letter_slot: 'A' },
        { id: 'north', label: 'region=North', letter_slot: 'B' },
      ],
      letters: [{ stub_row_id: 'yes', banner_id: 'east', letter: 'B' }],
      rows: [
        {
          id: 'yes',
          label: 'Yes',
          kind: 'value',
          cells: [
            { banner_id: 'east', percent: 60 },
            { banner_id: 'north', percent: 40 },
          ],
        },
        {
          id: 'no',
          label: 'No',
          kind: 'value',
          cells: [
            { banner_id: 'east', percent: 40 },
            { banner_id: 'north', percent: 60 },
          ],
        },
      ],
    };
    const series = chartSeriesFromBook(book);
    expect(series[0]?.values[0]).toEqual({ name: 'East', value: 60, letter: 'B' });
    expect(series[0]?.values[1]).toEqual({ name: 'North', value: 40 });
    expect(chartSignificanceNote(book)).toBe('Column proportions test at 95%');

    const note = chartSignificanceNote(book);
    const bars = chartFromBannerSeries(series, 'bar', {
      title: 'Awareness',
      significanceNote: note,
    });
    expect(bars).toMatchObject({
      kind: 'bar_grouped',
      significance_note: 'Column proportions test at 95%',
      series: [
        { name: 'Yes', values: [60, 40], letters: ['B', ''] },
        { name: 'No', values: [40, 60] },
      ],
    });
    expect(chartFromBannerSeries(series, 'line', { significanceNote: note })).toMatchObject({
      kind: 'line',
      series: [{ name: 'Yes', letters: ['B', ''] }, { name: 'No' }],
      significance_note: note,
    });
    expect(chartFromBannerSeries(series, 'area', { significanceNote: note })).toMatchObject({
      kind: 'area',
      series: [{ name: 'Yes', letters: ['B', ''] }, { name: 'No' }],
    });

    expect(chartFromBannerSeries(series, 'stacked', { significanceNote: note })).toMatchObject({
      kind: 'bar_stacked',
      series: [{ name: 'Yes', letters: ['B', ''] }, { name: 'No' }],
    });
    expect(chartFromBannerSeries(series, 'horizontal', { significanceNote: note })).toMatchObject({
      kind: 'bar_horizontal',
      series: [{ name: 'Yes', letters: ['B', ''] }, { name: 'No' }],
    });
    expect(
      chartFromBannerSeries(series, 'ranked', {
        significanceNote: note,
        highlightAnswer: 'Yes',
      })
    ).toMatchObject({
      kind: 'bar_horizontal',
      data_labels: true,
      highlight_category: 'Yes',
      series: [{ letters: ['B', ''] }],
      significance_note: note,
    });

    const pie = chartFromBannerSeries([series[0]!], 'pie', { significanceNote: note });
    expect(pie).toMatchObject({
      kind: 'pie',
      categories: ['East', 'North'],
      values: [60, 40],
      letters: ['B', ''],
      significance_note: note,
    });
    expect(chartFromBannerSeries([series[0]!], 'donut', { significanceNote: note })).toMatchObject({
      kind: 'donut',
      letters: ['B', ''],
      significance_note: note,
    });
  });

  it('omits chart letters when significance display is off', () => {
    const book = {
      significance_display: 'none',
      banner_columns: [
        { id: 'east', label: 'East', letter_slot: 'A' },
        { id: 'north', label: 'North', letter_slot: 'B' },
      ],
      letters: [{ stub_row_id: 'yes', banner_id: 'east', letter: 'B' }],
      rows: [
        {
          id: 'yes',
          label: 'Yes',
          kind: 'value',
          cells: [
            { banner_id: 'east', percent: 60 },
            { banner_id: 'north', percent: 40 },
          ],
        },
      ],
    };
    expect(chartSeriesFromBook(book)[0]?.values[0]).toEqual({ name: 'East', value: 60 });
    expect(chartSignificanceNote(book)).toBeUndefined();
  });

  it('names the column means test on a means chart footnote', () => {
    const book = {
      significance_display: 'column_letters',
      letter_test:
        'Column proportions test at 95%. A letter marks a value significantly higher than that column.',
      letters: [{ banner_id: 'early', letter: 'A' }],
      banner_columns: [
        { id: 'total', label: 'Total' },
        { id: 'early', label: 'Early' },
      ],
      rows: [
        {
          id: 'hours:mean',
          label: 'Mean',
          kind: 'mean',
          column: 'hours',
          cells: [
            { banner_id: 'total', mean: 7.4, unweighted_n: 90 },
            { banner_id: 'early', mean: 6.8, unweighted_n: 30 },
          ],
        },
      ],
    };
    expect(chartSignificanceNote(book)).toMatch(/column means test/i);
    expect(chartSignificanceNote(book)).not.toMatch(/column proportions/i);
  });
});

describe('theme read', () => {
  it('names the largest theme and the largest significant segment gap', () => {
    const { themeRead } = jest.requireActual('./flow-survey');
    const book = {
      banner_columns: [
        { id: 'total', label: 'Total' },
        { id: 'r=E', label: 'region=East', letter_slot: 'A' },
        { id: 'r=N', label: 'region=North', letter_slot: 'B' },
      ],
      letters: [{ stub_row_id: 'price', banner_id: 'r=E', letter: 'B' }],
      rows: [
        {
          id: 'price',
          label: 'Price',
          kind: 'value',
          cells: [
            { banner_id: 'total', percent: 31 },
            { banner_id: 'r=E', percent: 40 },
            { banner_id: 'r=N', percent: 22 },
          ],
        },
        {
          id: 'staff',
          label: 'Staff',
          kind: 'value',
          cells: [{ banner_id: 'total', percent: 12 }],
        },
      ],
    };
    const read = themeRead(book);
    expect(read.text).toBe(
      'Price is the largest theme, at 31% overall. Price is higher in East (40%) than North (22%) at 95%.'
    );
    expect(read.bannerId).toBe('r=E');
  });
});

describe('banner chart families, styling and small multiples', () => {
  const make = (
    rows: string[],
    cols: string[],
    cell: (r: number, c: number) => number,
    letterAt?: (r: number, c: number) => string
  ): BannerChartSeries[] =>
    rows.map((label, r) => ({
      label,
      values: cols.map((name, c) => ({
        name,
        value: cell(r, c),
        ...(letterAt?.(r, c) ? { letter: letterAt(r, c) } : {}),
      })),
    }));

  const shapes: { name: string; series: BannerChartSeries[] }[] = [
    { name: '3x2', series: make(['A', 'B', 'C'], ['Left', 'Right'], (r, c) => 10 + r * 7 + c * 3) },
    {
      name: '5x4 with letters',
      series: make(
        ['p', 'q', 'r', 's', 't'],
        ['W', 'X', 'Y', 'Z'],
        (r, c) => 80 - r * 11 + c,
        (r, c) => (r === 1 && c === 2 ? 'W' : '')
      ),
    },
    {
      name: '2x6',
      series: make(['one', 'two'], ['a', 'b', 'c', 'd', 'e', 'f'], (r, c) => c * 5 + r),
    },
  ];

  it.each(shapes)(
    'builds stacked and 100% stacked areas from any table shape ($name)',
    ({ series }) => {
      for (const kind of ['area_stacked', 'area_stacked_100'] as const) {
        const chart = chartFromBannerSeries(series, kind);
        expect(chart?.kind).toBe(kind);
        if (chart && 'series' in chart) {
          expect(chart.series).toHaveLength(series.length);
          expect(chart.categories).toEqual(series[0]!.values.map(item => item.name));
          if (kind === 'area_stacked_100') expect(chart.y_label).toBe('Percent');
        }
      }
    }
  );

  it.each(shapes)(
    'keeps every table cell on stacked bar, 100% stacked and stacked area ($name)',
    ({ series }) => {
      const expectedCats = series[0]!.values.map(item => item.name);
      const expectedSeries = series.map(row => ({
        name: row.label,
        values: expectedCats.map(name => row.values.find(item => item.name === name)?.value ?? 0),
      }));
      for (const [kind, chartKind] of [
        ['stacked', 'bar_stacked'],
        ['stacked_100', 'bar_stacked_100'],
        ['area_stacked', 'area_stacked'],
      ] as const) {
        const chart = chartFromBannerSeries(series, kind);
        expect(chart).toMatchObject({
          kind: chartKind,
          categories: expectedCats,
          series: expectedSeries,
        });
        if (kind === 'stacked_100') expect(chart).toMatchObject({ y_label: 'Percent' });
      }
    }
  );

  it.each([
    {
      name: 'agree / disagree words',
      series: make(
        ['Strongly disagree', 'Disagree', 'Neither', 'Agree', 'Strongly agree'],
        ['North', 'South'],
        (r, c) => [12, 18, 10, 30, 30][r]! + c * 2
      ),
      negNames: ['Strongly disagree', 'Disagree'],
      posNames: ['Neither', 'Agree', 'Strongly agree'],
    },
    {
      name: 'satisfaction words',
      series: make(
        ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'],
        ['Under 35', '35-54', '55+'],
        (r, c) => 8 + r * 5 + c * 3
      ),
      negNames: ['Very dissatisfied', 'Dissatisfied'],
      posNames: ['Neutral', 'Satisfied', 'Very satisfied'],
    },
    {
      name: 'ordered numeric codes',
      series: make(['1', '2', '3', '4', '5'], ['Wave A', 'Wave B'], (r, c) => 10 + r * 4 + c),
      negNames: ['1', '2'],
      posNames: ['3', '4', '5'],
    },
  ])(
    'builds a Likert diverging stack that keeps column totals at 100% ($name)',
    ({ series, negNames, posNames }) => {
      const chart = chartFromBannerSeries(series, 'diverging');
      expect(chart?.kind).toBe('bar_diverging');
      if (!chart || chart.kind !== 'bar_diverging') return;
      expect(chart.categories).toEqual(series[0]!.values.map(item => item.name));
      expect(chart.series.map(row => row.name)).toEqual(series.map(row => row.label));
      chart.categories.forEach((_, gi) => {
        const signed = chart.series.map(row => row.values[gi] ?? 0);
        const absTotal = signed.reduce((sum, value) => sum + Math.abs(value), 0);
        expect(absTotal).toBeCloseTo(100, 5);
        for (const name of negNames) {
          const row = chart.series.find(item => item.name === name)!;
          expect(row.values[gi]!).toBeLessThanOrEqual(0);
          expect(row.diverging_split).toBeFalsy();
        }
        for (const name of posNames) {
          const row = chart.series.find(item => item.name === name)!;
          expect(row.values[gi]!).toBeGreaterThanOrEqual(0);
          // Neutral sits on both sides via diverging_split (TEN-170 C5).
          if (/neither|neutral|^3$/i.test(name)) {
            expect(row.diverging_split).toBe(true);
          } else {
            expect(row.diverging_split).toBeFalsy();
          }
        }
      });
    }
  );

  it.each(shapes)(
    'builds a heatmap with one row per answer and one column per group ($name)',
    ({ series }) => {
      const chart = chartFromBannerSeries(series, 'heatmap');
      expect(chart?.kind).toBe('heatmap');
      if (chart?.kind !== 'heatmap') return;
      expect(chart.rows).toEqual(series.map(row => row.label));
      expect(chart.columns).toEqual(series[0]!.values.map(item => item.name));
      expect(chart.values).toHaveLength(series.length);
      chart.values.forEach((row, r) =>
        row.forEach((value, c) => expect(value).toBe(series[r]!.values[c]!.value))
      );
      const lettered = series.some(row => row.values.some(item => item.letter));
      expect(Boolean(chart.letters)).toBe(lettered);
    }
  );

  it.each([
    {
      name: '3x3 letters on diagonal',
      series: make(
        ['Low', 'Mid', 'High'],
        ['North', 'Central', 'South'],
        (r, c) => 12 + r * 14 + c * 5,
        (r, c) => (r === c ? String.fromCharCode(65 + c) : '')
      ),
    },
    {
      name: '4x2 weighted-style sparse letters',
      series: make(
        ['Never', 'Rarely', 'Often', 'Always'],
        ['Wave 1', 'Wave 2'],
        (r, c) => 5 + r * 9 + c * 2,
        (r, c) => (r === 3 && c === 1 ? 'A' : r === 0 && c === 0 ? 'B' : '')
      ),
    },
    {
      name: '2x5 one lettered cell',
      series: make(
        ['Aware', 'Tried'],
        ['Brand A', 'Brand B', 'Brand C', 'Brand D', 'Brand E'],
        (r, c) => 70 - c * 8 - r * 5,
        (r, c) => (r === 0 && c === 3 ? 'CE' : '')
      ),
    },
  ])('keeps every crosstab cell and its letters on a heatmap payload ($name)', ({ series }) => {
    const chart = chartFromBannerSeries(series, 'heatmap');
    expect(chart?.kind).toBe('heatmap');
    if (chart?.kind !== 'heatmap') return;
    expect(chart.rows).toEqual(series.map(row => row.label));
    expect(chart.columns).toEqual(series[0]!.values.map(item => item.name));
    series.forEach((row, r) => {
      row.values.forEach((cell, c) => {
        expect(chart.values[r]![c]).toBe(cell.value);
        expect(chart.letters?.[r]?.[c] || '').toBe(cell.letter || '');
      });
    });
    expect(chart.letters?.flat().some(Boolean)).toBe(true);
  });

  it.each(shapes)(
    'keeps funnel stages in table order and never sorts them ($name)',
    ({ series }) => {
      const chart = chartFromBannerSeries(series, 'funnel');
      expect(chart?.kind).toBe('funnel');
      if (chart?.kind !== 'funnel') return;
      expect(chart.stages).toEqual(series.map(row => row.label));
      expect(chart.stages).toHaveLength(chart.values.length);
    }
  );

  it.each([
    {
      name: 'coded themes with Total column',
      series: make(
        ['Taste', 'Staff', 'Price', 'Queue'],
        ['Total'],
        (r, _c) => [42, 28, 19, 11][r]!
      ),
    },
    {
      name: 'open-end phrases with n',
      series: [
        {
          label: 'Friendly barista',
          values: [{ name: 'Mentions', value: 31.2, n: 156 }],
        },
        {
          label: 'Too expensive',
          values: [{ name: 'Mentions', value: 22.5, n: 112 }],
        },
        {
          label: 'Slow service',
          values: [{ name: 'Mentions', value: 18.1, n: 90 }],
        },
        {
          label: 'Great atmosphere',
          values: [{ name: 'Mentions', value: 14.4, n: 72 }],
        },
        {
          label: 'Inconsistent quality',
          values: [{ name: 'Mentions', value: 9.8, n: 49 }],
        },
      ],
    },
    {
      name: 'single theme row spread across groups',
      series: make(['Mention share'], ['Brand A', 'Brand B', 'Brand C'], (_r, c) => 55 - c * 12),
    },
  ])('keeps every theme and its value on a word cloud payload ($name)', ({ series }) => {
    const chart = chartFromBannerSeries(series, 'word_cloud');
    expect(chart?.kind).toBe('word_cloud');
    if (chart?.kind !== 'word_cloud') return;
    if (series.length === 1 && (series[0]?.values.length ?? 0) > 1) {
      expect(chart.words.map(word => word.label)).toEqual(series[0]!.values.map(item => item.name));
      expect(chart.words.map(word => word.value)).toEqual(
        series[0]!.values.map(item => item.value)
      );
    } else {
      expect(chart.words.map(word => word.label)).toEqual(series.map(row => row.label));
      series.forEach((row, index) => {
        expect(chart.words[index]!.value).toBe(row.values[0]!.value);
        if (typeof row.values[0]!.n === 'number') {
          expect(chart.words[index]!.n).toBe(row.values[0]!.n);
        }
      });
    }
    expect(chart.words.every(word => word.label.trim().length > 0)).toBe(true);
  });

  it('spreads a single row across its groups for a funnel', () => {
    const chart = chartFromBannerSeries(
      make(['Only'], ['Seen', 'Tried', 'Bought'], (_r, c) => 90 - c * 30),
      'funnel'
    );
    expect(chart).toMatchObject({ kind: 'funnel', stages: ['Seen', 'Tried', 'Bought'] });
    expect(chart && 'values' in chart ? chart.values : []).toEqual([90, 60, 30]);
  });

  it('sorts categories with their letters and errors, high to low and low to high', () => {
    const base = chartFromBannerSeries(
      make(
        ['Row'],
        ['lo', 'hi', 'mid'],
        (_r, c) => [10, 50, 30][c]!,
        (_r, c) => ['x', 'y', 'z'][c]!
      ),
      'bar'
    );
    const desc = styleBannerChart(base, { sort: 'desc' });
    const asc = styleBannerChart(base, { sort: 'asc' });
    const table = styleBannerChart(base, { sort: 'table' });
    if (
      !desc ||
      !asc ||
      !table ||
      !('series' in desc) ||
      !('series' in asc) ||
      !('series' in table)
    )
      throw new Error('expected category charts');
    expect(desc.categories).toEqual(['hi', 'mid', 'lo']);
    expect(desc.series[0]!.letters).toEqual(['y', 'z', 'x']);
    expect(asc.categories).toEqual(['lo', 'mid', 'hi']);
    expect(table.categories).toEqual(['lo', 'hi', 'mid']);
    // Input untouched.
    expect(base && 'categories' in base ? base.categories : []).toEqual(['lo', 'hi', 'mid']);
  });

  it('sorts several series by the total across them, and pie, funnel and heatmap rows', () => {
    const series = make(
      ['s1', 's2'],
      ['a', 'b', 'c'],
      (r, c) =>
        [
          [5, 1, 9],
          [5, 20, 0],
        ][r]![c]!
    );
    const stacked = styleBannerChart(chartFromBannerSeries(series, 'stacked'), { sort: 'desc' });
    expect(stacked && 'categories' in stacked ? stacked.categories : []).toEqual(['b', 'a', 'c']);

    const pie = styleBannerChart(chartFromBannerSeries([series[0]!], 'pie'), { sort: 'desc' });
    expect(pie && 'categories' in pie ? pie.categories : []).toEqual(['c', 'a', 'b']);

    const funnel = styleBannerChart(chartFromBannerSeries(series, 'funnel'), { sort: 'asc' });
    expect(funnel).toMatchObject({ kind: 'funnel' });

    const heat = styleBannerChart(
      chartFromBannerSeries(
        make(['small', 'big', 'mid'], ['x', 'y'], r => [1, 90, 40][r]!),
        'heatmap'
      ),
      { sort: 'desc' }
    );
    expect(heat && 'rows' in heat ? heat.rows : []).toEqual(['big', 'mid', 'small']);
  });

  it('keeps a ranked chart high to low unless asked to flip it, with fills following', () => {
    const series = make(['A', 'B', 'C', 'D'], ['Group'], r => [5, 40, 20, 33][r]!);
    const ranked = chartFromBannerSeries(series, 'ranked', { highlightAnswer: 'C' });
    const kept = styleBannerChart(ranked, { sort: 'table' });
    const flipped = styleBannerChart(ranked, { sort: 'asc' });
    if (!kept || !flipped || !('categories' in kept) || !('categories' in flipped))
      throw new Error('expected category charts');
    expect(kept.categories).toEqual(['B', 'D', 'C', 'A']);
    expect(flipped.categories).toEqual(['A', 'C', 'D', 'B']);
    const fillFor = (chart: typeof kept, name: string) =>
      'category_fills' in chart
        ? chart.category_fills?.[chart.categories.indexOf(name)]
        : undefined;
    expect(fillFor(flipped, 'C')).toBe(fillFor(kept, 'C'));
    expect(fillFor(flipped, 'A')).toBe(fillFor(kept, 'A'));
  });

  it('turns data labels and the legend on or off on any kind without touching the input', () => {
    const series = make(['A', 'B'], ['x', 'y', 'z'], (r, c) => r + c + 1);
    for (const kind of [
      'bar',
      'stacked',
      'line',
      'area_stacked',
      'pie',
      'heatmap',
      'funnel',
    ] as const) {
      const chart = chartFromBannerSeries(series, kind);
      const styled = styleBannerChart(chart, { dataLabels: true, legend: false });
      expect(styled).toMatchObject({ data_labels: true, show_legend: false });
      const off = styleBannerChart(chart, { dataLabels: false });
      expect(off).toMatchObject({ data_labels: false });
      expect(chart && 'show_legend' in chart ? chart.show_legend : undefined).toBeUndefined();
    }
    expect(styleBannerChart(null, { sort: 'desc' })).toBeNull();
  });

  it.each([
    {
      name: 'two-answer brand table',
      rows: ['Alpha', 'Beta'],
      cols: ['Total'],
      kind: 'bar' as const,
      position: 'outside' as const,
      decimals: 1 as const,
      note: 'Alpha leads this wave.',
    },
    {
      name: 'likert by region',
      rows: ['Dissatisfied', 'Neutral', 'Satisfied'],
      cols: ['North', 'South'],
      kind: 'horizontal' as const,
      position: 'inside' as const,
      decimals: 0 as const,
      note: 'Column %.',
    },
    {
      name: 'funnel stages',
      rows: ['Aware', 'Consider', 'Choose'],
      cols: ['All'],
      kind: 'funnel' as const,
      position: 'centre' as const,
      decimals: 2 as const,
      note: 'Keep stage order.',
    },
  ])(
    'keeps label position, decimals and annotation on $name',
    ({ rows, cols, kind, position, decimals, note }) => {
      const series = make(rows, cols, (r, c) => (r + 1) * (c + 2) * 7);
      const styled = styleBannerChart(chartFromBannerSeries(series, kind), {
        dataLabels: true,
        labelPosition: position,
        labelDecimals: decimals,
        annotation: note,
      });
      expect(styled).toMatchObject({
        data_labels: true,
        data_label_position: position,
        data_label_decimals: decimals,
        annotation: note,
      });
    }
  );

  it.each([
    {
      name: 'single-column awareness from stored CI only',
      series: [
        { label: 'Aware', values: [{ name: 'Total', value: 70, ciLow: 65, ciHigh: 75 }] },
        { label: 'Unaware', values: [{ name: 'Total', value: 30, ciLow: 25, ciHigh: 35 }] },
      ] as BannerChartSeries[],
      kind: 'bar' as const,
      mode: 'ci' as const,
      expected: [5, 5],
    },
    {
      name: 'multi-column with SE',
      series: [
        {
          label: 'Agree',
          values: [
            { name: 'North', value: 55, se: 2.5, n: 120 },
            { name: 'South', value: 48, se: 3, n: 90 },
          ],
        },
        {
          label: 'Disagree',
          values: [
            { name: 'North', value: 20, se: 1.5, n: 120 },
            { name: 'South', value: 22, se: 2, n: 90 },
          ],
        },
      ] as BannerChartSeries[],
      kind: 'horizontal' as const,
      mode: 'se' as const,
      expectedFirst: [2.5, 3],
    },
    {
      name: 'Wilson CI from column base',
      series: [
        { label: 'Yes', values: [{ name: 'All', value: 50, columnBase: 100 }] },
        { label: 'No', values: [{ name: 'All', value: 50, columnBase: 100 }] },
      ] as BannerChartSeries[],
      kind: 'line' as const,
      mode: 'ci' as const,
      wilson: true,
    },
  ])(
    'keeps error-bar half-widths on $name ($mode)',
    ({ series, kind, mode, expected, expectedFirst, wilson }) => {
      const chart = finishBannerChart(
        chartFromBannerSeries(series, kind),
        { errorBars: mode },
        series
      );
      expect(chart && 'series' in chart ? chart.series[0]?.error_kind : undefined).toBe(mode);
      const errors = chart && 'series' in chart ? chart.series[0]?.errors : undefined;
      if (wilson) {
        const { low, high } = wilsonPercentCi(50, 100);
        const half = Math.max(50 - low, high - 50);
        expect(errors).toHaveLength(2);
        expect(errors?.[0]).toBeCloseTo(half, 5);
        expect(errors?.[1]).toBeCloseTo(half, 5);
        return;
      }
      const want = expected ?? expectedFirst ?? [];
      expect(errors).toHaveLength(want.length);
      want.forEach((value, index) => expect(errors?.[index]).toBeCloseTo(value, 5));
    }
  );

  it.each([
    {
      name: 'rare cell on a mid-size column',
      series: [
        {
          label: 'Very dissatisfied',
          values: [
            { name: 'North', value: 2, n: 2, columnBase: 80 },
            { name: 'South', value: 5, n: 4, columnBase: 90 },
          ],
        },
        {
          label: 'Satisfied',
          values: [
            { name: 'North', value: 55, n: 44, columnBase: 80 },
            { name: 'South', value: 48, n: 43, columnBase: 90 },
          ],
        },
      ] as BannerChartSeries[],
    },
    {
      name: 'weighted effective base on a low share',
      series: [
        {
          label: 'Yes',
          values: [{ name: 'Total', value: 8, n: 3, effectiveBase: 64, columnBase: 70 }],
        },
      ] as BannerChartSeries[],
    },
    {
      name: 'single-column awareness with column bases',
      series: [
        { label: 'Aware', values: [{ name: 'Total', value: 12, n: 9, columnBase: 110 }] },
        { label: 'Unaware', values: [{ name: 'Total', value: 88, n: 97, columnBase: 110 }] },
      ] as BannerChartSeries[],
    },
  ])('95% CI whiskers use the column base and stay inside 0–100 ($name)', ({ series }) => {
    const chart = finishBannerChart(
      chartFromBannerSeries(series, 'bar'),
      { errorBars: 'ci' },
      series
    );
    expect(chart && 'series' in chart ? chart.series[0]?.error_kind : undefined).toBe('ci');
    const errors = chart && 'series' in chart ? chart.series[0]?.errors : undefined;
    const values = chart && 'series' in chart ? chart.series[0]?.values : undefined;
    expect(errors?.length).toBe(values?.length);
    errors?.forEach((half, index) => {
      const value = values?.[index] ?? 0;
      expect(half).toBeGreaterThan(0);
      expect(half).toBeLessThan(20);
      const ends = percentErrorEnds(value, half);
      expect(ends.low).toBeGreaterThanOrEqual(0);
      expect(ends.high).toBeLessThanOrEqual(100);
    });
  });

  it.each([
    {
      name: 'four waves',
      values: [10, 20, 30, 40],
      mode: 'linear' as const,
    },
    {
      name: 'spiky mentions',
      values: [12, 60, 14, 16],
      mode: 'ma' as const,
    },
    {
      name: 'three regions',
      values: [40, 45, 55],
      mode: 'linear' as const,
    },
  ])('keeps a $mode trend overlay on a line chart ($name)', ({ values, mode }) => {
    const series: BannerChartSeries[] = values.map((value, index) => ({
      label: `W${index + 1}`,
      values: [{ name: 'Total', value, n: 80 + index * 10 }],
    }));
    const chart = finishBannerChart(
      chartFromBannerSeries(series, 'line'),
      { trendLine: mode },
      series
    );
    expect(chart && 'series' in chart ? chart.series[0]?.trend_kind : undefined).toBe(mode);
    expect(chart && 'series' in chart ? chart.series[0]?.trend : undefined).toHaveLength(
      values.length
    );
  });

  it.each([
    {
      name: 'two groups three answers',
      rows: ['A', 'B', 'C'],
      cols: ['North', 'South'],
    },
    {
      name: 'four waves by brand',
      rows: ['Alpha', 'Beta'],
      cols: ['W1', 'W2', 'W3', 'W4'],
    },
    {
      name: 'aware vs mean style',
      rows: ['Share', 'Score'],
      cols: ['Q1', 'Q2', 'Q3'],
    },
  ])(
    'keeps secondary Y, end labels and conditional colour on a line chart ($name)',
    ({ rows, cols }) => {
      const series = make(
        rows,
        cols,
        (r, c) => (r + 1) * 10 + c,
        () => ''
      );
      const chart = finishBannerChart(
        chartFromBannerSeries(series, 'line'),
        {
          secondaryY: true,
          endPointLabels: true,
          conditionalColour: 'above_mean',
        },
        series
      );
      expect(chart && 'secondary_y' in chart ? chart.secondary_y : false).toBe(true);
      expect(chart && 'end_point_labels' in chart ? chart.end_point_labels : false).toBe(true);
      expect(chart && 'conditional_colour' in chart ? chart.conditional_colour : undefined).toBe(
        'above_mean'
      );
      expect(chart && 'series' in chart ? chart.series.map(s => s.y_axis) : []).toEqual(
        rows.map((_, i) => (i === 0 ? 'primary' : 'secondary'))
      );
      expect(
        chart && 'series' in chart
          ? chart.series.every(s => s.point_fills?.length === cols.length)
          : false
      ).toBe(true);
    }
  );

  it('splits a table into one panel per group, each plotting the answers', () => {
    for (const [rows, cols] of [
      [
        ['A', 'B'],
        ['East', 'West'],
      ],
      [
        ['A', 'B', 'C', 'D'],
        ['Under 35', '35 to 54', '55+'],
      ],
      [
        ['A', 'B', 'C'],
        ['G1', 'G2', 'G3', 'G4', 'G5'],
      ],
    ] as [string[], string[]][]) {
      const series = make(
        rows,
        cols,
        (r, c) => r * 10 + c,
        (r, c) => (r === 0 && c === 1 ? 'A' : '')
      );
      const panels = smallMultipleSeries(series);
      expect(panels.map(panel => panel.label)).toEqual(cols);
      for (const [index, panel] of panels.entries()) {
        expect(panel.series.map(row => row.label)).toEqual(rows);
        expect(panel.series.map(row => row.values[0]!.name)).toEqual(rows.map(() => cols[index]!));
        expect(panel.series.map(row => row.values[0]!.value)).toEqual(
          rows.map((_, r) => r * 10 + index)
        );
      }
      expect(panels[1]!.series[0]!.values[0]!.letter).toBe('A');
      expect(panels[0]!.series[0]!.values[0]!.letter).toBeUndefined();
      const bars = chartFromBannerSeries(panels[0]!.series, 'bar');
      expect(bars && 'categories' in bars ? bars.categories : []).toEqual(rows);
    }
  });

  it.each([
    {
      name: 'satisfaction × region',
      rows: ['Dissatisfied', 'Neutral', 'Satisfied'],
      cols: ['London', 'Manchester', 'Leeds'],
      cell: (r: number, c: number) => 12 + r * 9 + c * 4,
    },
    {
      name: 'yes/no × age',
      rows: ['Yes', 'No'],
      cols: ['Under 35', '35 to 54', '55+'],
      cell: (r: number, c: number) => 40 - r * 18 + c * 3,
    },
    {
      name: 'brand × wave',
      rows: ['Brew & Co', 'Bean Street', 'Daily Grind', 'Other'],
      cols: ['W1', 'W2', 'W3', 'W4'],
      cell: (r: number, c: number) => 55 - r * 8 + c * 2,
    },
  ])(
    'builds bar, column and line small multiples that keep every cell ($name)',
    ({ rows, cols, cell }) => {
      const series = rows.map((label, r) => ({
        label,
        values: cols.map((name, c) => ({
          name,
          value: cell(r, c),
          n: 80 + r * 7 + c,
          ...(r === 0 && c === 1 ? { letter: 'B' } : {}),
        })),
      }));
      const panels = smallMultipleSeries(series);
      expect(panels).toHaveLength(cols.length);
      for (const kind of ['bar', 'horizontal', 'line'] as const) {
        for (const [index, panel] of panels.entries()) {
          const chart = chartFromBannerSeries(panel.series, kind, { title: panel.label });
          expect(chart).not.toBeNull();
          expect(chart?.title).toBe(cols[index]);
          if (!chart || !('categories' in chart) || !('series' in chart)) {
            throw new Error(`expected axis chart for ${kind}`);
          }
          expect(chart.categories).toEqual(rows);
          expect(chart.series).toHaveLength(1);
          expect(chart.series[0]!.values).toEqual(rows.map((_, r) => cell(r, index)));
          if (kind === 'bar') expect(chart.kind).toBe('bar_grouped');
          if (kind === 'horizontal') expect(chart.kind).toBe('bar_horizontal');
          if (kind === 'line') expect(chart.kind).toBe('line');
        }
      }
      expect(panels[1]!.series[0]!.values[0]!.letter).toBe('B');
      expect(panels[0]!.series[1]!.values[0]!.n).toBe(80 + 7);
    }
  );

  it('offers no small multiples when there is nothing to split', () => {
    expect(smallMultipleSeries([])).toEqual([]);
    expect(smallMultipleSeries(make(['a', 'b'], ['Only'], () => 1))).toEqual([]);
  });

  it.each([
    {
      name: 'means spend by region',
      series: [
        {
          label: 'Monthly spend',
          valueKind: 'mean' as const,
          values: [
            { name: 'North', value: 33.7, sd: 12 },
            { name: 'Midlands', value: 31.6, sd: 11 },
            { name: 'London', value: 40.2, sd: 14 },
          ],
        },
      ],
      panels: ['North', 'Midlands', 'London'],
    },
    {
      name: 'single share row by age',
      series: make(['Top 2'], ['18-34', '35-54', '55+'], (r, c) => 40 + c * 5),
      panels: ['18-34', '35-54', '55+'],
    },
    {
      name: 'weighted score by wave',
      series: [
        {
          label: 'Score',
          valueKind: 'mean' as const,
          values: [
            { name: 'Wave 1', value: 4.1, sd: 0.8, n: 200 },
            { name: 'Wave 2', value: 4.4, sd: 0.7, n: 210 },
          ],
        },
      ],
      panels: ['Wave 1', 'Wave 2'],
    },
  ])(
    'splits a single-row series into small multiples for $name (TEN-146 C14)',
    ({ series, panels }) => {
      const split = smallMultipleSeries(series);
      expect(split.map(panel => panel.label)).toEqual(panels);
      expect(split.every(panel => panel.series.length === 1)).toBe(true);
      expect(split.every(panel => panel.series[0]!.values.length === 1)).toBe(true);
      if (series[0]?.valueKind === 'mean') {
        expect(chartFromBannerSeries(split[0]!.series, 'box', { title: panels[0] })).toBeNull();
        const ready = smallMultipleSeries(
          series.map(row => ({
            ...row,
            distributions: row.values.map(cell => ({
              name: cell.name,
              n: 5,
              bins: [{ start: 1, end: 2, count: 5 }],
              box: { min: 1, q1: 1.2, median: 1.5, q3: 1.8, max: 2 },
              density: [
                { x: 1, y: 0.1 },
                { x: 2, y: 0.1 },
              ],
              values: [1, 1.2, 1.5, 1.8, 2],
            })),
          }))
        );
        expect(chartFromBannerSeries(ready[0]!.series, 'box', { title: panels[0] })?.kind).toBe(
          'boxplot'
        );
        expect(
          chartFromBannerSeries(ready[0]!.series, 'histogram', { title: panels[0] })?.kind
        ).toBe('histogram');
        const areaReady = smallMultipleSeries(
          series.map(row => ({
            ...row,
            distributions: row.values.map(cell => ({
              name: cell.name,
              n: 8,
              bins: [
                { start: 1, end: 2, count: 3 },
                { start: 2, end: 3, count: 5 },
              ],
              box: { min: 1, q1: 1.2, median: 1.5, q3: 1.8, max: 3 },
              density: [
                { x: 1, y: 0.1 },
                { x: 3, y: 0.1 },
              ],
              values: [1, 2, 3],
            })),
          }))
        );
        const area = chartFromBannerSeries(areaReady[0]!.series, 'area', { title: panels[0] });
        expect(area?.kind).toBe('area');
        expect(area && 'series' in area ? area.series[0]?.values.length : 0).toBeGreaterThan(1);
      }
    }
  );
});

describe('single-column and ranked charts', () => {
  const one = (rows: [string, number, string?][], column = 'Total'): BannerChartSeries[] =>
    rows.map(([label, value, letter]) => ({
      label,
      values: [{ name: column, value, ...(letter ? { letter } : {}) }],
    }));

  it.each([
    [
      'two answers',
      one([
        ['Yes', 40],
        ['No', 60],
      ]),
    ],
    [
      'five answers with letters',
      one(
        [
          ['A', 10, 'B'],
          ['B', 20],
          ['C', 30],
          ['D', 25, 'A'],
          ['E', 15],
        ],
        'All'
      ),
    ],
    ['one answer', one([['Only', 100]])],
  ])('puts the answers on the axis with one series for one column (%s)', (_name, series) => {
    for (const kind of ['bar', 'horizontal', 'line', 'area'] as const) {
      const chart = chartFromBannerSeries(series, kind, { axisLabel: 'Question' });
      expect(chart).not.toBeNull();
      const plotted = chart as {
        categories: string[];
        series: { name: string; values: number[]; letters?: string[] }[];
        x_label: string;
        y_label: string;
      };
      expect(plotted.categories).toEqual(series.map(row => row.label));
      expect(plotted.series).toHaveLength(1);
      expect(plotted.series[0]!.name).toBe(series[0]!.values[0]!.name);
      expect(plotted.series[0]!.values).toEqual(series.map(row => row.values[0]!.value));
      expect([plotted.x_label, plotted.y_label]).toContain('Question');
      const letters = series.map(row => row.values[0]!.letter ?? '');
      expect(plotted.series[0]!.letters).toEqual(letters.some(Boolean) ? letters : undefined);
    }
  });

  it('keeps the answers as stacked segments and several columns as series', () => {
    const stacked = chartFromBannerSeries(
      one([
        ['A', 30],
        ['B', 70],
      ]),
      'stacked'
    ) as {
      categories: string[];
      series: unknown[];
    };
    expect(stacked.categories).toEqual(['Total']);
    expect(stacked.series).toHaveLength(2);
    const wide = chartFromBannerSeries(
      [
        {
          label: 'A',
          values: [
            { name: 'N', value: 1 },
            { name: 'S', value: 2 },
          ],
        },
        {
          label: 'B',
          values: [
            { name: 'N', value: 3 },
            { name: 'S', value: 4 },
          ],
        },
      ],
      'bar'
    ) as { categories: string[]; series: unknown[] };
    expect(wide.categories).toEqual(['N', 'S']);
    expect(wide.series).toHaveLength(2);
  });

  it.each([
    [
      [
        ['Low', 10],
        ['Mid', 30],
        ['High', 60],
      ],
    ],
    [
      [
        ['High', 60],
        ['Low', 10],
      ],
    ],
    [
      [
        ['x', 1],
        ['y', 9],
        ['z', 5],
        ['w', 7],
      ],
    ],
  ] as [[string, number][]][])(
    'highlights the largest bar unless an answer is picked (%#)',
    rows => {
      const series = one(rows);
      const top = [...rows].sort((a, b) => b[1] - a[1])[0]![0];
      const byDefault = chartFromBannerSeries(series, 'ranked') as {
        highlight_category?: string;
        categories: string[];
      };
      expect(byDefault.highlight_category).toBe(top);
      expect(byDefault.categories[0]).toBe(top);
      const pick = rows[rows.length - 1]![0];
      const picked = chartFromBannerSeries(series, 'ranked', { highlightAnswer: pick }) as {
        highlight_category?: string;
      };
      expect(picked.highlight_category).toBe(pick);
      const missed = chartFromBannerSeries(series, 'ranked', {
        highlightAnswer: 'Not an answer',
        accent: '#1E6B58',
      }) as { highlight_category?: string; category_fills?: string[] };
      expect(missed.highlight_category).toBeUndefined();
      expect(missed.category_fills?.includes('#1E6B58')).toBe(false);
    }
  );
});

describe('pie titles name the column', () => {
  it.each([
    {
      name: 'satisfaction by region',
      title: 'Satisfaction',
      series: [
        {
          label: 'Very satisfied',
          values: [
            { name: 'North', value: 22 },
            { name: 'London', value: 31 },
          ],
        },
        {
          label: 'Dissatisfied',
          values: [
            { name: 'North', value: 18 },
            { name: 'London', value: 12 },
          ],
        },
      ] as BannerChartSeries[],
      want: 'Satisfaction · North',
    },
    {
      name: 'brand by wave',
      title: 'Awareness',
      series: [
        {
          label: 'Aware',
          values: [
            { name: 'Wave 1', value: 40 },
            { name: 'Wave 2', value: 44 },
          ],
        },
        {
          label: 'Unaware',
          values: [
            { name: 'Wave 1', value: 60 },
            { name: 'Wave 2', value: 56 },
          ],
        },
      ] as BannerChartSeries[],
      want: 'Awareness · Wave 1',
    },
    {
      name: 'column only when title empty',
      title: '',
      series: [
        {
          label: 'Yes',
          values: [
            { name: 'Men', value: 55 },
            { name: 'Women', value: 48 },
          ],
        },
        {
          label: 'No',
          values: [
            { name: 'Men', value: 45 },
            { name: 'Women', value: 52 },
          ],
        },
      ] as BannerChartSeries[],
      want: 'Men',
    },
  ])('names the plotted column on a single pie ($name)', ({ title, series, want }) => {
    const pie = chartFromBannerSeries(series, 'pie', { title });
    const donut = chartFromBannerSeries(series, 'donut', { title });
    expect(pie?.kind).toBe('pie');
    expect(donut?.kind).toBe('donut');
    expect(pie && 'title' in pie ? pie.title : '').toBe(want);
    expect(donut && 'title' in donut ? donut.title : '').toBe(want);
  });
});

describe('chart text styling', () => {
  const rowsOf = (...pairs: [string, number][]) =>
    pairs.map(([label, value]) => ({ label, values: [{ name: 'Total', value }] }));
  const shapes: { name: string; series: BannerChartSeries[] }[] = [
    { name: 'three answers', series: rowsOf(['A', 50], ['B', 30], ['C', 20]) },
    { name: 'two answers', series: rowsOf(['Yes', 64], ['No', 36]) },
    {
      name: 'two columns',
      series: [
        {
          label: 'North',
          values: [
            { name: 'Men', value: 40 },
            { name: 'Women', value: 55 },
          ],
        },
        {
          label: 'South',
          values: [
            { name: 'Men', value: 20 },
            { name: 'Women', value: 25 },
          ],
        },
      ],
    },
  ];
  const axisKinds = ['bar', 'stacked', 'stacked_100', 'horizontal', 'line', 'area'] as const;

  it.each(shapes)(
    'replaces the title and both axis titles on any axis chart ($name)',
    ({ series }) => {
      for (const kind of axisKinds) {
        const base = chartFromBannerSeries(series, kind, {
          title: 'Original',
          axisLabel: 'Question',
        });
        const styled = styleBannerChart(base, {
          title: '  Shown title ',
          answersTitle: 'Answers here',
          valuesTitle: 'Values here',
        }) as { title: string };
        expect(styled.title).toBe('Shown title');
        expect(chartAxisTitles(styled as never)).toEqual({
          answers: 'Answers here',
          values: 'Values here',
        });
      }
    }
  );

  it.each(shapes)('keeps what it is not told to change ($name)', ({ series }) => {
    for (const kind of axisKinds) {
      const base = chartFromBannerSeries(series, kind, {
        title: 'Original',
        axisLabel: 'Question',
      });
      const before = chartAxisTitles(base);
      const onlyValues = styleBannerChart(base, { valuesTitle: 'Only values' });
      expect((onlyValues as { title: string }).title).toBe('Original');
      expect(chartAxisTitles(onlyValues)).toEqual({
        answers: before!.answers,
        values: 'Only values',
      });
      const untouched = styleBannerChart(base, {});
      expect(chartAxisTitles(untouched)).toEqual(before);
    }
  });

  it.each(shapes)('removes a title when it is emptied ($name)', ({ series }) => {
    const base = chartFromBannerSeries(series, 'bar', { title: 'Original', axisLabel: 'Question' });
    const styled = styleBannerChart(base, { title: '', answersTitle: '', valuesTitle: '' });
    expect((styled as { title: string }).title).toBe('');
    expect(chartAxisTitles(styled)).toEqual({ answers: '', values: '' });
  });

  it('puts the answers title beside the answers on a horizontal bar', () => {
    const base = chartFromBannerSeries(shapes[0]!.series, 'horizontal', { axisLabel: 'Question' });
    const styled = styleBannerChart(base, { answersTitle: 'Left', valuesTitle: 'Bottom' }) as {
      x_label: string;
      y_label: string;
    };
    expect(styled.y_label).toBe('Left');
    expect(styled.x_label).toBe('Bottom');
  });

  it.each(shapes)('has no axis titles on pies, funnels and heatmaps ($name)', ({ series }) => {
    for (const kind of [
      'pie',
      'donut',
      'funnel',
      'heatmap',
      'word_cloud',
      'radar',
      'clustered_pie',
    ] as const) {
      const base = chartFromBannerSeries(series, kind, { title: 'Original' });
      if (!base) continue; // radar / clustered pie need enough answers and groups
      expect(chartAxisTitles(base)).toBeNull();
      const styled = styleBannerChart(base, { title: 'New', answersTitle: 'x', valuesTitle: 'y' });
      expect((styled as { title: string }).title).toBe('New');
      expect(styled).not.toHaveProperty('answers_title');
    }
  });
});
