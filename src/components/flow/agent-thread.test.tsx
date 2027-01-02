import type { ReactElement, ReactNode } from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  AgentThread,
  CHAT_NOT_OPENED_MESSAGE,
  liveRunShouldReplaceChat,
  openedSessionStillCurrent,
  sessionLoadIsGone,
  sessionLoadIsTransient,
  useAgentThread,
  replyLines,
  stepLines,
  stepRowKey,
  stepsAfterReply,
  statusAfterReply,
  isHeartbeatStatus,
} from './agent-thread';
import { livePublishMatches, publishLiveChatRun } from './chat-live-run';
import { runAgentLoop } from '@/lib/run-agent-loop';
import { flowJson } from '@/lib/flow-api';
import { clearSessionMe } from '@/lib/session-me-cache';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(() => Promise.resolve({ sessions: [] })),
}));

jest.mock('@/lib/run-agent-loop', () => ({
  runAgentLoop: jest.fn(),
  AGENT_LOOP_RETRYING_MESSAGE: 'Tensr is restarting, retrying…',
  AGENT_LOOP_UNREACHABLE_MESSAGE: "Couldn't reach Tensr, try again",
}));

const send = runAgentLoop as jest.Mock;

function renderThread(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('qual chat on the shared thread', () => {
  const closedColumns = [
    { name: 'region', type: 'string', measure: 'nominal', n_unique: 4, n_rows: 80 },
    { name: 'brand_used', type: 'string', measure: 'nominal', n_unique: 6, n_rows: 80 },
  ];

  function mockScope(interviews: unknown[], columns: unknown[]) {
    (flowJson as jest.Mock).mockImplementation((path: string) => {
      const url = String(path);
      if (url.includes('/interviews') && !url.includes('chat-scope')) {
        return Promise.resolve({ interviews });
      }
      if (url.includes('/metadata')) return Promise.resolve({ columns });
      return Promise.resolve({ sessions: [] });
    });
  }

  afterEach(() => {
    (flowJson as jest.Mock).mockImplementation(() => Promise.resolve({ sessions: [] }));
  });

  it('hides qual scope and prompts on a quant-only project', async () => {
    mockScope([], closedColumns);
    renderThread(
      <AgentThread
        projectId="project"
        datasetId="file"
        columnNames={['region', 'brand_used']}
        columnLabels={[
          { name: 'region', label: 'Region' },
          { name: 'brand_used', label: 'Brand used' },
        ]}
        placeholder="Ask…"
        projectHref="/flow/p/project"
      />
    );
    await waitFor(() =>
      expect(
        (flowJson as jest.Mock).mock.calls.some(call => String(call[0]).includes('/metadata'))
      ).toBe(true)
    );
    expect(screen.queryByTestId('chat-scope-picker')).toBeNull();
    expect(screen.queryByTestId('qual-suggested-prompts')).toBeNull();
    expect(screen.queryByText('What themes come up around switching?')).toBeNull();
  });

  it('hides interview filters and generic Verify prompts on a survey open end', async () => {
    mockScope(
      [],
      [...closedColumns, { name: 'why_score', type: 'string', n_unique: 40, n_rows: 80 }]
    );
    renderThread(
      <AgentThread
        projectId="project"
        datasetId="file"
        columnNames={['why_score']}
        columnLabels={[{ name: 'why_score', label: 'Why that score?' }]}
        placeholder="Ask…"
        projectHref="/flow/p/project"
      />
    );
    await waitFor(() =>
      expect(
        (flowJson as jest.Mock).mock.calls.some(call => String(call[0]).includes('/metadata'))
      ).toBe(true)
    );
    expect(screen.queryByTestId('qual-suggested-prompts')).toBeNull();
    expect(screen.queryByTestId('chat-scope-picker')).toBeNull();
    expect(screen.queryByText('Verify the claim that most people want switching.')).toBeNull();
  });

  it('shows qual scope when the project has interviews', async () => {
    (flowJson as jest.Mock).mockImplementation((path: string) => {
      const url = String(path);
      if (url.includes('/chat-scope')) {
        return Promise.resolve({
          scope: { segments: [], concepts: [] },
          available_segments: ['Night shift'],
          available_concepts: [],
        });
      }
      if (url.includes('/interviews')) return Promise.resolve({ interviews: [{ id: 'iv-1' }] });
      if (url.includes('/metadata')) return Promise.resolve({ columns: closedColumns });
      return Promise.resolve({ sessions: [] });
    });
    renderThread(
      <AgentThread
        projectId="project"
        datasetId="file"
        columnNames={['region']}
        columnLabels={[{ name: 'region', label: 'Region' }]}
        placeholder="Ask…"
        projectHref="/flow/p/project"
      />
    );
    expect(await screen.findByTestId('chat-scope-picker')).toBeTruthy();
    fireEvent.click(screen.getByTestId('chat-scope-filters'));
    expect(await screen.findByLabelText('Segment filter')).toBeTruthy();
    expect(screen.queryByLabelText('Concept filter')).toBeNull();
    expect(screen.queryByTestId('qual-suggested-prompts')).toBeNull();
  });
});

describe('shared agent thread', () => {
  it('restores a readable step and hides a tool name', () => {
    expect(stepLines([{ name: 'data_edit', message: '' }])).toEqual(['Edited the data']);
    expect(stepLines([{ name: 'compute', message: '' }])).toEqual(['Computed a new column']);
    expect(stepLines([{ name: 'finish', message: '' }])).toEqual([]);
    expect(
      stepLines([
        { name: 'model', message: 'Reading the request' },
        { name: 'run_operations', message: 'Coding the open answers' },
      ])
    ).toEqual(['Reading the request', 'Coding the open answers']);
    expect(stepRowKey(0, 'Ran the analysis')).not.toBe(stepRowKey(1, 'Ran the analysis'));
  });

  it('keeps live step names instead of collapsing the finished tool_trace', () => {
    const live = ['Reading the request', 'Coding the open answers'];
    const traced = replyLines({
      status: 'ok',
      mode: 'agent',
      answer_markdown: 'Done',
      tool_trace: [
        { name: 'run_analysis', args: { analysis_type: 'code_open_text' }, result: { ok: true } },
        { name: 'run_analysis', args: { analysis_type: 'frequencies' }, result: { ok: true } },
      ],
    });
    expect(traced).toEqual(['Coded the open answers', 'Counted the values']);
    expect(stepsAfterReply(live, traced)).toEqual(live);
    expect(stepsAfterReply([], traced)).toEqual(traced);
    expect(stepRowKey(0, traced[0]!)).not.toBe(stepRowKey(1, traced[1]!));
  });

  it.each([
    [['Read the open file', 'Still working…'], ['Read the open file']],
    [
      ['Ran the analysis', 'Still working...', 'Compared two groups'],
      ['Ran the analysis', 'Compared two groups'],
    ],
    [['Still working…'], ['Counted the values']],
  ])('drops the Still working… heartbeat once the reply lands: %j', (live, expected) => {
    expect(stepsAfterReply(live, ['Counted the values'])).toEqual(expected);
  });

  it.each([
    ['Still working…', true, 'Still working…'],
    ['Still working...', true, 'Still working...'],
    ['Still running…', true, 'Still running…'],
    ['Still working…', false, null],
    ['Still working...', false, null],
    ['That analysis did not run.', false, 'That analysis did not run.'],
    ['Thinking…', false, 'Thinking…'],
    ['Thinking…', true, 'Still working…'],
    [null, false, null],
  ])('TEN-295 C1: statusAfterReply(%j, runBusy=%j) → %j', (status, runBusy, expected) => {
    expect(statusAfterReply(status, { runBusy })).toBe(expected);
    if (typeof status === 'string' && /still (?:working|running)/i.test(status)) {
      expect(isHeartbeatStatus(status)).toBe(true);
    }
  });

  it('TEN-295 C1: after a finished miss reply, Still working… is not left on screen', async () => {
    const miss =
      'I looked up variables in the open file and did not find a match for that ask. Name the question or column to use, or switch to the file that has it on the Sources tab.';
    send.mockImplementationOnce(async params => {
      const onProgress = (
        params as { onProgress?: (p: { type: string; step: string; message: string }) => void }
      ).onProgress;
      onProgress?.({ type: 'progress', step: 'model', message: 'Looking up variables' });
      onProgress?.({ type: 'progress', step: 'keepalive', message: 'Still working…' });
      return {
        status: 'ok' as const,
        mode: 'agent' as const,
        session_id: 'sess-295',
        answer_markdown: miss,
        turn_state: { stop_reason: 'finished_ok' },
        tool_results: [{ name: 'search_variables', procedure: 'search_variables' }],
      };
    });

    renderThread(
      <AgentThread
        projectId="project"
        datasetId="file"
        columnNames={['region']}
        columnLabels={[{ name: 'region', label: 'Region' }]}
        placeholder="Ask…"
        projectHref="/flow/p/project"
        emptyTitle="Not sure where to start?"
        emptyDescription="Ask anything."
        emptySuggestions={['Show favourability by region']}
      />
    );
    expect(await screen.findByText('Not sure where to start?')).toBeTruthy();
    screen.getByRole('button', { name: 'Show favourability by region' }).click();
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(await screen.findByText(miss)).toBeTruthy();
    expect(screen.queryByText('Still working…')).toBeNull();
    expect(screen.queryByText('usable answer')).toBeNull();
  });

  it('keeps the open chat when another finished run is still in memory', () => {
    expect(liveRunShouldReplaceChat('current', 'older')).toBe(false);
    expect(liveRunShouldReplaceChat('current', 'current')).toBe(true);
    expect(liveRunShouldReplaceChat('', 'older')).toBe(true);
  });

  it('does not write a finished funnel onto the next question', () => {
    const run = {
      projectId: 'p1',
      sessionId: 'funnel',
      question: 'Build a funnel',
      answer: 'Aware is 75%.',
      steps: [],
      status: null,
      running: false,
    };
    expect(livePublishMatches(run, 'p1', 'funnel', 'Build a funnel')).toBe(true);
    expect(livePublishMatches(run, 'p1', 'rake', 'Rake the sample')).toBe(false);
    expect(livePublishMatches(run, 'p1', 'funnel', 'Rake the sample')).toBe(false);
  });

  afterEach(() => {
    publishLiveChatRun(null);
    send.mockReset();
  });

  it('shows the same composer and empty thread in a side panel', async () => {
    renderThread(
      <AgentThread
        projectId="project"
        datasetId="file"
        columnNames={['region']}
        columnLabels={[{ name: 'region', label: 'Region' }]}
        placeholder="Ask about this table…"
        projectHref="/flow/p/project"
        emptyTitle="Ask about this table"
        emptyDescription="The question is kept in the project chat."
      />
    );
    expect(await screen.findByText('Ask about this table')).toBeTruthy();
    expect(screen.getByText('The question is kept in the project chat.')).toBeTruthy();
    expect(screen.getByPlaceholderText('Ask about this table…')).toBeTruthy();
  });

  it('shows first-run suggestion chips and sends one on click', async () => {
    send.mockResolvedValue({ status: 'ok', answer_markdown: 'Done', session_id: 's1' });
    renderThread(
      <AgentThread
        projectId="project"
        datasetId="file"
        columnNames={['region']}
        columnLabels={[{ name: 'region', label: 'Region' }]}
        placeholder="Ask, or describe a table to build…"
        projectHref="/flow/p/project"
        emptyTitle="Not sure where to start?"
        emptyDescription="Tell the agent what you want to know and it builds the table for you."
        emptySuggestions={['Region by age', 'What should I look at first?']}
      />
    );
    expect(await screen.findByText('Not sure where to start?')).toBeTruthy();
    expect(screen.getByTestId('tables-agent-empty')).toBeTruthy();
    screen.getByRole('button', { name: 'Region by age' }).click();
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(send.mock.calls[0][0].message).toBe('Region by age');
  });

  it('sends a queued question once, even after the chat list reloads', async () => {
    send.mockResolvedValue({ status: 'ok', answer_markdown: 'Done', session_id: 's1' });
    renderThread(
      <AgentThread
        projectId="project"
        datasetId="file"
        columnNames={['region']}
        columnLabels={[{ name: 'region', label: 'Region' }]}
        placeholder="Ask a follow-up..."
        projectHref="/flow/p/project"
        pendingAsk="How many answered?"
      />
    );
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(send.mock.calls[0][0].message).toBe('How many answered?');
  });

  it('sends a queued question after the run already on screen finishes', async () => {
    send.mockResolvedValue({ status: 'ok', answer_markdown: 'Done', session_id: 's1' });
    publishLiveChatRun({
      projectId: 'project',
      sessionId: 's0',
      question: 'Earlier',
      answer: '',
      steps: [],
      status: 'Thinking…',
      running: true,
    });
    renderThread(
      <AgentThread
        projectId="project"
        datasetId="file"
        columnNames={['region']}
        columnLabels={[{ name: 'region', label: 'Region' }]}
        placeholder="Ask a follow-up..."
        projectHref="/flow/p/project"
        pendingAsk="How many answered?"
      />
    );
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(send).not.toHaveBeenCalled();
    publishLiveChatRun({
      projectId: 'project',
      sessionId: 's0',
      question: 'Earlier',
      answer: 'Done earlier',
      steps: [],
      status: null,
      running: false,
    });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(send.mock.calls[0][0].message).toBe('How many answered?');
  });
});

type Deferred = { resolve: (value: unknown) => void; reject: (err: unknown) => void };

/** Session GETs wait until the test releases them, so a slow, older load can land late. */
function deferSessionLoads() {
  const pending = new Map<string, Deferred>();
  (flowJson as jest.Mock).mockImplementation((url: string) => {
    const match = /\/sessions\/([^/?]+)$/.exec(url);
    if (!match) return Promise.resolve({ sessions: [] });
    return new Promise((resolve, reject) => pending.set(match[1]!, { resolve, reject }));
  });
  return pending;
}

function savedThread(question: string, answer: string) {
  return { turns: [{ user: question, answer }] };
}

function useThreadHarness(projectId: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(
    () =>
      useAgentThread({
        projectId,
        datasetId: 'file',
        columnNames: ['q1'],
        columnLabels: [{ name: 'q1', label: 'Question one' }],
      }),
    { wrapper }
  );
}

async function settle() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
}

