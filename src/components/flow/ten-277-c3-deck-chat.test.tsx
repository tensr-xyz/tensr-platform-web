import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AgentThread } from './agent-thread';
import { CONTINUING_TURN_ANSWER } from './chat-output';
import { runAgentLoop } from '@/lib/run-agent-loop';
import { flowJson } from '@/lib/flow-api';
import { apiClient } from '@/lib/api-client';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(() => Promise.resolve({ sessions: [] })),
}));

jest.mock('@/lib/run-agent-loop', () => ({
  runAgentLoop: jest.fn(),
  AGENT_LOOP_RETRYING_MESSAGE: 'Tensr is restarting, retrying…',
  AGENT_LOOP_UNREACHABLE_MESSAGE: "Couldn't reach Tensr, try again",
}));

jest.mock('@/lib/api-client', () => {
  const actual = jest.requireActual('@/lib/api-client');
  return {
    ...actual,
    apiClient: {
      ...actual.apiClient,
      datasets: {
        ...actual.apiClient.datasets,
        clientDeckJob: jest.fn(),
      },
    },
  };
});

const send = runAgentLoop as jest.Mock;
const clientDeckJob = apiClient.datasets.clientDeckJob as jest.Mock;

const pendingDeck = {
  status: 'continuing',
  mode: 'agent',
  session_id: 'sess-deck',
  answer_markdown: CONTINUING_TURN_ANSWER,
  tool_results: [
    {
      name: 'build_client_deck',
      procedure: 'build_client_deck',
      result: {
        pending: true,
        status: 'running',
        job_id: 'job-deck',
        dataset_id: 'file',
        procedure: 'build_client_deck',
      },
    },
  ],
};

const runningJob = {
  status: 'running',
  stage: 'tables',
  message: 'Computing tables 20 of 34',
  tables_done: 20,
  tables_total: 34,
  live: true,
  updated_at: new Date().toISOString(),
};

const finishedJob = {
  status: 'complete',
  stage: 'pptx',
  report_pages: 12,
  n_slides: 12,
  result: {
    n_slides: 12,
    report_pages: 12,
    exports: { key: 'exports/excel/x/client-deck.pptx', filename: 'client-deck.pptx' },
  },
};

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const threadProps = {
  projectId: 'project',
  datasetId: 'file',
  columnNames: ['region'],
  columnLabels: [{ name: 'region', label: 'Region' }],
  placeholder: 'Ask…',
  projectHref: '/flow/p/project',
};

