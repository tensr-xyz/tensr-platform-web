import {
  changeOffersSeeDropped,
  chatRunFinishedWhileAway,
  chatTurnChangesFromToolResults,
  chatTurnUndoTarget,
  clarificationOptionsFromTurn,
  questionWithoutOptionsLine,
  turnOffersNextSteps,
  formatChatTurnChangesHeadline,
  notifyChatRunFinished,
  numberedNextStepsFromTurn,
  resolveNumberedNextStep,
  serverDecidedNextSteps,
  serverNextSteps,
  summarizeChatSteps,
} from './chat-turn-parity';

describe('summarizeChatSteps', () => {
  it('builds a Ran N steps headline with the first highlights', () => {
    expect(
      summarizeChatSteps([
        'Read the open file',
        'Checked Levene',
        'Ran one-way ANOVA',
        'Created output',
      ])
    ).toBe('Ran 4 steps · Read the open file · Checked Levene · Ran one-way ANOVA');
  });

  it('returns empty when there are no steps', () => {
    expect(summarizeChatSteps([])).toBe('');
  });
});

describe('numberedNextStepsFromTurn', () => {
  it('returns up to three numbered prompts after an analysis', () => {
    const steps = numberedNextStepsFromTurn({
      toolResults: [
        {
          name: 'run_analysis',
          args: { analysis_type: 'anova_oneway' },
          result: { ok: true },
        },
      ],
      hasOutput: true,
      columnLabels: ['Satisfaction', 'Brand', 'Region'],
    });
    expect(steps).toHaveLength(3);
    expect(steps.map(step => step.n)).toEqual([1, 2, 3]);
    expect(steps[0]?.label).toBe('Explain this result');
    expect(steps[1]?.label).toBe('Split by Brand');
    expect(steps[1]?.prompt).toContain('Brand');
    expect(steps.some(step => step.label === 'Add to the report')).toBe(true);
  });

  it('does not offer Split by a timestamp or id column', () => {
    const steps = numberedNextStepsFromTurn({
      toolResults: [
        {
          name: 'run_analysis',
          procedure: 'build_client_deck',
          result: { ok: false, procedure: 'build_client_deck' },
        },
      ],
      columnLabels: ['Response ID', 'Submitted On', 'Brand', 'Region'],
    });
    expect(steps.some(step => /Submitted On|Response ID/i.test(step.label))).toBe(false);
    expect(steps.some(step => step.label === 'Split by Region')).toBe(true);
    expect(steps.find(step => step.label === 'Split by Region')?.prompt).toBe(
      'Split the same analysis by Region.'
    );
  });

  it.each([
    {
      name: 'analysis with output',
      opts: {
        toolResults: [
          {
            name: 'run_analysis',
            args: { analysis_type: 'banner_table' },
            result: { ok: true },
          },
        ],
        hasOutput: true,
        columnLabels: ['Title', 'Market'],
        hasReportPins: true,
      },
    },
    {
      name: 'report already pinned',
      opts: {
        toolResults: [],
        hasOutput: true,
        hasReportDocument: true,
        columnLabels: ['Reach'],
      },
    },
    {
      name: 'frequencies only',
      opts: {
        toolResults: [
          {
            name: 'run_analysis',
            args: { analysis_type: 'frequencies' },
            result: { ok: true },
          },
        ],
        hasOutput: true,
        columnLabels: ['Age band'],
      },
    },
  ])('Can ask never gets write next-step chips ($name)', ({ opts }) => {
    const steps = numberedNextStepsFromTurn({ ...opts, askOnly: true });
    const labels = steps.map(step => step.label);
    expect(labels).not.toContain('Add to the report');
    expect(labels).not.toContain('Board version (5 slides)');
    expect(labels).not.toContain('Short version');
    expect(labels).not.toContain('Add to a banner book');
    expect(labels.some(label => /explain|check|cut|another/i.test(label))).toBe(true);
  });

  it('Can ask refusal turns do not pad Explain/Check chips', () => {
    // Mirrors agent-thread nextStepsForResult: empty server list + refusal → no fillers.
    expect(serverDecidedNextSteps([])).toEqual([]);
  });

  it('offers a change summary after a data edit', () => {
    const steps = numberedNextStepsFromTurn({
      toolResults: [
        {
          name: 'data_edit',
          args: { operation: 'recode', dataset_id: 'parent' },
          result: {
            ok: true,
            executed: true,
            operation: 'recode',
            answer_markdown: 'Recoded **Age** into bands.',
            parent_dataset_id: 'parent',
            derived_dataset_id: 'child',
          },
        },
      ],
    });
    expect(steps).toHaveLength(3);
    expect(steps.some(step => step.label === 'Summarise what changed')).toBe(true);
  });

  it('keeps edit chips when the project already has a report (no stale deck prompts)', () => {
    const steps = numberedNextStepsFromTurn({
      hasReportPins: true,
      toolResults: [
        {
          name: 'data_edit',
          args: { operation: 'recode', dataset_id: 'parent' },
          result: {
            ok: true,
            executed: true,
            operation: 'recode',
            answer_markdown: 'New variable visit_group from Visit frequency.',
            parent_dataset_id: 'parent',
            derived_dataset_id: 'child',
          },
        },
      ],
    });
    expect(steps).toHaveLength(3);
    expect(steps.map(step => step.label)).not.toContain('Board version (5 slides)');
    expect(steps.some(step => step.label === 'Summarise what changed')).toBe(true);
    expect(steps.some(step => step.label === 'Check the bases')).toBe(true);
  });

  it('pads to three next steps after a plain reply', () => {
    const steps = numberedNextStepsFromTurn({
      hasOutput: false,
      steps: ['Reading the request'],
    });
    expect(steps).toHaveLength(3);
    expect(steps.map(step => step.n)).toEqual([1, 2, 3]);
    expect(steps[0]?.label).toBe('What should I check next?');
  });

  it('offers board / short / audience reshape when the report has pins', () => {
    const steps = numberedNextStepsFromTurn({
      hasReportPins: true,
    });
    expect(steps.map(step => step.label)).toEqual([
      'Board version (5 slides)',
      'Short version',
      'Refine for an audience',
    ]);
    expect(steps[0]?.prompt).toMatch(/5 slide/i);
  });

  it('offers reshape after a client deck fills the report', () => {
    const steps = numberedNextStepsFromTurn({
      toolResults: [
        {
          name: 'build_client_deck',
          args: {},
          result: { ok: true, procedure: 'build_client_deck', report_pages: 12 },
        },
      ],
    });
    expect(steps.map(step => step.label)).toEqual([
      'Board version (5 slides)',
      'Short version',
      'Refine for an audience',
    ]);
  });

  it('TEN-96 C3: a conjoint turn never offers Board / Short even when the project has a report', () => {
    for (const toolResults of [
      [
        {
          name: 'conjoint_mnl' as const,
          args: {},
          result: { ok: true, procedure: 'conjoint_mnl' },
        } as { name: 'conjoint_mnl'; args: object; result: object },
      ],
      [
        {
          name: 'run_operations' as const,
          procedure: 'conjoint_mnl',
          args: {},
          result: { ok: false, procedure: 'conjoint_mnl' },
        } as { name: 'run_operations'; args: object; result: object; procedure: string },
      ],
    ]) {
      const steps = numberedNextStepsFromTurn({
        hasReportPins: true,
        hasReportDocument: true,
        hasOutput: true,
        toolResults,
        columnLabels: ['Brand', 'Price'],
      });
      const labels = steps.map(step => step.label);
      expect(labels).not.toContain('Board version (5 slides)');
      expect(labels).not.toContain('Short version');
    }
  });

  it('TEN-276: a single table turn never offers Board / Short even when the project has a report', () => {
    for (const toolResults of [
      [
        {
          name: 'run_analysis' as const,
          args: { analysis_type: 'banner_table' },
          result: { ok: true, analysis_type: 'banner_table' },
        },
      ],
      [
        {
          name: 'run_operations' as const,
          args: { procedure: 'banner_table' },
          result: { ok: true, procedure: 'banner_table' },
        },
      ],
      [
        {
          name: 'run_operations' as const,
          procedure: 'frequencies',
          args: {},
          result: { ok: true, procedure: 'frequencies' },
        } as { name: 'run_operations'; args: object; result: object; procedure: string },
      ],
      // TEN-241: v2 lands the procedure as the tool name (not run_analysis wrapper).
      [
        {
          name: 'banner_table' as const,
          args: {},
          result: { ok: true, procedure: 'banner_table' },
        } as { name: 'banner_table'; args: object; result: object },
      ],
      [
        {
          name: 'run_analysis' as const,
          args: {},
          result: { ok: true, procedure: 'standout_stats' },
        },
      ],
    ]) {
      const steps = numberedNextStepsFromTurn({
        hasReportPins: true,
        hasReportDocument: true,
        hasOutput: true,
        toolResults,
        columnLabels: ['Market', 'Age'],
      });
      const labels = steps.map(step => step.label);
      expect(labels).not.toContain('Board version (5 slides)');
      expect(labels).not.toContain('Short version');
      expect(
        labels.some(label => label === 'Explain this result' || label === 'Add to the report')
      ).toBe(true);
    }
  });
});

