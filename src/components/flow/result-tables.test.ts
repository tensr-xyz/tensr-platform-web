import { attachStoredRuns, type StoredAnalysisRun } from '@/lib/analysis-runs';
import {
  answerResultTables,
  dataLevelLine,
  formatDecimalText,
  funnelHeadline,
  resultFootnote,
  resultViewFromToolResults,
  shownCount,
  shownMetric,
  weightChipName,
  weightNote,
  withoutEngineCopies,
  withoutRestatedWeightTargets,
} from './result-tables';

const payloads = [
  {
    frequency_tables: [
      {
        title: 'Frequency Table: Region',
        columns: ['', 'Frequency', 'Percent', 'Valid Percent', 'Cumulative Percent'],
        rows: [
          ['North', '12', '40', '40', '40'],
          ['South', '18', '60', '60', '100'],
        ],
      },
    ],
  },
  {
    code_frequency: [
      { label: 'Queue', n: 4, percent: 40, quote: 'Waited too long' },
      { label: 'Price', n: 6, percent: 60, example: 'Too dear' },
    ],
  },
  {
    group_descriptives: [
      { label: 'A', n: 10, mean: 3.2, std: 0.4 },
      { group: 'B', n: 8, mean: 2.1, sd: 0.5 },
    ],
  },
  {
    diagnostics: {
      margins: [
        { column: 'region', label: 'North', target_percent: 40, achieved_percent: 39.5 },
        { column: 'region', level: 'South', target: 60, achieved: 60.5 },
      ],
    },
  },
  {
    report: {
      tables: [
        { title: 'Coefficients', columns: ['Predictor', 'B', 'p'], rows: [['Age', '0.2', '0.04']] },
      ],
      reproducibility: { r_script: 'lm(score ~ age, data = d)' },
      assumption_checks: { notes: ['Residuals look even.'] },
    },
  },
  {
    tables: [{ title: 'Reach', columns: ['Combination', 'Reach %'], rows: [['A+B', '62']] }],
  },
  {
    result: {
      frequency_tables: [
        {
          title: 'Item',
          columns: ['Answer', 'Count'],
          rows: [
            ['Yes', '3'],
            ['No', '1'],
          ],
        },
      ],
    },
  },
  { weight: { column: 'design_w' }, filter_ref: 'region = North' },
  {
    filters: [{ column: 'city', op: '=', value: 'Leeds' }],
    tables: [{ title: 'Means', columns: ['Variable', 'Mean'], rows: [['Score', '4.1']] }],
  },
  {
    code_frequency: [{ code: 'other', n: 1, percent: 100, quote: 'Something else' }],
    weight: { column: 'w' },
  },
  {
    group_descriptives: [{ label: 'Left', n: 5, mean: 1, std: 0.2 }],
    assumption_checks: { warnings: ['One group is small.'] },
  },
  {
    diagnostics: {
      margins: [{ column: 'band', label: 'High', target_percent: 20, achieved_percent: 20 }],
    },
    reproducibility: { r_script: 'survey::svymean(~score, design)' },
  },
];

describe('decimal display', () => {
  it('uses the project decimals for percents, and whole numbers for counts, means at 2 dp, weighted n at 0', () => {
    expect(formatDecimalText('31.400%', 1, 'Valid Percent')).toBe('31.4%');
    expect(formatDecimalText('31.400', 1, 'Valid %')).toBe('31.4');
    // Percents keep project decimals so 23.0% sits next to 53.3%, not mixed precision.
    expect(formatDecimalText('12.000', 1, 'Percent')).toBe('12.0');
    expect(formatDecimalText('12.000', 1, '%')).toBe('12.0');
    expect(formatDecimalText('28.200', 1, '% promoters')).toBe('28.2');
    expect(formatDecimalText('23.0%', 1, 'Reach')).toBe('23.0%');
    expect(formatDecimalText('53.3%', 1, 'Incremental')).toBe('53.3%');
    expect(formatDecimalText('87.0%', 1, 'Reach')).toBe('87.0%');
    expect(formatDecimalText('57.000', 1, 'Frequency')).toBe('57');
    expect(formatDecimalText('57.000', 1, 'Count')).toBe('57');
    // TURF mean frequency is a mean, not a count Frequency column.
    expect(formatDecimalText('1.539', 1, 'Mean frequency')).toBe('1.54');
    expect(formatDecimalText('0.550', 1, 'Mean frequency')).toBe('0.55');
    expect(formatDecimalText('1.200', 1, 'Mean frequency')).toBe('1.20');
    expect(formatDecimalText('3.534', 1, 'Mean')).toBe('3.53');
    expect(formatDecimalText('1.100', 1, 'SD')).toBe('1.10');
    expect(formatDecimalText('251.200', 1, 'Weighted n')).toBe('251');
    expect(formatDecimalText('-43.979', 1, 'NPS')).toBe('-44.0');
    expect(formatDecimalText('0.420', 1, 'B')).toBe('0.42');
    expect(formatDecimalText('4.000', 1, 'Median')).toBe('4');
    expect(formatDecimalText('4.500', 1, 'Median')).toBe('4.5');
    expect(formatDecimalText('4.000', 0, 'Median')).toBe('4');
    expect(formatDecimalText('4.250', 2, 'Median')).toBe('4.25');
  });

  it('rewrites a blank-first frequency header so counts stay under Count', () => {
    const view = resultViewFromToolResults({
      frequency_tables: [
        {
          title: 'Frequency Table: Region',
          columns: [
            '',
            'Frequency',
            'Percent (incl. missing)',
            'Valid Percent',
            'Cumulative Percent',
          ],
          rows: [
            ['North', '120', '13.3', '14.2', '14.2'],
            ['Total', '900', '100', '', ''],
          ],
        },
      ],
    });
    expect(view.tables[0].columns).toEqual(['Label', 'Count', '%', 'Valid %', 'Cumulative %']);
    expect(view.tables[0].rows[0]).toEqual(['North', '120', '13.3', '14.2', '14.2']);
  });
});