describe('switching or creating chats never shows another chat', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    publishLiveChatRun(null);
    send.mockReset();
  });

  afterAll(() => {
    (flowJson as jest.Mock).mockImplementation(() => Promise.resolve({ sessions: [] }));
  });

  it('only lets the latest load for the shown session land', () => {
    expect(openedSessionStillCurrent(3, 3, 'a', 'a')).toBe(true);
    expect(openedSessionStillCurrent(2, 3, 'a', 'a')).toBe(false);
    expect(openedSessionStillCurrent(3, 3, 'a', 'b')).toBe(false);
    expect(openedSessionStillCurrent(3, 3, 'a', null)).toBe(false);
  });

  it.each([
    ['a short follow-up', 'proj-1', 'older-1'],
    ['Which brand do 18-24s prefer, by region?', 'proj-2', 'older-2'],
    ['', 'proj-3', 'older-3'],
  ])(
    'keeps a new chat (%p) when the restored older chat loads late',
    async (ask, project, older) => {
      window.sessionStorage.setItem(`tensr-open-chat:${project}`, older);
      const pending = deferSessionLoads();
      send.mockImplementation(async (args: { onSession?: (id: string) => void }) => {
        args.onSession?.('fresh');
        return { status: 'ok', mode: 'agent', answer_markdown: 'New answer', session_id: 'fresh' };
      });
      const { result } = useThreadHarness(project);
      await waitFor(() => expect(pending.has(older)).toBe(true));
      act(() => result.current.clearChat());
      if (ask) {
        await act(async () => {
          await result.current.sendText(ask);
        });
      }
      await act(async () => {
        pending.get(older)!.resolve(savedThread('Older question', 'Older answer'));
      });
      await settle();
      expect(result.current.sent).toBe(ask);
      expect(result.current.past).toEqual([]);
      expect(result.current.answer).not.toBe('Older answer');
      expect(result.current.openSessionId).toBe(ask ? 'fresh' : null);
    }
  );

  it.each([
    ['b', 'c'],
    ['c', 'b'],
  ])('shows session %s when it was picked after a slower load of %s', async (picked, slower) => {
    const pending = deferSessionLoads();
    const { result } = useThreadHarness('proj-switch');
    act(() => result.current.openChat(slower));
    act(() => result.current.openChat(picked));
    await act(async () => {
      pending.get(picked)!.resolve(savedThread(`Question ${picked}`, `Answer ${picked}`));
    });
    await act(async () => {
      pending.get(slower)!.resolve(savedThread(`Question ${slower}`, `Answer ${slower}`));
    });
    await settle();
    expect(result.current.openSessionId).toBe(picked);
    expect(result.current.sent).toBe(`Question ${picked}`);
    expect(result.current.answer).toBe(`Answer ${picked}`);
  });

  it('never falls back to another chat when a superseded load fails', async () => {
    const pending = deferSessionLoads();
    const { result } = useThreadHarness('proj-fail');
    act(() => result.current.openChat('gone'));
    act(() => result.current.openChat('kept'));
    await act(async () => {
      pending.get('kept')!.resolve(savedThread('Kept question', 'Kept answer'));
    });
    await act(async () => {
      pending.get('gone')!.reject(new Error('Not found'));
    });
    await settle();
    expect(result.current.openSessionId).toBe('kept');
    expect(result.current.sent).toBe('Kept question');
  });
});

