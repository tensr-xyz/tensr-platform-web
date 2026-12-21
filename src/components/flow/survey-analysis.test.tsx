import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SurveyAnalysisChat, SurveyAnalysisDialog } from './survey-analysis';
import { surveyQuestionCount, surveyReadLine } from '@/lib/survey-pass';

jest.mock('@/lib/flow-api', () => ({ flowJson: jest.fn() }));
jest.mock('@/stores/tabs-store', () => ({ useTabsStore: () => ({ tabs: [], activeTabId: '' }) }));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

function proposalFor(labels: string[], groups: string[], nRows: number) {
  return {
    n_rows: nRows,
    answers: { about: '' },
    selected: { questions: labels.slice(0, 2), groups: groups.slice(0, 1) },
    options: {
      questions: labels.map(label => ({ column: label, label })),
      groups: groups.map(label => ({ column: label, label })),
      open_ends: [],
    },
    include: { data_quality: true, open_end_coding: true, key_findings: true, deck: false },
    steps: [{ procedure: 'run_data_quality_scan' }, { procedure: 'banner_table' }],
  };
}

type Served = {
  proposal: unknown;
  run?: unknown | Error;
  metadata?: unknown;
  jobs?: unknown[];
};

/** Answer each endpoint by its path, so the order the screen asks in does not matter. */
function serve({ proposal, run, metadata, jobs = [] }: Served) {
  const queue = [...jobs];
  mockedFlowJson.mockImplementation(async (path: string) => {
    if (path.endsWith('/survey-pass/run')) {
      if (run instanceof Error) throw run;
      return run as never;
    }
    if (path.includes('/jobs/')) return queue.shift() as never;
    if (path.endsWith('/survey-pass')) return proposal as never;
    if (path.endsWith('/metadata')) {
      if (metadata === undefined) throw new Error('no metadata');
      return metadata as never;
    }
    throw new Error(`unexpected ${path}`);
  });
}

const runCalls = () =>
  mockedFlowJson.mock.calls.filter(([path]) => String(path).endsWith('/survey-pass/run'));