describe('result tables', () => {
  it('reads a table from each of twelve different result shapes', () => {
    const views = payloads.map(payload => resultViewFromToolResults(payload));
    expect(views.filter(view => view.tables.length || view.filter || view.weight)).toHaveLength(12);
    expect(views[0].tables[0].rows[0][0]).toBe('North');
    expect(views[0].tables[0].columns).toEqual(['Label', 'Count', '%', 'Valid %', 'Cumulative %']);
    expect(views[0].tables[0].rows[0][1]).toBe('12');
    expect(views[1].tables[0].columns).toEqual([
      'Theme',
      'Count',
      '% of people who answered',
      'Quote',
    ]);
    expect(views[1].tables).toHaveLength(1);
    expect(views[2].tables[0].title).toBe('Group means');
    expect(views[3].tables[0].columns).toContain('Achieved %');
    expect(views[4].script).toContain('lm(');
    expect(views[4].checks).toEqual(['Residuals look even.']);
    expect(views[7].filter).toBe('region = North');
    expect(views[7].weight).toBe('design_w');
    expect(views[8].filter).toBe('city = Leeds');
    expect(resultFootnote(views[7], 'n = 40', 't-test')).toBe(
      'n = 40 · Filter: region = North · Weighted · t-test'
    );
  });

  it('shows one theme table, with a weighted column only when a weight is present', () => {
    const plain = resultViewFromToolResults({
      code_frequency: [
        { label: 'Price', n: 6, percent: 60, quote: 'Too dear' },
        { label: 'Other', n: 1, percent: 10, quote: 'Something else' },
      ],
      report: {
        tables: [
          {
            title: 'Themes among people who answered',
            columns: ['Theme', 'Unweighted count', 'Unweighted %', 'Example'],
            rows: [
              ['Price', '6', '60', 'Too dear'],
              ['Other', '1', '10', 'Something else'],
            ],
          },
        ],
      },
    });
    expect(plain.tables.map(table => table.title)).toEqual(['Themes']);
    expect(plain.tables[0].columns).not.toContain('Weighted %');
    const weighted = resultViewFromToolResults({
      code_frequency: [
        { label: 'Price', n: 6, percent: 60, weighted_percent: 55, quote: 'Too dear' },
      ],
    });
    expect(weighted.tables[0].columns).toEqual([
      'Theme',
      'Unweighted count',
      'Weighted %',
      'Quote',
    ]);
    expect(weighted.tables[0].rows[0][1]).toBe('6');
    expect(weighted.tables[0].rows[0][2]).toBe('55');
  });

  it.each([
    [
      [
        { label: 'Price', n: 6, weighted_n: 41.2, weighted_percent: 55.1 },
        { label: 'Staff', n: 9, weighted_n: 20.1, weighted_percent: 26.9 },
      ],
      ['41.2', '55.1'],
    ],
    [[{ label: 'Speed', n: 3, weighted_n: 3.5, weighted_percent: 70 }], ['3.5', '70']],
    [[{ label: 'Taste', n: 12, weighted_n: 0.8, weighted_percent: 4.2 }], ['0.8', '4.2']],
  ])('puts the weighted count beside the weighted share (%#)', (rows, first) => {
    const view = resultViewFromToolResults({ code_frequency: rows });
    expect(view.tables[0].columns).toEqual(['Theme', 'Weighted count', 'Weighted %', 'Quote']);
    expect(view.tables[0].rows[0].slice(1, 3)).toEqual(first);
  });

  it('renders every summary table with its question, and keeps one set when the engine grid is there too', () => {
    const view = resultViewFromToolResults({
      summary: {
        table: [
          {
            title: 'What is your gender?',
            rows: [
              { value: 'Female', frequency: 12, percent: 60 },
              { value: 'Male', frequency: 8, percent: 40 },
            ],
          },
          {
            title: 'Which region do you live in?',
            rows: [{ value: 'West', frequency: 11, percent: 55.5 }],
          },
        ],
      },
      frequency_tables: [
        {
          title: 'Frequency Table: What is your gender?',
          columns: ['', 'Frequency', 'Percent (incl. missing)', 'Valid Percent'],
          rows: [['Female', '12', '60.0', '60.0']],
        },
      ],
      filters: [{ column: 'region', op: '=', value: 'London' }],
    });
    expect(view.tables.map(table => table.title)).toEqual([
      'What is your gender?',
      'Which region do you live in?',
    ]);
    expect(view.tables[0].columns).toEqual(['Answer', 'Frequency', 'Valid %']);
    expect(view.tables[0].rows[0]).toEqual(['Female', '12', '60']);
    expect(view.tables[1].rows[0][2]).toBe('55.5');
    expect(view.filter).toBe('region = London');
    expect(resultFootnote(view, 'Unweighted base 191.', 'Frequencies')).toBe(
      'Unweighted base 191. · Filter: region = London · Unweighted · Frequencies'
    );
  });

  it('TEN-249: frequencies skip Descriptives and keep multi-select notes off Checks', () => {
    const view = resultViewFromToolResults({
      procedure: 'frequencies',
      describe: {
        mean: { topic_a: 1 },
        std: { topic_a: 0 },
        '50%': { topic_a: 1 },
        min: { topic_a: 1 },
        max: { topic_a: 1 },
        count: { topic_a: 5 },
      },
      frequency_tables: [
        {
          title: 'Frequency Table: What topics do you keep informed about?',
          columns: ['Label', 'Count', '% of respondents'],
          multiple_response: true,
          mr_base: 'percent_of_respondents',
          notes: [
            'Percent of respondents who selected each option. People may select more than one, so percents need not sum to 100.',
          ],
          rows: [
            ['General health', '5', '62.5'],
            ['Base', '8', '100'],
          ],
        },
      ],
      report: {
        r_syntax_verification: {
          kind: 'unknown',
          statement: 'Check not run for this table.',
        },
      },
    });
    expect(view.tables.map(table => table.title)).not.toContain('Descriptives');
    expect(view.tables.some(table => table.columns.includes('Mean'))).toBe(false);
    expect(view.checks).toEqual([]);
    expect(view.baseDetail || '').toContain('Percent of respondents who selected');
    expect(view.rCheck).toBe('unknown');
  });

  it('TEN-214: unweighted frequency bases say Unweighted, not Weighted (0 weighted)', () => {
    const view = resultViewFromToolResults({
      procedure: 'frequencies',
      statistics_block: { 'N Valid': 379, 'N Missing': 1 },
      bases: [{ column: 'Q', unweighted: 379, weighted: null }],
      frequency_tables: [
        {
          title: 'Frequency Table: Role years',
          columns: ['Label', 'Count', '%', 'Valid %', 'Cumulative %'],
          rows: [
            ['A', '153', '40.3', '40.4', '40.4'],
            ['B', '94', '24.7', '24.8', '65.2'],
            ['Missing', '1', '0.3', '', ''],
            ['Total', '380', '100', '', ''],
          ],
        },
      ],
    });
    expect(view.baseDetail).toMatch(/^Weight: Unweighted; base = 379;/);
    expect(view.baseDetail).not.toContain('Weighted');
    expect(view.baseDetail).not.toContain('0 weighted');
    expect(view.baseDetail).not.toContain('effective base');
    expect(view.weight).toBe('');
  });

  it('states the audience definition, the wave, the source, and the test', () => {
    const view = resultViewFromToolResults({
      result: {
        audience_label: 'Regular readers',
        audience_definition: 'People who read weekly',
        audience_filter: { column: 'freq', op: '=', value: 'weekly' },
        audience_columns: ['freq'],
        wave_label: 'Wave 2',
        source_label: 'readers.sav',
        test_label: 'Paired test between titles',
      },
    });
    expect(view.audience).toBe('Regular readers');
    expect(view.audienceDefinition).toBe('People who read weekly');
    expect(view.test).toBe('Paired test between titles');
    const foot = resultFootnote(view, 'Unweighted base 40.', 'Frequencies');
    expect(foot).toContain('Audience: Regular readers — People who read weekly');
    expect(foot).toContain('Wave: Wave 2');
    expect(foot).toContain('Source: readers.sav');
    expect(foot).toContain('Unweighted base 40.');
  });

  it('shows every stacked wave file on the Source line', () => {
    const view = resultViewFromToolResults({
      result: {
        source_label: 'early_field.sav, late_field.sav',
        wave_label: 'Wave stack',
      },
    });
    const foot = resultFootnote(view, '', 'Banner');
    expect(foot).toContain('Source: early_field.sav, late_field.sav');
  });

  it.each([
    {
      sources: [
        { label: 'wave_early', rows: 200 },
        { label: 'wave_late', rows: 220 },
      ],
      expect: 'wave_early, wave_late',
    },
    {
      sources: [
        { label: 'cars_EN', rows: 300 },
        { label: 'cars_DE', rows: 300 },
        { label: 'cars_FR', rows: 300 },
      ],
      expect: 'cars_EN, cars_DE, cars_FR',
    },
    {
      sources: [
        { label: 'panel_A', rows: 50 },
        { label: 'panel_B', rows: 50 },
      ],
      expect: 'panel_A, panel_B',
    },
  ])(
    'prefers source_scope labels over filenames on the Source line ($expect)',
    ({ sources, expect: named }) => {
      const view = resultViewFromToolResults({
        result: {
          source_label: 'merged_stack.sav',
          source_scope: { sources, label: 'Source file', total_rows: 100 },
        },
      });
      const foot = resultFootnote(view, '', 'Frequencies');
      expect(foot).toContain(`Source: ${named}`);
      expect(foot).not.toContain('merged_stack.sav');
    }
  );

  it.each([
    [
      { level: 'loop', item_title: 'Brand', rows: 1200, respondents: 400 },
      'Level: one row per respondent per brand (1,200 rows from 400 respondents).',
    ],
    [
      { level: 'loop', item_title: 'Store', rows: 10, respondents: 5 },
      'Level: one row per respondent per store (10 rows from 5 respondents).',
    ],
    [
      { level: 'respondent', rows: 300, respondents: 300 },
      'Level: respondents, one row each (300).',
    ],
  ])('names the data level rollup on the footnote (%j)', (payload, expectLine) => {
    expect(dataLevelLine(payload)).toBe(expectLine);
    const view = resultViewFromToolResults({ result: { data_level: payload } });
    expect(resultFootnote(view, '', 'Crosstab')).toContain(expectLine);
  });

  it('does not name an audience the table did not filter to', () => {
    const unused = resultViewFromToolResults({
      audience_label: 'Decision makers',
      audience_columns: ['role'],
      banner_column: 'role',
    });
    expect(resultFootnote(unused, '', 'Crosstab')).not.toContain('Audience:');
    const used = resultViewFromToolResults({
      audience_label: 'Decision makers',
      audience_definition: 'Either of two roles',
      audience_columns: ['role'],
      row_filters: [
        {
          combine: 'or',
          filters: [
            { column: 'role', op: '=', value: '1' },
            { column: 'role', op: '=', value: '2' },
          ],
        },
      ],
    });
    expect(resultFootnote(used, '', 'Crosstab')).toContain(
      'Audience: Decision makers — Either of two roles'
    );
  });

  it('does not stamp a leftover audience or filter on a full-sample table', () => {
    const cases = [
      {
        name: 'stale audience_label only',
        input: {
          audience_label: 'UK HNW travellers',
          filter_text: 'Country = United Kingdom',
          weight: { column: 'pop_w', unweighted_n: 25000, weighted_n: 47_000_000 },
        },
      },
      {
        name: 'audience_columns unused and stale filter_text',
        input: {
          audience_label: 'Institutional buyers',
          audience_columns: ['segment'],
          filter_text: 'Market = United States',
          banner_column: 'region',
        },
      },
      {
        name: 'empty audience_columns with prior filter string',
        input: {
          audience_label: 'Weekly readers',
          audience_columns: [],
          filter_text: 'Readership = Weekly',
        },
      },
    ];
    for (const sample of cases) {
      const view = resultViewFromToolResults(sample.input);
      const foot = resultFootnote(view, '', 'Crosstab');
      expect(foot).not.toContain('Audience:');
      expect(foot).not.toContain('Filter:');
      expect(view.audience).toBeFalsy();
      expect(view.filter).toBeFalsy();
    }
  });

  it('names an audience used as a Total|Audience banner column', () => {
    const view = resultViewFromToolResults({
      audience_label: 'Institutional',
      audience_description: 'Market is United States',
      audience_columns: ['market'],
      audience_filter: { column: 'market', op: '=', value: '1' },
      row_filters: [],
      banner: [
        { id: 'total', label: 'Total' },
        {
          id: 'audience',
          label: 'Institutional',
          filter: { column: 'market', op: '=', value: '1' },
        },
      ],
    });
    expect(view.audience).toBe('Institutional');
    expect(view.audienceDefinition).toBe('Market is United States');
    expect(resultFootnote(view, '', 'Crosstab')).toContain(
      'Audience: Institutional — Market is United States'
    );
    expect(resultFootnote(view, '', 'Crosstab')).not.toContain('Filter:');
  });

  it('prefers a labelled filter over an earlier column code', () => {
    const view = resultViewFromToolResults({
      row_filters: [
        { column: 'market', op: '=', value: 'United States' },
        { column: 'inv_institutional', op: '=', value: 1 },
      ],
      result: { filter_text: 'Market = United States, Institutional investors = Yes' },
    });
    expect(view.filter).toBe('Market = United States, Institutional investors = Yes');
  });

  it('writes the filter and the weight with their labels', () => {
    const view = resultViewFromToolResults({
      filters: [{ column: 'region', op: '=', value: '4' }],
      weight: { column: 'design_weight' },
      frequency_tables: [
        {
          title: 'Frequency Table: Satisfaction',
          columns: ['', 'Frequency', 'Valid Percent'],
          rows: [['Satisfied', '60', '31.4']],
        },
      ],
    });
    const columns = [
      {
        name: 'region',
        label: 'Region',
        value_labels: { '4': 'London' },
      },
      { name: 'design_weight', label: 'Design weight' },
      { name: 'weight', label: 'Weight' },
    ];
    expect(resultFootnote(view, 'Base 191', 'Frequencies', columns)).toBe(
      'Base 191 · Filter: Region = London · Weight: Design weight · Frequencies'
    );
    const namedWeight = resultViewFromToolResults({ weight: { column: 'weight' } });
    expect(resultFootnote(namedWeight, '', 'Frequencies', columns)).toBe(
      'Weight: Weight · Frequencies'
    );
  });

  it('adds the base, the weight, the effective n, and a small-base caution', () => {
    const note =
      'Weight: Sample weight; base = 2 (of 3, 1 missing); effective base = 2 (90%); 95% confidence level. East n = 2: treat this base with caution.';
    const view = resultViewFromToolResults({
      summary: {
        table: [
          {
            title: 'NPS by group',
            columns: ['Group', 'NPS'],
            rows: [['East', '-33.3']],
            note,
          },
        ],
      },
    });
    expect(view.baseDetail).toBe(note);
    expect(resultFootnote(view, 'Base 2', 'NPS')).toContain('base = 2 (of 3, 1 missing)');
    expect(resultFootnote(view, 'Base 2', 'NPS')).toContain('effective base = 2 (90%)');
    expect(resultFootnote(view, 'Base 2', 'NPS')).toContain('95% confidence level');
    expect(resultFootnote(view, 'Base 2', 'NPS')).toContain(
      'East n = 2: treat this base with caution.'
    );
  });

  it('builds the footnote from the weight block when the table has none', () => {
    const view = resultViewFromToolResults({
      n_excluded_missing: 2,
      weight: { column: 'sample_w', label: 'Sample weight', unweighted_n: 40, kish_ess: 30 },
      groups: [
        { group: 'east', label: 'East', n: 8 },
        { group: 'west', label: 'West', n: 32 },
      ],
    });
    const foot = resultFootnote(view, '', 'Chi-square');
    expect(foot).toContain('Weight: Sample weight');
    expect(foot).toContain('base = 40 (of 42, 2 missing)');
    expect(foot).toContain('effective base = 30 (75%)');
    expect(foot).toContain('95% confidence level');
    expect(foot).toContain('East n = 8: treat this base with caution.');
    expect(foot.match(/Weight:/g)).toHaveLength(1);
  });

  it('keeps the longer funnel and the banner split', () => {
    const view = resultViewFromToolResults({
      summary: {
        table: [
          {
            title: 'Funnel',
            columns: ['Stage', 'Count', '% of base', 'Conversion from previous'],
            rows: [
              ['Heard of it', '1', '50.0', '50.0'],
              ['Used it', '1', '50.0', '100.0'],
              ['Bought it', '1', '25.0', '50.0'],
            ],
          },
          {
            title: 'Funnel',
            columns: ['Stage', 'Count', '% of base', 'Conversion from previous'],
            rows: [
              ['Heard', '1', '75.0', '75.0'],
              ['Used', '1', '62.0', '82.0'],
              ['Bought', '1', '33.0', '53.0'],
              ['Again', '1', '12.0', '35.0'],
            ],
          },
          {
            title: 'Funnel by group',
            columns: ['Stage', 'Group', 'Count', '% of base', 'Conversion from previous'],
            rows: [['Heard', 'East', '1', '80.0', '80.0']],
          },
        ],
      },
    });
    const funnels = view.tables.filter(table => table.title === 'Funnel');
    expect(funnels).toHaveLength(1);
    expect(funnels[0].rows).toHaveLength(4);
    expect(funnels[0].rows[0][0]).toBe('Heard');
    expect(view.tables.some(table => table.title === 'Funnel by group')).toBe(true);
  });

  it('builds the by-group funnel from the result when the summary table was only the overall one', () => {
    const view = resultViewFromToolResults({
      summary: {
        table: [
          {
            title: 'Funnel',
            columns: ['Stage', 'Count', '% of base', 'Conversion from previous'],
            rows: [['Heard', '3', '75.0', '75.0']],
          },
        ],
        by_group: [
          {
            group: 'North',
            stages: [
              {
                label: 'Heard of it',
                count: 2,
                percent_of_base: 100,
                conversion_from_previous: 100,
              },
            ],
          },
        ],
      },
    });
    const grouped = view.tables.find(table => table.title === 'Funnel by group');
    expect(grouped?.rows[0]).toEqual(['Heard of it', 'North', '2', '100.0', '100.0']);
  });

  it('returns the funnel and the by-group table that matches it', () => {
    const view = resultViewFromToolResults([
      {
        args: { analysis_type: 'frequencies' },
        summary: {
          table: [
            {
              title: 'Heard of the item',
              columns: ['Value', 'Frequency', 'Percent'],
              rows: [['Yes', '10', '40.0']],
            },
          ],
        },
      },
      {
        args: { analysis_type: 'funnel' },
        summary: {
          table: [
            {
              title: 'Funnel',
              columns: ['Stage', 'Count', '% of base', 'Conversion from previous'],
              rows: [['Heard', '8', '40.0', '40.0']],
            },
            {
              title: 'Funnel by group',
              columns: ['Stage', 'Group', 'Count', '% of base', 'Conversion from previous'],
              rows: [
                ['Heard', 'East', '5', '50.0', '50.0'],
                ['Heard', 'West', '3', '30.0', '30.0'],
              ],
            },
            {
              title: 'Funnel by group',
              columns: ['Stage', 'Group', 'Count', '% of base', 'Conversion from previous'],
              rows: [['Heard', 'East', '7', '74.0', '98.0']],
            },
          ],
        },
      },
    ]);
    expect(view.tables.map(table => table.title)).toEqual(['Funnel', 'Funnel by group']);
    const grouped = view.tables[1];
    expect(grouped.rows).toHaveLength(2);
    expect(grouped.rows.some(row => row.includes('74.0'))).toBe(false);
  });

  it('keeps an unweighted cluster footer when the project has a design weight', () => {
    const view = resultViewFromToolResults({
      result: {
        test: 'cluster_analysis',
        n_cases: 500,
        n_input: 500,
        resolved_weight: 'none',
        weight: {
          column: null,
          weight_aware: false,
          ran_unweighted: true,
          note: 'Cluster Analysis ran unweighted; weighted Cluster Analysis is not available yet.',
        },
        cluster_sizes: { '0': 141, '1': 206, '2': 153 },
      },
    });
    expect(view.weight).toBe('Unweighted');
    expect(view.baseDetail).toMatch(/^Weight: Unweighted;/);
    expect(view.baseDetail).not.toContain('Design weight');
    expect(
      resultFootnote(view, '', 'Cluster Analysis', [
        { name: 'design_weight', label: 'Design weight' },
      ])
    ).toMatch(/Weight: Unweighted/);
  });

  it('says the footnote weight is the one named in the study brief', () => {
    const view = resultViewFromToolResults({
      summary: { weight_source: 'study_brief' },
      weight: { column: 'design_weight' },
    });
    expect(
      resultFootnote(view, '', 'Funnel', [{ name: 'design_weight', label: 'Design weight' }])
    ).toContain('the weight named in the study brief');
  });

  it('uses the weight label from the result when the brief named it', () => {
    const view = resultViewFromToolResults({
      summary: { weight_source: 'study_brief' },
      weight: { column: 'wgt_col', label: 'Design weight' },
    });
    expect(view.weight).toBe('Design weight');
    expect(resultFootnote(view, '', 'Funnel')).toBe(
      'Weight: Design weight, the weight named in the study brief · Funnel'
    );
  });

  it('does not put a weight column code in the footnote when the brief named it', () => {
    const view = resultViewFromToolResults({
      summary: { weight_source: 'study_brief' },
      weight: { column: 'design_weight', label: 'Design weight' },
      weight_from_brief: true,
    });
    const foot = resultFootnote(view, '', 'Funnel');
    expect(foot).toContain('Weight: Design weight, the weight named in the study brief');
    expect(foot).not.toContain('design_weight');
  });

  it('puts the funnel base on the footnote', () => {
    const view = resultViewFromToolResults({
      procedure: 'funnel',
      n: 4,
      n_total: 5,
      stages: [{ stage: 'heard', label: 'Heard', base: 4, percent_of_base: 75 }],
    });
    expect(resultFootnote(view, '', 'Funnel')).toContain('base = 4');
  });

  it('keeps the frequency base and drops an exclusion count that is not this table', () => {
    const kept = resultViewFromToolResults({
      report: {
        exclusion_summary: { rows_used: 191 },
        tables: [
          {
            title: 'Frequency Table: Satisfaction',
            columns: ['', 'Frequency', 'Valid Percent'],
            rows: [
              ['Satisfied', '60', '31.4'],
              ['Total', '248', ''],
            ],
          },
        ],
      },
    });
    expect(kept.base).toBe('Base 191');
    const dropped = resultViewFromToolResults({
      report: {
        exclusion_summary: { rows_used: 17 },
        tables: [
          {
            title: 'Frequency Table: Gender',
            columns: ['', 'Frequency', 'Valid Percent'],
            rows: [
              ['Female', '108', '54.3'],
              ['Total', '200', '100'],
            ],
          },
        ],
      },
    });
    expect(dropped.base).toBe('');
  });

  it('uses the answered base when the footnote has no exclusion count', () => {
    const fromRows = resultViewFromToolResults({
      procedure: 'frequencies',
      summary: {
        table: [
          {
            title: 'How satisfied are you?',
            rows: [
              { value: 'Satisfied', frequency: 60, percent: 31.4 },
              { value: 'Very satisfied', frequency: 20, percent: 10.5 },
            ],
          },
        ],
      },
    });
    expect(fromRows.base).toBe('Base 80');
    const fromStats = resultViewFromToolResults({
      procedure: 'frequencies',
      summary: { stats: { n_valid: 191 } },
      frequency_tables: [
        {
          title: 'Frequency Table: Satisfaction',
          columns: ['', 'Frequency', 'Valid Percent'],
          rows: [
            ['Satisfied', '60', '31.4'],
            ['Very satisfied', '20', '10.5'],
            ['Missing', '58', ''],
            ['Total', '249', '100'],
          ],
        },
      ],
    });
    expect(fromStats.base).toBe('Base 191');
    expect(resultFootnote(fromStats, '', 'Frequencies')).toBe(
      'Base 191 · Unweighted · Frequencies'
    );
  });

  it('renders a descriptives result as means, not a frequency of the scale', () => {
    const fromSummary = resultViewFromToolResults({
      procedure: 'descriptives',
      summary: {
        table: [{ label: 'Satisfaction', mean: 3.4, sd: 1.1, median: 3, min: 1, max: 5, n: 800 }],
      },
      frequency_tables: [
        {
          title: 'Frequency Table: Satisfaction',
          columns: ['', 'Frequency', 'Valid Percent'],
          rows: [['Satisfied', '60', '31.4']],
        },
      ],
    });
    expect(fromSummary.tables).toEqual([
      {
        title: 'Descriptives',
        columns: ['Variable', 'Mean', 'SD', 'Median', 'Min', 'Max', 'n'],
        rows: [['Satisfaction', '3.4', '1.1', '3', '1', '5', '800']],
      },
    ]);
    const fromDescribe = resultViewFromToolResults({
      describe: {
        mean: { sat: 3.41 },
        std: { sat: 1.102 },
        '50%': { sat: 3 },
        min: { sat: 1 },
        max: { sat: 5 },
        count: { sat: 800 },
      },
    });
    expect(fromDescribe.tables[0].columns).toEqual([
      'Variable',
      'Mean',
      'SD',
      'Median',
      'Min',
      'Max',
      'n',
    ]);
    expect(fromDescribe.tables[0].rows[0][0]).toBe('sat');
    const labelled = resultViewFromToolResults({
      procedure: 'descriptives',
      describe: {
        mean: { sat: 3.41 },
        std: { sat: 1.102 },
        '50%': { sat: 3 },
        min: { sat: 1 },
        max: { sat: 5 },
        count: { sat: 800 },
      },
      variable_labels: { sat: 'Satisfaction' },
      result: {
        frequency_tables: [
          {
            title: 'Frequency Table: Satisfaction',
            columns: ['', 'Frequency', 'Valid Percent'],
            rows: [['High', '1', '100']],
          },
        ],
      },
    });
    expect(labelled.tables).toHaveLength(1);
    expect(labelled.tables[0].rows[0][0]).toBe('Satisfaction');
    expect(fromDescribe.tables[0].rows[0][1]).toBe('3.41');
  });

  it('renders NPS as shares, not the raw group dump', () => {
    const view = resultViewFromToolResults({
      groups: [{ group: 'London', n: 100, promoters: 50, passives: 30, detractors: 20, nps: 30 }],
    });
    expect(view.tables[0]).toEqual({
      title: 'NPS',
      columns: ['Group', 'NPS', '% promoters', '% passives', '% detractors', 'n'],
      rows: [['London', '30.0', '50.0', '30.0', '20.0', '100']],
    });
    const rounded = resultViewFromToolResults({
      groups: [
        {
          group: '1',
          label: 'North',
          n: 100,
          promoters: 20,
          passives: 30,
          detractors: 50,
          nps: -43.979,
        },
      ],
    });
    expect(rounded.tables[0].rows[0]).toEqual(['North', '-44.0', '20.0', '30.0', '50.0', '100']);
  });

  it('drops the engine statistics table and a second NPS by group table', () => {
    const view = resultViewFromToolResults({
      procedure: 'descriptives',
      summary: {
        table: [{ label: 'Satisfaction', mean: 3.4, sd: 1.1, median: 3, min: 1, max: 5, n: 80 }],
      },
      report: {
        spss_blocks: [
          {
            id: 'statistics',
            title: 'Statistics',
            columns: ['Statistic', 'Value'],
            rows: [['Mean (score)', '3.400']],
          },
        ],
      },
    });
    expect(view.tables.map(table => table.title)).toEqual(['Descriptives']);
    const nps = resultViewFromToolResults({
      summary: {
        table: [
          {
            title: 'NPS by group',
            columns: ['Group', 'NPS', '% promoters', '% passives', '% detractors', 'n'],
            rows: [['North', '12', '40.0', '30.0', '30.0', '100']],
          },
        ],
      },
      report: {
        tables: [
          {
            title: 'NPS by group',
            columns: ['Group', 'n', '% promoters', '% passives', '% detractors', 'NPS'],
            rows: [['North', '100', '40', '30', '30', '12']],
          },
        ],
      },
    });
    expect(nps.tables.filter(table => table.title === 'NPS by group')).toHaveLength(1);
  });

  it('keeps each NPS split when the charts show more than the overall row', () => {
    // Held-out groups, not the coffee Region / Gender / Age band charts.
    const split = (rows: string[][], categories: string[]): Record<string, unknown> => ({
      procedure: 'nps',
      summary: {
        table: [
          {
            title: 'NPS by group',
            columns: ['Group', 'NPS', '% promoters', '% passives', '% detractors', 'n'],
            rows,
          },
        ],
      },
      report: {
        charts: [
          {
            kind: 'bar_grouped',
            title: 'NPS score',
            categories,
            series: [{ name: 'NPS', values: categories.map(() => -4) }],
          },
        ],
      },
    });
    const view = resultViewFromToolResults([
      split([['Total', '-12.0', '20.0', '30.0', '50.0', '240']], ['Total']),
      split(
        [
          ['Harbour', '-4.0', '30.0', '36.0', '34.0', '80'],
          ['Quay', '-18.0', '16.0', '28.0', '56.0', '90'],
          ['Depot', '-9.0', '22.0', '31.0', '47.0', '70'],
        ],
        ['Harbour', 'Quay', 'Depot']
      ),
      split(
        [
          ['Desk', '-6.0', '28.0', '34.0', '38.0', '110'],
          ['Floor', '-15.0', '18.0', '29.0', '53.0', '130'],
        ],
        ['Desk', 'Floor']
      ),
    ]);
    const labels = view.tables
      .filter(table => table.columns.some(column => column.trim().toLowerCase() === 'nps'))
      .flatMap(table => table.rows.map(row => row[0]));
    expect(labels).toEqual(
      expect.arrayContaining(['Total', 'Harbour', 'Quay', 'Depot', 'Desk', 'Floor'])
    );
    const chartGroups = view.charts.flatMap(chart =>
      'categories' in chart && Array.isArray(chart.categories) ? chart.categories : []
    );
    expect(chartGroups).toEqual(expect.arrayContaining(['Harbour', 'Desk']));
  });

  it('keeps one NPS breakdown when the groups also build a table', () => {
    const view = resultViewFromToolResults({
      result: {
        groups: [
          {
            group: 'North',
            nps: -7.059,
            promoters: 20,
            passives: 30,
            detractors: 50,
            n: 100,
          },
        ],
        report: {
          tables: [
            {
              title: 'NPS by group',
              columns: ['Group', 'n', '% promoters', '% passives', '% detractors', 'NPS'],
              rows: [['North', '100', '20.0', '30.0', '50.0', '-7']],
            },
          ],
        },
      },
    });
    const breakdowns = view.tables.filter(table =>
      table.columns.some(column => column.trim().toLowerCase() === 'nps')
    );
    expect(breakdowns).toHaveLength(1);
    expect(breakdowns[0].title).toBe('NPS by group');
    expect(breakdowns[0].rows[0][5]).toBe('-7');
  });

  it('prints a label when a header is an object, and keeps the R check', () => {
    const view = resultViewFromToolResults({
      tables: [
        {
          title: 'By area',
          columns: [{ label: 'Area' }, { label: 'East' }],
          rows: [['High', 4]],
        },
      ],
      statistic: 2.2,
      p_value: 0.03,
      r_syntax_verification: { kind: 'verified', statement: 'The displayed figure matches R.' },
    });
    expect(view.tables[0].columns).toEqual(['Area', 'East']);
    const flat = view.tables.flatMap(table => [...table.columns, ...table.rows.flat()]);
    expect(flat.join(' ')).not.toContain('[object Object]');
    expect(view.rCheck).toBe('verified');
    expect(view.rStatement).toContain('matches R');
  });

  it('skips the syntax dump and keeps a finished R check over a pending one', () => {
    const view = resultViewFromToolResults({
      r_syntax_verification: { kind: 'pending', statement: 'R syntax is being checked.' },
      tables: [
        {
          id: 'equivalent_syntax',
          title: 'Equivalent R and SPSS syntax',
          columns: ['System', 'Syntax'],
          rows: [
            ['R', 'table(x)'],
            ['SPSS', ''],
          ],
        },
        {
          title: 'Aware',
          columns: ['Answer', 'Percent'],
          rows: [['Yes', '87.0']],
        },
      ],
      report: {
        r_syntax_verification: { kind: 'verified', statement: 'The displayed figure matches R.' },
      },
    });
    expect(view.tables.map(table => table.title)).toEqual(['Aware']);
    expect(view.rCheck).toBe('verified');
    expect(view.rStatement).toContain('matches R');
  });

  it('puts the column-letter test in the footnote and keeps the R script', () => {
    const view = resultViewFromToolResults({
      procedure: 'banner_table',
      r_syntax: 'cat(sprintf("n=%.16g\\n", nrow(df)))',
      r_syntax_verification: { kind: 'verified', statement: 'Re-derived 2 column letters.' },
      summary: {
        letter_test: 'Column letters at 95%.',
        table: [
          {
            title: 'Satisfaction by region',
            columns: ['Stub', 'North (A)', 'South (B)'],
            rows: [['Satisfied', '40.0%', '55.0% A']],
          },
        ],
      },
    });
    expect(view.tables[0].rows[0]).toContain('55.0% A');
    expect(view.letterNote).toBe('Column letters at 95%.');
    expect(resultFootnote(view, 'Base 191', 'Crosstab')).toContain('Column letters at 95%.');
    expect(view.rCheck).toBe('verified');
    expect(view.script).toContain('nrow(df)');
  });

  it('formats universe thousands compactly in the footnote (TEN-245)', () => {
    const view = resultViewFromToolResults({
      op: 'banner_table',
      result: {
        title: 'Reach',
        weight: { column: 'pop_weight', universe_thousands: 105700.0 },
        banner_columns: [{ id: 'total', label: 'Total' }],
        rows: [
          {
            kind: 'value',
            label: 'Title A',
            cells: [{ banner_id: 'total', percent: 23.0, projected_thousands: 24497.6 }],
          },
        ],
      },
    });
    expect(view.universeThousands).toBe(105700);
    expect(resultFootnote(view, '', 'Crosstab')).toContain('Universe 105,700k');
    expect(resultFootnote(view, '', 'Crosstab')).not.toContain('thousand');
    expect(view.tables[0].rows[0]).toContain('24,498');
  });

  it('reads the banner screen grid and builds a table from a stored book', () => {
    const fromScreen = resultViewFromToolResults({
      procedure: 'banner_table',
      summary: {
        line: 'The weighted base for this table is 12.5 thousand (unweighted 40).',
        screen: {
          title: 'Read or visited',
          columns: ['Item', '%', 'People (000s)'],
          rows: [['Global Ledger', '41.2%', '12.5']],
        },
      },
    });
    expect(fromScreen.tables[0].title).toBe('Read or visited');
    expect(fromScreen.tables[0].rows[0]).toEqual(['Global Ledger', '41.2%', '12.5']);
    const fromBook = resultViewFromToolResults({
      op: 'banner_table',
      result: {
        title: 'Read or visited',
        banner_columns: [{ id: 'total', label: 'Total' }],
        rows: [
          {
            kind: 'value',
            label: 'Read or visited: Global Ledger',
            cells: [{ banner_id: 'total', percent: 41.2, projected_thousands: 12.5 }],
          },
        ],
      },
    });
    expect(fromBook.tables[0].rows[0][0]).toBe('Global Ledger');
    expect(fromBook.tables[0].columns).toContain('People (000s)');
    // TEN-245: dedicated 000s column is a whole number with separators.
    expect(fromBook.tables[0].rows[0]).toEqual(['Global Ledger', '41.2%', '13']);

    const fromMultiStub = resultViewFromToolResults({
      op: 'banner_table',
      result: {
        title: 'Awareness',
        banner_columns: [{ id: 'total', label: 'Total' }],
        rows: [
          {
            kind: 'header',
            label: 'Have you heard of North Roasters?',
            cells: [],
          },
          {
            kind: 'value',
            label: 'Yes',
            cells: [{ banner_id: 'total', percent: 50.0, projected_thousands: 12.5 }],
          },
          {
            kind: 'header',
            label: 'Have you heard of South Brew?',
            cells: [],
          },
          {
            kind: 'value',
            label: 'Yes',
            cells: [{ banner_id: 'total', percent: 40.0, projected_thousands: 10.0 }],
          },
        ],
      },
    });
    expect(fromMultiStub.tables[0].rows.map(row => row[0])).toEqual([
      'Have you heard of North Roasters?',
      'Yes',
      'Have you heard of South Brew?',
      'Yes',
    ]);
    expect(fromMultiStub.tables[0].rows[0].slice(1)).toEqual(['', '']);
  });

  it('TEN-192 / Paper 14b: chat grid puts all % first, then 000s/Index off Total', () => {
    // Three shapes: Total+audience, lone Total, Total+several role leaves.
    const cases = [
      {
        name: 'total+audience',
        audience_label: 'Board buyers',
        banner_columns: [
          { id: 'total', label: 'Total' },
          { id: 'audience', label: 'Board buyers' },
        ],
        cells: [
          { banner_id: 'total', percent: 14.2, projected_thousands: 105700, index: 100 },
          { banner_id: 'audience', percent: 53.3, projected_thousands: 2569.9, index: 230.4 },
        ],
        expectColumns: ['Item', 'Total %', 'Board buyers %', '000s', 'Index'],
        expectRow: ['North Press', '14.2%', '53.3%', '2,570', '230'],
      },
      {
        name: 'lone total',
        audience_label: '',
        banner_columns: [{ id: 'total', label: 'Total' }],
        cells: [{ banner_id: 'total', percent: 41.2, projected_thousands: 102.6, index: 100 }],
        expectColumns: ['Item', '%', 'People (000s)', 'Index vs total'],
        expectRow: ['Harbour Daily', '41.2%', '103', '100'],
      },
      {
        name: 'total+role leaves',
        audience_label: '',
        banner_columns: [
          { id: 'total', label: 'Total' },
          { id: 'role:c', label: 'C-suite' },
          { id: 'role:b', label: 'Decision makers' },
        ],
        cells: [
          { banner_id: 'total', percent: 12.0, projected_thousands: 900, index: 100 },
          { banner_id: 'role:c', percent: 28.5, projected_thousands: 410.2, index: 238 },
          { banner_id: 'role:b', percent: 19.1, projected_thousands: 220.4, index: 159 },
        ],
        expectColumns: [
          'Item',
          'Total %',
          'C-suite %',
          'Decision makers %',
          'C-suite (000s)',
          'C-suite index',
          'Decision makers (000s)',
          'Decision makers index',
        ],
        expectRow: ['Cedar Weekly', '12.0%', '28.5%', '19.1%', '410', '238', '220', '159'],
      },
    ] as const;

    for (const sample of cases) {
      const view = resultViewFromToolResults({
        op: 'banner_table',
        result: {
          title: `Reach · ${sample.name}`,
          audience_label: sample.audience_label || undefined,
          banner_columns: sample.banner_columns,
          rows: [
            {
              kind: 'value',
              label: `${sample.expectRow[0]} ~ Past 30 days reach`,
              cells: sample.cells,
            },
          ],
        },
      });
      expect(view.tables[0].columns).toEqual([...sample.expectColumns]);
      expect(view.tables[0].rows[0]).toEqual([...sample.expectRow]);
      expect(view.tables[0].columns.some(column => /^Total \(000s\)$/i.test(column))).toBe(false);
      expect(view.tables[0].columns.some(column => /^Total index$/i.test(column))).toBe(false);
    }
  });

  it('shows the new column and not a preview of the whole file', () => {
    const view = resultViewFromToolResults({
      derived: {
        preview: {
          headers: ['id', 'region'],
          variable_names: ['id', 'region'],
          columns: ['id', 'region'],
          rows: [['1', 'North']],
        },
      },
      summary: {
        title: 'Value for money: Agree or above',
        table: [
          {
            title: 'Value for money: Agree or above',
            rows: [
              { label: 'Agree or above', frequency: 2, percent: 50 },
              { label: 'Below agree', frequency: 2, percent: 50 },
            ],
          },
        ],
      },
    });
    expect(view.tables.map(table => table.title)).toEqual(['Value for money: Agree or above']);
    expect(view.tables[0].rows[0][0]).toBe('Agree or above');
    expect(weightNote('none')).toBe('Unweighted');
    expect(weightChipName('', 'none', [])).toBe('Unweighted');
    expect(weightChipName('Unweighted', 'Projection weight (people)', [])).toBe('Unweighted');
    expect(weightChipName('none', 'Projection weight (people)', [])).toBe('Unweighted');
    expect(
      weightChipName('design_weight', 'none', [{ name: 'design_weight', label: 'Design weight' }])
    ).toBe('Design weight');
    expect(
      resultViewFromToolResults({
        result: {
          method: 'spearman',
          resolved_weight: 'none',
          columns: ['a', 'b'],
          matrix: { a: { a: 1, b: 0.1 }, b: { a: 0.1, b: 1 } },
          p_values: { a: { b: 0.5 }, b: { a: 0.5 } },
          n: 40,
        },
      }).weight
    ).toBe('Unweighted');
    expect(weightNote('weight_5', [{ name: 'weight_5', label: 'Raked weight [weight_5]' }])).toBe(
      'Weight: Raked weight'
    );
    expect(shownMetric('Weight', 'proj_weight')).toBe('Weighted');
    expect(shownMetric('Weight', 'Projection weight (people)')).toBe('Projection weight (people)');
    expect(shownMetric('Weight', 'none')).toBe('Unweighted');
    expect(
      resultViewFromToolResults({
        result: {
          n: 40,
          weight: { column: 'weight_5', label: 'Raked weight [weight_5]', unweighted_n: 40 },
        },
      }).baseDetail
    ).toMatch(/Weight: Raked weight;/);
    expect(
      resultViewFromToolResults({
        result: {
          n: 40,
          weight: { column: 'weight_5', label: 'Raked weight [weight_5]', unweighted_n: 40 },
        },
      }).baseDetail
    ).not.toContain('weight_5');
  });

  it('shows an association table, the filter, and the weight column', () => {
    const view = resultViewFromToolResults({
      request_body: {
        filter_ref: { combine: 'and', filters: [{ column: 'city', op: '=', value: 'London' }] },
        weight_column: 'design_weight',
      },
      summary: {
        notes: ['Expected counts under 5: 1 cell.'],
        table: [
          {
            title: 'Observed',
            columns: ['Region', 'North', 'South'],
            rows: [
              ['Yes', '10', '2'],
              ['No', '4', '8'],
            ],
          },
          {
            title: 'Effect size',
            columns: ['Measure', 'Value'],
            rows: [["Cramér's V", '0.250']],
          },
        ],
      },
    });
    expect(view.tables.map(table => table.title)).toEqual(['Observed', 'Effect size']);
    expect(view.tables[0].rows[0]).toEqual(['Yes', '10', '2']);
    expect(view.filter).toBe('city = London');
    expect(view.weight).toBe('design_weight');
    expect(view.checks).toContain('Expected counts under 5: 1 cell.');
    expect(resultFootnote(view, 'Base 24', 'Chi-square')).toContain('Filter: city = London');
    expect(resultFootnote(view, 'Base 24', 'Chi-square')).toContain('Weighted');
    expect(resultFootnote(view, 'Base 24', 'Chi-square')).not.toContain('design_weight');
  });
});