describe('serverNextSteps', () => {
  it('numbers the steps the server chose and drops unusable rows', () => {
    const steps = serverNextSteps([
      { label: 'Merge small answers into Other', prompt: 'Merge the small answers at 5% or less.' },
      { label: '  ', prompt: 'no label' },
      { label: 'Merge small answers into Other', prompt: 'duplicate label' },
      { label: "Set don't know as missing", prompt: "Set don't know as missing." },
      null,
      { label: 'Hide open-end text columns', prompt: 'Hide the open-end text columns.' },
      { label: 'Fourth', prompt: 'Not shown, three at most.' },
    ]);
    expect(steps.map(step => step.n)).toEqual([1, 2, 3]);
    expect(steps.map(step => step.label)).toEqual([
      'Merge small answers into Other',
      "Set don't know as missing",
      'Hide open-end text columns',
    ]);
  });

  it('returns nothing for a missing or malformed list so the client falls back', () => {
    expect(serverNextSteps(undefined)).toEqual([]);
    expect(serverNextSteps('steps')).toEqual([]);
    expect(serverNextSteps([{ label: 'Only a label' }])).toEqual([]);
  });

  it('resolves a typed number to the server prompt', () => {
    const steps = serverNextSteps([
      { label: 'One', prompt: 'Do one.' },
      { label: 'Two', prompt: 'Do two.' },
    ]);
    expect(resolveNumberedNextStep('2', steps)).toBe('Do two.');
  });
});

