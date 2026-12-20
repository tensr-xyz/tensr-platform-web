import {
  answerWithoutBase,
  keepLineBreaks,
  withoutResultTokens,
  withoutStrayEnding,
  outputChecks,
  isInvalidContractLead,
  isDeferredResultProse,
  isToolsRanDenial,
  isProcedurePlaceholder,
  hasSummaryTable,
  analysisFailureMessage,
  isAnalysisPending,
  pendingAnalysisKind,
  outputCardReady,
  outputKind,
  restoreListBreaks,
  outputBaseNote,
  keptModelAnswer,
  EMPTY_TURN_ANSWER,
  CONTINUING_TURN_ANSWER,
  UNFINISHED_TURN_ANSWER,
  readableTurnAnswer,
  visibleTurnAnswer,
  outputTakeaway,
  outputTitle,
  outputTableTabLabel,
  titledWithQuestion,
  guardUserText,
  resultLead,
  outputStat,
  outputOpenHref,
  outputRunIds,
  isClientDeckResult,
  clientDeckReportHref,
  analysisSlideHref,
} from './chat-output';

const answer = [
  'The weighted base for this table is 312.8 (unweighted 318). No group differs significantly from the one before it; Top 2 is cars_EN 51%, cars_DE 47%, cars_FR 51%.',
  '',
  'base 312.8 weighted (unweighted 318)',
  '',
  '| Stub | Total | cars_EN (A) | cars_DE (B) | cars_FR (C) |',
  '| --- | --- | --- | --- | --- |',
  '| Top 2 | 50.0% | 51.0% | 47.0% | 51.0% |',
  '',
  'Minimum base 30. No column is under that base. No column is under that base..',
  '',
  'Excel workbook: banner.xlsx',
  'SPSS syntax: tracker.sps',
].join('\n');