function failure(status?: number) {
  const err = new Error('failed') as Error & { status?: number };
  if (status !== undefined) err.status = status;
  return err;
}

/** The rail lists `listed`; loading `broken` always fails, every other chat loads. */
function mockRail(listed: string[], broken: string, err: unknown) {
  const loads: string[] = [];
  (flowJson as jest.Mock).mockImplementation((url: string) => {
    const match = /\/sessions\/([^/?]+)$/.exec(url);
    if (!match) {
      return Promise.resolve({
        sessions: listed.map(id => ({ session_id: id, title: id, updated_at: '2026-01-01' })),
      });
    }
    loads.push(match[1]!);
    if (match[1] === broken) return Promise.reject(err);
    return Promise.resolve(savedThread(`Question ${match[1]}`, `Answer ${match[1]}`));
  });
  return loads;
}

describe('a clicked chat is never swapped for another one', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    publishLiveChatRun(null);
  });

  afterAll(() => {
    (flowJson as jest.Mock).mockImplementation(() => Promise.resolve({ sessions: [] }));
  });

  it('tells transient failures from a chat that is gone', () => {
    expect(sessionLoadIsTransient(failure(500))).toBe(true);
    expect(sessionLoadIsTransient(failure(503))).toBe(true);
    expect(sessionLoadIsTransient(failure())).toBe(true);
    expect(sessionLoadIsTransient(failure(404))).toBe(false);
    expect(sessionLoadIsTransient(new DOMException('x', 'AbortError'))).toBe(false);
    expect(sessionLoadIsGone(failure(404))).toBe(true);
    expect(sessionLoadIsGone(failure(500))).toBe(false);
  });

  it.each([
    ['a server error', failure(500), ['top', 'second', 'third'], 'top'],
    ['a dropped request', failure(), ['a', 'b'], 'a'],
    ['a missing chat', failure(404), ['x', 'y', 'z'], 'y'],
  ])(
    'keeps the clicked chat after %s and loads no other chat',
    async (_label, err, listed, clicked) => {
      const loads = mockRail(listed, clicked, err);
      const { result } = useThreadHarness(`proj-${clicked}`);
      await waitFor(() => expect(result.current.sessions?.length).toBe(listed.length));
      act(() => result.current.openChat(clicked));
      await waitFor(() => expect(result.current.status).toBe(CHAT_NOT_OPENED_MESSAGE), {
        timeout: 3000,
      });
      expect(result.current.openSessionId).toBe(clicked);
      expect(result.current.sent).toBe('');
      expect(result.current.answer).toBe('');
      expect(result.current.past).toEqual([]);
      expect(loads.every(id => id === clicked)).toBe(true);
    }
  );

  it('retries a transient failure once and then shows the clicked chat', async () => {
    let calls = 0;
    const loads: string[] = [];
    (flowJson as jest.Mock).mockImplementation((url: string) => {
      const match = /\/sessions\/([^/?]+)$/.exec(url);
      if (!match)
        return Promise.resolve({ sessions: [{ session_id: 'top' }, { session_id: 'uk' }] });
      loads.push(match[1]!);
      calls += 1;
      return calls === 1
        ? Promise.reject(failure(502))
        : Promise.resolve(savedThread('German question', 'German answer'));
    });
    const { result } = useThreadHarness('proj-retry');
    act(() => result.current.openChat('top'));
    await waitFor(() => expect(result.current.sent).toBe('German question'), { timeout: 3000 });
    expect(result.current.answer).toBe('German answer');
    expect(result.current.openSessionId).toBe('top');
    expect(result.current.status).toBeNull();
    expect(loads).toEqual(['top', 'top']);
  });

  it.each([
    ['gone-1', failure(404), 'empty'],
    ['gone-2', failure(403), 'empty'],
    ['flaky-3', failure(500), 'message'],
  ])('restoring remembered chat %s after %s', async (remembered, err, outcome) => {
    window.sessionStorage.setItem(`tensr-open-chat:proj-${remembered}`, remembered);
    const loads = mockRail([remembered, 'other'], remembered, err);
    const { result } = useThreadHarness(`proj-${remembered}`);
    if (outcome === 'empty') {
      await waitFor(() => expect(result.current.openSessionId).toBeNull());
      expect(result.current.status).toBeNull();
    } else {
      await waitFor(() => expect(result.current.status).toBe(CHAT_NOT_OPENED_MESSAGE), {
        timeout: 3000,
      });
      expect(result.current.openSessionId).toBe(remembered);
    }
    expect(result.current.sent).toBe('');
    expect(loads.every(id => id === remembered)).toBe(true);
  });
});