describe('prep edits count as chat edits', () => {
  it.each([
    'clear_missing_value',
    'relabel_other',
    'complete_cases_filter',
    'split_sample',
    'hide_empty_end_categories',
    'remove_cut_off_labels',
    'filter_from_answers',
    'filter_question_by_question',
    'reorder_variables',
  ])('lists %s in the change list', operation => {
    const changes = chatTurnChangesFromToolResults([
      {
        name: 'data_edit',
        args: { operation },
        result: { ok: true, executed: true, operation, answer_markdown: 'Done.' },
      },
    ]);
    expect(changes).toHaveLength(1);
    expect(changes[0]?.operation).toBe(operation);
  });
});

describe('resolveNumberedNextStep', () => {
  const steps = numberedNextStepsFromTurn({
    toolResults: [{ name: 'run_analysis', args: { analysis_type: 'frequencies' }, result: {} }],
    columnLabels: ['Region'],
  });

  it('expands a lone number into the matching prompt', () => {
    expect(resolveNumberedNextStep('1', steps)).toBe(steps[0]?.prompt);
    expect(resolveNumberedNextStep('2.', steps)).toBe(steps[1]?.prompt);
    expect(resolveNumberedNextStep('3)', steps)).toBe(steps[2]?.prompt);
  });

  it('leaves ordinary messages alone', () => {
    expect(resolveNumberedNextStep('1 more table', steps)).toBeNull();
    expect(resolveNumberedNextStep('hello', steps)).toBeNull();
  });
});