describe('deck chat while the build is still running', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    send.mockReset();
    clientDeckJob.mockReset();
    (flowJson as jest.Mock).mockImplementation(() => Promise.resolve({ sessions: [] }));
    window.sessionStorage.clear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  async function expectLiveThenDone() {
    await waitFor(() => expect(screen.queryByText(CONTINUING_TURN_ANSWER)).toBeNull());
    expect(await screen.findByText('Still working…')).toBeTruthy();
    expect((await screen.findAllByText(/Computing tables 20 of 34/)).length).toBeGreaterThan(0);
    clientDeckJob.mockResolvedValue(finishedJob);
    await jest.advanceTimersByTimeAsync(3000);
    expect((await screen.findAllByText(/Done · 12 slides/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Computing tables 20 of 34/)).toBeNull();
    expect(screen.queryByText(CONTINUING_TURN_ANSWER)).toBeNull();
    expect(screen.queryByText('Still working…')).toBeNull();
  }

  it('shows the deck step and switches to the finished deck by itself', async () => {
    clientDeckJob.mockResolvedValue(runningJob);
    send.mockResolvedValue(pendingDeck);
    wrap(<AgentThread {...threadProps} />);
    const box = await screen.findByPlaceholderText('Ask…');
    fireEvent.change(box, { target: { value: 'Build the client deck' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await expectLiveThenDone();
  });

  it('keeps polling after a reload and replaces the progress line with the finished deck', async () => {
    window.sessionStorage.setItem('tensr-open-chat:project', 'sess-deck');
    (flowJson as jest.Mock).mockImplementation((url: string) => {
      if (String(url).includes('/sessions/sess-deck')) {
        return Promise.resolve({
          session_id: 'sess-deck',
          turns: [
            {
              user: 'Build the client deck',
              answer: CONTINUING_TURN_ANSWER,
              steps: [{ name: 'build_client_deck', message: 'Computing tables 20 of 34' }],
              tool_results: pendingDeck.tool_results,
            },
          ],
        });
      }
      return Promise.resolve({ sessions: [] });
    });
    clientDeckJob.mockResolvedValue(runningJob);
    send.mockResolvedValue(pendingDeck);
    wrap(<AgentThread {...threadProps} />);
    await screen.findByText('Build the client deck');
    await expectLiveThenDone();
  });

  it('does not leave the table progress line above a deck that already finished', async () => {
    window.sessionStorage.setItem('tensr-open-chat:project', 'sess-deck');
    (flowJson as jest.Mock).mockImplementation((url: string) => {
      if (String(url).includes('/sessions/sess-deck')) {
        return Promise.resolve({
          session_id: 'sess-deck',
          turns: [
            {
              user: 'Build the client deck',
              answer: 'Done · 12 slides\nPowerPoint: client-deck.pptx',
              steps: [{ name: 'build_client_deck', message: 'Computing tables 20 of 34' }],
              tool_results: [
                {
                  name: 'build_client_deck',
                  result: {
                    status: 'complete',
                    pending: false,
                    n_slides: 12,
                    report_pages: 12,
                    procedure: 'build_client_deck',
                    exports: {
                      key: 'exports/excel/x/client-deck.pptx',
                      filename: 'client-deck.pptx',
                    },
                  },
                },
              ],
            },
          ],
        });
      }
      return Promise.resolve({ sessions: [] });
    });
    wrap(<AgentThread {...threadProps} />);
    expect((await screen.findAllByText(/Done · 12 slides/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Computing tables 20 of 34/)).toBeNull();
  });

  it('does not call a pending deck a standout scan when the saved steps are empty', async () => {
    window.sessionStorage.setItem('tensr-open-chat:project', 'sess-deck');
    (flowJson as jest.Mock).mockImplementation((url: string) => {
      if (String(url).includes('/sessions/sess-deck')) {
        return Promise.resolve({
          session_id: 'sess-deck',
          turns: [
            {
              user: 'Build the client deck',
              answer: CONTINUING_TURN_ANSWER,
              steps: [],
              tool_results: [
                {
                  name: 'build_client_deck',
                  procedure: 'build_client_deck',
                  result: {
                    pending: true,
                    status: 'running',
                    job_id: 'job-deck',
                    dataset_id: 'file',
                    procedure: 'build_client_deck',
                    progress_message: 'Computing tables 15 of 35',
                  },
                },
              ],
            },
          ],
        });
      }
      return Promise.resolve({ sessions: [] });
    });
    clientDeckJob.mockResolvedValue({
      status: 'running',
      stage: 'tables',
      message: 'Computing tables 15 of 35',
      tables_done: 15,
      tables_total: 35,
      live: true,
      updated_at: new Date().toISOString(),
    });
    send.mockResolvedValue({
      ...pendingDeck,
      tool_results: [
        {
          name: 'build_client_deck',
          procedure: 'build_client_deck',
          result: {
            pending: true,
            status: 'running',
            job_id: 'job-deck',
            dataset_id: 'file',
            procedure: 'build_client_deck',
            progress_message: 'Computing tables 15 of 35',
          },
        },
      ],
    });
    wrap(<AgentThread {...threadProps} />);
    expect(await screen.findByText('Building the deck')).toBeTruthy();
    expect(screen.queryByText('Building standout stats')).toBeNull();
    expect(screen.queryByText('Scanning questions across the file')).toBeNull();
    expect((await screen.findAllByText(/Computing tables 15 of 35/)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Next steps')).toBeNull();
  });
});
