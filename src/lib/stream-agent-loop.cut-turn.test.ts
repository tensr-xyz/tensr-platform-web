import { TextDecoder, TextEncoder } from 'util';
import { ApiRequestError } from '@/lib/api-error';
import { streamAgentLoop } from '@/lib/stream-agent-loop';

Object.assign(global, { TextDecoder, TextEncoder });

jest.mock('posthog-js', () => ({
  get_distinct_id: () => 'distinct-1',
  captureException: jest.fn(),
}));

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'test-token',
  getTensrApiHeaders: () => ({}),
}));

function sse(body: string) {
  const encoded = new TextEncoder().encode(body);
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'Content-Type': 'text/event-stream' }),
    text: async () => body,
    body: {
      getReader() {
        let done = false;
        return {
          async read() {
            if (done) return { done: true, value: undefined };
            done = true;
            return { done: false, value: encoded };
          },
          releaseLock() {},
          async cancel() {},
        };
      },
    },
  };
}

/** A stream that sends its first bytes, then fails like a cut connection. */
function cutAfter(body: string, error: Error) {
  const encoded = new TextEncoder().encode(body);
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'Content-Type': 'text/event-stream' }),
    text: async () => body,
    body: {
      getReader() {
        let sent = false;
        return {
          async read() {
            if (!sent) {
              sent = true;
              return { done: false, value: encoded };
            }
            throw error;
          },
          releaseLock() {},
          async cancel() {},
        };
      },
    },
  };
}

const sessionEvent = (id: string) => `data: {"type":"session","session_id":"${id}"}\n\n`;

function resultEvent(response: Record<string, unknown>) {
  return `data: ${JSON.stringify({ type: 'result', response })}\n\n`;
}

describe('TEN-277: a connection cut after the server opened the turn resumes the turn', () => {
  beforeEach(() => {
    (global.fetch as jest.Mock).mockReset();
  });

  it.each([
    { error: new TypeError('network error'), lead: 'Gamma reaches 22% of C-suite.' },
    { error: new Error('terminated'), lead: 'Among managers, Beta leads at 41% (index 150).' },
    {
      error: new TypeError('Load failed'),
      lead: 'No title is read by more than 9% of the sample.',
    },
  ])('a reader error ($error.message) resumes the same session', async ({ error, lead }) => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(cutAfter(sessionEvent('sess-cut'), error))
      .mockResolvedValueOnce(
        sse(
          resultEvent({
            status: 'ok',
            mode: 'agent',
            session_id: 'sess-cut',
            answer_markdown: lead,
          })
        )
      );
    const onProgress = jest.fn();

    const result = await streamAgentLoop(
      { message: 'Reach by title.', mode: 'agent', agentVersion: 'v2' },
      { onProgress }
    );

    expect(result.answer_markdown).toBe(lead);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    const second = JSON.parse(String((global.fetch as jest.Mock).mock.calls[1][1].body));
    expect(second).toMatchObject({ resume: true, session_id: 'sess-cut', message: '' });
    expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({ message: 'Still working…' }));
  });

  it("the server's own error event is still an error, not a cut", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      sse(`${sessionEvent('sess-err')}data: {"type":"error","message":"Model unavailable"}\n\n`)
    );
    await expect(
      streamAgentLoop({ message: 'Reach.', mode: 'agent', agentVersion: 'v2' }, {})
    ).rejects.toThrow('Model unavailable');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('a caller abort is still an abort', async () => {
    const controller = new AbortController();
    controller.abort();
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    (global.fetch as jest.Mock).mockResolvedValueOnce(cutAfter(sessionEvent('sess-abort'), abort));
    await expect(
      streamAgentLoop(
        { message: 'Reach.', mode: 'agent', agentVersion: 'v2' },
        { signal: controller.signal }
      )
    ).rejects.toThrow('aborted');
  });

  it('a cut before the server opened the turn is still an error', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(cutAfter('', new TypeError('network error')));
    await expect(
      streamAgentLoop({ message: 'Reach.', mode: 'agent', agentVersion: 'v2' }, {})
    ).rejects.toThrow('network error');
  });

  it('an HTTP error on a hop is not turned into a resume here', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      cutAfter(sessionEvent('sess-http'), new ApiRequestError(502, 'bad gateway'))
    );
    await expect(
      streamAgentLoop({ message: 'Reach.', mode: 'agent', agentVersion: 'v2' }, {})
    ).rejects.toBeInstanceOf(ApiRequestError);
  });
});

