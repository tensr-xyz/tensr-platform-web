import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AgentThread } from './agent-thread';
import {
  analysisFailureMessage,
  CONTINUING_TURN_ANSWER,
  EMPTY_TURN_ANSWER,
  RUN_TOOK_TOO_LONG_ANSWER,
} from './chat-output';
import { ThreadResult } from './use-enriched-results';
import { restoredChatAnswer } from '@/lib/chat-session-turn';
import { runAgentLoop } from '@/lib/run-agent-loop';
import { flowJson } from '@/lib/flow-api';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(() => Promise.resolve({ sessions: [] })),
}));

jest.mock('@/lib/run-agent-loop', () => ({
  runAgentLoop: jest.fn(),
  AGENT_LOOP_RETRYING_MESSAGE: 'Tensr is restarting, retrying…',
  AGENT_LOOP_UNREACHABLE_MESSAGE: "Couldn't reach Tensr, try again",
}));

const send = runAgentLoop as jest.Mock;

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

describe('TEN-242 Muse FAIL web leftovers', () => {
  beforeEach(() => {
    send.mockReset();
    (flowJson as jest.Mock).mockImplementation(() => Promise.resolve({ sessions: [] }));
    window.sessionStorage.clear();
  });

  it('prints timeout wording once when a failed analysis also has that answer', async () => {
    const timeout = 'That analysis ran out of time. Ask again with a smaller subset.';
    send.mockResolvedValue({
      status: 'ok',
      mode: 'agent',
      session_id: 's-timeout',
      answer_markdown: timeout,
      tool_results: [
        {
          name: 'run_operations',
          procedure: 'banner_table',
          ok: false,
          error: timeout,
          summary: { error: timeout, line: timeout },
          result: { ok: false, error: timeout, procedure: 'banner_table' },
        },
      ],
    });
    wrap(<AgentThread {...threadProps} />);
    const box = await screen.findByPlaceholderText('Ask…');
    fireEvent.change(box, { target: { value: 'Chart reach' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(send).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('analysis-failure-card')).toBeTruthy());
    const hits =
      (document.body.textContent || '').split('That analysis ran out of time').length - 1;
    expect(hits).toBe(1);
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  });

  it('offers Retry when a run ends with no result', async () => {
    send.mockResolvedValue({
      status: 'ok',
      mode: 'agent',
      session_id: 's-dead',
      answer_markdown: RUN_TOOK_TOO_LONG_ANSWER,
      tool_results: [],
    });
    wrap(<AgentThread {...threadProps} />);
    const box = await screen.findByPlaceholderText('Ask…');
    fireEvent.change(box, { target: { value: 'What stands out on personal health?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.getByTestId('analysis-failure-card')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(screen.queryByText(/still running/i)).toBeNull();
  });

  it('keeps a transform reply visible next to the change list', async () => {
    const reply = 'Recoded profession into two groups. The working version is on Sources.';
    send.mockResolvedValue({
      status: 'ok',
      mode: 'agent',
      session_id: 's-edit',
      answer_markdown: reply,
      tool_results: [
        {
          name: 'data_edit',
          procedure: 'recode',
          ok: true,
          summary: { line: reply },
          result: {
            ok: true,
            operation: 'recode',
            derived_dataset_id: 'derived-1',
            parent_dataset_id: 'file',
            answer_markdown: reply,
          },
          derived_dataset_id: 'derived-1',
          parent_dataset_id: 'file',
        },
      ],
    });
    wrap(<AgentThread {...threadProps} />);
    const box = await screen.findByPlaceholderText('Ask…');
    fireEvent.change(box, { target: { value: 'Recode profession into two groups' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(
      await screen.findByText(reply, { selector: '.chat-prose div, .chat-prose' })
    ).toBeTruthy();
  });

  it('reopening a stored unfinished reply resumes instead of showing the unfinished stub', async () => {
    window.sessionStorage.setItem('tensr-open-chat:project', 'sess-unfinished');
    (flowJson as jest.Mock).mockImplementation((url: string) => {
      if (String(url).includes('/sessions/sess-unfinished')) {
        return Promise.resolve({
          session_id: 'sess-unfinished',
          turns: [
            {
              user: 'Chart reach',
              answer: EMPTY_TURN_ANSWER,
              steps: [{ name: 'search_variables', message: 'Looking up variables' }],
              tool_results: [{ name: 'search_variables', procedure: 'search_variables' }],
            },
          ],
        });
      }
      return Promise.resolve({ sessions: [] });
    });
    send.mockResolvedValue({
      status: 'ok',
      mode: 'agent',
      session_id: 'sess-unfinished',
      answer_markdown: 'Among US C-suite executives, The New York Times reaches 53.6%.',
      tool_results: [
        {
          procedure: 'banner_table',
          summary: { line: 'Among US C-suite executives, The New York Times reaches 53.6%.' },
        },
      ],
    });
    wrap(<AgentThread {...threadProps} />);
    await waitFor(() => expect(screen.getByText('Chart reach')).toBeTruthy());
    expect(screen.queryByText(EMPTY_TURN_ANSWER)).toBeNull();
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ resume: true, sessionId: 'sess-unfinished' })
      )
    );
    expect(await screen.findByText(/The New York Times reaches 53.6%/)).toBeTruthy();
  });

  it('restores a stored unfinished stub as continuing, and still shows an API raw-dict lead', () => {
    expect(
      restoredChatAnswer({
        user: 'Go ahead',
        answer: '',
        steps: [{ name: 'model', message: 'Reading the request' }],
      })
    ).toBe(CONTINUING_TURN_ANSWER);

    const raw = "Among buyers {'column': 'wt', 'label': 'Raked weight'} leads at 31%.";
    expect(
      restoredChatAnswer({
        user: 'Weight',
        answer: raw,
        tool_results: [{ procedure: 'banner_table', summary: { line: raw } }],
      })
    ).toContain("{'column'");

    expect(
      analysisFailureMessage([
        {
          procedure: 'banner_table',
          ok: false,
          error: 'That analysis ran out of time. Ask again with a smaller subset.',
          summary: { error: 'That analysis ran out of time. Ask again with a smaller subset.' },
        },
      ])
    ).toContain('ran out of time');
  });

  it('ThreadResult shows a transform sentence when there is no table', () => {
    render(
      <ThreadResult
        answer="Recoded profession into two groups."
        results={[
          {
            name: 'data_edit',
            procedure: 'recode',
            summary: { line: 'Recoded profession into two groups.' },
            result: { ok: true, operation: 'recode' },
          },
        ]}
      />
    );
    expect(screen.getByText(/Recoded profession into two groups/)).toBeTruthy();
  });
});