describe('rank comparison tables', () => {
  it('does not invent Group means when the result only has medians', () => {
    const view = resultViewFromToolResults({
      result: {
        u_statistic: 12,
        p_value: 0.04,
        group_descriptives: [
          { group: '2.0', label: 'Female', n: 10, median: 4 },
          { group: '1.0', label: 'Male', n: 8, median: 4 },
        ],
      },
      report: {
        tables: [
          {
            title: 'Groups',
            columns: ['Group', 'n', 'Median'],
            rows: [
              ['Female', '10', '4'],
              ['Male', '8', '4'],
            ],
          },
          {
            title: 'Test',
            columns: ['Statistic', 'Value'],
            rows: [
              ['U', '12'],
              ['p', '0.04'],
              ['r', '0.76'],
            ],
          },
          {
            title: 'Score by Gender',
            columns: ['Group', 'n', 'Median', 'Mean rank', 'Status'],
            rows: [['Female', '10', '4', '9.5', 'included']],
          },
        ],
      },
    });
    expect(view.tables.map(table => table.title)).toEqual(['Groups', 'Test']);
  });

  it('drops the status group copy when Groups is already present', () => {
    const tables = withoutEngineCopies([
      {
        title: 'Groups',
        columns: ['Group', 'n', 'Median'],
        rows: [['A', '10', '4']],
      },
      {
        title: 'Group means',
        columns: ['Group', 'n', 'Mean', 'SD'],
        rows: [['A', '10', '', '']],
      },
      {
        title: 'Rating by Arm',
        columns: ['Group', 'n', 'Median', 'Mean rank', 'Status'],
        rows: [['A', '10', '4', '5', 'included']],
      },
      {
        title: 'Test',
        columns: ['Statistic', 'Value'],
        rows: [['U', '12']],
      },
    ]);
    expect(tables.map(table => table.title)).toEqual(['Groups', 'Test']);
  });

  it('drops rank Groups/Test/Pairwise when an ANOVA source table is present', () => {
    const tables = withoutEngineCopies([
      {
        title: 'Trust by market',
        columns: ['Group', 'Unweighted n', 'Weighted n', 'Mean', 'Status'],
        rows: [['United States', '1500', '2400000', '4.2', 'included']],
      },
      {
        title: 'ANOVA',
        columns: ['Source', 'SS', 'df', 'MS', 'F', 'p', 'η²'],
        rows: [['Between Groups', '12', '2', '6', '6.2', '0.004', '0.18']],
      },
      {
        title: 'Groups',
        columns: ['Group', 'n', 'Mean'],
        rows: [['1.0', '2400000', '4.2']],
      },
      {
        title: 'Test',
        columns: ['Statistic', 'Value'],
        rows: [
          ['p', '0.004'],
          ['Effect size', '0.18'],
        ],
      },
      {
        title: 'Pairwise',
        columns: ['Group', 'Group', 'U', 'p', 'Adjusted p'],
        rows: [['1.0', '2.0', '—', '—', '0.03']],
      },
      {
        title: 'Post hoc (tukey)',
        columns: ['Group', 'Compared with', 'Difference', 'p'],
        rows: [['United States', 'United Kingdom', '1.1', '0.03']],
      },
    ]);
    expect(tables.map(table => table.title)).toEqual([
      'Trust by market',
      'ANOVA',
      'Post hoc (tukey)',
    ]);
  });
});