describe('TEN-277: a table with no written lead is not a finished turn', () => {
  beforeEach(() => {
    (global.fetch as jest.Mock).mockReset();
  });

  const table = (line: string) => [{ procedure: 'banner_table', summary: { lead: line, line } }];

  it.each([
    {
      saved: 'The reply did not finish. Ask again.',
      line: 'banner_table',
      lead: 'Alpha reaches 41% of managers, ahead of Beta at 22%.',
    },
    {
      saved: 'The reply did not finish. Ask again.',
      line: 'banner_table; flags: weighted',
      lead: 'Among 3,100 weighted respondents, Gamma reaches 18%.',
    },
    {
      saved: '',
      line: 'compute',
      lead: 'Delta over-indexes in the west (index 210).',
    },
  ])(
    'a cut stream whose saved turn has a table but only "$saved" waits for the lead the server writes',
    async ({ saved, line, lead }) => {
      // The stream closes with no result. The saved turn holds a table whose line is a tool stub.
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce(sse(sessionEvent('sess-table')))
        .mockResolvedValueOnce(
          sse(
            resultEvent({
              status: 'ok',
              mode: 'agent',
              session_id: 'sess-table',
              answer_markdown: lead,
              tool_results: table(lead),
              turn_state: { stop_reason: 'finished_ok' },
            })
          )
        );
      const recover = jest.fn(async () => ({
        status: 'ok' as const,
        mode: 'agent' as const,
        session_id: 'sess-table',
        answer_markdown: saved,
        tool_results: [{ procedure: 'banner_table', summary: {} }],
      }));

      const result = await streamAgentLoop(
        { message: 'Reach by title.', mode: 'agent', agentVersion: 'v2' },
        { recover, savedPollMs: 0 }
      );

      // The saved turn is not accepted as final: the same session is resumed and its lead shown.
      expect(result.answer_markdown).toBe(lead);
      expect(global.fetch).toHaveBeenCalledTimes(2);
      const second = JSON.parse(String((global.fetch as jest.Mock).mock.calls[1][1].body));
      expect(second).toMatchObject({ resume: true, session_id: 'sess-table' });
    }
  );

  it('a saved turn whose table has a readable line is final at once', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(sse(sessionEvent('sess-ok')));
    const recover = jest.fn(async () => ({
      status: 'ok' as const,
      mode: 'agent' as const,
      session_id: 'sess-ok',
      answer_markdown: 'The reply did not finish. Ask again.',
      tool_results: table('Echo reaches 33% (index 120).'),
    }));
    const result = await streamAgentLoop(
      { message: 'Reach by title.', mode: 'agent', agentVersion: 'v2' },
      { recover, savedPollMs: 0 }
    );
    expect(result.answer_markdown).toContain('33%');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('a reply the server completed is shown as it is, even with a stub line on the table', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      sse(
        resultEvent({
          status: 'ok',
          mode: 'agent',
          session_id: 'sess-done',
          answer_markdown: 'The results are ready.',
          tool_results: table('banner_table'),
          turn_state: { stop_reason: 'finished_ok' },
        })
      )
    );
    await streamAgentLoop(
      { message: 'Reach by title.', mode: 'agent', agentVersion: 'v2' },
      { recover: jest.fn(async () => null), savedPollMs: 0 }
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});