describe('TEN-241: numbered next steps start a turn', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    publishLiveChatRun(null);
    send.mockReset();
    (flowJson as jest.Mock).mockImplementation((url: string, init?: { method?: string }) => {
      if (init?.method === 'POST' && /\/report\/reshape/.test(url)) {
        return Promise.resolve({
          ok: true,
          note: 'Board version added at the front. Full report kept (8 pages).',
          variant_section: 'Board',
          variant_page_ids: ['p1', 'p2', 'p3', 'p4', 'p5'],
          document: { pages: new Array(8).fill({}) },
        });
      }
      return Promise.resolve({ sessions: [] });
    });
  });

  afterAll(() => {
    (flowJson as jest.Mock).mockImplementation(() => Promise.resolve({ sessions: [] }));
  });

  async function finishDeckTurn(projectId: string) {
    send.mockImplementationOnce(async (args: { onSession?: (id: string) => void }) => {
      args.onSession?.('sess-deck');
      return {
        status: 'ok',
        mode: 'agent',
        answer_markdown: 'Done · 12 slides',
        session_id: 'sess-deck',
        tool_results: [
          {
            name: 'build_client_deck',
            args: {},
            result: {
              ok: true,
              procedure: 'build_client_deck',
              report_pages: 12,
              status: 'complete',
              pending: false,
              n_slides: 12,
            },
          },
        ],
      };
    });
    const harness = useThreadHarness(projectId);
    await act(async () => {
      await harness.result.current.sendText('Build a client deck of the main findings.');
    });
    await waitFor(() => expect(harness.result.current.nextSteps.length).toBe(3));
    expect(harness.result.current.nextSteps[0]?.label).toBe('Board version (5 slides)');
    return harness;
  }

  it.each([
    [
      'proj-next-1',
      'Make a 5 slide version for the board, one headline per slide, a chart on each, final slide with 3 recommendations.',
    ],
    ['proj-next-2', 'Build a short version of the report.'],
  ])(
    'a next-step chip sends its prompt even after a stuck running live-run (%s)',
    async (projectId, expectedPrompt) => {
      const { result } = await finishDeckTurn(projectId);
      publishLiveChatRun({
        projectId,
        sessionId: 'sess-stale',
        question: 'Prior table ask',
        answer: 'A share lead.',
        steps: [],
        status: null,
        running: true,
      });
      send.mockClear();
      let started = false;
      await act(async () => {
        started = await result.current.sendText(expectedPrompt);
      });
      expect(started).toBe(true);
      expect(result.current.sent).toBe(expectedPrompt);
      const { liveChatRun: readLive } = await import('./chat-live-run');
      expect(readLive()?.running).toBe(false);
    }
  );

  it('chip prompt send starts after clearing a stuck in-flight flag', async () => {
    send.mockImplementation(async (args: { onSession?: (id: string) => void }) => {
      args.onSession?.('sess-chip');
      return {
        status: 'ok',
        mode: 'agent',
        answer_markdown: 'Done.',
        session_id: 'sess-chip',
      };
    });
    const { result } = useThreadHarness('proj-chip-241');
    publishLiveChatRun({
      projectId: 'proj-chip-241',
      sessionId: 'old',
      question: 'Earlier crosstab',
      answer: '42%.',
      steps: [],
      status: null,
      running: true,
    });
    let started = false;
    await act(async () => {
      started = await result.current.sendText('Split the same analysis by Age band.');
    });
    expect(started).toBe(true);
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(send.mock.calls[0][0].message).toBe('Split the same analysis by Age band.');
  });
});