describe('mean comparison tables', () => {
  it('shows the ANOVA source, the pairs, and Levene with the group means', () => {
    const view = resultViewFromToolResults({
      result: {
        f_statistic: 6.2,
        p_value: 0.004,
        eta_squared: 0.18,
        anova_table: {
          ss_between: 12.4,
          df_between: 2,
          ms_between: 6.2,
          ss_within: 40,
          df_within: 27,
          ms_within: 1.48,
        },
        group_descriptives: [{ group: 'A', n: 10, mean: 4.2, std: 1.1 }],
        post_hoc: {
          method: 'tukey',
          pairwise: [{ group1: 'A', group2: 'B', meandiff: 1.2, 'p-adj': 0.01 }],
        },
        levene_test: { p_value: 0.42 },
      },
    });
    expect(view.tables.map(table => table.title)).toEqual([
      'Group means',
      'ANOVA',
      'Post hoc (tukey)',
    ]);
    expect(view.tables[1].rows[0][0]).toBe('Between groups');
    expect(view.tables[2].rows[0].slice(0, 2)).toEqual(['A', 'B']);
    expect(view.checks).toContain('Levene p = 0.42');
  });

  it('keeps one labelled group table when the export repeats it', () => {
    const view = resultViewFromToolResults({
      result: {
        group_descriptives: [
          {
            group: '2.0',
            label: 'Female',
            n: 10,
            unweighted_n: 10,
            weighted_n: 12.4,
            mean: 4.2,
            std: 1.1,
          },
          {
            group: '1.0',
            label: 'Male',
            n: 8,
            unweighted_n: 8,
            weighted_n: 9.1,
            mean: 3.1,
            std: 0.9,
          },
        ],
        post_hoc: {
          method: 'tukey',
          pairwise: [{ group1: '2.0', group2: '1.0', meandiff: 1.1, 'p-adj': 0.03 }],
        },
      },
      report: {
        spss_blocks: [
          {
            id: 'group_statistics',
            title: 'Group Statistics',
            columns: ['score', 'N', 'Mean', 'Std. Deviation'],
            rows: [
              ['2.0', '10', '4.2', '1.1'],
              ['1.0', '8', '3.1', '0.9'],
            ],
          },
        ],
        tables: [
          {
            id: 'ttest_groups',
            title: 'Satisfaction by Gender',
            columns: ['Group', 'Unweighted n', 'Weighted n', 'Mean', 'SD'],
            rows: [
              ['Female', '10', '12.4', '4.2', '1.1'],
              ['Male', '8', '9.1', '3.1', '0.9'],
            ],
          },
        ],
      },
    });
    const groups = view.tables.filter(table => table.columns.includes('Mean'));
    expect(groups).toHaveLength(1);
    expect(groups[0].title).toBe('Satisfaction by Gender');
    expect(groups[0].rows.map(row => row[0])).toEqual(['Female', 'Male']);
    expect(groups[0].columns).not.toContain('score');
    const pairs = view.tables.find(table => table.title.startsWith('Post hoc'));
    expect(pairs?.rows[0].slice(0, 2)).toEqual(['Female', 'Male']);
  });

  it('TEN-41: Pairwise comparisons baked with codes become value labels', () => {
    const view = resultViewFromToolResults({
      result: {
        group_descriptives: [
          { group: '1.0', label: 'United States', n: 40, mean: 4.9 },
          { group: '2.0', label: 'United Kingdom', n: 40, mean: 4.2 },
          { group: '3.0', label: 'Germany', n: 40, mean: 3.0 },
        ],
        report: {
          tables: [
            {
              id: 'anova_posthoc',
              title: 'Pairwise comparisons (tukey_hsd)',
              columns: ['Group A', 'Group B', 'Mean difference', 'p (adj)'],
              rows: [
                ['1.0', '2.0', '-0.7', '0.01'],
                ['1.0', '3', '-1.9', '0.01'],
              ],
            },
          ],
        },
      },
    });
    const pairs = view.tables.find(table => table.title.startsWith('Pairwise comparisons'));
    expect(pairs?.rows.map(row => row.slice(0, 2))).toEqual([
      ['United States', 'United Kingdom'],
      ['United States', 'Germany'],
    ]);
  });

  it('TEN-41: summary Post hoc (tukey hsd) codes become value labels', () => {
    const view = resultViewFromToolResults({
      summary: {
        table: [
          {
            title: 'Post hoc (tukey hsd)',
            columns: ['Group', 'Compared with', 'Mean difference', 'Adjusted p', 'Differs'],
            rows: [
              ['1.0', '2', '-0.71', '< .001', 'Yes'],
              ['1.0', '3', '-1.95', '< .001', 'Yes'],
              ['2.0', '3', '-1.24', '< .001', 'Yes'],
            ],
          },
        ],
      },
      result: {
        group_descriptives: [
          { group: '1.0', label: 'United States', n: 40, mean: 4.9 },
          { group: '2.0', label: 'United Kingdom', n: 40, mean: 4.2 },
          { group: '3.0', label: 'Germany', n: 40, mean: 3.0 },
        ],
      },
    });
    const pairs = view.tables.find(table => table.title.startsWith('Post hoc'));
    expect(pairs?.rows.map(row => row.slice(0, 2))).toEqual([
      ['United States', 'United Kingdom'],
      ['United States', 'Germany'],
      ['United Kingdom', 'Germany'],
    ]);
  });
});