describe('chatTurnChangesFromToolResults', () => {
  it('lists data edits with previous and current dataset ids', () => {
    const changes = chatTurnChangesFromToolResults([
      {
        name: 'data_edit',
        args: { dataset_id: 'v0', operation: 'recode' },
        result: {
          ok: true,
          executed: true,
          operation: 'recode',
          answer_markdown: 'Recoded **Age** into bands.',
          parent_dataset_id: 'v0',
          derived_dataset_id: 'v1',
        },
      },
      {
        name: 'run_analysis',
        args: { analysis_type: 'frequencies' },
        result: { ok: true },
      },
    ]);
    expect(changes).toEqual([
      {
        label: 'Recoded Age into bands.',
        operation: 'recode',
        previousDatasetId: 'v0',
        currentDatasetId: 'v1',
      },
    ]);
    expect(chatTurnUndoTarget(changes)).toEqual({
      previousDatasetId: 'v0',
      currentDatasetId: 'v1',
    });
  });

  it('reads parent ids from slim stream payloads and marks row drops', () => {
    const changes = chatTurnChangesFromToolResults([
      {
        name: 'data_edit',
        parent_dataset_id: 'v0',
        derived_dataset_id: 'v1',
        result: {
          ok: true,
          executed: true,
          operation: 'filter_apply',
          answer_markdown: 'Removed 12 respondents (name contains "test").',
          derived_dataset_id: 'v1',
          derived: { dataset_id: 'v1', parent_dataset_id: 'v0' },
        },
      } as never,
    ]);
    expect(changes).toEqual([
      {
        label: 'Removed 12 respondents (name contains "test").',
        operation: 'filter_apply',
        previousDatasetId: 'v0',
        currentDatasetId: 'v1',
        seeDropped: true,
      },
    ]);
    expect(changeOffersSeeDropped(changes[0]!)).toBe(true);
  });

  it('lists a v2 recode named by procedure (slim / history shape)', () => {
    const changes = chatTurnChangesFromToolResults([
      {
        name: 'recode',
        procedure: 'recode',
        derived_dataset_id: 'v1',
        parent_dataset_id: 'v0',
        result: {
          ok: true,
          executed: true,
          operation: 'recode',
          answer_markdown: 'Recoded profession into two groups.',
          derived_dataset_id: 'v1',
          parent_dataset_id: 'v0',
        },
      } as never,
    ]);
    expect(changes).toEqual([
      {
        label: 'Recoded profession into two groups.',
        operation: 'recode',
        previousDatasetId: 'v0',
        currentDatasetId: 'v1',
      },
    ]);
  });

  it('lists lineage-only entries when result is missing', () => {
    const changes = chatTurnChangesFromToolResults([
      {
        name: 'recode',
        derived_dataset_id: 'child',
        parent_dataset_id: 'parent',
        args: { analysis_type: 'recode', operation: 'recode' },
      } as never,
    ]);
    expect(changes).toEqual([
      {
        label: 'Recode',
        operation: 'recode',
        previousDatasetId: 'parent',
        currentDatasetId: 'child',
      },
    ]);
  });

  it('does not list a failed edit as saved when the stream kept lineage ids', () => {
    const unknown = chatTurnChangesFromToolResults([
      {
        ok: false,
        name: 'run_analysis',
        procedure: 'data_edit',
        analysis_type: 'data_edit',
        error: "Unknown procedure 'data_edit'.",
        summary: { line: "Unknown procedure 'data_edit'.", ok: false, procedure: 'data_edit' },
      } as never,
    ]);
    expect(unknown).toEqual([]);
    expect(formatChatTurnChangesHeadline(unknown)).toBe('');

    const refusedWeight = chatTurnChangesFromToolResults([
      {
        ok: false,
        name: 'run_analysis',
        procedure: 'set_active_weight',
        analysis_type: 'set_active_weight',
        error: 'design_weight is a weight and cannot be used as column',
        summary: {
          line: 'design_weight is a weight and cannot be used as column',
          ok: false,
          procedure: 'set_active_weight',
        },
      } as never,
    ]);
    expect(refusedWeight).toEqual([]);
    expect(formatChatTurnChangesHeadline(refusedWeight)).toBe('');
  });

  it('does not list a failed edit that still carries a saved id', () => {
    expect(
      chatTurnChangesFromToolResults([
        {
          name: 'data_edit',
          error: 'The edit failed.',
          derived_dataset_id: 'v-partial',
          result: {
            ok: false,
            executed: false,
            operation: 'recode',
            error: 'The edit failed.',
            derived_dataset_id: 'v-partial',
          },
        },
      ])
    ).toEqual([]);
  });

  it('skips refused edits', () => {
    expect(
      chatTurnChangesFromToolResults([
        {
          name: 'data_edit',
          result: { ok: false, refused: true, answer_markdown: 'No.' },
        },
      ])
    ).toEqual([]);
  });

  it('lists a rake as new weight + file version switched', () => {
    const changes = chatTurnChangesFromToolResults([
      {
        name: 'run_analysis',
        args: { analysis_type: 'rake', dataset_id: 'parent' },
        result: {
          ok: true,
          analysis_type: 'rake',
          derived_dataset_id: 'child',
          parent_dataset_id: 'parent',
          weight_vector: {
            column: 'rake_weight',
            diagnostics: { weight_label: 'Raked weight' },
          },
        },
      },
    ]);
    expect(changes).toEqual([
      {
        label: 'New weight: Raked weight',
        operation: 'rake',
        previousDatasetId: 'parent',
        currentDatasetId: 'child',
      },
      {
        label: 'File version switched',
        operation: 'rake',
        previousDatasetId: 'parent',
        currentDatasetId: 'child',
      },
    ]);
    expect(chatTurnUndoTarget(changes)).toEqual({
      previousDatasetId: 'parent',
      currentDatasetId: 'child',
    });
  });

  it('lists a slim rake lineage row without stripping ids', () => {
    const changes = chatTurnChangesFromToolResults([
      {
        name: 'run_analysis',
        procedure: 'rake',
        derived_dataset_id: 'child',
        parent_dataset_id: 'parent',
        result: {
          ok: true,
          operation: 'rake',
          derived_dataset_id: 'child',
          parent_dataset_id: 'parent',
          active_weight_label: 'Raked weight',
          answer_markdown: 'New weight: Raked weight',
        },
      } as never,
    ]);
    expect(changes.map(change => change.label)).toEqual([
      'New weight: Raked weight',
      'File version switched',
    ]);
  });

  it('does not claim a saved version when rake ran out of time (TEN-98 C1)', () => {
    const changes = chatTurnChangesFromToolResults([
      {
        name: 'run_analysis',
        procedure: 'rake',
        derived_dataset_id: 'child',
        parent_dataset_id: 'parent',
        result: {
          ok: true,
          operation: 'rake',
          derived_dataset_id: 'child',
          parent_dataset_id: 'parent',
          active_weight_label: 'Raked weight',
          answer_markdown: 'That analysis ran out of time. Ask again with a smaller subset.',
        },
      } as never,
      {
        name: 'run_analysis',
        procedure: 'rake',
        result: {
          ok: false,
          error: 'Task timed out after 29.00 seconds',
          derived_dataset_id: 'orphan',
          parent_dataset_id: 'parent',
        },
      } as never,
    ]);
    expect(changes).toEqual([]);
    expect(formatChatTurnChangesHeadline(changes)).toBe('');
  });

  it('formats the Paper 9e changes headline', () => {
    const changes = chatTurnChangesFromToolResults([
      {
        name: 'data_edit',
        result: {
          ok: true,
          answer_markdown: 'Recoded Age.',
          parent_dataset_id: 'v0',
          derived_dataset_id: 'v1',
        },
      },
      {
        name: 'data_edit',
        result: {
          ok: true,
          answer_markdown: 'Dropped test rows.',
          parent_dataset_id: 'v1',
          derived_dataset_id: 'v2',
        },
      },
    ]);
    expect(formatChatTurnChangesHeadline(changes)).toBe('2 changes · saved as a new version');
    expect(formatChatTurnChangesHeadline(changes, { versionLabel: 7 })).toBe(
      '2 changes · saved as version 7'
    );
    expect(formatChatTurnChangesHeadline(changes.slice(0, 1))).toBe(
      '1 change · saved as a new version'
    );
  });
});

