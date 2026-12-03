import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SurveyAnalysisChat, SurveyAnalysisDialog } from './survey-analysis';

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

describe('Analyse this survey', () => {
  beforeEach(() => mockedFlowJson.mockReset());

  it.each([
    [['Awareness', 'Spend', 'Channel'], ['Region'], 120],
    [['Likes, dislikes', 'Score'], ['Age band', 'Sex'], 3000],
    [['Only question'], ['Only group'], 12],
  ])(
    'chat card asks the three questions and runs with the labels picked: %j',
    async (qs, gs, n) => {
      mockedFlowJson.mockResolvedValueOnce(proposalFor(qs, gs, n));
      mockedFlowJson.mockResolvedValueOnce({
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
      await waitFor(() => expect(screen.getByText('Data check')).toBeTruthy());
      const [path, init] = mockedFlowJson.mock.calls[1];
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
    mockedFlowJson.mockResolvedValueOnce(proposalFor(['A', 'B'], ['G'], 50));
    mockedFlowJson.mockRejectedValueOnce(new Error('Tensr could not load this right now.'));
    render(<SurveyAnalysisDialog datasetId="ds-2" open onOpenChange={() => undefined} />);
    expect(await screen.findByText('Full survey analysis')).toBeTruthy();
    const boxes = await screen.findAllByRole('checkbox');
    expect(boxes).toHaveLength(4);
    fireEvent.click(boxes[3]);
    fireEvent.click(boxes[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));
    await waitFor(() => expect(screen.getByText(/could not load/)).toBeTruthy());
    const body = JSON.parse(String((mockedFlowJson.mock.calls[1][1] as RequestInit).body));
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
    mockedFlowJson.mockResolvedValueOnce(proposalFor(['A', 'B'], ['G'], 80));
    mockedFlowJson.mockResolvedValueOnce({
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
    expect(link.getAttribute('href')).toBe('/flow/p/9/report?pane=slides');
    expect(screen.getByText(new RegExp(`${n} findings with a chart`))).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Write the key findings' })).toBeNull();
  });

  it('shows no Report link when nothing landed', async () => {
    mockedFlowJson.mockResolvedValueOnce(proposalFor(['A'], ['G'], 40));
    mockedFlowJson.mockResolvedValueOnce({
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
});