describe('summary tables', () => {
  it('keeps the builder tables and drops the engine copies', () => {
    const view = resultViewFromToolResults({
      summary: {
        table: [
          {
            title: 'Coefficients',
            columns: ['Term', 'B', 'SE', 'p'],
            rows: [['Brand trust', '0.420', '0.050', '0.001']],
          },
          {
            title: 'Correlations',
            columns: ['Variable', 'Trust', 'Value'],
            rows: [['Trust', '1', '0.420']],
          },
        ],
      },
      result: {
        coefficients: { trust: { estimate: 0.42 } },
        correlations: [{ column: 'trust', with: 'value', r: 0.42, p_value: 0.01 }],
        group_descriptives: [{ group: '2.0', n: 10 }],
        report: {
          tables: [
            {
              title: 'Pearson correlation matrix',
              columns: ['', 'Trust', 'Value'],
              rows: [['Trust', '1', '0.420']],
            },
            {
              title: 'Pearson correlation p-values',
              columns: ['', 'Trust', 'Value'],
              rows: [['Trust', '—', '0.010']],
            },
          ],
        },
      },
    });
    expect(view.tables.map(table => table.title)).toEqual(['Coefficients', 'Correlations']);
    expect(view.tables[0].rows[0]).toEqual(['Brand trust', '0.420', '0.050', '0.001']);
  });

  it('shows one correlation matrix with a Columns key and drops superseded copies', () => {
    const view = resultViewFromToolResults({
      summary: {
        table: [
          {
            title: 'Pearson correlations',
            columns: ['Variable', '1', '2'],
            rows: [
              ['1', '1.000', '0.768*** (n=500)'],
              ['2', '0.768*** (n=500)', '1.000'],
            ],
          },
          {
            title: 'Columns',
            columns: ['Column', 'Label'],
            rows: [
              ['1', 'How satisfied are you overall with your most recent visit?'],
              ['2', 'How likely are you to recommend this brand?'],
            ],
          },
        ],
      },
      result: {
        report: {
          tables: [
            {
              title: 'Pearson correlation matrix',
              superseded: true,
              columns: ['', 'sat', 'recommend'],
              rows: [
                ['sat', '1', '0.768'],
                ['recommend', '0.768', '1'],
              ],
            },
            {
              title: 'Pearson correlation p-values',
              superseded: true,
              columns: ['', 'sat', 'recommend'],
              rows: [
                ['sat', '—', '0.001'],
                ['recommend', '0.001', '—'],
              ],
            },
          ],
        },
      },
    });
    expect(view.tables.map(table => table.title)).toEqual(['Pearson correlations', 'Columns']);
    expect(view.tables[0].columns).toEqual(['Variable', '1', '2']);
    expect(view.tables[1].rows[0][1]).toContain('satisfied');
  });

  it('drops engine copies when the builder table is a two-variable Pearson pair', () => {
    const tables = withoutEngineCopies([
      {
        title: 'Pearson correlation',
        columns: ['Variables', 'r', 'p', 'n'],
        rows: [['Trust with Income', '0.012', '0.494', '3000']],
      },
      {
        title: 'Pearson correlation matrix',
        columns: ['', 'trust', 'income'],
        rows: [
          ['trust', '1', '0.012'],
          ['income', '0.012', '1'],
        ],
      },
      {
        title: 'Pearson correlation p-values',
        columns: ['', 'trust', 'income'],
        rows: [
          ['trust', '—', '0.494'],
          ['income', '0.494', '—'],
        ],
      },
    ]);
    expect(tables.map(table => table.title)).toEqual(['Pearson correlation']);
  });

  it('keeps labelled factor loadings, fit, and segments from the summary', () => {
    const view = resultViewFromToolResults({
      summary: {
        table: [
          {
            title: 'Loadings',
            columns: ['Variable', 'PC1'],
            rows: [['Price paid', '0.820']],
          },
          {
            title: 'Variance explained',
            columns: ['Component', 'Eigenvalue', 'Variance %', 'Cumulative %'],
            rows: [['PC1', '1.900', '64.000', '64.000']],
          },
          {
            title: 'Fit',
            columns: ['Index', 'Value'],
            rows: [
              ['CFI', '0.960'],
              ['TLI', '0.950'],
              ['RMSEA', '0.040'],
              ['SRMR', '0.030'],
            ],
          },
          {
            title: 'Segments',
            columns: ['Segment', 'n', 'Price paid'],
            rows: [
              ['0', '30', '4.500'],
              ['1', '10', '2.000'],
            ],
          },
        ],
      },
      result: {
        report: {
          tables: [
            {
              title: 'Component loadings',
              superseded: true,
              columns: ['Variable', 'PC1'],
              rows: [['price', '0.820']],
            },
          ],
        },
      },
    });
    expect(view.tables.map(table => table.title)).toEqual([
      'Loadings',
      'Variance explained',
      'Fit',
      'Segments',
    ]);
    expect(view.tables[0].rows[0][0]).toBe('Price paid');
    expect(view.tables[2].rows.map(row => row[0])).toEqual(['CFI', 'TLI', 'RMSEA', 'SRMR']);
    expect(view.tables[3].columns[2]).toBe('Price paid');
  });

  it('does not invent a Reliability table from a list of item names', () => {
    const view = resultViewFromToolResults({
      summary: {
        table: [
          {
            title: 'Reliability',
            columns: ['Statistic', 'Value'],
            rows: [
              ["Cronbach's alpha", '0.810'],
              ["McDonald's omega", '0.840'],
              ['n', '40'],
            ],
          },
          {
            title: 'Items',
            columns: ['Item', 'Mean', 'SD', 'Item-total correlation', 'Alpha if deleted'],
            rows: [['Liking', '3.200', '0.400', '0.550', '0.720']],
          },
        ],
      },
      result: {
        items: ['q1', 'q2', 'q3'],
        cronbach_alpha: 0.81,
        omega: 0.84,
      },
    });
    expect(view.tables.map(table => table.title)).toEqual(['Reliability', 'Items']);
    expect(view.tables[0].rows.map(row => row[0])).toEqual([
      "Cronbach's alpha",
      "McDonald's omega",
      'n',
    ]);
  });
});