describe('notifyChatRunFinished', () => {
  it('notifies only for a long run while the tab is hidden', () => {
    const shown: string[] = [];
    const startedAt = 1_000;
    expect(
      notifyChatRunFinished({
        title: 'Tensr finished a chat reply',
        body: 'Satisfaction differs by brand.',
        hidden: true,
        startedAt,
        now: startedAt + 9_000,
        notify: title => {
          shown.push(title);
        },
      })
    ).toBe(true);
    expect(shown).toEqual(['Tensr finished a chat reply']);
    expect(
      chatRunFinishedWhileAway({
        hidden: true,
        startedAt,
        now: startedAt + 9_000,
      })
    ).toBe(true);

    expect(
      notifyChatRunFinished({
        title: 'Tensr finished a chat reply',
        hidden: true,
        startedAt,
        now: startedAt + 1_000,
        notify: title => {
          shown.push(title);
        },
      })
    ).toBe(false);

    expect(
      notifyChatRunFinished({
        title: 'Tensr finished a chat reply',
        hidden: false,
        startedAt,
        now: startedAt + 9_000,
        notify: title => {
          shown.push(title);
        },
      })
    ).toBe(false);
  });
});

describe('serverDecidedNextSteps', () => {
  it('keeps an empty list the server sent, so a how-to answer shows no deck chips', () => {
    expect(serverDecidedNextSteps([])).toEqual([]);
    // Malformed rows only: the server still decided, and nothing usable is left.
    expect(serverDecidedNextSteps([{ label: 'No prompt' }])).toEqual([]);
  });

  it('numbers what the server chose', () => {
    expect(
      serverDecidedNextSteps([
        { label: 'Show me', prompt: 'Show me how to do that in Tensr, step by step.' },
        { label: 'Do it for me on this table', prompt: 'Do that for me on the table I have open.' },
      ])
    ).toEqual([
      { n: 1, label: 'Show me', prompt: 'Show me how to do that in Tensr, step by step.' },
      {
        n: 2,
        label: 'Do it for me on this table',
        prompt: 'Do that for me on the table I have open.',
      },
    ]);
  });

  it.each([undefined, null, 'steps', { label: 'x' }])(
    'returns null when no list came, so the app picks from the turn (%p)',
    raw => {
      expect(serverDecidedNextSteps(raw)).toBeNull();
    }
  );
});

