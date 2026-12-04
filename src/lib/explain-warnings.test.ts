import {
  chatPromptForWarnings,
  explainWarnings,
  warningCountLabel,
  warningLines,
  warningsFromOutputChecks,
} from './explain-warnings';

describe('explain warnings client', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('picks warn chips for Explain this and all chips for Explain all', () => {
    const checks = [
      { label: 'Low base on Region', warn: true },
      { label: 'Listwise n=12', warn: false },
    ];
    expect(warningsFromOutputChecks(checks)).toEqual([
      { message: 'Low base on Region', source: 'output' },
    ]);
    expect(warningsFromOutputChecks(checks, { all: true })).toHaveLength(2);
  });

  it('builds a composer seed prompt', () => {
    expect(chatPromptForWarnings([{ message: 'Low base on Region' }])).toContain(
      'Explain this warning'
    );
    expect(chatPromptForWarnings(['A', 'B'], 'all')).toContain('1. A');
  });

  it('posts explain-warnings and returns markdown plus chat_prompt', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        markdown: '**Low base on Region**\n\nSmall bases swing.',
        source: 'template',
        scope: 'one',
        warnings: [{ message: 'Low base on Region' }],
        chat_prompt: 'Explain this warning in plain language: Low base on Region',
        n_warnings: 1,
      }),
    }) as unknown as typeof fetch;

    const result = await explainWarnings(
      { warnings: [{ message: 'Low base on Region' }], datasetId: 'ds-1' },
      'tok'
    );
    expect(result.n_warnings).toBe(1);
    expect(result.chat_prompt).toContain('Low base on Region');
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/assistant/explain-warnings'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer tok' }),
        body: expect.stringContaining('"dataset_id":"ds-1"'),
      })
    );
  });
});

describe('warning cards', () => {
  it('prefers flagged chips over plain check lines', () => {
    expect(
      warningLines({
        checkItems: [
          { label: 'Base is 38, under 50', warn: true },
          { label: 'Weighted data' },
          { label: 'Wide weights', warn: true },
        ],
        checks: ['Something else'],
      })
    ).toEqual(['Base is 38, under 50', 'Wide weights']);
  });

  it('falls back to the check lines and merges repeats', () => {
    expect(
      warningLines({ checks: ['  Low base on  Wales ', 'low base on wales', '', 'Few answers'] })
    ).toEqual(['Low base on Wales', 'Few answers']);
  });

  it('has no warnings when nothing was flagged and no lines were passed', () => {
    expect(warningLines({ checkItems: [{ label: 'Weighted data' }] })).toEqual([]);
    expect(warningLines({})).toEqual([]);
  });

  it.each([
    [1, '1 warning on this output'],
    [2, '2 warnings on this output'],
    [7, '7 warnings on this output'],
  ])('counts %i', (count, label) => {
    expect(warningCountLabel(count)).toBe(label);
  });
});
