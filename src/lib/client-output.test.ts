import { clientBaseLabel, clientNote, clientOutputView } from './client-output';

const INTERNAL = {
  trust: { notes: ['Traceability unknown. This run has no stored provenance.'], warnings: [] },
  approach: { plan: 'metric_a by group_b', why_this_test: 'Because.' },
  r_syntax_verification: { kind: 'verified', statement: 'Verified against R' },
};

function reportRun(
  tables: { title: string; columns: string[]; rows: string[][]; notes?: string[] }[],
  extra: Record<string, unknown> = {},
  result: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    id: 'run-1',
    result,
    report: {
      meta: {
        analysis_key: 'x',
        title: 'metric_a by group_b',
        subtitle: '',
        generated_at: '2026-01-01',
        rows_dataset: 900,
      },
      summary: 'A long internal summary about metric_a by group_b.',
      metrics: [{ label: 'F', value: '4.2' }],
      tables: tables.map((table, index) => ({ id: `t${index}`, ...table })),
      ...INTERNAL,
      ...extra,
    },
  };
}

describe('clientOutputView', () => {
  it.each([
    [
      'Spend by age',
      [
        {
          title: 'ANOVA',
          columns: ['Group', 'Mean'],
          rows: [
            ['18-34', '12.1'],
            ['35+', '9.4'],
          ],
        },
      ],
      'Spend by age',
    ],
    [
      '',
      [{ title: 'Awareness by region', columns: ['Region', '%'], rows: [['North', '44']] }],
      'Awareness by region',
    ],
    [
      'Satisfaction',
      [
        { title: 'First', columns: ['A'], rows: [['1']] },
        { title: 'Second', columns: ['B'], rows: [['2']] },
      ],
      'Satisfaction',
    ],
  ])('keeps only the titled table for label %j', (label, tables, title) => {
    const view = clientOutputView(reportRun(tables), label);
    expect(view?.title).toBe(title);
    expect(view?.table?.columns).toEqual(tables[0].columns);
    expect(view?.table?.rows).toEqual(tables[0].rows);
    expect(view?.chart).toBeNull();
    // Nothing of the analyst's report reaches the view.
    expect(JSON.stringify(view)).not.toMatch(/Traceab|Verified|metric_a|group_b|Because/);
  });

  it('skips a table that has no rows and engine copies, taking the next real table', () => {
    const run = reportRun([
      { title: 'Empty', columns: ['A'], rows: [] },
      { title: 'Real', columns: ['B'], rows: [['x']] },
    ]);
    const tables = (run.report as { tables: { superseded?: boolean }[] }).tables;
    tables.unshift({
      id: 'old',
      title: 'Old',
      columns: ['Z'],
      rows: [['q']],
      superseded: true,
    } as never);
    expect(clientOutputView(run, 'Name')?.table?.columns).toEqual(['B']);
  });

  it('shows the chart when an output has no table', () => {
    const chart = {
      kind: 'bar',
      title: 'Share by wave',
      x_label: 'Wave',
      y_label: '%',
      categories: ['1', '2'],
      series: [{ name: 'All', values: [10, 20] }],
    };
    const view = clientOutputView(reportRun([], { charts: [chart] }), 'Share by wave');
    expect(view?.table).toBeNull();
    expect(view?.chart).toMatchObject({ kind: 'bar', title: 'Share by wave' });
  });

  it('reads the table from the stored result when there is no report', () => {
    const run = {
      id: 'r',
      result: {
        group_descriptives: [
          { group: '1', label: 'North', n: 10, mean: 3.2, std: 1.1 },
          { group: '2', label: 'South', n: 12, mean: 4.1, std: 1.3 },
        ],
      },
    };
    const view = clientOutputView(run, 'Score by area');
    expect(view?.title).toBe('Score by area');
    expect(view?.table?.rows.map(row => row[0])).toEqual(['North', 'South']);
  });

  it('is null when there is nothing to draw', () => {
    expect(clientOutputView({ id: 'r' }, 'x')).toBeNull();
    expect(clientOutputView(reportRun([]), 'x')).toBeNull();
  });
});

describe('the base and the note of a client output', () => {
  it.each([
    [{ viewer_filter: { base_n: 412 } }, 'Base: 412 respondents'],
    [{ viewer_filter: { base_n: 1204.4 } }, 'Base: 1,204 respondents'],
    [{ result: { n_used: 56 } }, 'Base: 56 respondents'],
    [{ viewer_filter: { base_n: 0 }, result: {} }, ''],
    [{}, ''],
  ])('labels the base of %j', (run, expected) => {
    expect(clientBaseLabel(run as Record<string, unknown>)).toBe(expected);
  });

  it('prefers the base for the viewer’s own picks over the saved base', () => {
    expect(clientBaseLabel({ viewer_filter: { base_n: 30 }, result: { n_used: 900 } })).toBe(
      'Base: 30 respondents'
    );
  });

  it.each([
    [
      ['Column letters mark differences at the 95% level.'],
      'Column letters mark differences at the 95% level.',
    ],
    [
      ['Verified against R.', 'Percentages are of those who answered.'],
      'Percentages are of those who answered.',
    ],
    [['Traceability unknown.', 'See the stored run plan.'], ''],
    [['  Same  note ', 'Same note'], 'Same note'],
    [[], ''],
  ])('keeps a client-facing note from %j', (notes, expected) => {
    expect(clientNote(notes)).toBe(expected);
  });

  it('never runs past a couple of sentences', () => {
    const long = Array.from({ length: 8 }, (_, i) => `Note number ${i} says something useful.`);
    expect(clientNote(long).length).toBeLessThanOrEqual(180);
    expect(clientNote(long)).toContain('Note number 0');
  });

  it('puts the table note in the view', () => {
    const view = clientOutputView(
      reportRun([
        { title: 'T', columns: ['A'], rows: [['1']], notes: ['Small bases are marked.'] },
      ]),
      'T'
    );
    expect(view?.note).toBe('Small bases are marked.');
  });
});
