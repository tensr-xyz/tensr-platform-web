import {
  chipLabels,
  surveyFollowUps,
  surveyInclude,
  surveyPassBody,
  surveyReportLanding,
  surveyStepRows,
  toggleLabel,
  DEFAULT_SURVEY_INCLUDE,
  type SurveyPassProposal,
  type SurveyPassRun,
} from './survey-pass';

const proposal = (labels: string[], chosen: string[]): SurveyPassProposal => ({
  selected: { questions: chosen, groups: [] },
  options: { questions: labels.map(label => ({ column: label.toLowerCase(), label })), groups: [] },
});

describe('survey pass form helpers', () => {
  it.each([
    [['A', 'B', 'C'], ['B'], ['B', 'A', 'C']],
    [['Likes, dislikes', 'Age'], ['Age'], ['Age', 'Likes, dislikes']],
    [['A'], [], ['A']],
    [[], [], []],
  ])('lists chosen labels first, then the rest: %j', (all, chosen, expected) => {
    expect(chipLabels(proposal(all, chosen), 'questions', chosen)).toEqual(expected);
  });

  it('toggles a label on and off without touching the others', () => {
    expect(toggleLabel(['A', 'B'], 'C')).toEqual(['A', 'B', 'C']);
    expect(toggleLabel(['A', 'B'], 'A')).toEqual(['B']);
    expect(toggleLabel([], 'A')).toEqual(['A']);
  });

  it.each([
    [{ about: '  ', questions: [], groups: [] }, {}],
    [
      { about: 'A brand study', questions: ['Likes, dislikes'], groups: ['Region'] },
      { about: 'A brand study', questions: ['Likes, dislikes'], groups: ['Region'] },
    ],
    [{ about: '', questions: ['Q'], groups: [] }, { questions: ['Q'] }],
  ])('sends only what was answered, labels as lists: %j', (form, answers) => {
    expect(surveyPassBody({ ...form, include: DEFAULT_SURVEY_INCLUDE })).toEqual({
      answers,
      include: DEFAULT_SURVEY_INCLUDE,
    });
  });

  it('keeps the server include switches over the defaults', () => {
    expect(surveyInclude({ include: { deck: true, data_quality: false } })).toEqual({
      data_quality: false,
      open_end_coding: true,
      key_findings: true,
      deck: true,
    });
    expect(surveyInclude(null)).toEqual(DEFAULT_SURVEY_INCLUDE);
  });
});

describe('survey pass steps', () => {
  it('shows finished, failed and still-to-start steps with plain labels', () => {
    const run: SurveyPassRun = {
      results: [
        { procedure: 'run_data_quality_scan', ok: true, summary: { line: 'Score 92.\nMore' } },
        { procedure: 'banner_table', ok: false, message: 'The banner did not run.' },
      ],
      pending: [{ procedure: 'code_open_text' }, { procedure: 'something_new' }],
    };
    const rows = surveyStepRows(run);
    expect(rows.map(row => [row.state, row.label, row.detail])).toEqual([
      ['done', 'Data check', 'Score 92.'],
      ['failed', 'Tables of the key questions by your groups', 'The banner did not run.'],
      ['next', 'Open-end coding', ''],
      ['next', 'Another step', ''],
    ]);
    for (const row of rows) expect(row.label).not.toMatch(/_/);
  });

  it.each([
    [[], 0],
    [[{ procedure: 'code_open_text' }, { procedure: 'code_open_text' }], 1],
    [
      [
        { procedure: 'code_open_text' },
        { procedure: 'key_findings' },
        { procedure: 'export_deck' },
      ],
      3,
    ],
  ])('offers one chat follow-up per pending kind: %j', (pending, count) => {
    expect(surveyFollowUps({ pending }, { groups: ['Region', 'Age'] })).toHaveLength(count);
  });

  it('names the chosen groups in the key findings request', () => {
    const [item] = surveyFollowUps(
      { pending: [{ procedure: 'key_findings' }] },
      { groups: ['Region', 'Age'] }
    );
    expect(item.prompt).toContain('Region, Age');
  });
});

describe('survey pass Report landing', () => {
  const step = (report: Record<string, number>, extra = {}): SurveyPassRun => ({
    results: [{ procedure: 'key_findings', ok: true, report, ...extra }],
  });

  it.each([
    [
      step({ finding_pages: 4, reused_pages: 0 }, { n_findings: 4 }),
      { added: 4, reused: 0, findings: 4 },
    ],
    [
      step({ finding_pages: 0, reused_pages: 3 }, { n_findings: 3 }),
      { added: 0, reused: 3, findings: 3 },
    ],
    [step({ finding_pages: 1, reused_pages: 2 }), { added: 1, reused: 2, findings: 3 }],
  ])('reports the pages that landed: %j', (run, expected) => {
    expect(surveyReportLanding(run)).toEqual(expected);
  });

  it.each([
    [{}],
    [{ results: [{ procedure: 'banner_table', ok: true }] }],
    [step({ finding_pages: 0, reused_pages: 0 })],
    [{ results: [{ procedure: 'key_findings', ok: false, report: { finding_pages: 2 } }] }],
  ])('says nothing landed when no page was added or reused: %j', run => {
    expect(surveyReportLanding(run as SurveyPassRun)).toBeNull();
  });

  it('labels the finished key findings step in plain words', () => {
    const rows = surveyStepRows(
      step({ finding_pages: 2 }, { summary: { line: '2 findings with a chart and a lead each' } })
    );
    expect(rows[0]).toMatchObject({
      state: 'done',
      label: 'Key findings page and a lead for each chart',
    });
    expect(rows[0].detail).toContain('2 findings');
  });
});