describe('answer tables', () => {
  it('rounds share cells and drops nothing else', () => {
    const tables = answerResultTables(
      [
        'People in the subset.',
        '',
        '| Group | Share |',
        '| --- | --- |',
        '| First | 2.410% |',
        '| Second | 12.048 |',
        '| Third | 30.120% |',
      ].join('\n')
    );
    expect(tables).toHaveLength(1);
    expect(tables[0].rows.map(row => row[1])).toEqual(['2.4%', '12.0', '30.1%']);
    expect(tables[0].title).toBe('');
  });

  it('leaves a mean column at the decimals it was given', () => {
    const tables = answerResultTables(
      ['| Group | Mean |', '| --- | --- |', '| First | 4.256 |'].join('\n')
    );
    expect(tables[0].rows[0][1]).toBe('4.256');
  });

  it('uses the table base under a weight that was built on a larger file', () => {
    const view = resultViewFromToolResults([
      {
        procedure: 'rake',
        result: { n: 800, weight: { label: 'Raked weight', unweighted_n: 800 } },
      },
      {
        procedure: 'banner_table',
        result: {
          answered_n: 500,
          cells: [
            {
              banner_id: 'total',
              bases: { column: { unweighted_n: 500, weighted_n: 482 } },
            },
            {
              banner_id: 'east',
              bases: { column: { unweighted_n: 120, weighted_n: 110 } },
            },
          ],
        },
      },
    ]);
    expect(view.baseDetail).toContain('500');
    expect(view.baseDetail).toContain('482');
    expect(view.baseDetail).not.toContain('base = 800');
    expect(view.baseDetail).not.toContain('Weight: none');
    expect(view.baseDetail).toMatch(/Weight:/i);
    expect(resultFootnote(view)).toContain('500');
  });

  it.each([
    {
      name: 'routed satisfaction + full-file spend',
      n_asked: 500,
      n_not_asked: 300,
      n_total: 800,
      weight_n: 800,
      weight_w: 800,
      stub_asked_w: 470,
      follow_label: 'Overall rating',
      spend_label: 'Basket size',
      expect_follow: '500',
      expect_follow_w: '470',
      expect_spend: '800',
    },
    {
      name: 'tighter routed follow-up on a larger file',
      n_asked: 220,
      n_not_asked: 680,
      n_total: 900,
      weight_n: 900,
      weight_w: 900,
      stub_asked_w: 210,
      follow_label: 'Follow-up',
      spend_label: 'Universe item',
      expect_follow: '220',
      expect_follow_w: '210',
      expect_spend: '900',
    },
    {
      name: 'raked weight still named when asked base wins',
      n_asked: 180,
      n_not_asked: 220,
      n_total: 400,
      weight_n: 400,
      weight_w: 400,
      stub_asked_w: 175,
      follow_label: 'Gate question',
      spend_label: 'Spend',
      expect_follow: '180',
      expect_follow_w: '175',
      expect_spend: '400',
    },
  ])(
    'TEN-291 C1/C4: multi-stub footer lists each question base ($name)',
    ({
      n_asked,
      n_not_asked,
      n_total,
      weight_n,
      weight_w,
      stub_asked_w,
      follow_label,
      spend_label,
      expect_follow,
      expect_follow_w,
      expect_spend,
    }) => {
      const view = resultViewFromToolResults({
        analysis_type: 'banner_table',
        base_label: 'Base: answered',
        n_asked,
        n_not_asked,
        n_total,
        respondent_n: n_total,
        weight: {
          column: 'rake_w',
          label: 'Raked weight',
          weight_aware: true,
          unweighted_n: weight_n,
          weighted_n: weight_w,
        },
        stubs: [
          {
            label: follow_label,
            column: 'follow',
            base: { unweighted_n: n_asked, weighted_n: stub_asked_w },
          },
          {
            label: spend_label,
            column: 'spend',
            base: { unweighted_n: n_total, weighted_n: weight_w },
          },
        ],
        banner_columns: [{ id: 'total', label: 'Total' }],
        cells: [
          {
            banner_id: 'total',
            bases: { column: { unweighted_n: weight_n, weighted_n: weight_w } },
          },
        ],
      });
      // Each question block — never one collapsed tightest/file base for all.
      expect(view.baseDetail).toContain(
        `${follow_label}: base = ${Number(expect_follow).toLocaleString('en-GB')} (${expect_follow_w} weighted)`
      );
      expect(view.baseDetail).toContain(
        `${spend_label}: base = ${Number(expect_spend).toLocaleString('en-GB')}`
      );
      // Unlabeled collapsed ``; base = N`` is the old wrong shape.
      expect(view.baseDetail).not.toMatch(/(?:^|; )base = /);
      expect(view.baseDetail).toContain('Weight: Raked weight');
    }
  );

  it.each([
    {
      name: 'trust value spend by age band',
      stubs: [
        { label: 'Trust score', n: 603, w: 586 },
        { label: 'Value for money', n: 800, w: 800 },
        { label: 'Monthly spend', n: 800, w: 790 },
      ],
    },
    {
      name: 'aware consider prefer',
      stubs: [
        { label: 'Aware', n: 120, w: 118 },
        { label: 'Consider', n: 95, w: 94 },
        { label: 'Prefer', n: 40, w: 39 },
      ],
    },
    {
      name: 'rating visits basket',
      stubs: [
        { label: 'Overall rating', n: 500, w: 470 },
        { label: 'Visit frequency', n: 800, w: 800 },
        { label: 'Basket size', n: 800, w: 812 },
      ],
    },
  ])('TEN-291 C4: held-out mixed stub footers keep per-question bases ($name)', ({ stubs }) => {
    const view = resultViewFromToolResults({
      analysis_type: 'banner_table',
      weight: {
        column: 'w',
        label: 'Design weight',
        weight_aware: true,
        unweighted_n: stubs[0].n,
        weighted_n: stubs[0].w,
      },
      stubs: stubs.map(s => ({
        label: s.label,
        column: s.label.toLowerCase().replace(/\s+/g, '_'),
        base: { unweighted_n: s.n, weighted_n: s.w },
      })),
      banner_columns: [{ id: 'total', label: 'Total' }],
      cells: [{ banner_id: 'total', bases: { column: { unweighted_n: 800, weighted_n: 800 } } }],
    });
    for (const s of stubs) {
      expect(view.baseDetail).toContain(
        `${s.label}: base = ${s.n.toLocaleString('en-GB')} (${s.w.toLocaleString('en-GB')} weighted)`
      );
    }
    // Unlabeled collapsed ``; base = N`` is the old wrong shape.
    expect(view.baseDetail).not.toMatch(/(?:^|; )base = /);
  });

  it('names the same weight on the chip, the base, and the footnote', () => {
    const columns = [{ name: 'design_weight', label: 'Design weight' }];
    const view = resultViewFromToolResults({
      resolved_weight: 'design_weight',
      weight: {
        column: 'design_weight',
        label: 'Design weight',
        weight_aware: true,
        unweighted_n: 500,
        weighted_n: 470,
      },
      cells: [
        {
          banner_id: 'total',
          bases: { column: { unweighted_n: 500, weighted_n: 470 } },
        },
      ],
    });
    expect(view.weight).toBe('Design weight');
    expect(weightChipName(view.weight, 'none', columns)).toBe('Design weight');
    expect(view.baseDetail).toContain('Weight: Design weight');
    expect(view.baseDetail).toContain('500');
    expect(view.baseDetail).toContain('470');
    expect(view.baseDetail).not.toContain('Weight: none');
    expect(resultFootnote(view, '', 'Crosstab', columns)).toContain('Weight: Design weight');
  });

  it('TEN-39: a stored Weight: none base note becomes Unweighted on the card', () => {
    const view = resultViewFromToolResults({
      resolved_weight: 'none',
      n_used: 3000,
      base_note: 'Weight: none; base = 3000; 95% confidence level.',
      summary: {
        base_note: 'Weight: none; base = 3000; 95% confidence level.',
        table: [
          {
            title: 'Trust in brand by Gender',
            note: 'Weight: none; base = 3000; 95% confidence level.',
            columns: ['Group', 'n', 'Median'],
            rows: [
              ['Male', '1500', '4'],
              ['Female', '1500', '2.5'],
            ],
          },
        ],
      },
    });
    expect(view.baseDetail).toContain('Weight: Unweighted');
    expect(view.baseDetail).not.toContain('Weight: none');
    expect(resultFootnote(view, '', 'Mann-Whitney')).toContain('Weight: Unweighted');
    expect(resultFootnote(view, '', 'Mann-Whitney')).not.toContain('Weight: none');
  });

  it('TEN-93: an Unweighted base note is not upgraded by a leftover ledger weight', () => {
    const view = resultViewFromToolResults({
      resolved_weight: 'none',
      weight: { column: null, weight_aware: false },
      n_used: 3000,
      base_note: 'Weight: Unweighted; base = 3000; effective base = 3000 (100%).',
      summary: {
        base_note: 'Weight: Unweighted; base = 3000; effective base = 3000 (100%).',
      },
    });
    view.weight = 'Projection weight (people)';
    expect(view.baseDetail).toContain('Weight: Unweighted');
    const foot = resultFootnote(view, '', 'Mann-Whitney', [
      { name: 'proj_w', label: 'Projection weight (people)' },
    ]);
    expect(foot).toContain('Weight: Unweighted');
    expect(foot).not.toContain('Projection weight');
  });

  it('TEN-93: Groups and Pairwise codes become stamped value labels on the card', () => {
    const view = resultViewFromToolResults({
      procedure: 'mann_whitney_u',
      group_descriptives: [
        { group: '1.0', label: 'Male', n: 10, median: 4 },
        { group: '2.0', label: 'Female', n: 10, median: 5 },
      ],
      summary: {
        table: [
          {
            title: 'Groups',
            columns: ['Group', 'n', 'Median'],
            rows: [
              ['1.0', '10', '4'],
              ['2.0', '10', '5'],
            ],
          },
          {
            title: 'Pairwise',
            columns: ['Group', 'Group', 'U', 'p', 'Adjusted p'],
            rows: [['1.0', '2.0', '12', '0.12', '0.12']],
          },
        ],
        notes: [
          'SPSS NPAR TESTS default: asymptotic Mann–Whitney with continuity correction.',
          'Effect size (negligible; r < 0.1 negligible). Cutoffs: Cohen, 1988.',
        ],
      },
    });
    const groups = view.tables.find(table => table.title === 'Groups');
    expect(groups?.rows.map(row => row[0])).toEqual(['Male', 'Female']);
    const pairs = view.tables.find(table => table.title === 'Pairwise');
    expect(pairs?.rows[0]?.slice(0, 2)).toEqual(['Male', 'Female']);
    expect(view.checks.some(note => note.includes('Effect size'))).toBe(true);
    expect(view.checks.some(note => /Mann/.test(note))).toBe(true);
  });

  it('TEN-93: nested engine book still remaps Groups codes when summary has only codes', () => {
    const view = resultViewFromToolResults([
      {
        procedure: 'mann_whitney_u',
        summary: {
          table: [
            {
              title: 'Groups',
              columns: ['Group', 'n', 'Median'],
              rows: [
                ['1.0', '10', '4'],
                ['2.0', '10', '5'],
              ],
            },
          ],
          notes: ['SPSS NPAR TESTS default: asymptotic Mann–Whitney.'],
        },
        result: {
          analysis_type: 'mann_whitney_u',
          result: {
            group_descriptives: [
              { group: '1.0', label: 'Male', n: 10, median: 4 },
              { group: '2.0', label: 'Female', n: 10, median: 5 },
            ],
          },
        },
      },
    ]);
    const groups = view.tables.find(table => table.title === 'Groups');
    expect(groups?.rows.map(row => row[0])).toEqual(['Male', 'Female']);
    expect(view.checks.some(note => /Mann/.test(note))).toBe(true);
  });

  it('falls through an empty weight object without showing a column code in the base line', () => {
    const view = resultViewFromToolResults({
      weight: { column: null, weight_aware: true, unweighted_n: 100, weighted_n: 90 },
      resolved_weight: 'design_weight',
    });
    expect(view.weight).toBe('design_weight');
    expect(view.baseDetail).toContain('Weight: Weighted');
    expect(view.baseDetail).not.toContain('design_weight');
    expect(view.baseDetail).not.toContain('Weight: none');
  });

  it('names the weight by its label on a chi-square result', () => {
    const columns = [{ name: 'design_weight', label: 'Design weight' }];
    const view = resultViewFromToolResults({
      weight: {
        column: 'design_weight',
        label: 'Design weight',
        weight_aware: true,
        unweighted_n: 500,
        weighted_n: 482,
      },
      contingency_table: {
        index: ['Yes', 'No'],
        columns: ['East', 'West'],
        data: [
          [40, 20],
          [10, 30],
        ],
      },
    });
    expect(view.weight).toBe('Design weight');
    expect(view.baseDetail).toContain('Weight: Design weight');
    expect(view.baseDetail).not.toContain('design_weight');
    expect(resultFootnote(view, '', 'Chi-square', columns)).toContain('Weight: Design weight');
    expect(resultFootnote(view, '', 'Chi-square', columns)).not.toContain('design_weight');
  });

  it('shows a duplication table and names the audience on the footnote', () => {
    const view = resultViewFromToolResults([
      {
        analysis_type: 'brand_duplication',
        result: {
          kind: 'brand_duplication',
          title: 'Duplication',
          columns: ['Item', 'Reed', 'Reach', 'Exclusive'],
          rows: [
            ['Quill', '—', '40.0%\n12.4k', '25.0%\n3.1k'],
            ['Reed', '31.0%\n3.8k', '—', '20.0%\n2.4k'],
          ],
          audience_label: 'Regular readers',
          audience_matched: true,
          audience_filter: { column: 'freq', op: '=', value: 'weekly' },
          panel: {
            labels: ['Quill', 'Reed'],
            rows: [
              {
                label: 'Quill',
                cells: [{ diagonal: true }, { percent: 31, thousands: 3.8 }],
                reach: { percent: 40, thousands: 12.4 },
                exclusive: { percent: 25, thousands: 3.1 },
              },
            ],
            subset_nets: [
              {
                indexes: [0, 1],
                labels: ['Quill', 'Reed'],
                net_percent: 55,
                net_thousands: 15.5,
                sum_reach_thousands: 19.3,
                overlap_thousands: 3.8,
              },
            ],
            default_indexes: [0, 1],
            checks: [
              { ok: true, label: 'Net reach ≤ sum of reaches' },
              { ok: true, label: 'Exclusive + duplicated = reach, every title' },
            ],
            net_percent: 55,
            net_thousands: 15.5,
            base_thousands: 28,
            unweighted_n: 80,
          },
        },
      },
    ]);
    const table = view.tables.find(item => item.title === 'Duplication');
    expect(table?.rows.some(row => row.includes('Quill'))).toBe(true);
    expect(table?.columns).toEqual(expect.arrayContaining(['Reach', 'Exclusive']));
    expect(view.duplication?.labels).toEqual(['Quill', 'Reed']);
    expect(view.duplication?.checks[0]?.ok).toBe(true);
    expect(view.audience).toBe('Regular readers');
    expect(resultFootnote(view, '', '')).toContain('Audience: Regular readers');
    const stated = resultViewFromToolResults([
      {
        result: {
          audience_label: 'Regular readers',
          audience_matched: true,
          wave_label: 'Spring',
          source_label: 'Panel',
          weight: { label: 'People weight' },
          base_label: 'Base 80',
        },
      },
    ]);
    const note = resultFootnote(stated, stated.base, '');
    expect(note).toContain('Audience: Regular readers');
    expect(note).toContain('Wave: Spring');
    expect(note).toContain('Source: Panel');
  });

  it('shows a p below .001 as < .001', () => {
    const view = resultViewFromToolResults([
      { result: { statistic: 18.2, df: 4, p_value: 9.56e-7, effect_size: 0.31 } },
    ]);
    const test = view.tables.find(table => table.title === 'Test');
    expect(test?.rows[0].join(' ')).toContain('< .001');
    expect(JSON.stringify(test)).not.toContain('9.56e');
  });

  it('drops a by-group funnel that does not match the overall funnel', () => {
    const view = resultViewFromToolResults({
      procedure: 'funnel',
      summary: {
        table: [
          {
            title: 'Funnel',
            columns: ['Stage', 'Count', '% of base', 'Conversion from previous'],
            rows: [['Heard', '8', '40.0', '40.0']],
          },
          {
            title: 'Funnel by group',
            columns: ['Stage', 'Group', 'Count', '% of base', 'Conversion from previous'],
            rows: [['Heard', 'East', '7', '74.0', '98.0']],
          },
          {
            title: 'Heard of the item',
            columns: ['Value', 'Frequency', 'Percent'],
            rows: [['Yes', '10', '40.0']],
          },
        ],
      },
    });
    expect(view.tables.map(table => table.title)).toEqual(['Funnel']);
  });

  it('rebuilds a saved funnel the same way as the live card', () => {
    const stage = {
      title: 'Funnel',
      columns: ['Stage', 'Count', '% of base', 'Conversion from previous'],
      rows: [
        ['Heard', '8', '40.0', '40.0'],
        ['Visited', '4', '20.0', '50.0'],
      ],
    };
    const stray = {
      title: 'Funnel by group',
      columns: ['Stage', 'Group', 'Count', '% of base', 'Conversion from previous'],
      rows: [['Heard', 'East', '7', '74.0', '98.0']],
    };
    const frequency = {
      title: 'Heard of the item',
      columns: ['Value', 'Frequency', 'Percent'],
      rows: [['Yes', '10', '40.0']],
    };
    const streamed = [
      {
        procedure: 'frequencies',
        run_id: 'freq-1',
        result: { run_id: 'freq-1' },
      },
      {
        procedure: 'funnel',
        run_id: 'funnel-1',
        result: { run_id: 'funnel-1' },
      },
    ];
    const runs = [
      {
        id: 'freq-1',
        dataset_id: 'file',
        op: 'frequencies',
        created_at: '',
        report: {},
        result: {
          summary: { table: [frequency] },
          weight: { column: 'design_weight' },
          r_syntax_verification: {
            kind: 'verified',
            statement: 'R syntax reproduced frequencies',
          },
        },
      },
      {
        id: 'funnel-1',
        dataset_id: 'file',
        op: 'funnel',
        created_at: '',
        report: {},
        result: {
          summary: { table: [stage, stray, frequency] },
          weight: { column: 'design_weight', label: 'Design weight' },
          r_syntax_verification: {
            kind: 'verified',
            statement: 'R syntax reproduced the funnel',
          },
        },
      },
    ] as StoredAnalysisRun[];
    const view = resultViewFromToolResults(attachStoredRuns(streamed, runs));
    expect(view.tables.map(table => table.title)).toEqual(['Funnel']);
    expect(view.rStatement).toContain('funnel');
    expect(view.rStatement.toLowerCase()).not.toContain('frequencies');
    expect(resultFootnote(view, '', 'Funnel')).not.toContain('design_weight');
    const lead = funnelHeadline(view.tables);
    expect(lead).toContain('40.0%');
    expect(lead).toContain('20.0%');
    expect(lead).toContain('from the previous stage');
  });
});

describe('counts', () => {
  it('writes a scientific count as a normal number', () => {
    expect(shownCount('2.67896e+06')).toBe('2,678,960');
    expect(shownCount('511423')).toBe('511,423');
    expect(shownCount('1,054,430')).toBe('1,054,430');
    expect(shownCount('2.67896e+06')).not.toContain('e');
    expect(formatDecimalText('2.67896e+06', 1, 'Count')).not.toContain('e');
  });

  it('keeps thousands separators on whole counts after rounding decimals', () => {
    expect(formatDecimalText('1221043.0', 1, 'Count')).toBe('1,221,043');
    expect(formatDecimalText('183028.4', 1, 'Count')).toBe('183,028');
    expect(formatDecimalText('1,221,043.0', 1, 'Frequency')).toBe('1,221,043');
  });
});