describe('chat output panel', () => {
  it('labels an unsaved agent table without a T number, and keeps a saved one', () => {
    expect(outputTableTabLabel('Region by gender')).toBe('Region by gender');
    expect(outputTableTabLabel('Region by gender', 0)).toBe('Region by gender');
    expect(outputTableTabLabel('Region by gender', null)).toBe('Region by gender');
    expect(outputTableTabLabel('Region by gender', 3)).toBe('T3 Region by gender');
    expect(outputTableTabLabel('  ')).toBe('Table');
  });

  it('titles the panel from the table result, not the base sentence', () => {
    const results = [
      {
        name: 'run_analysis',
        analysis_type: 'banner_table',
        summary: { title: 'How much do you like brand A × source file' },
      },
    ];
    expect(outputTitle(results, answer)).toBe('How much do you like brand A × source file');
    expect(outputKind(results)).toBe('Crosstab');
    const longCross =
      'What food and nutrition topics do you keep informed about? × Please select the region you live in.';
    expect(
      outputTitle(
        [
          {
            procedure: 'banner_table',
            analysis_type: 'banner_table',
            summary: { title: longCross },
          },
        ],
        UNFINISHED_TURN_ANSWER
      )
    ).toMatch(/^What food and nutrition topics do you keep informed about\? × Please select/);
    expect(
      outputTitle(
        [
          {
            procedure: 'banner_table',
            analysis_type: 'banner_table',
            summary: { title: longCross },
          },
        ],
        UNFINISHED_TURN_ANSWER
      )
    ).not.toBe('Crosstab');
    expect(
      resultLead(UNFINISHED_TURN_ANSWER, [
        {
          procedure: 'banner_table',
          summary: { line: 'General health leads at 69.7% overall.' },
        },
      ])
    ).toContain('69.7');
    expect(resultLead(UNFINISHED_TURN_ANSWER, [])).toBe('');
    expect(
      outputTitle(
        [
          {
            procedure: 'anova_oneway',
            request_body: { value_column: 'likes_A', group_column: 'region' },
          },
        ],
        answer
      )
    ).toBe('likes_A by region');
    expect(
      outputTitle(
        [
          {
            procedure: 'anova_oneway',
            request_body: { value_column: 'likes_A', group_column: 'region' },
          },
        ],
        answer,
        [
          { name: 'likes_A', label: 'How much do you like brand A?' },
          { name: 'region', label: 'Region' },
        ]
      )
    ).toBe('How much do you like brand A? by Region');
    expect(
      outputTitle(
        [
          {
            procedure: 'anova_oneway',
            request_body: { value_column: 'likes_C', group_column: 'age' },
            result: {
              report: {
                answer_from_result: true,
                answer:
                  'How much do you like brand C? by Age band: F(2, 277) = 0.615, p = 0.541, consistent with chance.',
              },
            },
          },
        ],
        answer
      )
    ).toBe('How much do you like brand C? by Age band');
  });

  it('badges a rake card Weighting and titles it from the summary', () => {
    const results = [
      {
        procedure: 'rake',
        analysis_type: 'rake',
        summary: {
          title: 'Raked to region and gender',
          line: 'Efficiency 87.6%. Effective base 700.5. Weight range 0.52 to 1.71. All targets met.',
          table: [
            {
              title: 'Targets',
              columns: ['Variable', 'Category', 'Target %', 'Achieved %'],
              rows: [['region', 'North', '25%', '25.0%']],
            },
          ],
        },
        result: {
          weighting_efficiency: 0.876,
          diagnostics: { margins: [{ label: 'North', target_percent: 25, achieved_percent: 25 }] },
        },
      },
    ];
    expect(outputKind(results)).toBe('Weighting');
    expect(outputTitle(results, results[0].summary.line)).toBe('Raked to region and gender');
  });

  it('titles a descriptives card Descriptives even when share tables name Region', () => {
    const results = [
      {
        procedure: 'descriptives',
        analysis_type: 'descriptives',
        request_body: { columns: ['region', 'sat'] },
        summary: {
          line: 'Satisfaction averages 3.4 (SD 1.1, median 3, n = 800). Region is categorical, so here are its shares instead.',
          table: [
            {
              title: 'Descriptives',
              rows: [{ label: 'Satisfaction', mean: '3.4', sd: '1.1', median: '3', n: '800' }],
            },
            {
              title: 'Region',
              rows: [{ value: 'North', frequency: 400, percent: 50 }],
            },
          ],
        },
        result: {
          frequency_tables: [{ title: 'Frequency Table: Region', rows: [['North', '400', '50']] }],
        },
      },
    ];
    expect(outputTitle(results, results[0].summary.line)).toBe('Descriptives');
    expect(outputKind(results)).toBe('Descriptives');
    const lead = resultLead(results[0].summary.line, results);
    expect(lead).toContain('Satisfaction averages');
    expect(lead.toLowerCase()).not.toContain('weighted base');
  });

  it('titles a frequency card with the question and badges Frequencies', () => {
    const results = [
      {
        name: 'run_analysis',
        procedure: 'descriptives',
        request_body: { columns: ['Q5'] },
        summary: { title: 'Q5' },
      },
      {
        procedure: 'frequencies',
        analysis_type: 'frequencies',
        request_body: { columns: ['Q5'] },
        summary: {
          title: 'Frequency table: How would you rate the product? (1-5).',
          line: 'Frequency table: How would you rate the product? (1-5). unweighted. Unweighted base 200.',
          table: [
            {
              title: 'How would you rate the product? (1-5)',
              rows: [{ value: '4', frequency: 20, percent: 31.4 }],
            },
          ],
        },
      },
    ];
    expect(outputTitle(results, 'Frequency table: How would you rate the product? (1-5).')).toBe(
      'How would you rate the product? (1-5)'
    );
    expect(outputKind(results)).toBe('Frequencies');
  });

  it('uses the question label when the result only names the column', () => {
    const results = [
      {
        procedure: 'frequencies',
        request_body: { columns: ['sat_brewco'] },
        summary: { title: 'sat_brewco', line: 'Frequency table.' },
      },
    ];
    const columns = [{ name: 'sat_brewco', label: 'How satisfied are you with Brew & Co?' }];
    expect(outputTitle(results, 'Frequency table.', columns)).toBe(
      'How satisfied are you with Brew & Co?'
    );
    expect(titledWithQuestion('sat_brewco', columns)).toBe('How satisfied are you with Brew & Co?');
  });

  it('shortens several frequency questions to one stem and a count', () => {
    const results = [
      {
        procedure: 'frequencies',
        summary: {
          table: [
            { title: 'Frequency Table: Read or visited: Global Ledger', rows: [] },
            { title: 'Frequency Table: Read or visited: Capital Daily', rows: [] },
            { title: 'Frequency Table: Read or visited: Northwind Post', rows: [] },
          ],
        },
      },
    ];
    expect(outputTitle(results, 'Chart ready.')).toBe('Read or visited and 2 more');
  });

  it('titles a TURF card TURF, not Reach and frequency and 1 more', () => {
    const results = [
      {
        procedure: 'turf',
        summary: {
          title: 'TURF',
          line: 'Reach is 46.0% for a 3-item portfolio (NYT, CNBC, Bloomberg); frequency 0.600.',
          table: [
            { title: 'Reach and frequency', rows: [['Reach', '46.0%']] },
            { title: 'Selected items', rows: [['NYT', '1']] },
            { title: 'Incremental reach', rows: [['1', 'NYT', '28.0%', '28.0%']] },
            { title: 'Runner-up portfolios', rows: [['2', '44.0%', '0.550', 'NYT, CNBC, WSJ']] },
          ],
        },
      },
    ];
    expect(outputTitle(results, 'Reach is 46.0%.')).toBe('TURF');
    expect(outputKind(results)).toBe('TURF');
  });

  it('TEN-292: a pricing card title is the revenue finding, not Purchase curve and 1 more', () => {
    const results = [
      {
        procedure: 'gabor_granger',
        summary: {
          title: 'Revenue peaks at 2.49',
          line: 'Revenue-maximising price is £2.49. At that price 35.5% would buy. n = 400.',
          table: [
            { title: 'Purchase curve by price', rows: [['2.49', '35.5%']] },
            { title: 'Revenue by price', rows: [['2.49', '0.88']] },
          ],
        },
      },
    ];
    expect(outputTitle(results, results[0].summary.line)).toBe('Revenue peaks at 2.49');
    expect(outputTitle(results, results[0].summary.line)).not.toMatch(/and 1 more/);
  });

  it('TEN-292: a chi-square card title is the finding, not the test name', () => {
    const results = [
      {
        procedure: 'chi_square',
        request_body: { column_a: 'sat_score', column_b: 'area' },
        summary: {
          title: 'χ²(16, N = 240) = 31.2, p = 0.014, unlikely',
          line: 'Area by Satisfaction: χ²(16, N = 240) = 31.2, p = 0.014, unlikely to be chance.',
        },
      },
    ];
    const title = outputTitle(results, results[0].summary.line, [
      { name: 'sat_score', label: 'Satisfaction' },
      { name: 'area', label: 'Area' },
    ]);
    expect(title).toContain('χ²');
    expect(title).not.toMatch(/^Chi-square:/);
  });

  it('TEN-292: an ANOVA card title stays the finding after the catalog name is gone', () => {
    const finding = 'Weighted F(2, 237) = 12.098, p < .001, η² = 0.093, unlikely';
    const results = [
      {
        procedure: 'anova_oneway',
        request_body: { value_column: 'spend_month', group_column: 'age_band' },
        summary: { title: finding, line: finding },
      },
    ];
    expect(outputTitle(results, finding)).toBe(finding);
    expect(outputTitle(results, finding)).not.toBe('One-Way ANOVA');
  });

  it('TEN-292: ANOVA card title is a finding, never Post hoc and 1 more', () => {
    const results = [
      {
        procedure: 'anova_oneway',
        request_body: { value_column: 'spend', group_column: 'age' },
        summary: {
          title: 'Spend differs by age band',
          line: 'Monthly spend by Age band: F(2, 747) = 7.56, p < .001, unlikely to be chance.',
          table: [
            { title: 'Post hoc (tukey hsd, weighted)', rows: [] },
            { title: 'Effect size', rows: [] },
          ],
        },
      },
    ];
    const title = outputTitle(results, results[0].summary.line);
    expect(title).not.toMatch(/post hoc/i);
    expect(title).not.toMatch(/and \d+ more/i);
    expect(title).toBe('Spend differs by age band');
  });

  it('TEN-292: drivers card title is a finding, never Driver importance and 1 more', () => {
    const results = [
      {
        procedure: 'drivers',
        request_body: { outcome: 'sat' },
        summary: {
          title: 'Trust leads driver importance',
          line: 'These 4 predictors together explain 39% of satisfaction.',
          table: [
            { title: 'Driver importance', rows: [] },
            { title: 'Model fit', rows: [] },
          ],
        },
      },
    ];
    const title = outputTitle(results, results[0].summary.line);
    expect(title).not.toMatch(/driver importance and/i);
    expect(title).not.toMatch(/and \d+ more/i);
    expect(title).toBe('Trust leads driver importance');
  });

  it('rewrites a subtitle of column codes into labels', () => {
    const columns = [
      { name: 'item_a', label: 'Ledger' },
      { name: 'item_b', label: 'Northwind' },
      { name: 'place', label: 'Area' },
    ];
    expect(titledWithQuestion('item_a × item_b × place', columns)).toBe(
      'Ledger × Northwind × Area'
    );
    expect(
      titledWithQuestion(
        'sat_item x place',
        columns.concat([{ name: 'sat_item', label: 'Satisfaction' }])
      )
    ).toBe('Satisfaction × Area');
  });

  it('never turns the letter x inside a label into ×', () => {
    const cases = [
      {
        title: 'Luxury products are important to me × Reader group',
        columns: [
          { name: 'q_lux', label: 'Luxury products are important to me' },
          { name: 'reader_group', label: 'Reader group' },
        ],
        expect: 'Luxury products are important to me × Reader group',
        forbid: 'Lu×ury',
      },
      {
        title: 'Exact fit matters × region',
        columns: [
          { name: 'q_exact', label: 'Exact fit matters' },
          { name: 'region', label: 'Region' },
        ],
        expect: 'Exact fit matters × Region',
        forbid: 'E×act',
      },
      {
        title: 'q_flex x age_band',
        columns: [
          { name: 'q_flex', label: 'Flexible working helps' },
          { name: 'age_band', label: 'Age band' },
        ],
        expect: 'Flexible working helps × Age band',
        forbid: 'Fle×ible',
      },
    ];
    for (const sample of cases) {
      const shown = titledWithQuestion(sample.title, sample.columns);
      expect(shown).toBe(sample.expect);
      expect(shown).not.toContain(sample.forbid);
      expect(shown).not.toMatch(/[A-Za-z]×[A-Za-z]/);
    }
  });

  it('rejects a bare results-are-ready stub as a contract lead', () => {
    expect(isInvalidContractLead('The results are ready.')).toBe(true);
    expect(isInvalidContractLead('the results are ready')).toBe(true);
    expect(
      isInvalidContractLead('Top 2 46.8% is significantly higher than non-readers 33.6%.')
    ).toBe(false);
  });

  it('keeps a rake and table lead when the chat answer is empty', () => {
    const lead = resultLead('', [
      {
        procedure: 'rake',
        summary: {
          line: 'East met its target of 40% (achieved 40%); West missed its target of 60% (achieved 55%).',
        },
      },
      {
        procedure: 'banner_table',
        summary: { line: 'banner_table' },
        result: {
          summary: { line: 'High 62.5%.' },
        },
      },
    ]);
    expect(lead).toMatch(/East met/);
    expect(lead).toMatch(/40%/);
    expect(lead.toLowerCase()).not.toContain('banner_table');
  });

  it('prefers a finished finding over pending or model-failed prose', () => {
    const finding = {
      procedure: 'banner_table',
      summary: { line: 'Reach is 39.4% among institutional investors (n = 3000).' },
    };
    const pending = resultLead(
      "The crosstab is still building, so I don't have the column percentages. Its status is pending, and the run reports banner_table; flags: weight_in_use, effective_n.",
      [finding]
    );
    expect(pending).toMatch(/39\.4%/);
    expect(pending.toLowerCase()).not.toContain('still building');
    expect(pending.toLowerCase()).not.toContain('flags:');
    expect(pending.toLowerCase()).not.toContain('banner_table');

    const failed = resultLead('The model call failed, so this turn stopped.', [finding]);
    expect(failed).toMatch(/39\.4%/);
    expect(failed.toLowerCase()).not.toContain('model call failed');
  });

  it('TEN-242: salvages model-failed / empty replies and opens the card from a finished table', () => {
    const finding = 'Reach is 21.3% for Title Alpha.';
    const cases = [
      {
        status: 'llm_unavailable' as const,
        answer: 'The model call failed, so this turn stopped.',
        line: 'Brand North is 41.2%.',
        expect: '41.2',
      },
      {
        status: 'ok' as const,
        answer: EMPTY_TURN_ANSWER,
        line: 'Service East is 28.5%.',
        expect: '28.5',
      },
      {
        status: 'llm_unavailable' as const,
        answer: 'The model call failed, so this turn stopped. upstream timeout',
        line: 'Plan West is 55.0%.',
        expect: '55.0',
      },
    ];
    for (const sample of cases) {
      const kept = readableTurnAnswer(sample.status, sample.answer, [
        { procedure: 'banner_table', summary: { line: sample.line } },
      ]);
      expect(kept).toContain(sample.expect);
      expect(kept.toLowerCase()).not.toContain('model call failed');
      expect(kept.toLowerCase()).not.toContain('did not finish');
    }
    expect(
      readableTurnAnswer('llm_unavailable', 'The model call failed, so this turn stopped.', [
        { procedure: 'banner_table', summary: { line: finding } },
      ])
    ).toContain('21.3');
    expect(
      readableTurnAnswer('ok', EMPTY_TURN_ANSWER, [
        {
          procedure: 'banner_table',
          summary: {
            line: '',
            table: [
              {
                title: 'Reach',
                columns: ['', 'Audience'],
                rows: [
                  ['Title Alpha', '21.3%'],
                  ['Title Beta', '49.7%'],
                ],
              },
            ],
          },
        },
      ])
    ).toMatch(/21\.3/);
    expect(
      outputCardReady(
        {
          status: 'llm_unavailable',
          tool_results: [
            {
              ok: true,
              procedure: 'banner_table',
              run_id: 'run-1',
              summary: { line: finding },
            },
          ],
        },
        false
      )
    ).toBe(true);
  });

  it('titles a yes or no card with the question', () => {
    const results = [
      {
        procedure: 'frequencies',
        request_body: { columns: ['q_buy'] },
        summary: { title: 'Yes.', line: 'Frequency table.' },
      },
    ];
    const columns = [{ name: 'q_buy', label: 'Would you buy this again?' }];
    expect(outputTitle(results, 'Yes.', columns)).toBe('Would you buy this again?');
  });

  it('falls back to the first prose sentence that is not the base', () => {
    expect(outputTitle([], 'Liking is flat across markets.\n\n| a | b |\n| --- | --- |')).toBe(
      'Liking is flat across markets.'
    );
    expect(outputTitle([], 'The weighted base for this table is 312.8 (unweighted 318).')).toBe(
      'Result'
    );
    expect(outputTitle([], '')).toBe('Result');
  });

  it('skips a theme count when a later sentence quotes the shares', () => {
    expect(
      outputTakeaway('9 themes among people who answered. Price is 28% and location is 17%.')
    ).toBe('Price is 28% and location is 17%.');
  });

  it('skips a lead that is only the test name', () => {
    expect(
      outputTakeaway('Chi-square. Awareness and region are related, chi-square = 12.4, p = 0.002.')
    ).toBe('Awareness and region are related, chi-square = 12.4, p = 0.002.');
  });

  it('keeps the takeaway to the finding', () => {
    expect(outputTakeaway(answer)).toBe(
      'No group differs significantly from the one before it; Top 2 is cars_EN 51%, cars_DE 47%, cars_FR 51%.'
    );
  });

  it('writes each base sentence once in the note', () => {
    expect(outputBaseNote(answer)).toBe(
      'The weighted base for this table is 312.8 (unweighted 318). Minimum base 30. No column is under that base.'
    );
  });

  it('keeps the base out of the thread and the table in it', () => {
    const thread = answerWithoutBase(answer);
    expect(thread).not.toMatch(/weighted base|Minimum base|under that base|^base \d/im);
    expect(thread).toContain('| Top 2 | 50.0% | 51.0% | 47.0% | 51.0% |');
    expect(thread.split('\n')[0]).toMatch(/^No group differs significantly/);
  });

  it('keeps the streamed answer when the finished line is only the procedure', () => {
    const streamed = 'Aware is 75% and recommendation converts at 35% of the satisfied group.';
    expect(keptModelAnswer(streamed, 'Funnel.')).toBe(streamed);
    expect(keptModelAnswer(streamed, streamed)).toBe(streamed);
    expect(keptModelAnswer('{{r1.line}}', 'Aware is 75%.')).toBe('Aware is 75%.');
  });

  it('fills a visible message when a finished turn has no text', () => {
    expect(visibleTurnAnswer('ok', '')).toBe(EMPTY_TURN_ANSWER);
    expect(visibleTurnAnswer('error', '   ')).toBe(EMPTY_TURN_ANSWER);
    expect(visibleTurnAnswer('continuing', '')).toBe(CONTINUING_TURN_ANSWER);
    expect(visibleTurnAnswer('awaiting_approval', '')).toBe('');
    expect(visibleTurnAnswer('ok', 'The table is ready.')).toBe('The table is ready.');
  });

  it('titles a funnel with the short name, not compute', () => {
    const results = [
      { procedure: 'compute', summary: { title: 'compute' } },
      { procedure: 'funnel', summary: { title: 'Funnel across the stages that were saved.' } },
    ];
    expect(outputTitle(results, 'Aware is the largest stage.')).toBe('Funnel');
  });

  it('titles a funnel even when frequency tables sit beside it', () => {
    const results = [
      {
        procedure: 'frequencies',
        summary: {
          table: [
            { title: 'Have you heard of the item?' },
            { title: 'Have you been to the place?' },
          ],
        },
      },
      { procedure: 'funnel', summary: { title: 'Funnel by group' } },
    ];
    expect(outputTitle(results, 'Heard is 40%.')).toBe('Funnel');
  });

  it('drops a weight code and an empty cautions bullet from the lead', () => {
    const lead = resultLead(
      'Heard is 40% and the last stage is 12%.\nweighted by design_weight\n\nCautions:\n-'
    );
    expect(lead).toContain('40%');
    expect(lead).not.toMatch(/design_weight/);
    expect(lead).not.toMatch(/Cautions/);
    expect(lead.trim().endsWith('-')).toBe(false);
  });

  it('TEN-41: drops a stray weighted-by column line from prose under the reply', () => {
    const prose = withoutStrayEnding(
      answerWithoutBase('Net reach is 62% among the audience.\n\nweighted by proj_weight')
    );
    expect(prose).toContain('62%');
    expect(prose).not.toMatch(/proj_weight/);
    expect(prose).not.toMatch(/weighted by/i);
  });

  it('prefers a labelled structured lead over model prose that quotes codes', () => {
    const structured =
      'No real link between Trust in Global Ledger and Age band. Pearson r = -0.001, p = 0.955, consistent with chance.';
    const lead = resultLead('trust_b1 and age_band: Pearson r = -0.001023, p = 0.955.', [
      { procedure: 'correlation', summary: { line: structured } },
    ]);
    expect(lead).toContain('Trust in Global Ledger');
    expect(lead).toContain('-0.001');
    expect(lead).not.toContain('trust_b1');
    expect(lead).not.toContain('-0.001023');
  });

  it('TEN-40: collapses a code-named correlation when the labelled pair is present', () => {
    const glued =
      'sat_a and usage_a: Spearman ρ = -0.055, p = 0.315, consistent with chance. ' +
      'How satisfied are you with Brand A overall? and How often do you visit Brand A?: ' +
      'Spearman ρ = -0.055, p = 0.315, consistent with chance.';
    const structured =
      'No real link between How satisfied are you with Brand A overall? and How often do you visit Brand A?. ' +
      'Spearman ρ = -0.055, p = 0.315, consistent with chance.';
    const lead = resultLead(glued, [
      {
        procedure: 'correlation',
        summary: { line: structured },
      },
    ]);
    expect(lead).not.toMatch(/sat_a/);
    expect(lead.toLowerCase().split('spearman').length - 1).toBe(1);
    expect(lead).toMatch(/how satisfied are you with brand a overall/i);
  });

  it('TEN-40: bare Spearman ahead of a question-label reading collapses plain-first', () => {
    const glued =
      'Spearman ρ = -0.055, p = 0.315, consistent with chance. ' +
      'No real link between How satisfied are you with Brew & Co overall? and How often do you visit Brew & Co?. ' +
      'Spearman ρ = -0.055, p = 0.315, consistent with chance.';
    const structured =
      'No real link between How satisfied are you with Brew & Co overall? and How often do you visit Brew & Co?. ' +
      'Spearman ρ = -0.055, p = 0.315, consistent with chance.';
    const lead = resultLead(glued, [{ procedure: 'correlation', summary: { line: structured } }]);
    expect(lead.toLowerCase().startsWith('no real link')).toBe(true);
    expect(lead.toLowerCase().split('spearman').length - 1).toBe(1);
    expect(lead).not.toMatch(/overall\? How often/);
    expect(lead.indexOf('No real link')).toBeLessThan(lead.toLowerCase().indexOf('spearman'));
  });

  it('TEN-40: rejects banner_table and Building the table as the card lead', () => {
    expect(resultLead('banner_table', [])).toBe('');
    expect(
      resultLead('Building the table.', [
        { procedure: 'banner_table', summary: { line: 'Building the table.', pending: true } },
      ])
    ).toBe('');
    const finding = 'Brand Alpha leads at 71.1%, ahead of Brand Beta 58.3%.';
    expect(
      resultLead('banner_table', [{ procedure: 'banner_table', summary: { line: finding } }])
    ).toContain('leads');
  });

  it('TEN-40: rejects progress status, tool flags, and prefers finished fields', () => {
    expect(isInvalidContractLead('Current status: pending…')).toBe(true);
    expect(isInvalidContractLead('brand_duplication; flags: weight_in_use')).toBe(true);
    expect(isInvalidContractLead('Title A and Title B share 12k readers.')).toBe(false);

    const bannerFinding = 'Brand Alpha leads at 71.1%, ahead of Brand Beta 58.3%.';
    expect(
      resultLead('Current status: pending…', [
        { procedure: 'banner_table', summary: { line: bannerFinding } },
      ])
    ).toContain('leads');
    expect(
      resultLead('Current status: pending…', [
        { procedure: 'banner_table', summary: { line: 'Current status: pending…' } },
      ])
    ).toBe('');

    const dupFinding = 'Title A and Title B share 12k readers; together they reach 42.5%.';
    expect(
      resultLead('brand_duplication; flags: weight_in_use', [
        {
          procedure: 'brand_duplication',
          summary: { line: dupFinding },
          result: { kind: 'brand_duplication', summary: { line: dupFinding } },
        },
      ])
    ).toContain('42.5%');
    expect(resultLead('brand_duplication; flags: weight_in_use', [])).toBe('');
  });

  it('TEN-192: deferred once-it-finishes prose is never the lead', () => {
    const deferred =
      "Current status: pending. Once it finishes, I'll give you the reach and index for each title.";
    expect(isInvalidContractLead(deferred)).toBe(true);
    const finding = 'FT leads at 21.3% (1,029.1 thousand), ahead of WSJ 49.7%.';
    expect(
      resultLead(deferred, [{ procedure: 'banner_table', summary: { line: finding } }])
    ).toContain('21.3%');
    expect(resultLead(deferred, [])).toBe('');
  });

  it('keeps a funnel lead that already has conversion and high/low figures', () => {
    const apiLine =
      'Aware 100.0%, Tried 40.0% (40.0% from the previous stage), Bought 20.0% (50.0% from the previous stage). ' +
      'By group, United Kingdom 31.3%, Germany 13.8%. United Kingdom is highest at 31.3%; Germany is lowest at 13.8%.';
    const lead = resultLead(
      apiLine,
      [{ procedure: 'funnel', summary: { line: apiLine } }],
      [
        {
          title: 'Funnel',
          columns: ['Stage', 'Count', '% of base', 'Conversion from previous'],
          rows: [
            ['Aware', '1000', '100.0', ''],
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
      ]
    );
    expect(lead).toContain('from the previous stage');
    expect(lead).toContain('highest at 31.3%');
    expect(lead).toContain('lowest at 13.8%');
  });

  it('collapses a repeated Mann-Whitney sentence and trims U trailing zeros', () => {
    const once =
      'Trust for Male and Female: U = 1086523.500, p = 0.121, r = -0.033, consistent with chance. Medians: Male 3, Female 3.';
    const lead = resultLead(`${once} ${once}`, [
      {
        procedure: 'mann_whitney_u',
        summary: { line: once.replace('.500', '.5') },
      },
    ]);
    expect(lead.toLowerCase().split('male and female').length - 1).toBe(1);
    expect(lead).toContain('U = 1086523.5');
    expect(lead).not.toContain('1086523.500');
    expect(lead).toContain('Male');
    expect(lead).toContain('Female');
  });

  it('collapses bare U plus a labelled lead pasted twice', () => {
    const bare = 'U = 1086523.5, p = 0.121, r = -0.033 (negligible), consistent with chance.';
    const labelled =
      'Trust in Global Ledger is about the same for Male and Female. Trust in Global Ledger for Male and Female: U = 1086523.5, p = 0.121, r = -0.033 (negligible), consistent with chance. Medians: Male 3, Female 3. n = 3000.';
    const lead = resultLead(`${bare} ${labelled} ${labelled}`, [
      {
        procedure: 'mann_whitney_u',
        summary: { line: labelled },
      },
    ]);
    expect(lead.toLowerCase().split('u = 1086523.5').length - 1).toBe(1);
    expect(lead.toLowerCase().split('medians: male 3, female 3').length - 1).toBe(1);
    expect(lead).toMatch(/about the same/i);
    expect(lead.indexOf('about the same')).toBeLessThan(lead.indexOf('U ='));
  });

  it('drops empty parentheses and clamps long share percents in the lead', () => {
    const lead = resultLead('Heard is 38.062% ( ) in the North.');
    expect(lead).toContain('38.1%');
    expect(lead).not.toMatch(/38\.062%/);
    expect(lead).not.toMatch(/\(\s*\)/);
  });

  it('titles a funnel with the short name, not the lead', () => {
    const lead =
      'Aware is the largest stage and the last stage converts from the one before it across the whole base.';
    const results = [{ procedure: 'funnel', summary: { title: lead } }];
    expect(outputTitle(results, lead)).toBe('Funnel');
  });

  it('puts a zero weight in checks and titles the card with the test', () => {
    const sentence =
      'Independent-Samples T Test. Systolic reading for Placebo and Active: t = 2.400, df = 38.000, p = 0.020. The difference is unlikely to be chance.';
    const results = [
      {
        name: 'run_analysis',
        analysis_type: 'ttest_independent',
        summary: {
          title: sentence,
          exclusion: { missing_selected: 0, zero_or_missing_weight: 4, filtered_out: 1, other: 0 },
        },
        result: {
          report: {
            exclusion_summary: {
              missing_selected: 2,
              zero_or_missing_weight: 4,
              filtered_out: 1,
              other: 3,
            },
          },
        },
      },
    ];
    expect(outputTitle(results, '54 rows were excluded for missing values.')).toBe('t-test');
    const labels = outputChecks(results).map(check => check.label);
    expect(labels).toContain('2 rows excluded because a selected column was missing');
    expect(labels).toContain('4 rows excluded because the weight was zero or missing');
    expect(labels).toContain('1 rows excluded because they were filtered out');
    expect(labels).toContain('3 rows excluded for another counted reason');
    expect(labels.join(' ')).not.toMatch(/missing values/);
  });

  it('drops an unfilled table citation', () => {
    expect(withoutResultTokens('The subset is below.\n\n{table:r1}')).toBe('The subset is below.');
    expect(withoutResultTokens('See {{table:r2}}.')).toBe('See .');
  });

  it('TEN-40: strips scalar placeholders and never shows them as the reply', () => {
    expect(
      withoutResultTokens('The run is status {{r1.ok}}, and no projected thousands came back.')
    ).not.toContain('{{');
    expect(isInvalidContractLead('The run is status {{r1.ok}}.')).toBe(true);
    expect(isDeferredResultProse('The run is status {{r1.ok}}.')).toBe(true);
    const finding = 'Brand Alpha leads at 71.1%, ahead of Brand Beta 58.3%.';
    expect(
      resultLead('The run is status {{r1.ok}}, and no figures came back.', [
        { procedure: 'banner_table', summary: { line: finding } },
      ])
    ).toContain('71.1%');
    expect(visibleTurnAnswer('ok', 'status {{r1.ok}}')).toBe(EMPTY_TURN_ANSWER);
    expect(keptModelAnswer('status {{r1.ok}}', finding)).toContain('71.1%');
    expect(
      readableTurnAnswer('ok', 'status {{r1.ok}}', [
        { procedure: 'banner_table', summary: { line: finding } },
      ])
    ).toContain('71.1%');
    expect(
      readableTurnAnswer('ok', EMPTY_TURN_ANSWER, [
        { procedure: 'banner_table', summary: { line: finding } },
      ])
    ).toContain('71.1%');
    // Blank streamed answer must still salvage the finished finding (empty chat card).
    expect(
      readableTurnAnswer('ok', '', [{ procedure: 'banner_table', summary: { line: finding } }])
    ).toContain('71.1%');
  });

  it('TEN-95: cluster / PCA / CFA with a stamped lead open the card and salvage empty replies', () => {
    const cases = [
      {
        procedure: 'cluster_analysis',
        line: '3 segments (n = 40, 35, 25). Saved as Segment.',
        tableTitle: 'Segments',
      },
      {
        procedure: 'pca',
        line: 'PC1 explains 55.000% of the variance.',
        tableTitle: 'Loadings',
      },
      {
        procedure: 'confirmatory_factor_analysis',
        line: 'CFI = 0.940, TLI = 0.920, RMSEA = 0.050, SRMR = 0.040.',
        tableTitle: 'Fit',
      },
    ];
    for (const sample of cases) {
      const results = [
        {
          procedure: sample.procedure,
          ok: true,
          run_id: `run-${sample.procedure}`,
          summary: {
            line: sample.line,
            table: [
              {
                title: sample.tableTitle,
                columns: ['', 'A'],
                rows: [['Row', '1']],
              },
            ],
          },
          result: { run_id: `run-${sample.procedure}`, status: 'complete' },
        },
      ];
      expect(readableTurnAnswer('ok', '', results)).toContain(sample.line.slice(0, 12));
      expect(readableTurnAnswer('ok', EMPTY_TURN_ANSWER, results)).toContain(
        sample.line.slice(0, 12)
      );
      expect(outputCardReady({ status: 'ok', tool_results: results }, false)).toBe(true);
    }
  });

  it('TEN-192: denial drafts before the banner lands are deferred prose', () => {
    const denial =
      'The engine has not returned any figures for this table. The run is status , and no projected thousands came back.';
    expect(isDeferredResultProse(denial)).toBe(true);
    expect(
      isDeferredResultProse('Current status: pending. Once it finishes, I will give you the reach.')
    ).toBe(true);
    const finding = 'Brand Alpha leads at 71.1%.';
    expect(
      readableTurnAnswer('ok', denial, [{ procedure: 'banner_table', summary: { line: finding } }])
    ).toContain('71.1%');
  });

  it('TEN-242: present-continuous rerun plans salvage the finished table lead', () => {
    const finding = 'Brand Alpha leads at 71.1%.';
    const plans = [
      "Reach came back as totals only, so I'm rerunning it with job function as the banner.",
      'The first break was too coarse, so I am retrying with age band across the top.',
      'Rerunning with region as the banner so the shares split by market.',
    ];
    for (const draft of plans) {
      expect(isDeferredResultProse(draft)).toBe(true);
      const kept = readableTurnAnswer('ok', draft, [
        { procedure: 'banner_table', summary: { line: finding } },
      ]);
      expect(kept).toContain('71.1%');
      expect(kept.toLowerCase()).not.toMatch(/rerunn|retrying/);
    }
    expect(isDeferredResultProse('Ops leads at 42.1% among the filtered group.')).toBe(false);
    expect(isDeferredResultProse('Which definition of high net worth should I use?')).toBe(false);
  });

  it('TEN-276: standout lead is not pushed twice when summary.line already opens with it', () => {
    const lead = 'Coastal buyers are 1.6× the average on weekly reach of Title North.';
    const answer = `${lead}\n\nStandout stats for **Coastal buyers** vs Total (base n=40).\n\n### Media\n1. Title North is high`;
    const results = [
      {
        procedure: 'standout_stats',
        summary: { line: lead },
        result: {
          kind: 'standout_stats',
          analysis_type: 'standout_stats',
          procedure: 'standout_stats',
          lead,
          answer_markdown: answer,
        },
      },
    ];
    const card = resultLead(answer, results);
    expect(card).toBe(lead);
    expect(card.toLowerCase().split('1.6×').length - 1).toBe(1);
    // Near-duplicate: summary.line already carries the lead — do not glue it again.
    const again = resultLead('', [
      {
        procedure: 'standout_stats',
        summary: { line: answer },
        result: {
          analysis_type: 'standout_stats',
          lead,
          answer_markdown: answer,
        },
      },
    ]);
    expect(again.toLowerCase().split('coastal buyers are 1.6').length - 1).toBe(1);
  });

  it('TEN-242: tools-ran denial salvages a landed table/standout/deck lead', () => {
    const denial =
      'That did not produce a usable answer from the steps that ran. Ask again, or name the columns to use.';
    expect(isToolsRanDenial(denial)).toBe(true);
    expect(isDeferredResultProse(denial)).toBe(true);
    const cases = [
      {
        name: 'banner_line',
        finding: 'Title West leads at 43.2% among Ops leads.',
        results: [
          {
            procedure: 'banner_table',
            summary: { line: 'Title West leads at 43.2% among Ops leads.' },
          },
        ],
        expect: '43.2',
      },
      {
        name: 'frequencies_table_rows',
        finding: '',
        results: [
          {
            procedure: 'frequencies',
            summary: {
              table: [
                {
                  title: 'Aware',
                  columns: ['', 'Percent'],
                  rows: [
                    ['Yes', '61.0%'],
                    ['No', '39.0%'],
                  ],
                },
              ],
            },
          },
        ],
        expect: '61',
      },
      {
        name: 'standout_lead',
        finding: '',
        results: [
          {
            procedure: 'standout_stats',
            result: {
              kind: 'standout_stats',
              analysis_type: 'standout_stats',
              lead: 'Buyers are 1.8× the average on weekly reach of Title South.',
            },
          },
        ],
        expect: '1.8',
      },
    ];
    for (const sample of cases) {
      const kept = readableTurnAnswer('ok', denial, sample.results);
      expect(kept.toLowerCase()).not.toContain('usable answer');
      expect(kept).toContain(sample.expect);
      const lead = resultLead(denial, sample.results);
      expect(lead.toLowerCase()).not.toContain('usable answer');
      expect(lead).toContain(sample.expect);
    }
    // No result surface: keep the denial (readable), never rewrite to "did not finish".
    expect(visibleTurnAnswer('ok', denial)).toBe(denial);
    expect(readableTurnAnswer('ok', denial, [])).toBe(denial);
    expect(visibleTurnAnswer('ok', '')).toBe(EMPTY_TURN_ANSWER);
    expect(visibleTurnAnswer('ok', "I'll look up the spend question next.")).toBe(
      EMPTY_TURN_ANSWER
    );
  });

  it('TEN-242: any plan or intent sentence is unfinished, not a verb list', () => {
    const finding = 'Brand Delta leads at 38.4%.';
    const plans = [
      "I'll start by finding the variables for the five audience criteria and the reach items.",
      'I will locate the brand awareness columns, then build the age break.',
      "I'm gathering the filter columns for the heavy-user segment next.",
      'Let me pull the satisfaction scores for each region before I summarise.',
      "I'm going to re-cut the weighted table with tenure across the top.",
      // Mixed failure + future-tense retry (class of "I'll …" after a failed tool).
      "The first call failed because I passed the reach set name as a stub column. I'll retry with the full set name.",
      "I'll search for the spend question by its value label and other wordings.",
      'That banner ignored the region filter, so I will rerun it with the weight applied.',
    ];
    for (const draft of plans) {
      expect(isDeferredResultProse(draft)).toBe(true);
      expect(readableTurnAnswer('ok', draft, [])).toBe(EMPTY_TURN_ANSWER);
      expect(keptModelAnswer(draft, EMPTY_TURN_ANSWER)).toBe(EMPTY_TURN_ANSWER);
      const salvaged = readableTurnAnswer('ok', draft, [
        { procedure: 'banner_table', summary: { line: finding } },
      ]);
      expect(salvaged).toContain('38.4%');
      expect(salvaged.toLowerCase()).not.toMatch(
        /i(?:'|’)ll start|i will locate|i(?:'|’)m gathering|let me pull|i(?:'|’)m going to|i(?:'|’)ll retry|i(?:'|’)ll search|i will rerun/
      );
    }
    expect(isDeferredResultProse('Ops leads at 42.1% among the filtered group.')).toBe(false);
    expect(isDeferredResultProse("I'm sure the share is about two in five.")).toBe(false);
    expect(isDeferredResultProse('Which definition of high net worth should I use?')).toBe(false);
  });

  it('TEN-40: a reply that names a pending run id is deferred prose', () => {
    const leaked =
      'Run 7b5bf2b3-af60-4794-8cac-ce83b7d42756 is still pending: it has no column percentages.';
    expect(isDeferredResultProse(leaked)).toBe(true);
    const finding = 'Brand Alpha leads at 71.1%.';
    expect(
      readableTurnAnswer('ok', leaked, [{ procedure: 'banner_table', summary: { line: finding } }])
    ).toContain('71.1%');
    expect(
      readableTurnAnswer('ok', leaked, [{ procedure: 'banner_table', summary: { line: finding } }])
    ).not.toMatch(/7b5bf2b3/i);
  });

  it('names a funnel that follows a saved column as Funnel', () => {
    const results = [
      { procedure: 'compute', summary: { line: 'compute; n=800' } },
      { procedure: 'funnel', summary: { title: 'Funnel' } },
    ];
    expect(outputKind(results)).toBe('Funnel');
  });

  it('treats compute progress as a placeholder', () => {
    expect(isProcedurePlaceholder('compute\n\ncompute; n=800')).toBe(true);
    expect(isProcedurePlaceholder('The score is 88.4%.')).toBe(false);
  });

  it('puts each download on its own line', () => {
    const text = keepLineBreaks('Excel workbook: banner.xlsx\nSPSS syntax: tracker.sps');
    expect(text).toBe('Excel workbook: banner.xlsx\n\nSPSS syntax: tracker.sps');
    expect(keepLineBreaks('| a |\n| --- |\n- one\n- two')).toBe('| a |\n| --- |\n- one\n- two');
  });

  it('opens the panel for a table that is still streaming, and keeps a plan without one closed', () => {
    const streaming = {
      status: 'ok',
      tool_results: [
        {
          ok: true,
          procedure: 'funnel',
          summary: { table: [{ title: 'Funnel', columns: ['Stage'], rows: [['Heard']] }] },
        },
      ],
    };
    expect(hasSummaryTable(streaming.tool_results)).toBe(true);
    expect(outputCardReady(streaming, true)).toBe(true);
    expect(
      outputCardReady(
        {
          status: 'ok',
          tool_results: [{ ok: true, procedure: 'rake', run_id: 'run-1', result: { ok: true } }],
        },
        true
      )
    ).toBe(false);
  });

  it('TEN-269: pending standout run id does not open an empty Output card', () => {
    const pending = [
      {
        ok: true,
        procedure: 'standout_stats',
        run_id: 'pending-standout-1',
        summary: { line: '', pending: true },
        result: { ok: true, pending: true, status: 'pending', run_id: 'pending-standout-1' },
      },
    ];
    expect(isAnalysisPending(pending)).toBe(true);
    expect(outputCardReady({ status: 'ok', tool_results: pending }, false)).toBe(false);
    expect(analysisFailureMessage(pending)).toBe('');
  });

  it('TEN-269: finished themes clear pending so the Building card can drop', () => {
    const landed = [
      {
        ok: true,
        procedure: 'standout_stats',
        run_id: 'standout-done-1',
        summary: {
          pending: true,
          themes: [{ theme: 'Media', stats: [{ audience_percent: 40, index: 200 }] }],
        },
        result: {
          ok: true,
          pending: true,
          status: 'pending',
          run_id: 'standout-done-1',
          result: {
            analysis_type: 'standout_stats',
            themes: [{ theme: 'Work', stats: [{ audience_percent: 28, index: 280 }] }],
            lead: '28% are in the C-suite, 2.8x the average',
          },
        },
      },
    ];
    expect(isAnalysisPending(landed)).toBe(false);
    expect(outputCardReady({ status: 'ok', tool_results: landed }, false)).toBe(true);
  });

  it.each([
    ['standout_stats', 'standout'],
    ['banner_table', 'table'],
    ['batch_tables', 'table'],
  ])('TEN-269: a pending %s run is named as %s for the Building card', (procedure, kind) => {
    const pending = [
      {
        ok: true,
        procedure,
        run_id: 'run-x',
        summary: { pending: true },
        result: { ok: true, pending: true, status: 'pending', run_id: 'run-x' },
      },
    ];
    expect(pendingAnalysisKind(pending)).toBe(kind);
  });

  it('TEN-269: nothing pending, a finished scan or a failed run names no kind', () => {
    expect(pendingAnalysisKind(undefined)).toBe('');
    expect(
      pendingAnalysisKind([
        {
          ok: true,
          procedure: 'standout_stats',
          summary: { pending: true, themes: [{ theme: 'Media', stats: [{ index: 200 }] }] },
          result: { ok: true, pending: true, status: 'pending' },
        },
      ])
    ).toBe('');
    expect(
      pendingAnalysisKind([
        {
          ok: false,
          procedure: 'standout_stats',
          error: 'The worker timed out.',
          result: { ok: false, status: 'failed' },
        },
      ])
    ).toBe('');
  });

  it('TEN-269: failed standout surfaces the real reason for Retry', () => {
    const failed = [
      {
        ok: false,
        procedure: 'standout_stats',
        run_id: 'failed-standout-1',
        error: 'The worker timed out while scanning the file.',
        summary: { line: 'The worker timed out while scanning the file.', pending: false },
        result: {
          ok: false,
          pending: false,
          status: 'failed',
          error: 'The worker timed out while scanning the file.',
        },
      },
    ];
    expect(isAnalysisPending(failed)).toBe(false);
    expect(analysisFailureMessage(failed)).toMatch(/timed out/i);
    expect(outputCardReady({ status: 'ok', tool_results: failed }, false)).toBe(false);
  });

  it('keeps a finding and drops a card that is only the base line', () => {
    expect(resultLead('High is 62.5% (12.4 thousand) on East.')).toContain('62.5%');
    expect(resultLead('The weighted base for this table is 80 (unweighted 70).')).toBe('');
    expect(titledWithQuestion('area', [{ name: 'area', label: 'Area' }])).toBe('Area');
  });

  it('splits a saved lead so one bullet does not run into the next', () => {
    const text = restoreListBreaks('35.3% convert. - By region, North is 20%. - South is 40%.');
    expect(text).toBe('35.3% convert.\n- By region, North is 20%.\n- South is 40%.');
  });

  it('drops a promise, a retry, and raw check output from a lead', () => {
    const text = guardUserText(
      "Reach is 40.0%. I'll check the filter. I had it the wrong way round in my earlier reply. Execution halted"
    );
    expect(text).toContain('40.0%');
    expect(text).not.toContain("I'll check");
    expect(text).not.toContain('earlier reply');
    expect(text).not.toContain('Execution halted');
  });

  it('drops an internal procedure name and keeps the result when the answer denies the table', () => {
    const text = guardUserText(
      'The brand_duplication procedure would not accept the subset. banner_table was not run.'
    );
    expect(text).toBe('');
    const lead = resultLead(
      "I can't give the exclusive reach of the other titles. The matrix was not returned. Net reach is 40.0%.",
      [
        {
          summary: {
            line: 'Net reach is 70.0% of this base, 12.5 thousand. Exclusive reach is highest for Alpha.',
          },
        },
      ]
    );
    expect(lead).toContain('70.0%');
    expect(lead).toContain('thousand');
    expect(lead.toLowerCase()).not.toContain('not returned');
    expect(
      outputKind([{ analysis_type: 'brand_duplication' }, { analysis_type: 'banner_table' }])
    ).toBe('Duplication');
    expect(
      outputTitle(
        [{ analysis_type: 'brand_duplication' }, { analysis_type: 'banner_table' }],
        'Overlap'
      )
    ).toBe('Duplication');
  });

  it('uses the result line when the chat answer has no sentence', () => {
    const lead = resultLead('', [{ summary: { line: 'Heard 75.0%, Bought 12.0%.' } }]);
    expect(lead).toContain('75.0%');
    expect(lead).toContain('12.0%');
  });

  it('uses the result line when the chat answer has no figure', () => {
    const lead = resultLead('Here is the table.', [
      { summary: { line: 'Ledger 50.0% (4 thousand).' } },
    ]);
    expect(lead).toContain('50.0%');
    expect(lead).toContain('thousand');
  });

  it('keeps the table figures when the chat answer is only a base and a count', () => {
    const lead = resultLead(
      'The weighted base for this table is 168 (unweighted 40). I used 1 filter.',
      [
        {
          summary: {
            line: 'Brand 39.4% (12.4 thousand). The weighted base for this table is 168 (unweighted 40).',
          },
        },
      ]
    );
    expect(lead).toContain('39.4%');
    expect(lead).not.toContain('weighted base');
  });

  it('reads the lead stored on a reopened banner card', () => {
    const lead = resultLead('', [
      {
        result: {
          summary: {
            line: 'Ledger 50.0% (12.5 thousand). The weighted base for this table is 80.',
          },
        },
      },
    ]);
    expect(lead).toContain('50.0%');
    expect(lead.toLowerCase()).not.toContain('weighted base');
  });

  it('does not use a chi_square procedure stub as the lead', () => {
    const lead = resultLead('', [
      {
        summary: {
          line: "chi_square Survey F(3.7, 2944.8) = 3.321, p = 0.012, Cramér's V = 0.150, unlikely to be chance.",
        },
      },
    ]);
    expect(lead).toBe('');
  });

  it('leads with Mann-Whitney and correlation when the reply did not finish', () => {
    const mw =
      'Trust for Men and Women: U = 12, p = 0.121, r = -0.033, consistent with chance. Medians: Men 3, Women 3.';
    const corr =
      'Trust and Income: Pearson r = 0.012, p = 0.494, consistent with chance. n = 3000.';
    const lead = resultLead(EMPTY_TURN_ANSWER, [
      {
        procedure: 'mann_whitney_u',
        summary: {
          line: mw,
          statistic: 'U = 12, p = 0.121, r = -0.033, consistent with chance.',
        },
      },
      {
        procedure: 'correlation',
        summary: {
          line: corr,
          statistic: 'Trust and Income: Pearson r = 0.012, p = 0.494, consistent with chance.',
        },
      },
    ]);
    expect(lead).toContain('U = 12');
    expect(lead).toContain('Pearson r = 0.012');
    expect(lead.toLowerCase()).not.toContain('did not finish');
    expect(
      outputStat(
        [
          {
            procedure: 'mann_whitney_u',
            summary: {
              statistic: 'U = 12, p = 0.121, r = -0.033, consistent with chance.',
            },
          },
        ],
        EMPTY_TURN_ANSWER
      )
    ).toContain('r = -0.033');
  });

  it('badges Mann-Whitney even when the summary carries table rows', () => {
    const results = [
      {
        procedure: 'mann_whitney_u',
        summary: {
          line: 'Trust for Male and Female: U = 12, p = 0.121, r = -0.033, consistent with chance.',
          statistic: 'U = 12, p = 0.121, r = -0.033, consistent with chance.',
          table: [
            {
              title: 'Groups',
              columns: ['Group', 'n', 'Median'],
              rows: [
                ['Male', '8', '3'],
                ['Female', '8', '3'],
              ],
            },
          ],
        },
      },
    ];
    expect(outputKind(results)).toBe('Mann-Whitney');
    expect(outputKind(results)).not.toBe('Frequencies');
    expect(outputStat(results, '')).toContain('r = -0.033');
  });

  it('TEN-93: badges Shapiro-Wilk and Kruskal-Wallis instead of Frequencies', () => {
    expect(
      outputKind([
        {
          procedure: 'shapiro_wilk',
          summary: {
            table: [{ title: 'Test', columns: ['Statistic', 'Value'], rows: [['W', '0.98']] }],
          },
        },
      ])
    ).toBe('Shapiro-Wilk');
    expect(
      outputKind([
        {
          procedure: 'kruskal_wallis',
          summary: {
            table: [{ title: 'Groups', columns: ['Group', 'n'], rows: [['A', '10']] }],
          },
        },
      ])
    ).toBe('Kruskal-Wallis');
  });

  it('badges Correlation and keeps r on the key stat', () => {
    const results = [
      {
        procedure: 'correlation',
        summary: {
          line: 'Trust and Income: Pearson r = 0.012, p = 0.494, consistent with chance.',
          statistic: 'Trust and Income: Pearson r = 0.012, p = 0.494, consistent with chance.',
          table: [{ title: 'Correlations', columns: ['A', 'B'], rows: [['Trust', '0.012']] }],
        },
      },
    ];
    expect(outputKind(results)).toBe('Correlation');
    expect(outputStat(results, '')).toContain('r = 0.012');
  });

  it('reads a structured report answer when the summary line is missing', () => {
    const lead = resultLead('', [
      {
        procedure: 'mann_whitney_u',
        result: {
          report: {
            answer_from_result: true,
            answer: 'Score for Men and Women: U = 18, p = 0.040, r = 0.76, unlikely to be chance.',
          },
        },
      },
    ]);
    expect(lead).toContain('U = 18');
    expect(lead).toContain('r = 0.76');
  });

  it('keeps a chi-square finding that says what differs', () => {
    const lead = resultLead('', [
      {
        summary: {
          line: 'East stands out at 80.0% Yes against 40.0% to 44.0% elsewhere (adjusted residual 4.0).',
        },
      },
    ]);
    expect(lead).toContain('East stands out');
    expect(lead).toContain('80.0%');
    expect(lead.toLowerCase()).not.toContain('chi_square');
  });

  it.each([
    {
      name: 'awareness by gender',
      columnA: 'aware_brand',
      columnB: 'gender',
      labels: [
        { name: 'aware_brand', label: 'Awareness of Brand North' },
        { name: 'gender', label: 'Gender' },
      ],
      expected: 'Chi-square: Awareness of Brand North by Gender',
    },
    {
      name: 'trust by region',
      columnA: 'trust',
      columnB: 'region',
      labels: [
        { name: 'trust', label: 'Trust in the brand' },
        { name: 'region', label: 'Region' },
      ],
      expected: 'Chi-square: Trust in the brand by Region',
    },
    {
      name: 'preference by age',
      columnA: 'pref',
      columnB: 'age_band',
      labels: [
        { name: 'pref', label: 'Preferred coffee' },
        { name: 'age_band', label: 'Age band' },
      ],
      expected: 'Chi-square: Preferred coffee by Age band',
    },
  ])(
    'titles a chi_square card $name, not Expected counts and N more',
    ({ columnA, columnB, labels, expected }) => {
      const results = [
        {
          procedure: 'chi_square',
          request_body: { column_a: columnA, column_b: columnB },
          summary: {
            line: "χ²(1, N = 800) = 1.150, p = 0.354, Cramér's V = 0.040, consistent with chance.",
            statistic:
              "χ²(1, N = 800) = 1.150, p = 0.354, Cramér's V = 0.040, consistent with chance.",
            table: [
              { title: 'Observed', columns: ['A', 'B'], rows: [] },
              { title: 'Expected counts', columns: ['A', 'B'], rows: [] },
              { title: 'Column %', columns: ['A', 'B'], rows: [] },
              { title: 'Adjusted residuals', columns: ['A', 'B'], rows: [] },
            ],
          },
        },
      ];
      expect(outputTitle(results as never, results[0].summary.line, labels)).toBe(expected);
      expect(outputTitle(results as never, results[0].summary.line, labels)).not.toMatch(
        /Expected counts and \d+ more/i
      );
    }
  );

  it('drops raw R from a footnote sentence', () => {
    const text = guardUserText(
      'Ledger is 50.0%. Attaching package: survey. Calls: svydesign.default. masked from package:graphics.'
    );
    expect(text).toContain('50.0%');
    expect(text.toLowerCase()).not.toContain('svydesign');
    expect(text.toLowerCase()).not.toContain('attaching package');
    expect(text.toLowerCase()).not.toContain('masked from');
  });

  it('rewrites a column code that is followed by a comma', () => {
    expect(
      titledWithQuestion('item_a, item_b × seat', [
        { name: 'item_a', label: 'First brand' },
        { name: 'item_b', label: 'Second brand' },
        { name: 'seat', label: 'Role' },
      ])
    ).toBe('First brand, Second brand × Role');
  });

  it('drops a lead that says the table cannot be shown or cites another chat', () => {
    const lead = resultLead(
      "The table can't show inline. An earlier chat had a different funnel. Heard is 40.0% of the base."
    );
    expect(lead.toLowerCase()).not.toContain("can't show inline");
    expect(lead.toLowerCase()).not.toContain('earlier chat');
    expect(lead).toContain('40.0%');
  });

  it('opens a funnel output on that output', () => {
    expect(outputOpenHref('/flow/p/1', 'Funnel', 'run-1')).toBe(
      '/flow/p/1/report?pane=outputs&run=run-1'
    );
    expect(outputOpenHref('/flow/p/1', 'Crosstab', 'run-1')).toBe('/flow/p/1/tables');
    expect(
      outputRunIds([
        { procedure: 'frequencies', ok: true, result: { run_id: 'freq' } },
        { procedure: 'funnel', ok: true, result: { run_id: 'funnel' } },
      ])[0]
    ).toBe('funnel');
  });

  it('opens a pinned analysis on its slide', () => {
    expect(analysisSlideHref('/flow/p/1', 'run-1')).toBe('/flow/p/1/report?pane=slides&run=run-1');
    expect(analysisSlideHref('/flow/p/1')).toBe('/flow/p/1/report?pane=slides');
  });

  it('treats a finished client deck as a Report card, not Outputs', () => {
    const results = [
      {
        name: 'build_client_deck',
        procedure: 'build_client_deck',
        ok: true,
        result: {
          procedure: 'build_client_deck',
          status: 'complete',
          job_id: 'job-deck',
          run_id: 'job-deck',
          key: 'exports/excel/x/client-deck.pptx',
          exports: { key: 'exports/excel/x/client-deck.pptx', filename: 'client-deck.pptx' },
          n_slides: 38,
        },
      },
    ];
    expect(isClientDeckResult(results)).toBe(true);
    expect(outputKind(results)).toBe('Client deck');
    expect(outputCardReady({ status: 'ok', tool_results: results }, false)).toBe(true);
    expect(outputOpenHref('/flow/p/1', 'Client deck', 'job-deck')).toBe(
      '/flow/p/1/report?pane=slides'
    );
    expect(clientDeckReportHref('/flow/p/1')).toBe('/flow/p/1/report?pane=slides');
    expect(outputRunIds(results)[0]).toBe('job-deck');
  });

  it('TEN-253: lead drops base/weight footer and table-note meta copy', () => {
    const lead = resultLead(
      'Overall NPS is -24.8. Highest is Scotland & Wales at -3.0. ' +
        'Weight: Design weight; base = 800; effective base = 720 (90%); ' +
        '95% confidence level. weighted by Design weight',
      [
        {
          procedure: 'nps',
          summary: {
            line: 'Overall NPS is -24.8. Highest is Scotland & Wales at -3.0; lowest is London at -40.0.',
          },
        },
      ]
    );
    expect(lead).toContain('Overall NPS is -24.8');
    expect(lead).not.toMatch(/95%\s+confidence level/i);
    expect(lead).not.toMatch(/weighted by Design weight/i);
    expect(lead).not.toMatch(/Weight:\s*Design weight/i);

    const frequency = withoutStrayEnding(
      'Global Ledger leads at 31.3%. The table note gives the weight, the effective base, and the confidence level.'
    );
    expect(frequency).toContain('Global Ledger leads at 31.3%');
    expect(frequency).not.toMatch(/table note/i);
  });
});
