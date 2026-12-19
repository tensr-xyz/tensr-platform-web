jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));

import { flowJson } from '@/lib/flow-api';
import {
  asksOverallSurveyRead,
  chipLabels,
  liveStepRows,
  plannedSteps,
  runSurveyPass,
  surveyFollowUps,
  surveyInclude,
  surveyPassAskFromChat,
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

describe('survey pass chat routing', () => {
  it.each([
    "what's the story here?",
    'Summarise this survey',
    'Give me a full read of this survey, the main story and what stands out',
    'Analyze the whole survey for me',
    'Can I get an overview of our survey?',
    'Analyse this survey',
    'full survey analysis please',
    'What is the story of this survey?',
    // QA bounce (7 Dec): "overall story" / "big picture" must not fall through to headline_findings.
    "What's the overall story in this survey? Give me the big picture.",
    'Paint me the big picture of this survey',
    'Give me the overall story from this survey',
    'What does this survey say overall?',
    'Walk me through the big themes in the study',
    'I need a high-level take on everything we asked',
    // TEN-277 QA 8 Dec: this wording must open survey-pass, never agent headline_findings.
    "What's the big picture story of this survey?",
  ])('opens the survey pass for an overall read: %s', message => {
    expect(asksOverallSurveyRead(message)).toBe(true);
  });

  it.each([
    'Give me the headline findings',
    'What stands out about high spenders?',
    'Summarise brand_tracker_wave3.csv.',
    'Summarise the numeric columns',
    'Summarise this dataset and flag outliers',
    'Key findings to take to the client',
    'Run descriptives on Age',
    'What should I look at first in the file?',
    'Chart awareness by region',
    'How many people completed the survey?',
  ])('leaves other asks alone: %s', message => {
    expect(asksOverallSurveyRead(message)).toBe(false);
  });

  it.each([
    ["What's the overall story in this survey? Give me the big picture.", 'ds-1'],
    ['Paint me the big picture of this survey', 'ds-2'],
    ['I need a high-level take on everything we asked', 'proj-a'],
  ])('surveyPassAskFromChat returns the ask when a file is open: %s', (message, datasetId) => {
    expect(surveyPassAskFromChat(message, datasetId)).toBe(message);
  });

  it('surveyPassAskFromChat stays closed with no dataset', () => {
    expect(surveyPassAskFromChat("What's the overall story in this survey?", null)).toBeNull();
    expect(surveyPassAskFromChat('Summarise this survey', '')).toBeNull();
  });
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

  it('shows one Open-end coding row when each open end finished separately', () => {
    const rows = surveyStepRows({
      results: [
        { procedure: 'code_open_text', ok: true, summary: { line: 'Coded why: 4 themes' } },
        { procedure: 'code_open_text', ok: true, summary: { line: 'Coded comment: 3 themes' } },
      ],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe('Open-end coding');
    expect(rows[0].detail).toContain('2 open ends');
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

  it.each([
    [1, 'page', '3 chart pages added to Report after your 1 existing page'],
    [19, 'pages', '9 chart pages added to Report after your 19 existing pages'],
    [4, 'pages', '2 chart pages added to Report after your 4 existing pages'],
  ])('shows the line that says the run added after %i existing %s', (kept, _noun, line) => {
    const rows = surveyStepRows(
      step({ finding_pages: 2, kept_pages: kept }, { summary: { line: `3 findings, ${line}` } })
    );
    expect(rows[0].detail).toContain(`after your ${kept} existing`);
    expect(surveyReportLanding(step({ finding_pages: 2, kept_pages: kept }))).toMatchObject({
      added: 2,
    });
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

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

describe('running the survey pass as a job', () => {
  beforeEach(() => mockedFlowJson.mockReset());
  const body = surveyPassBody({
    about: '',
    questions: ['A'],
    groups: ['G'],
    include: DEFAULT_SURVEY_INCLUDE,
  });
  const fast = { intervalMs: 0 };

  it('returns an inline answer without polling', async () => {
    mockedFlowJson.mockResolvedValueOnce({ ok: true, results: [{ procedure: 'banner_table' }] });
    const out = await runSurveyPass('ds', body, fast);
    expect(out.results).toHaveLength(1);
    expect(mockedFlowJson).toHaveBeenCalledTimes(1);
  });

  it.each([1, 3, 6])('polls %i times while the job runs, then returns its result', async n => {
    mockedFlowJson.mockResolvedValueOnce({ status: 'pending', job_id: 'j 1' });
    for (let i = 0; i < n; i += 1) {
      mockedFlowJson.mockResolvedValueOnce({ status: 'running', current: 'banner_table' });
    }
    mockedFlowJson.mockResolvedValueOnce({ status: 'complete', result: { ok: true, results: [] } });
    const seen: string[] = [];
    const out = await runSurveyPass('ds', body, {
      ...fast,
      onProgress: job => seen.push(String(job.status)),
    });
    expect(out.ok).toBe(true);
    expect(seen).toHaveLength(n + 1);
    expect(String(mockedFlowJson.mock.calls[1][0])).toBe('/datasets/ds/survey-pass/jobs/j%201');
  });

  it.each([
    [0, 'j 1', '/datasets/ds/survey-pass/jobs/j%201?include=result'],
    [2, 'job-b', '/datasets/ds/survey-pass/jobs/job-b?include=result'],
    [5, 'a/b', '/datasets/ds/survey-pass/jobs/a%2Fb?include=result'],
  ])(
    'reads the finished result once after %i progress polls, never on a progress poll',
    async (n, jobId, resultUrl) => {
      mockedFlowJson.mockResolvedValueOnce({ status: 'pending', job_id: jobId });
      for (let i = 0; i < n; i += 1) {
        mockedFlowJson.mockResolvedValueOnce({ status: 'running', steps_done: i });
      }
      // The progress poll says it is done but carries no result.
      mockedFlowJson.mockResolvedValueOnce({ status: 'complete', has_result: true });
      mockedFlowJson.mockResolvedValueOnce({
        status: 'complete',
        result: { ok: true, results: [{ procedure: 'banner_table' }] },
      });
      const out = await runSurveyPass('ds', body, fast);
      expect(out.results).toHaveLength(1);
      const urls = mockedFlowJson.mock.calls.map(call => String(call[0]));
      expect(urls.filter(url => url.includes('include=result'))).toEqual([resultUrl]);
      expect(urls[urls.length - 1]).toBe(resultUrl);
    }
  );

  it('says so plainly when a finished job has no result to read', async () => {
    mockedFlowJson.mockResolvedValueOnce({ status: 'pending', job_id: 'j' });
    mockedFlowJson.mockResolvedValueOnce({ status: 'complete', has_result: true });
    mockedFlowJson.mockResolvedValueOnce({ status: 'complete' });
    await expect(runSurveyPass('ds', body, fast)).rejects.toThrow(/without a result/);
  });

  it.each([
    [{ status: 'failed', error: 'The analysis did not finish. Try again.' }, /did not finish/],
    [{ status: 'failed', message: 'Dataset not found' }, /Dataset not found/],
    [{ status: 'failed' }, /did not finish/],
  ])('throws the plain reason when the job fails: %j', async (job, reason) => {
    mockedFlowJson.mockResolvedValueOnce({ status: 'pending', job_id: 'j' });
    mockedFlowJson.mockResolvedValueOnce(job);
    await expect(runSurveyPass('ds', body, fast)).rejects.toThrow(reason);
  });

  it('survives a few dropped polls but gives up after five in a row', async () => {
    mockedFlowJson.mockResolvedValueOnce({ status: 'pending', job_id: 'j' });
    mockedFlowJson.mockRejectedValueOnce(new Error('network'));
    mockedFlowJson.mockRejectedValueOnce(new Error('network'));
    mockedFlowJson.mockResolvedValueOnce({ status: 'complete', result: { ok: true } });
    await expect(runSurveyPass('ds', body, fast)).resolves.toMatchObject({ ok: true });

    mockedFlowJson.mockReset();
    mockedFlowJson.mockResolvedValueOnce({ status: 'pending', job_id: 'j' });
    mockedFlowJson.mockRejectedValue(new Error('network'));
    await expect(runSurveyPass('ds', body, fast)).rejects.toThrow(/Lost touch/);
  });

  it('stops waiting after the attempt limit with a plain line', async () => {
    mockedFlowJson.mockResolvedValueOnce({ status: 'pending', job_id: 'j' });
    mockedFlowJson.mockResolvedValue({ status: 'running' });
    await expect(runSurveyPass('ds', body, { ...fast, attempts: 4 })).rejects.toThrow(
      /still running after a long wait/
    );
  });

  it.each([1500, 3000, 5000])(
    'follows a live job for twenty minutes by default at %ims',
    async intervalMs => {
      jest.useFakeTimers();
      try {
        mockedFlowJson.mockResolvedValueOnce({ status: 'pending', job_id: 'j' });
        mockedFlowJson.mockResolvedValue({ status: 'running' });
        const run = runSurveyPass('ds', body, { intervalMs });
        const settled = run.catch((error: Error) => error);
        await jest.advanceTimersByTimeAsync(19 * 60 * 1000);
        // Still being followed at 19 minutes: the old fixed count gave up near five.
        expect(mockedFlowJson.mock.calls.length).toBeGreaterThan(
          Math.floor((19 * 60 * 1000) / intervalMs) - 2
        );
        await jest.advanceTimersByTimeAsync(2 * 60 * 1000);
        expect(String(await settled)).toMatch(/still running after a long wait/);
      } finally {
        jest.useRealTimers();
      }
    }
  );
});

describe('steps while the job runs', () => {
  it.each([
    [{ ...DEFAULT_SURVEY_INCLUDE }, 4],
    [{ ...DEFAULT_SURVEY_INCLUDE, data_quality: false, deck: true }, 4],
    [{ data_quality: false, open_end_coding: false, key_findings: false, deck: false }, 1],
  ])('plans one step per switch that is on: %j', (include, count) => {
    expect(plannedSteps(include)).toHaveLength(count);
    expect(plannedSteps(include).map(step => step.procedure)).toContain('banner_table');
  });

  it.each([
    [[], undefined, ['next', 'next', 'next', 'next']],
    [[], 'run_data_quality_scan', ['running', 'next', 'next', 'next']],
    [
      [{ procedure: 'run_data_quality_scan', ok: true, summary: { line: 'Checked' } }],
      'banner_table',
      ['done', 'running', 'next', 'next'],
    ],
    [
      [
        { procedure: 'run_data_quality_scan', ok: true },
        { procedure: 'banner_table', ok: false, message: 'No groups' },
      ],
      'key_findings',
      ['done', 'failed', 'next', 'running'],
    ],
  ])('marks finished, working and waiting steps: %#', (partial, current, states) => {
    const rows = liveStepRows(plannedSteps(DEFAULT_SURVEY_INCLUDE), { partial, current });
    expect(rows.map(row => row.state)).toEqual(states);
    expect(rows.some(row => /_/.test(row.label))).toBe(false);
  });
});

describe('a run that stopped before it finished', () => {
  const planned = plannedSteps(DEFAULT_SURVEY_INCLUDE);
  const done = (procedure: string) => ({ ok: true, procedure, summary: { line: 'Done' } });

  it.each([
    ['banner_table', [done('run_data_quality_scan')]],
    ['key_findings', [done('run_data_quality_scan'), done('banner_table')]],
    ['run_data_quality_scan', []],
  ])(
    'marks the working step %s as not finished and keeps the rest as they were',
    (current, partial) => {
      const rows = liveStepRows(planned, { partial, current }, true);
      const stopped = rows.filter(row => row.state === 'failed');
      expect(stopped).toHaveLength(1);
      expect(stopped[0].detail).toBe('Did not finish');
    }
  );

  it('shows the job error on the step that stopped', () => {
    const rows = liveStepRows(
      planned,
      {
        partial: [done('run_data_quality_scan'), done('banner_table')],
        current: 'code_open_text',
        error: 'The coding model refused this batch.',
      },
      true
    );
    const stopped = rows.filter(row => row.state === 'failed');
    expect(stopped).toHaveLength(1);
    expect(stopped[0].detail).toBe('The coding model refused this batch.');
    expect(rows.filter(row => row.state === 'running')).toHaveLength(0);
  });

  it.each([
    ['Building tables for 8 questions by 3 groups'],
    ['Building the table for finding 4 of 10'],
    ['Adding the pages to Report'],
  ])('shows what the working step says it is doing: %s', message => {
    const rows = liveStepRows(planned, {
      partial: [done('run_data_quality_scan')],
      current: 'banner_table',
      message,
    });
    expect(rows.find(row => row.state === 'running')?.detail).toBe(message);
  });

  it.each(['', 'Starting the analysis', 'Running the analysis', undefined])(
    'says Working on it when the job has nothing more to say: %p',
    message => {
      const rows = liveStepRows(planned, {
        partial: [],
        current: 'run_data_quality_scan',
        message,
      });
      expect(rows.find(row => row.state === 'running')?.detail).toBe('Working on it');
    }
  );

  it.each([
    'Coding 700 of 800 answers for Likelihood groups',
    'Coding answers for the open end',
    'Proposing themes for Why did you choose that?',
  ])('keeps the coding message on the Open-end coding row, not Key findings: %s', message => {
    // Server may finish one coding wave and still be coding (extra partial of the same
    // procedure). Key findings must not claim that partial or show the coding line.
    const rows = liveStepRows(planned, {
      partial: [
        done('run_data_quality_scan'),
        done('banner_table'),
        {
          ok: true,
          procedure: 'code_open_text',
          summary: { line: 'Coded one open end' },
        },
      ],
      current: 'code_open_text',
      message,
    });
    const coding = rows.find(row => row.label === 'Open-end coding');
    const findings = rows.find(row => row.label.startsWith('Key findings'));
    expect(coding?.state).toBe('running');
    expect(coding?.detail).toBe(message);
    expect(findings?.state).toBe('next');
    expect(findings?.detail).toBe('');
  });
});