describe('funnelHeadline', () => {
  it('quotes stage-to-stage conversion and high/low group shares', () => {
    const lead = funnelHeadline([
      {
        title: 'Funnel',
        columns: ['Stage', 'Count', '% of base', 'Conversion from previous'],
        rows: [
          ['Aware', '1,000', '100.0', ''],
          ['Tried', '400', '40.0', '40.0'],
          ['Bought', '200', '20.0', '50.0'],
        ],
      },
      {
        title: 'Funnel by group',
        columns: ['Stage', 'Group', 'Count', '% of base', 'Conversion from previous'],
        rows: [
          ['Bought', 'United Kingdom', '120', '31.3', '40.0'],
          ['Bought', 'Germany', '40', '13.8', '35.0'],
        ],
      },
    ]);
    expect(lead).toContain('40.0% from the previous stage');
    expect(lead).toContain('50.0% from the previous stage');
    expect(lead).toContain('United Kingdom is highest at 31.3%');
    expect(lead).toContain('Germany is lowest at 13.8%');
  });

  it('TEN-253: multi-select Valid % becomes % of respondents', () => {
    const view = resultViewFromToolResults({
      procedure: 'frequencies',
      frequency_tables: [
        {
          title: 'Frequency Table: Read or visited in the last 30 days',
          columns: ['Label', 'Count', 'Valid %'],
          notes: [
            'Percent of respondents who selected each option. People may select more than one, so percents need not sum to 100.',
          ],
          rows: [
            ['Global Ledger', '1221', '31.3'],
            ['Base', '3000', '100'],
          ],
        },
      ],
      bases: [{ column: 'Read titles', unweighted: 3000, weighted: 3900000 }],
      weight: { column: 'proj_weight', label: 'Projection weight (people)', unweighted_n: 3000 },
    });
    expect(view.tables[0].columns).toEqual(['Label', 'Count', '% of respondents']);
    expect(view.tables[0].columns).not.toContain('Valid %');
    // People-scale projection bases round to thousands (TEN-40 / TEN-242).
    expect(view.baseDetail || '').toMatch(/base = 3,000 \(3,900 thousand weighted\)/);
    expect(view.baseDetail || '').not.toContain('3,900,000');
  });

  it('TEN-253: summary-locked multi-select cards keep % of respondents', () => {
    // The summary grid locks the card; it must not fall back to Valid %.
    const samples = [
      {
        title: 'Brand awareness',
        rows: [
          { value: 'North Bank', frequency: '320', percent: '40.0' },
          { value: 'River House', frequency: '240', percent: '30.0' },
        ],
        unweighted: 800,
        weighted: 800,
        weightLabel: 'Design weight',
      },
      {
        title: 'Devices used yesterday',
        rows: [
          { value: 'Phone', frequency: '500', percent: '62.5' },
          { value: 'Tablet', frequency: '200', percent: '25.0' },
          { value: 'Laptop', frequency: '350', percent: '43.8' },
        ],
        unweighted: 800,
        weighted: 960,
        weightLabel: 'Raked weight',
      },
      {
        title: 'Topics kept informed about',
        rows: [
          { value: 'Health', frequency: '40', percent: '50.0' },
          { value: 'Sport', frequency: '24', percent: '30.0' },
        ],
        unweighted: 80,
        weighted: 80,
        weightLabel: 'Sample weight',
      },
    ];
    for (const sample of samples) {
      const view = resultViewFromToolResults({
        procedure: 'frequencies',
        summary: {
          table: [
            {
              title: sample.title,
              multiple_response: true,
              mr_base: 'percent_of_respondents',
              rows: sample.rows,
            },
          ],
          line: 'Frequency table.',
        },
        bases: [{ column: sample.title, unweighted: sample.unweighted, weighted: sample.weighted }],
        weight: {
          column: 'w',
          label: sample.weightLabel,
          unweighted_n: sample.unweighted,
          weighted_n: sample.weighted,
        },
      });
      expect(view.tables[0].columns).toEqual(['Answer', 'Frequency', '% of respondents']);
      expect(view.tables[0].columns).not.toContain('Valid %');
      expect(view.baseDetail || '').toContain(
        `base = ${sample.unweighted.toLocaleString('en-GB')} (${sample.weighted.toLocaleString('en-GB')} weighted)`
      );
      expect(view.baseDetail || '').toContain(`Weight: ${sample.weightLabel}`);
    }
  });

  it('TEN-253: drops quality-scan Changes beside a primary analysis', () => {
    // A scan Changes table is sidecar tooling — not part of the analysis card.
    const cases = [
      {
        primary: 'frequencies',
        primaryTable: {
          title: 'Reasons mentioned',
          columns: ['Label', 'Count', '% of respondents'],
          rows: [
            ['Price', '40', '40'],
            ['Base', '100', '100'],
          ],
          multiple_response: true,
        },
      },
      {
        primary: 'banner_table',
        primaryTable: {
          title: 'Trust by market',
          columns: ['', 'US', 'UK'],
          rows: [['Mean', '4.1', '3.8']],
        },
      },
      {
        primary: 'descriptives',
        primaryTable: {
          title: 'Means',
          columns: ['Stat', 'Value'],
          rows: [['Mean', '4.2']],
        },
      },
    ];
    const changes = {
      title: 'Changes',
      columns: ['Item', 'Before', 'After'],
      rows: [
        ['Likely bot or copy-pasted answers', '20', '—'],
        ['Small theme answers', '23', '—'],
      ],
    };
    for (const sample of cases) {
      const view = resultViewFromToolResults([
        {
          procedure: 'data_quality_scan',
          summary: { line: 'Score 82.', table: [changes] },
        },
        {
          procedure: sample.primary,
          summary: { line: `${sample.primary}.`, table: [sample.primaryTable] },
        },
      ]);
      const titles = view.tables.map(table => table.title);
      expect(titles).not.toContain('Changes');
      expect(titles.some(title => title === sample.primaryTable.title)).toBe(true);
      expect(
        view.tables.some(table =>
          table.rows.some(row => row.includes('Likely bot or copy-pasted answers'))
        )
      ).toBe(false);
    }
    // A lone quality scan still shows its Changes table.
    const scanOnly = resultViewFromToolResults([
      {
        procedure: 'data_quality_scan',
        summary: { line: 'Score 82.', table: [changes] },
      },
    ]);
    expect(scanOnly.tables.map(table => table.title)).toContain('Changes');
  });

  it('TEN-192: prefers the audience column base over the full-file weight block', () => {
    const cases = [
      {
        audience_label: 'High-asset travellers',
        audience_n: 223,
        audience_w: 47000,
        file_n: 25000,
        file_w: 47_000_000,
      },
      {
        audience_label: 'Senior buyers',
        audience_n: 180,
        audience_w: 12000,
        file_n: 8000,
        file_w: 2_000_000,
      },
      {
        audience_label: 'North region',
        audience_n: 412,
        audience_w: 88000,
        file_n: 5000,
        file_w: 1_500_000,
      },
    ];
    for (const sample of cases) {
      const view = resultViewFromToolResults({
        audience_label: sample.audience_label,
        audience_filter: { column: 'aud', op: '=', value: '1' },
        answered_n: sample.file_n,
        weight: {
          column: 'proj_weight',
          label: 'Projection weight (people)',
          unweighted_n: sample.file_n,
          weighted_n: sample.file_w,
          universe_thousands: sample.file_w / 1000,
        },
        banner_columns: [
          {
            id: 'total',
            label: 'Total',
            bases: { column: { unweighted_n: sample.file_n, weighted_n: sample.file_w } },
          },
          {
            id: 'audience',
            label: sample.audience_label,
            bases: { column: { unweighted_n: sample.audience_n, weighted_n: sample.audience_w } },
          },
        ],
        rows: [
          {
            id: 'r1',
            label: 'Alpha Daily ~ Past 30 days reach',
            kind: 'value',
            cells: [
              { banner_id: 'total', percent: 13.4, projected_thousands: 100, index: 100 },
              {
                banner_id: 'audience',
                percent: 68.2,
                projected_thousands: 32,
                index: 509,
              },
            ],
          },
        ],
      });
      expect(view.baseDetail || '').toContain(
        `base = ${sample.audience_n.toLocaleString('en-GB')}`
      );
      expect(view.baseDetail || '').not.toContain(
        `base = ${sample.file_n.toLocaleString('en-GB')} (${sample.file_w.toLocaleString('en-GB')} weighted)`
      );
      expect(view.tables[0]?.rows[0]?.[0]).toBe('Alpha Daily');
      expect(view.tables[0]?.columns.some(column => /index/i.test(column))).toBe(true);
    }
  });

  it('TEN-190: paired audience footer recovers leaf base from cells when column.bases is missing', () => {
    const cases = [
      {
        audience_label: 'Sector buyers',
        audience_n: 218,
        audience_w: 4100,
        file_n: 10100,
        file_w: 105_700_000,
        bannerId: 'logic:Sector buyers',
      },
      {
        audience_label: 'Institutional investors',
        audience_n: 160,
        audience_w: 2800,
        file_n: 8000,
        file_w: 12_000_000,
        bannerId: 'audience',
      },
      {
        audience_label: 'Weekend travellers',
        audience_n: 305,
        audience_w: 9200,
        file_n: 15000,
        file_w: 40_000_000,
        bannerId: 'logic:Weekend travellers',
      },
    ];
    for (const sample of cases) {
      const view = resultViewFromToolResults({
        paired_within_items: true,
        letter_test: 'Paired McNemar test at 95%.',
        audience_label: sample.audience_label,
        audience_filter: { column: 'aud', op: '=', value: '1' },
        answered_n: sample.file_n,
        weight: {
          column: 'proj_weight',
          label: 'Projection weight (people)',
          weight_aware: true,
          unweighted_n: sample.file_n,
          weighted_n: sample.file_w,
        },
        banner_columns: [
          { id: 'total', label: 'Total' },
          {
            id: sample.bannerId,
            label: sample.audience_label,
            filter: { column: 'aud', op: '=', value: '1' },
          },
        ],
        cells: [
          {
            stub_row_id: 'a',
            banner_id: 'total',
            bases: { column: { unweighted_n: sample.file_n, weighted_n: sample.file_w } },
          },
          {
            stub_row_id: 'a',
            banner_id: sample.bannerId,
            bases: {
              column: { unweighted_n: sample.audience_n, weighted_n: sample.audience_w },
            },
          },
        ],
      });
      expect(view.baseDetail || '').toContain(
        `base = ${sample.audience_n.toLocaleString('en-GB')}`
      );
      expect(view.baseDetail || '').not.toMatch(
        new RegExp(`base = ${sample.file_n.toLocaleString('en-GB')}\\b`)
      );
    }
  });

  it('TEN-242: audience footnote does not restate its own filter', () => {
    const cases = [
      {
        audience_label: 'UK high earners',
        audience_description: 'Country of residence = United Kingdom and income band high',
        filter_text: 'Country of residence = United Kingdom',
      },
      {
        audience_label: 'City readers',
        audience_description: 'Region is Metro',
        filter_text: 'Region = Metro',
      },
      {
        audience_label: 'Weekend travellers',
        audience_description: 'Travelled abroad in the last 12 months',
        filter_text: 'Travelled abroad in the last 12 months = Yes',
      },
    ];
    for (const sample of cases) {
      const view = resultViewFromToolResults({
        audience_label: sample.audience_label,
        audience_description: sample.audience_description,
        audience_columns: ['segment'],
        audience_filter: { column: 'segment', op: '=', value: '1' },
        filter_text: sample.filter_text,
        row_filters: [{ column: 'segment', op: '=', value: '1' }],
      });
      const foot = resultFootnote(view, '', 'Crosstab');
      expect(foot).toContain(`Audience: ${sample.audience_label}`);
      expect(foot).toContain(sample.audience_description);
      expect(foot).not.toContain('Filter:');
    }
  });

  it('TEN-276: the Filter line keeps every condition the audience name does not carry', () => {
    const cases = [
      {
        audience_label: 'Northland, US$3m+ savings, US$100k+ trips budget',
        filter_text: 'Market = Northland, Savings = US$3m+, Trips budget = US$100k+',
        expect: 'Filter: Market = Northland, Savings = US$3m+, Trips budget = US$100k+',
      },
      {
        audience_label: 'Senior leader',
        filter_text: 'Market = Eastland, Senior leader',
        expect: 'Filter: Market = Eastland, Senior leader',
      },
      {
        audience_label: 'Buyer or Owner',
        filter_text: 'Region = Metro, Wave = 2024, (Buyer or Owner)',
        expect: 'Filter: Region = Metro, Wave = 2024, (Buyer or Owner)',
      },
    ];
    for (const sample of cases) {
      const view = resultViewFromToolResults({
        audience_label: sample.audience_label,
        audience_columns: ['segment'],
        audience_filter: { column: 'segment', op: '=', value: '1' },
        filter_text: sample.filter_text,
        row_filters: [{ column: 'segment', op: '=', value: '1' }],
      });
      const foot = resultFootnote(view, '', 'Crosstab');
      expect(foot).toContain(sample.expect);
    }
  });

  it('TEN-276: a single clause is hidden only when it is the audience name itself', () => {
    const cases = [
      { audience_label: 'Senior leader', filter_text: 'Senior leader' },
      { audience_label: 'Northland', filter_text: 'northland' },
      { audience_label: 'Buyer  or Owner', filter_text: 'Buyer or Owner' },
    ];
    for (const sample of cases) {
      const view = resultViewFromToolResults({
        audience_label: sample.audience_label,
        audience_columns: ['segment'],
        audience_filter: { column: 'segment', op: '=', value: '1' },
        filter_text: sample.filter_text,
        row_filters: [{ column: 'segment', op: '=', value: '1' }],
      });
      expect(resultFootnote(view, '', 'Crosstab')).not.toContain('Filter:');
    }
  });

  it('TEN-276 C4: a superseded incomplete-audience retry does not land beside the final table', () => {
    const banner = (audience: string, share: number, superseded = false) => ({
      procedure: 'banner_table',
      superseded: superseded || undefined,
      result: {
        superseded: superseded || undefined,
        title: `Reach · ${audience}`,
        audience_label: audience,
        audience_filter: { column: 'segment', op: '=', value: '1' },
        audience_columns: ['segment'],
        banner_columns: [
          { id: 'total', label: 'Total' },
          { id: 'aud', label: audience },
        ],
        rows: [
          {
            id: 'row-0',
            label: 'Gazette',
            kind: 'value',
            cells: [
              { banner_id: 'total', percent: share * 0.8 },
              { banner_id: 'aud', percent: share },
            ],
          },
        ],
      },
    });
    const shapes = [
      {
        earlier: 'Business decision maker',
        later: 'Business decision maker or C-suite',
        shares: [13.9, 14.0],
      },
      {
        earlier: 'Northland',
        later: 'Northland senior managers',
        shares: [22.0, 31.5],
      },
      {
        earlier: 'Owners',
        later: 'Owners or partners',
        shares: [40.0, 41.2],
      },
    ];
    for (const sample of shapes) {
      const view = resultViewFromToolResults([
        banner(sample.earlier, sample.shares[0], true),
        banner(sample.later, sample.shares[1], false),
      ]);
      expect(view.tables).toHaveLength(1);
      const headers = view.tables[0].columns.join(' | ');
      expect(headers).toContain(`${sample.later} %`);
      expect(headers.split(' | ').some(column => column === `${sample.earlier} %`)).toBe(false);
      expect(view.audience).toBe(sample.later);
    }
  });

  it('TEN-276 C4: an unlettered %/000s/index grid does not sit beside the lettered+bases copy', () => {
    const shapes = [
      { audience: 'Northland buyers', share: 37.0, letter: 'A' },
      { audience: 'Southland owners', share: 22.5, letter: 'B' },
      { audience: 'Eastland partners', share: 41.0, letter: 'C' },
    ];
    for (const sample of shapes) {
      const view = resultViewFromToolResults([
        {
          procedure: 'banner_table',
          summary: {
            screen: {
              title: `Reach · ${sample.audience}`,
              columns: [
                'Item',
                'all adults %',
                `${sample.audience} %`,
                `${sample.audience} (000s)`,
                `${sample.audience} index`,
              ],
              rows: [['Gazette', '11.3%', `${sample.share.toFixed(1)}%`, '12', '185']],
            },
          },
        },
        {
          procedure: 'banner_table',
          summary: {
            screen: {
              title: `Reach · ${sample.audience}`,
              columns: ['Item', 'all adults', sample.audience],
              rows: [
                ['Gazette', '11.3%', `${sample.share.toFixed(1)}% ${sample.letter}`],
                ['Base', '6,081', '1,197'],
              ],
            },
          },
        },
      ]);
      expect(view.tables).toHaveLength(1);
      const blob = [...view.tables[0].columns, ...view.tables[0].rows.flat()].join(' ');
      expect(blob).toContain(sample.letter);
      expect(blob.toLowerCase()).toMatch(/base/);
    }
  });

  it('TEN-276 C4: equal-richness same-audience screens collapse to one table', () => {
    const shapes = [
      { audience: 'Harbour City buyers', share: 14.0 },
      { audience: 'Northland owners', share: 22.5 },
      { audience: 'Southland partners', share: 31.0 },
    ];
    for (const sample of shapes) {
      const view = resultViewFromToolResults([
        {
          procedure: 'banner_table',
          summary: {
            screen: {
              title: `Reach · ${sample.audience}`,
              columns: [
                'Item',
                'all adults %',
                `${sample.audience} %`,
                `${sample.audience} (000s)`,
                `${sample.audience} index`,
              ],
              rows: [
                ['Gazette', '12.6%', `${sample.share.toFixed(1)}%`, '65', '111'],
                ['Base', '1,241', '728', '—', '—'],
              ],
            },
          },
        },
        {
          procedure: 'banner_table',
          summary: {
            screen: {
              title: `Reach · ${sample.audience}`,
              columns: [
                'Item',
                'all adults %',
                `${sample.audience} %`,
                `${sample.audience} (000s)`,
                `${sample.audience} index`,
              ],
              rows: [
                ['Gazette', '12.6%', `${sample.share.toFixed(1)}%`, '65', '111'],
                ['Base', '1,241', '728', '—', '—'],
              ],
            },
          },
        },
      ]);
      expect(view.tables).toHaveLength(1);
    }
  });

  it('TEN-276 C4: a stored banner book shows letters on shares and a Base row', () => {
    const view = resultViewFromToolResults({
      procedure: 'banner_table',
      result: {
        title: 'Reach · Northland buyers',
        audience_label: 'Northland buyers',
        banner_columns: [
          { id: 'total', label: 'all Northland adults' },
          { id: 'aud', label: 'Northland buyers' },
        ],
        rows: [
          {
            kind: 'value',
            label: 'Gazette',
            cells: [
              { banner_id: 'total', percent: 11.3, projected_thousands: 40, index: 100 },
              {
                banner_id: 'aud',
                percent: 37.0,
                projected_thousands: 12,
                index: 185,
                letters: 'A',
              },
            ],
          },
          {
            kind: 'base',
            label: 'Base',
            cells: [
              { banner_id: 'total', unweighted_n: 80 },
              { banner_id: 'aud', unweighted_n: 20 },
            ],
          },
        ],
      },
    });
    expect(view.tables).toHaveLength(1);
    const blob = [...view.tables[0].columns, ...view.tables[0].rows.flat()].join(' ');
    expect(blob).toContain('A');
    expect(blob).toMatch(/Base/);
  });

  it('TEN-276 C2: Audience and Filter footers rewrite raw grid stems and keep every OR side', () => {
    const shapes = [
      {
        audience_label: 'Business decision maker ~ Any business purchase decision (B2)',
        filter_text:
          'Market = Northland, (C-suite executives or Business decision maker ~ Any business purchase decision (B2))',
        expectAudience: 'Business decision maker (any business purchase decision)',
        expectFilterParts: ['Market = Northland', 'C-suite executives', 'Business decision maker'],
        forbidden: [' ~ ', '(B2)'],
      },
      {
        audience_label:
          'Owns the business ~ Company ownership (O1) or Buyer ~ Any purchase decision (B2)',
        filter_text:
          'Market = Southland, (Owns the business ~ Company ownership (O1) or Buyer ~ Any purchase decision (B2))',
        expectAudience: 'Owns the business (company ownership) or Buyer (any purchase decision)',
        expectFilterParts: ['Market = Southland', 'Owns the business', 'Buyer'],
        forbidden: [' ~ ', '(O1)', '(B2)'],
      },
      {
        audience_label: 'C-suite executives (S4) or Owns the business ~ Company ownership (O1)',
        filter_text: 'C-suite executives (S4) or Owns the business ~ Company ownership (O1)',
        expectAudience: 'C-suite executives or Owns the business (company ownership)',
        expectFilterParts: [],
        forbidden: [' ~ ', '(S4)', '(O1)'],
      },
    ];
    for (const sample of shapes) {
      const view = resultViewFromToolResults({
        audience_label: sample.audience_label,
        audience_columns: ['segment'],
        audience_filter: { column: 'segment', op: '=', value: '1' },
        filter_text: sample.filter_text,
        row_filters: [{ column: 'segment', op: '=', value: '1' }],
      });
      const foot = resultFootnote(view, '', 'Crosstab');
      expect(foot).toContain(`Audience: ${sample.expectAudience}`);
      for (const part of sample.expectFilterParts) {
        expect(foot).toContain(part);
      }
      for (const bad of sample.forbidden) {
        expect(foot).not.toContain(bad);
      }
    }
  });

  it('TEN-276: a name that shares a word with its definition still shows the definition', () => {
    const cases = [
      {
        audience_label: 'UK senior managers and owners',
        filter_text: 'Job level = Senior manager or Owner/partner',
      },
      { audience_label: 'Northland readers', filter_text: 'Market = Northland' },
      { audience_label: 'Wealthy buyers', filter_text: 'Savings = US$3m+' },
      { audience_label: 'Weekly readers', filter_text: 'Readership = Weekly' },
    ];
    for (const sample of cases) {
      const view = resultViewFromToolResults({
        audience_label: sample.audience_label,
        audience_columns: ['segment'],
        audience_filter: { column: 'segment', op: '=', value: '1' },
        filter_text: sample.filter_text,
        row_filters: [{ column: 'segment', op: '=', value: '1' }],
      });
      expect(resultFootnote(view, '', 'Crosstab')).toContain(`Filter: ${sample.filter_text}`);
    }
  });

  it('TEN-242: effective base is a whole count', () => {
    const cases = [
      { ess: 15272.7, n: 16800, expect: '15,273' },
      { ess: 88.4, n: 100, expect: '88' },
      { ess: 1.8, n: 2, expect: '2' },
    ];
    for (const sample of cases) {
      const view = resultViewFromToolResults({
        weight: {
          column: 'w',
          label: 'Sample weight',
          unweighted_n: sample.n,
          weighted_n: sample.n,
          kish_ess: sample.ess,
        },
        answered_n: sample.n,
        respondent_n: sample.n,
      });
      expect(view.baseDetail || '').toContain(`effective base = ${sample.expect}`);
      expect(view.baseDetail || '').not.toMatch(/effective base = \d[\d,]*\.\d/);
    }
  });

  it('TEN-242: Kish ESS / Effective base metrics are whole counts', () => {
    const cases = [
      { label: 'Kish ESS', value: '751.058', expect: '751' },
      { label: 'Effective base', value: '204.2', expect: '204' },
      { label: 'Kish ESS', value: '15272.7', expect: '15,273' },
    ];
    for (const sample of cases) {
      expect(shownMetric(sample.label, sample.value)).toBe(sample.expect);
      expect(shownMetric(sample.label, sample.value)).not.toContain('.');
    }
  });

  it('TEN-242: projection weighted base in the sample line uses thousands', () => {
    const cases = [
      {
        weighted: 40_700_001,
        unweighted: 10100,
        universe: 40700,
        expect: '40,700 thousand',
        forbid: '40,700,001',
      },
      {
        weighted: 6_299_999,
        unweighted: 218,
        universe: 6300,
        expect: '6,300 thousand',
        forbid: '6,299,999',
      },
      {
        weighted: 210,
        unweighted: 200,
        universe: undefined,
        expect: '210',
        forbid: 'thousand',
      },
      // TEN-40: people-scale without universe meta still rounds to thousands.
      {
        weighted: 38_743_622,
        unweighted: 9800,
        universe: undefined,
        expect: '38,744 thousand',
        forbid: '38,743,622',
      },
    ];
    for (const sample of cases) {
      const view = resultViewFromToolResults({
        weight: {
          column: 'pop_w',
          label: 'Population weight',
          unweighted_n: sample.unweighted,
          weighted_n: sample.weighted,
          ...(sample.universe != null ? { universe_thousands: sample.universe } : {}),
        },
        banner_columns: [
          {
            id: 'total',
            label: 'Total',
            bases: {
              column: {
                unweighted_n: sample.unweighted,
                weighted_n: sample.weighted,
              },
            },
          },
        ],
        cells: [
          {
            banner_id: 'total',
            percent: 41.2,
            ...(sample.universe != null ? { projected_thousands: sample.weighted / 1000 } : {}),
            bases: {
              column: {
                unweighted_n: sample.unweighted,
                weighted_n: sample.weighted,
              },
            },
          },
        ],
      });
      expect(view.baseDetail || '').toContain(sample.expect);
      expect(view.baseDetail || '').not.toContain(sample.forbid);
    }
  });
});