describe('TEN-168: a question offers its options, not next steps', () => {
  it.each([
    ['clarification', false],
    ['awaiting_approval', false],
    ['ok', true],
    [undefined, true],
  ])('turnOffersNextSteps(%s) is %s', (status, expected) => {
    expect(turnOffersNextSteps(status)).toBe(expected);
  });

  it.each([
    [
      ['Main reason only', 'Every reason mentioned'],
      ['Main reason only', 'Every reason mentioned'],
    ],
    [
      ['Raked weight', ' Design  weight ', 'No weight', 'raked weight'],
      ['Raked weight', 'Design weight', 'No weight'],
    ],
    [['Only one'], []],
    [['', 'x'.repeat(120), 'Fine'], []],
  ])('clarificationOptionsFromTurn cleans %j', (options, expected) => {
    expect(
      clarificationOptionsFromTurn({ status: 'clarification', clarification_options: options })
    ).toEqual(expected);
  });

  it('shows no buttons unless the turn is a question', () => {
    const options = ['A', 'B'];
    expect(clarificationOptionsFromTurn({ status: 'ok', clarification_options: options })).toEqual(
      []
    );
    expect(clarificationOptionsFromTurn(null)).toEqual([]);
    expect(clarificationOptionsFromTurn({ status: 'clarification' })).toEqual([]);
  });

  it.each([
    ['Which one?\nOptions: A; B', 'Which one?'],
    ['Which one?\n\nOptions: Region; Segment; Age band', 'Which one?'],
    ['No options line here.', 'No options line here.'],
  ])('questionWithoutOptionsLine(%j)', (text, expected) => {
    expect(questionWithoutOptionsLine(text)).toBe(expected);
  });
});
