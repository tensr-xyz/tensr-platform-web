import {
  approvalTextAlreadyOnCard,
  approvedRunFailureMessage,
  chartsFromToolResults,
  collectOpenDatasetsFromTabs,
  deriveMessageUpdateFromLoopResponse,
  type AgentLoopResponse,
} from '@/lib/run-agent-loop';
import type { Tab } from '@/stores/tabs-store';
import { ViewType } from '@/stores/tabs-store';

describe('run-agent-loop client helpers', () => {
  it('collectOpenDatasetsFromTabs dedupes dataset ids across tabs', () => {
    const tabs: Tab[] = [
      {
        id: 'a',
        name: 'Sales',
        content: '',
        isDirty: false,
        type: ViewType.SPREADSHEET,
        data: { datasetId: '11111111-1111-4111-8111-111111111111' },
      },
      {
        id: 'b',
        name: 'Sales copy',
        content: '',
        isDirty: false,
        type: ViewType.SPREADSHEET,
        data: { datasetId: '11111111-1111-4111-8111-111111111111' },
      },
      {
        id: 'c',
        name: 'Costs',
        content: '',
        isDirty: false,
        type: ViewType.SPREADSHEET,
        data: { datasetId: '22222222-2222-4222-8222-222222222222' },
      },
    ];

    expect(collectOpenDatasetsFromTabs(tabs)).toEqual([
      {
        dataset_id: '11111111-1111-4111-8111-111111111111',
        label: 'Sales',
        filename: 'Sales',
      },
      {
        dataset_id: '22222222-2222-4222-8222-222222222222',
        label: 'Costs',
        filename: 'Costs',
      },
    ]);
  });

  it('does not duplicate identical clarification answer and questions', () => {
    const response: AgentLoopResponse = {
      status: 'clarification',
      mode: 'plan',
      answer_markdown: 'Could you specify the analysis (or columns) you want me to use?',
      clarification_questions: ['Could you specify the analysis (or columns) you want me to use?'],
    };

    const patch = deriveMessageUpdateFromLoopResponse(response, {
      triggerMessage: 'find what predicts points',
      datasetId: null,
    });

    const content = patch.content ?? '';
    expect(content).toBe('Could you specify the analysis (or columns) you want me to use?');
    expect(content.match(/Could you specify/g)?.length).toBe(1);
  });

  it('deriveMessageUpdateFromLoopResponse maps clarification status', () => {
    const response: AgentLoopResponse = {
      status: 'clarification',
      mode: 'agent',
      answer_markdown: 'Which column?',
      clarification_questions: ['Age or PTS?'],
    };

    const patch = deriveMessageUpdateFromLoopResponse(response, {
      triggerMessage: 'correlate columns',
      datasetId: '11111111-1111-4111-8111-111111111111',
    });

    expect(patch.content).toContain('Which column?');
    expect(patch.content).toContain('Age or PTS?');
    expect(patch.isStreaming).toBe(false);
  });

  it('deriveMessageUpdateFromLoopResponse maps awaiting_approval to agent_tool_approval', () => {
    const response: AgentLoopResponse = {
      status: 'awaiting_approval',
      mode: 'plan',
      answer_markdown: 'Plan: run t-test',
      staged_dataset_ids: ['ds-staged'],
      pending_approvals: [
        {
          tool_call_id: 'call_1',
          name: 'run_analysis',
          args: { analysis_type: 'ttest_independent' },
          rationale: 'Compare groups',
          why_this_test: 'Independent groups t-test',
        },
      ],
    };

    const patch = deriveMessageUpdateFromLoopResponse(response, {
      triggerMessage: 't-test Age by group',
      datasetId: '11111111-1111-4111-8111-111111111111',
    });

    expect(patch.pendingAction?.kind).toBe('agent_tool_approval');
    if (patch.pendingAction?.kind === 'agent_tool_approval') {
      expect(patch.pendingAction.toolCallId).toBe('call_1');
      expect(patch.pendingAction.whyThisTest).toBe('Independent groups t-test');
      expect(patch.pendingAction.pipelineSteps).toBeUndefined();
      expect(patch.pendingAction.stagedDatasetIds).toEqual(['ds-staged']);
    }
  });

  it('maps multi-step pipeline approval onto pipelineSteps', () => {
    const response: AgentLoopResponse = {
      status: 'awaiting_approval',
      mode: 'plan',
      answer_markdown: 'Plan (3 steps — one approval)',
      pipeline: true,
      approval_batch: true,
      pending_approvals: [
        {
          tool_call_id: 's1',
          name: 'data_edit',
          args: { spec: { op: 'filter' } },
          rationale: 'Exclude actives',
          why_this_test: 'Apply churn definition',
        },
        {
          tool_call_id: 's2',
          name: 'run_analysis',
          args: { analysis_type: 'descriptives' },
          rationale: 'Normality screen',
          why_this_test: 'Check distributions',
        },
        {
          tool_call_id: 's3',
          name: 'run_analysis',
          args: { analysis_type: 'logistic_regression' },
          rationale: 'Drivers model',
          why_this_test: 'Logistic regression',
        },
      ],
    };

    const patch = deriveMessageUpdateFromLoopResponse(response, {
      triggerMessage: "find what's driving churn",
      datasetId: '11111111-1111-4111-8111-111111111111',
    });

    expect(patch.pendingAction?.kind).toBe('agent_tool_approval');
    if (patch.pendingAction?.kind === 'agent_tool_approval') {
      expect(patch.pendingAction.pipelineSteps).toHaveLength(3);
      expect(patch.pendingAction.pipelineSteps?.[2].name).toBe('run_analysis');
    }
  });

  it('copies recode coverage_line onto the approval card payload', () => {
    const response: AgentLoopResponse = {
      status: 'awaiting_approval',
      mode: 'plan',
      answer_markdown: 'Plan: recode Pos',
      pending_approvals: [
        {
          tool_call_id: 'call_recode',
          name: 'data_edit',
          args: { operation: 'recode' },
          rationale: 'Collapse Pos into PosGroup',
          why_this_test: 'Two role groups for ANOVA',
          coverage_line: '1 value not covered: SF-PF (1 row)',
        },
      ],
    };

    const patch = deriveMessageUpdateFromLoopResponse(response, {
      triggerMessage: 'recode Pos then ANOVA',
      datasetId: '11111111-1111-4111-8111-111111111111',
    });

    expect(patch.pendingAction?.kind).toBe('agent_tool_approval');
    if (patch.pendingAction?.kind === 'agent_tool_approval') {
      expect(patch.pendingAction.coverageLine).toBe('1 value not covered: SF-PF (1 row)');
    }
    expect(patch.thinkingLines).toBeUndefined();
    expect(patch.isStreaming).toBe(false);
  });

  it('clears thinkingLines on clarification, approval, and completed answers', () => {
    const clarification = deriveMessageUpdateFromLoopResponse(
      {
        status: 'clarification',
        mode: 'agent',
        answer_markdown: 'Which columns?',
        clarification_questions: ['Which columns?'],
      },
      { triggerMessage: 'use the two COHS subscales', datasetId: null }
    );
    expect(clarification.thinkingLines).toBeUndefined();
    expect(clarification.isStreaming).toBe(false);

    const done = deriveMessageUpdateFromLoopResponse(
      { status: 'ok', mode: 'agent', answer_markdown: 'Odds ratio 0.59' },
      { triggerMessage: 'give me odds ratios', datasetId: null }
    );
    expect(done.thinkingLines).toBeUndefined();
    expect(done.isStreaming).toBe(false);
  });

  it('keeps lastFittedModel on the chat message so follow-ups inherit the spec', () => {
    const spec = {
      analysis_type: 'logistic_regression',
      request_body: {
        dependent: 'Full_retention',
        independents: ['Interval', 'Pay', 'Total_approvals'],
        reference_levels: { Interval: 'short', Pay: 'low' },
      },
    };
    const patch = deriveMessageUpdateFromLoopResponse(
      {
        status: 'ok',
        mode: 'agent',
        answer_markdown: `Fitted.\n<!-- tensr_last_model:${JSON.stringify(spec)} -->`,
        tool_results: [
          {
            name: 'run_analysis',
            result: { ok: true, last_fitted_model: spec },
          },
        ],
      },
      { triggerMessage: 'interaction logistic', datasetId: null }
    );
    expect(patch.lastFittedModel).toEqual(spec);
    expect(patch.content).toBe('Fitted.');
    expect(patch.thinkingLines).toBeUndefined();
  });

  it('keeps export files as keys and leaves the signed URL out of the message', () => {
    const secret =
      'https://bucket.s3.amazonaws.com/exports/excel/abc/banner.xlsx?X-Amz-Security-Token=secret';
    const patch = deriveMessageUpdateFromLoopResponse(
      {
        status: 'ok',
        mode: 'agent',
        answer_markdown: 'Exported banner.xlsx and tracker.sps.',
        tool_results: [
          {
            name: 'run_analysis',
            downloads: [
              {
                filename: 'banner.xlsx',
                url: secret,
                expires: 1700000000,
                key: 'exports/excel/abc/banner.xlsx',
              },
            ],
          } as never,
        ],
      },
      { triggerMessage: 'Export everything.', datasetId: null }
    );
    expect(patch.content).not.toContain('X-Amz-');
    expect(patch.content).not.toContain('amazonaws.com');
    expect(patch.fileDownloads).toEqual([
      { filename: 'banner.xlsx', key: 'exports/excel/abc/banner.xlsx', expires: 1700000000 },
    ]);
    expect(JSON.stringify(patch.fileDownloads)).not.toContain('X-Amz-');
  });

  it('approvedRunFailureMessage flags an approved run that did not complete', () => {
    expect(
      approvedRunFailureMessage({ status: 'ok', mode: 'plan', answer_markdown: 'Done.' })
    ).toBe(null);
    expect(
      approvedRunFailureMessage({
        status: 'clarification',
        mode: 'plan',
        answer_markdown: 'Which?',
      })
    ).toBe(null);
    expect(approvedRunFailureMessage({ status: 'awaiting_approval', mode: 'plan' })).toBe(null);
    expect(
      approvedRunFailureMessage({
        status: 'error',
        mode: 'plan',
        answer_markdown: 'Regression failed: PTS has no variance.',
      })
    ).toBe('Regression failed: PTS has no variance.');
    expect(approvedRunFailureMessage({ status: 'llm_unavailable', mode: 'plan' })).toBe(
      'The run did not complete.'
    );
    expect(
      approvedRunFailureMessage({
        status: 'clarification',
        mode: 'plan',
        pipeline_halted: true,
        failed_step_index: 2,
        answer_markdown: 'Step 3 of 5 (`run_analysis`) failed: secondary_dataset_id is required.',
      })
    ).toBe('Step 3 of 5 (`run_analysis`) failed: secondary_dataset_id is required.');
  });

  it('chartsFromToolResults collects chart payloads', () => {
    const charts = chartsFromToolResults([
      {
        name: 'read_data',
        result: {
          chart: {
            kind: 'bar',
            title: 'Revenue',
            x_label: 'Region',
            y_label: 'Sum',
            categories: ['North'],
            values: [10],
          },
        },
      },
    ]);

    expect(charts).toHaveLength(1);
    expect(charts[0]?.title).toBe('Revenue');
  });

  it.each([
    {
      name: 'run_data_quality_scan',
      result: {
        charts: [
          {
            kind: 'bar_horizontal',
            title: 'Missing patterns',
            x_label: 'Respondents',
            y_label: 'Blank on',
            categories: ['Visit frequency', 'Brand trust'],
            series: [{ name: 'Respondents', values: [40, 28] }],
          },
          {
            kind: 'bar_grouped',
            title: 'Blank questions per respondent',
            x_label: 'Blank questions',
            y_label: 'Respondents',
            categories: ['0', '1', '2'],
            series: [{ name: 'Respondents', values: [120, 40, 20] }],
          },
        ],
      },
    },
    {
      name: 'run_data_quality_scan',
      result: {
        report: {
          charts: [
            {
              kind: 'bar_horizontal',
              title: 'Missing patterns',
              x_label: 'Respondents',
              y_label: 'Blank on',
              categories: ['Awareness'],
              series: [{ name: 'Respondents', values: [15] }],
            },
          ],
        },
      },
    },
    {
      name: 'run_data_quality_scan',
      result: {
        chart: {
          kind: 'bar_grouped',
          title: 'Blank questions per respondent',
          x_label: 'Blank questions',
          y_label: 'Respondents',
          categories: ['0', '3'],
          series: [{ name: 'Respondents', values: [90, 10] }],
        },
        charts: [
          {
            kind: 'bar_grouped',
            title: 'Blank questions per respondent',
            x_label: 'Blank questions',
            y_label: 'Respondents',
            categories: ['0', '3'],
            series: [{ name: 'Respondents', values: [90, 10] }],
          },
        ],
      },
    },
  ])('chartsFromToolResults reads charts arrays from quality scans %#', entry => {
    const charts = chartsFromToolResults([entry]);
    expect(charts.length).toBeGreaterThanOrEqual(1);
    expect(charts.every(chart => typeof chart.title === 'string' && chart.title.length > 0)).toBe(
      true
    );
  });

  describe('chart de-duplication', () => {
    const bar = (title: string, categories: string[], values: number[]) => ({
      kind: 'bar',
      title,
      x_label: 'Group',
      y_label: 'Share',
      categories,
      values,
    });

    it.each([
      [bar('Satisfaction by Source', ['A', 'B'], [41, 33.5])],
      [bar('Spend by region', ['N', 'S', 'E', 'W'], [1, 2, 3, 4])],
      [bar('One bar', ['Only'], [100])],
    ])('draws a repeated chart once (%#)', chart => {
      const charts = chartsFromToolResults([
        { name: 'run_analysis', result: { chart: { ...chart } } },
        { name: 'run_analysis', result: { chart: { ...chart } } },
      ]);
      expect(charts).toHaveLength(1);
    });

    it('keeps charts that differ in title or figures', () => {
      const charts = chartsFromToolResults([
        { name: 'run_analysis', result: { chart: bar('Same title', ['A', 'B'], [1, 2]) } },
        { name: 'run_analysis', result: { chart: bar('Same title', ['A', 'B'], [1, 3]) } },
        { name: 'run_analysis', result: { chart: bar('Other title', ['A', 'B'], [1, 2]) } },
      ]);
      expect(charts).toHaveLength(3);
    });
  });

  it('keeps the v2 approval sentence on the card only', () => {
    const plan =
      'Waiting for approval:\nPlan\n1. compute (Q1_top2, IF(Q1_Satisfaction >= 4, 1, 0))';
    const patch = deriveMessageUpdateFromLoopResponse(
      {
        status: 'awaiting_approval',
        mode: 'agent',
        answer_markdown: plan,
        pending_approvals: { batch: [{ id: 's1' }], mac: 'abc' },
      },
      { triggerMessage: 'Save Q1_top2', datasetId: '11111111-1111-4111-8111-111111111111' }
    );
    expect(patch.content).toBe('');
    expect(patch.pendingAction?.kind).toBe('agent_tool_approval');
    if (patch.pendingAction?.kind === 'agent_tool_approval') {
      expect(patch.pendingAction.rationale).toBe(plan);
    }
  });

  it('hides the bubble when it repeats the approval card', () => {
    const plan =
      'Waiting for approval:\nPlan\n1. compute (Q1_top2, IF(Q1_Satisfaction >= 4, 1, 0))';
    expect(approvalTextAlreadyOnCard(plan, plan)).toBe(true);
    expect(approvalTextAlreadyOnCard('Plan: run t-test', 'Compare groups')).toBe(false);
  });
});