describe('the run figures behind a written result (TEN-251)', () => {
  const run = (report: Record<string, unknown>, extra: Record<string, unknown> = {}) => [
    {
      procedure: 'chi_square',
      result: {
        analysis_type: 'chi_square',
        summary: { columns: ['Group', 'n'], rows: [['North', '12']] },
        ...extra,
      },
      report,
    },
  ];

  it.each([
    [
      [
        { label: 'χ²', value: '9.1' },
        { label: 'df', value: '2' },
        { label: 'p-value', value: '0.011' },
      ],
    ],
    [
      [
        { label: 't statistic', value: '2.31' },
        { label: 'df', value: '98' },
        { label: 'p-value', value: '0.023' },
      ],
    ],
    [
      [
        { label: 'F', value: '4.2' },
        { label: 'ndf', value: '3' },
        { label: 'p-value', value: '0.001' },
      ],
    ],
  ])('keeps the metrics a result carries', metrics => {
    const view = resultViewFromToolResults(run({ metrics }));
    expect(view.metrics).toEqual(metrics);
  });

  it.each([
    ['one-way ANOVA', 'F', [2, 97], 0.005],
    ['Welch t test', 't', [41.2], 0.04],
    ['chi-square test of independence', 'χ²', [6], 0.3],
  ])('keeps the write-up figures of a %s', (test, symbol, df, p) => {
    const view = resultViewFromToolResults([
      {
        procedure: 'anova_oneway',
        report: {
          metrics: [{ label: 'p-value', value: String(p) }],
          write_up: {
            kind: 'comparison',
            test,
            outcome: 'Score',
            grouping: 'Arm',
            statistic: { symbol, value: 4, df, p, effects: [], n: null },
            groups: [{ label: 'A', n: 10, mean: 2, sd: 1 }],
          },
        },
      },
    ]);
    expect(view.writeUp?.test).toBe(test);
    expect(view.writeUp?.statistic.df).toEqual(df);
  });

  it('prefers the list that holds a test statistic over an earlier descriptive list', () => {
    const results = [
      { procedure: 'frequencies', report: { metrics: [{ label: 'Respondents', value: '300' }] } },
      {
        procedure: 'chi_square',
        report: {
          metrics: [
            { label: 'χ²', value: '9.1' },
            { label: 'p-value', value: '0.011' },
          ],
        },
      },
    ];
    const view = resultViewFromToolResults(results);
    expect(view.metrics?.map(item => item.label)).toEqual(['χ²', 'p-value']);
  });

  it('has no metrics when the run reports none', () => {
    expect(resultViewFromToolResults(run({})).metrics).toBeUndefined();
  });
});

describe('a weight shows what changed', () => {
  const targets = (rows: string[][]) => [
    {
      title: 'Targets',
      columns: ['Variable', 'Category', 'Before %', 'Target %', 'Achieved %'],
      rows,
    },
  ];
  const bars = (categories: string[], values: number[]) =>
    ({
      kind: 'bar_grouped',
      title: 'Count by x',
      x_label: 'x',
      y_label: 'Percent',
      categories,
      series: [{ name: 'Percent', values }],
    }) as never;

  it.each([
    [
      ['North', 'South'],
      [30, 70],
      [
        ['Region', 'North', '30.0%', '50.0%', '50.0%'],
        ['Region', 'South', '70.0%', '50.0%', '50.0%'],
      ],
    ],
    [
      ['a', 'b', 'c'],
      [20, 30, 50],
      [
        ['Q', 'a', '25.0%', '20.0%', '20.0%'],
        ['Q', 'b', '25.0%', '30.0%', '30.0%'],
        ['Q', 'c', '50.0%', '50.0%', '50.0%'],
      ],
    ],
  ])('drops a chart that only repeats a Targets column (%#)', (categories, values, rows) => {
    const kept = withoutRestatedWeightTargets(
      [bars(categories as string[], values as number[])],
      targets(rows as string[][])
    );
    expect(kept).toEqual([]);
  });

  it('keeps a chart whose figures are not in the Targets table, and any chart without one', () => {
    const rows = [['Region', 'North', '30.0%', '50.0%', '50.0%']];
    const other = bars(['North'], [412]);
    expect(withoutRestatedWeightTargets([other], targets(rows))).toEqual([other]);
    expect(withoutRestatedWeightTargets([other], [])).toEqual([other]);
    const same = bars(['North'], [50]);
    expect(
      withoutRestatedWeightTargets(
        [same],
        [{ title: 'Changes', columns: ['Item', 'Before', 'After'], rows: [['North', '50', '50']] }]
      )
    ).toEqual([same]);
  });

  it('shows Before % and the variable label on the margin table', () => {
    const view = resultViewFromToolResults([
      {
        diagnostics: {
          margins: [
            {
              column: 'region',
              column_label: 'Region',
              label: 'North',
              before_percent: 31,
              target_percent: 25,
              achieved_percent: 25,
            },
            {
              column: 'region',
              column_label: 'Region',
              label: 'South',
              before_percent: 69,
              target_percent: 75,
              achieved_percent: 75,
            },
          ],
        },
      },
    ]);
    const weighting = view.tables.find(table => table.title === 'Weighting');
    expect(weighting?.columns).toEqual([
      'Variable',
      'Category',
      'Before %',
      'Target %',
      'Achieved %',
    ]);
    expect(weighting?.rows[0]).toEqual(['Region', 'North', '31', '25', '25']);
  });

  it('TEN-161: a missing-by-question summary keeps not asked, skipped, and % skipped', () => {
    const view = resultViewFromToolResults({
      summary: {
        table: [
          {
            title: 'Missing by question',
            rows: [
              {
                label: 'How satisfied are you with Brew & Co overall?',
                n: 500,
                Question: 'How satisfied are you with Brew & Co overall?',
                Answered: 500,
                'Blank: not asked (routing)': 300,
                'Blank: skipped': '—',
                '% skipped': '—',
              },
            ],
          },
        ],
      },
    });
    expect(view.tables[0].columns).toEqual([
      'Question',
      'Answered',
      'Blank: not asked (routing)',
      'Blank: skipped',
      '% skipped',
    ]);
    expect(view.tables[0].rows[0]).toEqual([
      'How satisfied are you with Brew & Co overall?',
      '500',
      '300',
      '—',
      '—',
    ]);
    expect(view.tables[0].columns).not.toContain('Valid %');
  });
});