describe('Analyse this survey', () => {
  beforeEach(() => mockedFlowJson.mockReset());

  it.each([
    [['Awareness', 'Spend', 'Channel'], ['Region'], 120],
    [['Likes, dislikes', 'Score'], ['Age band', 'Sex'], 3000],
    [['Only question'], ['Only group'], 12],
  ])(
    'chat card asks the three questions and runs with the labels picked: %j',
    async (qs, gs, n) => {
      serve({
        proposal: proposalFor(qs, gs, n),
        run: { status: 'pending', job_id: 'job-card' },
        jobs: [
          {
            status: 'complete',
            result: {
              ok: true,
              results: [
                {
                  procedure: 'run_data_quality_scan',
                  ok: true,
                  run_id: 'r1',
                  summary: { line: 'Checked' },
                },
                { procedure: 'banner_table', ok: true, run_id: 'r2', summary: { line: 'Built' } },
              ],
              pending: [{ procedure: 'code_open_text' }],
            },
          },
        ],
      });
      const onAsk = jest.fn();
      render(
        <SurveyAnalysisChat
          datasetId="ds-1"
          fileName="file.sav"
          projectHref="/flow/p/1"
          onAsk={onAsk}
        />
      );
      expect(await screen.findByText(/What is the study about/)).toBeTruthy();
      expect(screen.getByText(/Which questions matter most/)).toBeTruthy();
      expect(screen.getByText(/Which groups should I compare/)).toBeTruthy();
      expect(screen.getByText(new RegExp(n.toLocaleString('en-GB')))).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));
      await screen.findByRole('button', { name: 'Code the open ends' });
      expect(screen.getByText('Data check')).toBeTruthy();
      const [path, init] = runCalls()[0];
      expect(path).toBe('/datasets/ds-1/survey-pass/run');
      const body = JSON.parse(String((init as RequestInit).body));
      expect(body.answers.questions).toEqual(qs.slice(0, 2));
      expect(body.answers.groups).toEqual(gs.slice(0, 1));
      expect(screen.queryByText(/banner_table|run_data_quality_scan/)).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Code the open ends' }));
      expect(onAsk).toHaveBeenCalledWith(expect.stringMatching(/open-ended/i));
    }
  );

  it('form turns the Include switches into the run body and shows a failure reason', async () => {
    serve({
      proposal: proposalFor(['A', 'B'], ['G'], 50),
      run: new Error('Tensr could not load this right now.'),
    });
    render(<SurveyAnalysisDialog datasetId="ds-2" open onOpenChange={() => undefined} />);
    expect(await screen.findByText('Full survey analysis')).toBeTruthy();
    const boxes = await screen.findAllByRole('checkbox');
    expect(boxes).toHaveLength(4);
    fireEvent.click(boxes[3]);
    fireEvent.click(boxes[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));
    await waitFor(() => expect(screen.getByText(/could not load/)).toBeTruthy());
    const body = JSON.parse(String((runCalls()[0][1] as RequestInit).body));
    expect(body.include).toEqual({
      data_quality: false,
      open_end_coding: true,
      key_findings: true,
      deck: true,
    });
  });

  it.each([
    [{ finding_pages: 5, reused_pages: 0 }, 5],
    [{ finding_pages: 0, reused_pages: 2 }, 2],
    [{ finding_pages: 1, reused_pages: 1 }, 2],
  ])('links to the Report when key findings landed pages: %j', async (report, n) => {
    serve({
      proposal: proposalFor(['A', 'B'], ['G'], 80),
      run: { status: 'pending', job_id: 'job-report' },
      jobs: [
        {
          status: 'complete',
          result: {
            ok: true,
            results: [
              { procedure: 'banner_table', ok: true, run_id: 'r2', summary: { line: 'Built' } },
              {
                procedure: 'key_findings',
                ok: true,
                run_id: 'r3',
                n_findings: n,
                report,
                summary: { line: `${n} findings with a chart and a lead each` },
              },
            ],
            pending: [{ procedure: 'code_open_text' }],
          },
        },
      ],
    });
    render(
      <SurveyAnalysisChat
        datasetId="ds-3"
        fileName="f.csv"
        projectHref="/flow/p/9"
        onAsk={jest.fn()}
      />
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Run analysis' }));
    const link = await screen.findByRole('link', { name: 'Open the Report' });
    expect(link.getAttribute('href')).toBe('/flow/p/9/report?pane=overview');
    expect(screen.getByText(new RegExp(`${n} findings with a chart`))).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Write the key findings' })).toBeNull();
  });

  it('shows no Report link when nothing landed', async () => {
    serve({
      proposal: proposalFor(['A'], ['G'], 40),
      run: { status: 'pending', job_id: 'job-none' },
      jobs: [
        {
          status: 'complete',
          result: {
            ok: true,
            results: [
              {
                procedure: 'key_findings',
                ok: true,
                n_findings: 0,
                report: { finding_pages: 0, reused_pages: 0 },
                summary: { line: 'No difference between groups was big enough to report.' },
              },
            ],
            pending: [],
          },
        },
      ],
    });
    render(
      <SurveyAnalysisChat
        datasetId="ds-4"
        fileName="f.csv"
        projectHref="/flow/p/9"
        onAsk={jest.fn()}
      />
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Run analysis' }));
    await screen.findByText(/big enough to report/);
    expect(screen.queryByRole('link', { name: 'Open the Report' })).toBeNull();
  });

  it.each([
    // columns, sets, expected question count (a multi-select or grid is one question)
    [
      [
        { name: 'rid', label: 'Respondent ID', column_kind: 'id' },
        { name: 'a', label: 'Overall, how satisfied are you?', measure: 'ordinal' },
        { name: 'wt', label: 'Weight', role: 'weight' },
        { name: 'b', label: 'Which region do you live in?', measure: 'nominal' },
      ],
      [],
      2,
    ],
    [
      [
        { name: 'rid', label: 'Respondent ID', column_kind: 'id' },
        { name: 'm1', label: 'Brands you know', measure: 'nominal' },
        { name: 'm2', label: 'Brands you know', measure: 'nominal' },
        { name: 'm3', label: 'Brands you know', measure: 'nominal' },
        { name: 'sex', label: 'Sex', measure: 'nominal' },
      ],
      [
        {
          id: 's1',
          name: 'brands',
          label: 'Brands you know',
          kind: 'multiple_response',
          columns: ['m1', 'm2', 'm3'],
        },
      ],
      2,
    ],
    [[{ name: 'only', label: 'The one question', measure: 'nominal' }], [], 1],
  ])('counts questions the way Details does, not columns: %#', (columns, sets, expected) => {
    expect(surveyQuestionCount({ columns, variable_sets: sets } as never)).toBe(expected);
  });

  it('says nothing about the number of questions when the columns are not known', () => {
    expect(surveyQuestionCount(null)).toBeNull();
    expect(surveyQuestionCount({ columns: [] })).toBeNull();
    expect(surveyReadLine({ fileName: 'f.csv', nRows: 800, nQuestions: null })).toBe(
      "I've read f.csv, 800 respondents"
    );
  });

  it('the setup line shows the Details count and never more open-ended than questions', async () => {
    serve({
      proposal: { ...proposalFor(['A', 'B'], ['G'], 800), n_open_ended: 4 },
      metadata: {
        columns: Array.from({ length: 14 }, (_, i) => ({
          name: `q${i}`,
          label: `Question number ${i}`,
          measure: 'nominal',
        })),
      },
    });
    render(<SurveyAnalysisChat datasetId="ds-5" fileName="f.csv" onAsk={jest.fn()} />);
    expect(await screen.findByText(/14 questions, 4 open-ended/)).toBeTruthy();
  });

  it('polls the job while it runs, shows each step, and lands the finished result', async () => {
    const done = {
      ok: true,
      results: [
        { procedure: 'run_data_quality_scan', ok: true, summary: { line: 'Checked' } },
        { procedure: 'banner_table', ok: true, run_id: 'r2', summary: { line: 'Built' } },
        {
          procedure: 'key_findings',
          ok: true,
          n_findings: 2,
          report: { finding_pages: 2, reused_pages: 0 },
          summary: { line: '2 findings with a chart and a lead each' },
        },
      ],
      pending: [],
    };
    serve({
      proposal: proposalFor(['A', 'B'], ['G'], 800),
      run: { status: 'pending', job_id: 'job-1' },
      jobs: [
        { status: 'running', current: 'run_data_quality_scan', partial: [] },
        {
          status: 'running',
          current: 'banner_table',
          partial: [{ procedure: 'run_data_quality_scan', ok: true, summary: { line: 'Checked' } }],
        },
        { status: 'complete', result: done },
      ],
    });
    render(
      <SurveyAnalysisChat
        datasetId="ds-6"
        fileName="f.csv"
        projectHref="/flow/p/2"
        onAsk={jest.fn()}
      />
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Run analysis' }));
    expect(await screen.findByText('Working on it')).toBeTruthy();
    const link = await screen.findByRole('link', { name: 'Open the Report' }, { timeout: 8000 });
    expect(link.getAttribute('href')).toBe('/flow/p/2/report?pane=overview');
    expect(mockedFlowJson.mock.calls.some(([path]) => String(path).endsWith('/jobs/job-1'))).toBe(
      true
    );
  });

  it('shows the plain reason when the job fails and lets the person run it again', async () => {
    serve({
      proposal: proposalFor(['A', 'B'], ['G'], 800),
      run: { status: 'pending', job_id: 'job-2' },
      jobs: [{ status: 'failed', error: 'The analysis did not finish for this file. Try again.' }],
    });
    render(<SurveyAnalysisDialog datasetId="ds-7" open onOpenChange={() => undefined} />);
    await screen.findAllByRole('checkbox');
    fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));
    expect(await screen.findByText(/did not finish for this file/)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Run analysis' })).toBeTruthy();
  });
  it.each([
    ['banner_table', 'Building tables for 8 questions by 3 groups', 'Tables'],
    ['key_findings', 'Building the table for finding 4 of 10', 'Key findings'],
    ['run_data_quality_scan', 'Working on it', 'Data check'],
  ])(
    'keeps the steps on screen when a run stops at %s, with that step marked not finished',
    async (current, message, _label) => {
      serve({
        proposal: proposalFor(['A', 'B'], ['G'], 800),
        run: { status: 'pending', job_id: 'job-s' },
        jobs: [
          { status: 'running', current, message, partial: [] },
          { status: 'failed', error: 'The analysis stopped before it finished. Run it again.' },
        ],
      });
      render(
        <SurveyAnalysisChat
          datasetId="ds-stop"
          fileName="f.csv"
          projectHref="/flow/p/2"
          onAsk={jest.fn()}
        />
      );
      fireEvent.click(await screen.findByRole('button', { name: 'Run analysis' }));
      expect(
        await screen.findByText(/stopped before it finished/, {}, { timeout: 8000 })
      ).toBeTruthy();
      const steps = screen.getByRole('list', { name: 'Steps' });
      expect(steps.querySelectorAll('[data-state="failed"]').length).toBe(1);
      expect(steps.textContent).toContain('Did not finish');
      expect(steps.querySelectorAll('[data-state="running"]').length).toBe(0);
      expect(screen.getByRole('button', { name: 'Run analysis' })).toBeTruthy();
    },
    15000
  );

  it('keeps the steps in the form too when the run stops', async () => {
    serve({
      proposal: proposalFor(['A', 'B'], ['G'], 300),
      run: { status: 'pending', job_id: 'job-d' },
      jobs: [
        { status: 'running', current: 'banner_table', partial: [] },
        { status: 'failed', error: 'The analysis did not finish. Try again.' },
      ],
    });
    render(<SurveyAnalysisDialog datasetId="ds-stop-d" open onOpenChange={() => undefined} />);
    await screen.findAllByRole('checkbox');
    fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));
    expect(await screen.findByText(/did not finish/, {}, { timeout: 8000 })).toBeTruthy();
    const steps = await screen.findByRole('list', { name: 'Steps' });
    expect(steps.textContent).toContain('Did not finish');
  }, 15000);
});