describe('a chat an asker flagged for the owner', () => {
  const savedChat = {
    session_id: 'x',
    turns: [{ user: 'How many reach it?', answer: 'About a third.', tool_results: [] }],
  };

  beforeEach(() => clearSessionMe());

  function mockProject(opts: { role: string; sessions: Record<string, unknown>[] }) {
    const posts: string[] = [];
    (flowJson as jest.Mock).mockImplementation((url: string, init?: { method?: string }) => {
      if (init?.method === 'POST') {
        posts.push(url);
        return Promise.resolve({ ok: true });
      }
      if (url === '/api/me') return Promise.resolve({ user_id: 'me', user: { id: 'me' } });
      if (url.endsWith('/members')) {
        return Promise.resolve({ members: [{ user_id: 'me', role: opts.role }] });
      }
      if (/\/sessions\/[^/?]+$/.test(url)) return Promise.resolve(savedChat);
      if (url.endsWith('/sessions')) return Promise.resolve({ sessions: opts.sessions });
      return Promise.resolve({});
    });
    return posts;
  }

  function open(projectId: string, sessionId: string) {
    window.sessionStorage.setItem(`tensr-open-chat:${projectId}`, sessionId);
    renderThread(
      <AgentThread
        projectId={projectId}
        datasetId="file"
        columnNames={[]}
        columnLabels={[]}
        placeholder="Ask"
        projectHref={`/flow/p/${projectId}`}
      />
    );
  }

  it.each([
    ['owner', 'proj-owner-1', 'chat-a'],
    ['editor', 'proj-editor-2', 'chat-bb'],
    ['owner', 'proj-owner-3', 'c'],
  ])('clears the marker when a %s opens it (%s)', async (role, projectId, sessionId) => {
    const posts = mockProject({
      role,
      sessions: [{ session_id: sessionId, title: 'Q', check_requested: true }],
    });
    open(projectId, sessionId);
    await waitFor(() =>
      expect(posts).toEqual([`/api/projects/${projectId}/sessions/${sessionId}/check-seen`])
    );
  });

  it.each([
    ['asker', 'proj-asker-1', true],
    ['viewer', 'proj-viewer-5', true],
    ['owner', 'proj-owner-4', false],
  ])(
    'leaves the marker alone for a %s (%s), and for an owner opening an unflagged chat',
    async (role, projectId, flagged) => {
      const posts = mockProject({
        role,
        sessions: [{ session_id: 'chat-z', title: 'Q', check_requested: flagged }],
      });
      open(projectId, 'chat-z');
      await waitFor(() =>
        expect(
          (flowJson as jest.Mock).mock.calls.some(call => /\/members$/.test(String(call[0])))
        ).toBe(true)
      );
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(posts.filter(url => url.includes('check-seen'))).toHaveLength(0);
    }
  );
});
