import { TextDecoder, TextEncoder } from 'util';
import posthog from 'posthog-js';
import { ApiRequestError } from '@/lib/api-error';
import { EMPTY_TURN_ANSWER } from '@/components/flow/chat-output';
import {
  RUN_TOOK_TOO_LONG_ANSWER,
  STREAM_QUIET_MS,
  streamAgentLoop,
} from '@/lib/stream-agent-loop';

Object.assign(global, { TextDecoder, TextEncoder });

jest.mock('posthog-js', () => ({
  get_distinct_id: () => 'distinct-1',
  captureException: jest.fn(),
}));

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'test-token',
  getTensrApiHeaders: () => ({}),
}));

function sseFetchResponse(body: string, status = 200, extraHeaders?: Record<string, string>) {
  const encoded = new TextEncoder().encode(body);
  const headers = new Headers({
    'Content-Type': 'text/event-stream',
    ...(extraHeaders || {}),
  });
  return {
    ok: status >= 200 && status < 300,
    status,
    headers,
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
        };
      },
    },
  };
}

describe('streamAgentLoop', () => {
  beforeEach(() => {
    (global.fetch as jest.Mock).mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    ['a picked recipe', 'recipe-1', 'recipe-1'],
    ['no recipe', undefined, null],
    ['an empty pick', null, null],
  ])('sends %s with a v2 turn and returns which recipes were used', async (_name, picked, sent) => {
    (global.fetch as jest.Mock).mockResolvedValue(
      sseFetchResponse(
        'data: {"type":"result","response":{"status":"ok","mode":"agent","answer_markdown":"Done.","recipes_used":[{"recipe_id":"recipe-1","name":"Wave update","role":"chosen"}]}}\n\n'
      )
    );

    const result = await streamAgentLoop(
      { message: 'go', mode: 'agent', agentVersion: 'v2', recipeId: picked },
      {}
    );

    const body = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(body.recipe_id).toBe(sent);
    expect(result.recipes_used).toEqual([
      { recipe_id: 'recipe-1', name: 'Wave update', role: 'chosen' },
    ]);
  });

  it.each([
    [
      'an open output',
      { title: 'T', tables: [{ title: 'a', columns: ['x'], rows: [['1']] }] },
      false,
    ],
    ['nothing open (clears an earlier one)', {}, false],
    ['an open output on a resume hop', { title: 'T', tables: [] }, true],
  ])('sends %s with a v2 turn', async (_name, spec, resume) => {
    (global.fetch as jest.Mock).mockResolvedValue(
      sseFetchResponse(
        'data: {"type":"result","response":{"status":"ok","mode":"agent","answer_markdown":"Done."}}\n\n'
      )
    );
    await streamAgentLoop(
      { message: 'go', mode: 'agent', agentVersion: 'v2', openTableSpec: spec, resume },
      {}
    );
    const body = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(body.open_table_spec).toEqual(resume ? null : spec);
  });

  it('sends typed chat scope on a v2 turn and not on a bare resume', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      sseFetchResponse(
        'data: {"type":"result","response":{"status":"ok","mode":"agent","answer_markdown":"Done."}}\n\n'
      )
    );
    const chatScope = { segments: ['night-shift'], concepts: ['wait-time'] };
    await streamAgentLoop(
      { message: 'how do they differ', mode: 'agent', agentVersion: 'v2', chatScope },
      {}
    );
    const sent = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(sent.scope).toEqual(chatScope);
    expect(sent.message).toBe('how do they differ');

    (global.fetch as jest.Mock).mockClear();
    await streamAgentLoop(
      {
        message: 'how do they differ',
        mode: 'agent',
        agentVersion: 'v2',
        chatScope,
        resume: true,
      },
      {}
    );
    const resumed = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(resumed.scope).toBeUndefined();
  });

  it.each([
    ['apa7', 'apa7'],
    ['harvard', 'harvard'],
    [undefined, null],
    [null, null],
  ])('sends the chosen style %p to a v2 turn as %p', async (picked, sent) => {
    (global.fetch as jest.Mock).mockResolvedValue(
      sseFetchResponse(
        'data: {"type":"result","response":{"status":"ok","mode":"agent","answer_markdown":"Done."}}\n\n'
      )
    );

    await streamAgentLoop(
      { message: 'go', mode: 'agent', agentVersion: 'v2', outputStyle: picked },
      {}
    );

    const body = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(body.output_style).toBe(sent);
  });

  it('surfaces a v2 tool event as panel progress', async () => {
    const onProgress = jest.fn();
    (global.fetch as jest.Mock).mockResolvedValue(
      sseFetchResponse(
        'data: {"type":"tool_start","step":"run_operations","message":"Running banner table"}\n\n' +
          'data: {"type":"tool","name":"run_operations","message":"Running banner table"}\n\n' +
          'data: {"type":"result","response":{"status":"ok","mode":"agent","answer_markdown":"Done."}}\n\n'
      )
    );

    const result = await streamAgentLoop(
      { message: 'crosstab', mode: 'agent', agentVersion: 'v2' },
      { onProgress }
    );

    expect(result.answer_markdown).toBe('Done.');
    expect(onProgress).toHaveBeenCalledWith({
      type: 'tool_start',
      step: 'run_operations',
      message: 'Running banner table',
    });
    expect(onProgress).toHaveBeenCalledWith({
      type: 'tool',
      step: 'run_operations',
      message: 'Running banner table',
    });
  });

  it('reports the chat id before the result', async () => {
    const onSession = jest.fn();
    (global.fetch as jest.Mock).mockResolvedValue(
      sseFetchResponse(
        'data: {"type":"session","session_id":"sess-early"}\n\n' +
          'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-early","answer_markdown":"Done."}}\n\n'
      )
    );

    const result = await streamAgentLoop(
      { message: 'hello', mode: 'agent', agentVersion: 'v2' },
      { onSession }
    );

    expect(onSession).toHaveBeenCalledWith('sess-early');
    expect(result.session_id).toBe('sess-early');
  });

  it('surfaces progress then returns the result payload', async () => {
    const onProgress = jest.fn();
    (global.fetch as jest.Mock).mockResolvedValue(
      sseFetchResponse(
        'data: {"type":"progress","step":"context","message":"Reading dataset schema…"}\n\n' +
          'data: {"type":"result","response":{"status":"ok","mode":"agent","answer_markdown":"Done."}}\n\n'
      )
    );

    const result = await streamAgentLoop({ message: 'hello', mode: 'agent' }, { onProgress });

    expect(result.status).toBe('ok');
    expect(result.answer_markdown).toBe('Done.');
    expect(onProgress).toHaveBeenCalledWith({
      type: 'progress',
      step: 'context',
      message: 'Reading dataset schema…',
    });
  });

  it('returns the result even when a progress handler never settles', async () => {
    const onProgress = jest.fn(() => new Promise<void>(() => undefined));
    const burst =
      Array.from(
        { length: 35 },
        (_, i) =>
          `data: {"type":"tool_start","step":"tool","message":"Running step (${i + 1}/35)…"}\n\n`
      ).join('') +
      'data: {"type":"result","response":{"status":"ok","mode":"agent","answer_markdown":"Done."}}\n\n';
    (global.fetch as jest.Mock).mockResolvedValue(sseFetchResponse(burst));

    const result = await streamAgentLoop(
      { message: 'approve', mode: 'plan' },
      { onProgress: onProgress as unknown as (p: unknown) => void }
    );

    expect(result.answer_markdown).toBe('Done.');
    expect(onProgress).toHaveBeenCalledTimes(35);
  });

  it('resolves on the result event without waiting for the stream to close', async () => {
    const encoded = new TextEncoder().encode(
      'data: {"type":"progress","step":"tool","message":"Running merge datasets (3/5)…"}\n\n' +
        'data: {"type":"result","response":{"status":"ok","mode":"plan","answer_markdown":"Merged."}}\n\n'
    );
    const cancel = jest.fn(async () => undefined);
    let reads = 0;
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '',
      body: {
        getReader() {
          return {
            read() {
              reads += 1;
              return reads === 1
                ? Promise.resolve({ done: false, value: encoded })
                : new Promise(() => undefined);
            },
            cancel,
            releaseLock() {},
          };
        },
      },
    });

    const result = await streamAgentLoop({ message: 'approve', mode: 'plan' });

    expect(result.answer_markdown).toBe('Merged.');
    expect(reads).toBe(1);
    expect(cancel).toHaveBeenCalled();
  });

  it('maps a timeout event to ApiRequestError 504', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      sseFetchResponse(
        'data: {"type":"timeout","message":"hit the limit","response":{"status":"timeout","mode":"agent","answer_markdown":"hit the limit"}}\n\n' +
          'data: {"type":"result","response":{"status":"timeout","mode":"agent","answer_markdown":"hit the limit"}}\n\n'
      )
    );

    await expect(streamAgentLoop({ message: 'long prep', mode: 'agent' })).rejects.toMatchObject({
      status: 504,
    });
    await expect(streamAgentLoop({ message: 'long prep', mode: 'agent' })).rejects.toBeInstanceOf(
      ApiRequestError
    );
  });

  it('sends attachments and an approved import on the v2 stream', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      sseFetchResponse(
        'data: {"type":"result","response":{"status":"awaiting_approval","answer_markdown":"Plan"}}\n\n'
      )
    );
    await streamAgentLoop({
      message: 'merge this',
      mode: 'plan',
      agentVersion: 'v2',
      datasetId: 'ds-1',
      attachments: [{ filename: 'extra.csv', content_base64: 'YQ==' }],
      approvedToolCalls: [
        { tool_call_id: 'step-1', name: 'import_file', args: { filename: 'extra.csv' } },
      ],
    });
    const body = JSON.parse(String((global.fetch as jest.Mock).mock.calls[0][1].body));
    expect(body.dataset_id).toBe('ds-1');
    expect(body.attachments).toEqual([{ filename: 'extra.csv', content_base64: 'YQ==' }]);
    expect(body.approved_tool_calls[0].name).toBe('import_file');
    expect(body.approved_tool_call).toBeNull();
  });

  it('posts the v2 route, streams text, and resumes a continuing turn', async () => {
    const onDelta = jest.fn();
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        sseFetchResponse(
          'data: {"type":"delta","text":"Partial "}\n\n' +
            'data: {"type":"result","response":{"status":"continuing","mode":"agent","session_id":"sess-1","answer_markdown":""}}\n\n'
        )
      )
      .mockResolvedValueOnce(
        sseFetchResponse(
          'data: {"type":"delta","text":"answer."}\n\n' +
            'data: {"type":"final","text":"Checked answer.","status":"ok"}\n\n' +
            'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-1","answer_markdown":"Checked answer."}}\n\n'
        )
      );

    const result = await streamAgentLoop(
      { message: 'crosstab', mode: 'agent', agentVersion: 'v2', sessionId: 'sess-1' },
      { onDelta }
    );

    expect(result.answer_markdown).toBe('Checked answer.');
    expect(onDelta).toHaveBeenNthCalledWith(1, 'Partial ');
    expect(onDelta).toHaveBeenNthCalledWith(2, '\n\n');
    expect(onDelta).toHaveBeenNthCalledWith(3, 'answer.');
    const firstUrl = String((global.fetch as jest.Mock).mock.calls[0][0]);
    const secondBody = JSON.parse(String((global.fetch as jest.Mock).mock.calls[1][1].body));
    expect(firstUrl).toContain('/assistant/agent-loop-v2/stream');
    expect(secondBody).toMatchObject({ resume: true, session_id: 'sess-1', message: '' });
  });

  it('never returns a blank answer after continuing hops are exhausted', async () => {
    const emptyContinuing =
      'data: {"type":"result","response":{"status":"continuing","mode":"agent","session_id":"sess-empty","answer_markdown":""}}\n\n';
    // RESUME_HOP_LIMIT is 8 — need initial + 8 resumes, then the 9th continuing forces ok.
    for (let i = 0; i < 10; i += 1) {
      (global.fetch as jest.Mock).mockResolvedValueOnce(sseFetchResponse(emptyContinuing));
    }

    const result = await streamAgentLoop({
      message: 'go ahead',
      mode: 'agent',
      agentVersion: 'v2',
      sessionId: 'sess-empty',
    });

    expect(result.status).toBe('ok');
    // TEN-277: nothing landed and nothing is building, so the turn ends in plain words.
    expect(result.answer_markdown).toBe(RUN_TOOK_TOO_LONG_ANSWER);
    expect(result.answer_markdown.trim()).not.toBe('');
  });

  it('TEN-192: hop exhaustion salvages a finished banner line over a blank stub', async () => {
    const continuingWithTable =
      'data: {"type":"result","response":{"status":"continuing","mode":"agent","session_id":"sess-salvage","answer_markdown":"The run is status {{r1.ok}}.","tool_results":[{"procedure":"banner_table","summary":{"line":"Brand Alpha leads at 71.1%."}}]}}\n\n';
    for (let i = 0; i < 10; i += 1) {
      (global.fetch as jest.Mock).mockResolvedValueOnce(sseFetchResponse(continuingWithTable));
    }

    const result = await streamAgentLoop({
      message: 'Show reach',
      mode: 'agent',
      agentVersion: 'v2',
      sessionId: 'sess-salvage',
    });

    expect(result.status).toBe('ok');
    expect(result.answer_markdown).toContain('71.1');
    expect(result.answer_markdown).not.toContain('{{');
  });

  it('fills a visible message when the result has no text', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      sseFetchResponse(
        'data: {"type":"progress","step":"model","message":"Reading the request"}\n\n' +
          'data: {"type":"result","response":{"status":"ok","mode":"agent","answer_markdown":""}}\n\n'
      )
    );
    const result = await streamAgentLoop({
      message: 'go ahead without a weight',
      mode: 'agent',
      agentVersion: 'v2',
    });
    expect(result.answer_markdown).toBe(EMPTY_TURN_ANSWER);
  });

  it('replaces streamed text when a delta says the table block changed', async () => {
    const onReplace = jest.fn();
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      sseFetchResponse(
        'data: {"type":"delta","text":"The table follows.\\n\\n| group |\\n","replace":true}\n\n' +
          'data: {"type":"result","response":{"status":"ok","mode":"agent","answer_markdown":"The table follows.\\n\\n| group |"}}\n\n'
      )
    );
    const result = await streamAgentLoop(
      { message: 'crosstab', mode: 'agent', agentVersion: 'v2' },
      { onReplace }
    );
    expect(onReplace).toHaveBeenCalledWith('The table follows.\n\n| group |\n');
    expect(result.answer_markdown).toContain('| group |');
  });

  it('reads the saved session when the stream closes before a result', async () => {
    const recover = jest.fn(async () => ({
      status: 'ok' as const,
      mode: 'agent' as const,
      answer_markdown: 'Saved answer.',
    }));
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '',
      body: {
        getReader() {
          return {
            async read() {
              return { done: true, value: undefined };
            },
            releaseLock() {},
            async cancel() {},
          };
        },
      },
    });

    const result = await streamAgentLoop(
      { message: 'compare the groups', mode: 'agent', agentVersion: 'v2' },
      { recover }
    );

    expect(result.answer_markdown).toBe('Saved answer.');
    expect(recover).toHaveBeenCalledTimes(1);
  });

  it('TEN-277: unfinished stub resumes and returns the stored result, never keeps did-not-finish', async () => {
    const onProgress = jest.fn();
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        sseFetchResponse(
          'data: {"type":"progress","step":"keepalive","message":"Still working…"}\n\n' +
            'data: {"type":"result","response":{"status":"error","mode":"agent","session_id":"sess-alive","answer_markdown":"The reply did not finish. Ask again."}}\n\n'
        )
      )
      .mockResolvedValueOnce(
        sseFetchResponse(
          'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-alive","answer_markdown":"Beta reaches 38% (index 210)."}}\n\n'
        )
      );

    const result = await streamAgentLoop(
      {
        message: 'Reach of Beta among finance leads, percent and index.',
        mode: 'agent',
        agentVersion: 'v2',
        sessionId: 'sess-alive',
      },
      { onProgress }
    );

    expect(result.answer_markdown).toContain('38%');
    expect(result.answer_markdown.toLowerCase()).not.toContain('did not finish');
    expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({ message: 'Still working…' }));
    const secondBody = JSON.parse(String((global.fetch as jest.Mock).mock.calls[1][1].body));
    expect(secondBody).toMatchObject({ resume: true, session_id: 'sess-alive', message: '' });
  });

  it('TEN-277: empty stream close with a session id resumes instead of throwing AgentStreamClosed', async () => {
    const onProgress = jest.fn();
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'Content-Type': 'text/event-stream' }),
        text: async () => '',
        body: {
          getReader() {
            return {
              async read() {
                return { done: true, value: undefined };
              },
              releaseLock() {},
              async cancel() {},
            };
          },
        },
      })
      .mockResolvedValueOnce(
        sseFetchResponse(
          'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-empty-close","answer_markdown":"Gamma reaches 22% among CFOs."}}\n\n'
        )
      );

    const result = await streamAgentLoop(
      {
        message: 'Share who read Gamma among CFOs.',
        mode: 'agent',
        agentVersion: 'v2',
        sessionId: 'sess-empty-close',
      },
      { onProgress }
    );

    expect(result.answer_markdown).toContain('22%');
    expect(result.answer_markdown.toLowerCase()).not.toContain('did not finish');
    expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({ message: 'Still working…' }));
  });

  it('TEN-277: recover of a finished turn beats an unfinished stream stub', async () => {
    const recover = jest.fn(async () => ({
      status: 'ok' as const,
      mode: 'agent' as const,
      answer_markdown: 'Delta leads at 55% (index 190).',
      tool_results: [
        { procedure: 'banner_table', summary: { line: 'Delta leads at 55% (index 190).' } },
      ],
    }));
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      sseFetchResponse(
        'data: {"type":"result","response":{"status":"error","mode":"agent","session_id":"sess-recover","answer_markdown":"The reply did not finish. Ask again."}}\n\n'
      )
    );

    const result = await streamAgentLoop(
      {
        message: 'Index for Delta among buyers.',
        mode: 'agent',
        agentVersion: 'v2',
        sessionId: 'sess-recover',
      },
      { recover }
    );

    expect(result.answer_markdown).toContain('55%');
    expect(result.answer_markdown.toLowerCase()).not.toContain('did not finish');
    expect(recover).toHaveBeenCalled();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('TEN-242 C6: a finished lead stays when the saved turn is still the working note', async () => {
    const recover = jest.fn(async () => ({
      status: 'ok' as const,
      mode: 'agent' as const,
      answer_markdown: 'Checking the reach figures.',
    }));
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      sseFetchResponse(
        'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-lead","answer_markdown":"Checking the reach figures.","tool_results":[{"procedure":"banner_table","summary":{"line":"Harbour Press leads at 41%."}}]}}\n\n'
      )
    );

    const result = await streamAgentLoop(
      {
        message: 'reach',
        mode: 'agent',
        agentVersion: 'v2',
        sessionId: 'sess-lead',
      },
      { recover }
    );

    expect(result.answer_markdown).toBe('Harbour Press leads at 41%.');
    expect(result.answer_markdown).not.toContain('Checking the reach figures.');
  });

  it.each([
    { reason: 'unfinished_stub', answer: 'The reply did not finish. Ask again.' },
    { reason: 'plan_intent_exhausted', answer: 'The reply did not finish. Ask again.' },
    {
      reason: 'lookup_only_exhausted',
      answer:
        'That did not produce a usable answer from the steps that ran. Ask again, or name the columns to use.',
    },
    { reason: 'empty_stub', answer: 'The reply did not finish. Ask again.' },
  ])(
    'TEN-277: a turn the server ended ($reason) is final and is not resumed again',
    async ({ reason, answer }) => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(
        sseFetchResponse(
          `data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-final","answer_markdown":${JSON.stringify(answer)},"turn_state":{"stop_reason":"${reason}"}}}\n\n`
        )
      );

      const result = await streamAgentLoop(
        {
          message: 'Share of readers by title.',
          mode: 'agent',
          agentVersion: 'v2',
          sessionId: 'sess-final',
        },
        {}
      );

      expect(result.status).toBe('ok');
      expect(result.answer_markdown).toBe(answer);
      expect(global.fetch).toHaveBeenCalledTimes(1);
    }
  );

  it('TEN-277: the same text without a server stop reason (a cut stream) still resumes', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        sseFetchResponse(
          'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-cut","answer_markdown":"The reply did not finish. Ask again."}}\n\n'
        )
      )
      .mockResolvedValueOnce(
        sseFetchResponse(
          'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-cut","answer_markdown":"Alpha reaches 41%."}}\n\n'
        )
      );

    const result = await streamAgentLoop(
      { message: 'Reach of Alpha.', mode: 'agent', agentVersion: 'v2', sessionId: 'sess-cut' },
      {}
    );

    expect(result.answer_markdown).toContain('41%');
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    {
      name: 'lookup-only tool_results',
      first:
        'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-lookup","answer_markdown":"The reply did not finish. Ask again.","tool_results":[{"name":"search_variables","procedure":"search_variables"}]}}\n\n',
      second:
        'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-lookup","answer_markdown":"Alpha reaches 44% among CFOs."}}\n\n',
      sessionId: 'sess-lookup' as string | null,
    },
    {
      name: 'tools-ran denial without a table',
      first:
        'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-denial","answer_markdown":"The reply did not finish. Ask again."}}\n\n',
      second:
        'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-denial","answer_markdown":"Beta reaches 31% (index 160)."}}\n\n',
      sessionId: 'sess-denial' as string | null,
    },
    {
      name: 'session only from SSE event',
      first:
        'data: {"type":"session","session_id":"sess-from-event"}\n\n' +
        'data: {"type":"progress","step":"search_variables","message":"Looking up variables"}\n\n' +
        'data: {"type":"result","response":{"status":"error","mode":"agent","answer_markdown":"The reply did not finish. Ask again."}}\n\n',
      second:
        'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-from-event","answer_markdown":"Gamma reaches 19% among buyers."}}\n\n',
      sessionId: null,
    },
  ])('TEN-277: $name resumes instead of did-not-finish', async ({ first, second, sessionId }) => {
    const onProgress = jest.fn();
    const onSession = jest.fn();
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(sseFetchResponse(first))
      .mockResolvedValueOnce(sseFetchResponse(second));

    const result = await streamAgentLoop(
      {
        message: 'Reach table for the named audience.',
        mode: 'agent',
        agentVersion: 'v2',
        sessionId,
      },
      { onProgress, onSession }
    );

    expect(result.answer_markdown.toLowerCase()).not.toContain('did not finish');
    expect(result.answer_markdown).toMatch(/\d+%/);
    expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({ message: 'Still working…' }));
    const secondBody = JSON.parse(String((global.fetch as jest.Mock).mock.calls[1][1].body));
    expect(secondBody.resume).toBe(true);
    expect(String(secondBody.session_id || '')).not.toBe('');
  });

  it('TEN-277: quiet recover of lookup-only unfinished stub does not finish as did-not-finish', async () => {
    jest.useFakeTimers();
    let recoverCalls = 0;
    const recover = jest.fn(async () => {
      recoverCalls += 1;
      if (recoverCalls === 1) {
        return {
          status: 'ok' as const,
          mode: 'agent' as const,
          answer_markdown: 'The reply did not finish. Ask again.',
          tool_results: [{ name: 'search_variables', procedure: 'search_variables' }],
        };
      }
      return {
        status: 'ok' as const,
        mode: 'agent' as const,
        answer_markdown: 'Reach lands at 27%.',
      };
    });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'Content-Type': 'text/event-stream' }),
      body: {
        getReader() {
          return {
            read() {
              return new Promise(() => undefined);
            },
            releaseLock() {},
            async cancel() {},
          };
        },
      },
    });

    const pending = streamAgentLoop(
      {
        message: 'Share who read the title among CFOs.',
        mode: 'agent',
        agentVersion: 'v2',
        sessionId: 'sess-quiet-lookup',
      },
      { recover }
    );
    await jest.advanceTimersByTimeAsync(STREAM_QUIET_MS);
    expect(recover).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(STREAM_QUIET_MS);
    await expect(pending).resolves.toMatchObject({ answer_markdown: 'Reach lands at 27%.' });
    expect(recover).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });

  const savedLead = (line: string) => ({
    status: 'ok' as const,
    mode: 'agent' as const,
    answer_markdown: line,
    tool_results: [{ procedure: 'banner_table', summary: { line } }],
  });

  it.each([
    { reason: 'unfinished_stub', lead: 'Alpha leads among buyers at 41% (index 150).' },
    { reason: 'empty_stub', lead: 'Beta reaches 23% of the weighted base.' },
    { reason: 'tools_ran_no_result', lead: 'Gamma over-indexes in the South (index 210).' },
  ])(
    'TEN-277: a turn the server ended on a stub ($reason) reads the lead it saved after that',
    async ({ reason, lead }) => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(
        sseFetchResponse(
          `data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-late","answer_markdown":"The reply did not finish. Ask again.","turn_state":{"stop_reason":"${reason}"}}}\n\n`
        )
      );
      const recover = jest.fn(async () => savedLead(lead));

      const result = await streamAgentLoop(
        { message: 'Reach by title.', mode: 'agent', agentVersion: 'v2', sessionId: 'sess-late' },
        { recover }
      );

      expect(result.answer_markdown).toBe(lead);
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(recover).toHaveBeenCalledTimes(1);
    }
  );

  it('TEN-277: a stub with nothing saved behind it is still shown as it is', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      sseFetchResponse(
        'data: {"type":"result","response":{"status":"ok","mode":"agent","session_id":"sess-none","answer_markdown":"The reply did not finish. Ask again.","turn_state":{"stop_reason":"unfinished_stub"}}}\n\n'
      )
    );
    const recover = jest.fn(async () => null);
    const result = await streamAgentLoop(
      { message: 'Reach by title.', mode: 'agent', agentVersion: 'v2', sessionId: 'sess-none' },
      { recover }
    );
    expect(result.answer_markdown).toBe(EMPTY_TURN_ANSWER);
    expect(recover).toHaveBeenCalledTimes(1);
  });

  const alwaysContinuing = () =>
    (global.fetch as jest.Mock).mockImplementation(async () =>
      sseFetchResponse(
        'data: {"type":"result","response":{"status":"continuing","mode":"agent","session_id":"sess-run","answer_markdown":"This turn is still running. Nothing has been reported yet."}}\n\n'
      )
    );

  it.each([
    { lands: 1, lead: 'Delta reaches 38% (index 140).' },
    { lands: 4, lead: 'Echo trails at 12% against 30% for Foxtrot.' },
    { lands: 12, lead: 'Among C-suite, 43% read the first title and 22% the second.' },
  ])(
    'TEN-277: when every resume hop is spent, the saved turn that lands after $lands read(s) is shown',
    async ({ lands, lead }) => {
      alwaysContinuing();
      let reads = 0;
      const recover = jest.fn(async () => {
        reads += 1;
        return reads < lands
          ? {
              status: 'continuing' as const,
              mode: 'agent' as const,
              answer_markdown: 'This turn is still running. Nothing has been reported yet.',
            }
          : savedLead(lead);
      });
      const onProgress = jest.fn();

      const result = await streamAgentLoop(
        {
          message: 'Compare two titles.',
          mode: 'agent',
          agentVersion: 'v2',
          sessionId: 'sess-run',
        },
        { recover, onProgress, savedPollMs: 0 }
      );

      expect(result.answer_markdown).toBe(lead);
      expect(result.answer_markdown.toLowerCase()).not.toContain('did not finish');
      // 8 hops, then the saved turn is read: no further stream is opened for it.
      expect(global.fetch).toHaveBeenCalledTimes(9);
      expect(recover.mock.calls.length).toBeGreaterThanOrEqual(lands);
    }
  );

  it('TEN-277: when nothing ever lands the wait is bounded and ends on the last stub', async () => {
    alwaysContinuing();
    const recover = jest.fn(async () => ({
      status: 'continuing' as const,
      mode: 'agent' as const,
      answer_markdown: 'This turn is still running. Nothing has been reported yet.',
    }));
    const result = await streamAgentLoop(
      { message: 'Compare two titles.', mode: 'agent', agentVersion: 'v2', sessionId: 'sess-run' },
      { recover, savedPollMs: 0 }
    );
    expect(result.status).toBe('ok');
    expect(recover.mock.calls.length).toBeLessThanOrEqual(13);
  });

  const continuingWith = (answer: string, toolResults: unknown[]) =>
    (global.fetch as jest.Mock).mockImplementation(async () =>
      sseFetchResponse(
        `data: ${JSON.stringify({
          type: 'result',
          response: {
            status: 'continuing',
            mode: 'agent',
            session_id: 'sess-dead',
            answer_markdown: answer,
            tool_results: toolResults,
          },
        })}\n\n`
      )
    );

  it.each([
    { answer: 'This turn is still running. Nothing has been reported yet.', tools: [] },
    {
      answer: 'This turn is still running. Nothing has been reported yet.',
      tools: [{ procedure: 'search_variables', summary: { line: 'Found 3 matches' } }],
    },
    { answer: '', tools: [{ name: 'run_operations', ok: false, summary: { line: '' } }] },
  ])(
    'TEN-277: a turn that outlived every wait with nothing landed ends plainly, not on "still running" ($tools.length tool rows)',
    async ({ answer, tools }) => {
      continuingWith(answer, tools);
      const recover = jest.fn(async () => null);
      const result = await streamAgentLoop(
        { message: 'Reach by title.', mode: 'agent', agentVersion: 'v2', sessionId: 'sess-dead' },
        { recover, savedPollMs: 0 }
      );
      expect(result.answer_markdown).toBe(RUN_TOOK_TOO_LONG_ANSWER);
      expect(result.answer_markdown).not.toMatch(/still running|nothing has been reported/i);
    }
  );

  it.each([{ status: 'pending' }, { status: 'running' }])(
    'TEN-277: a run still $status ends plainly once every wait is spent',
    async ({ status }) => {
      continuingWith('This turn is still running. Nothing has been reported yet.', [
        { procedure: 'banner_table', run_id: 'run-x', result: { status, pending: true } },
      ]);
      const recover = jest.fn(async () => null);
      const result = await streamAgentLoop(
        { message: 'Reach by title.', mode: 'agent', agentVersion: 'v2', sessionId: 'sess-dead' },
        { recover, savedPollMs: 0 }
      );
      expect(result.answer_markdown).toBe(RUN_TOOK_TOO_LONG_ANSWER);
    }
  );

  it('reads the saved session when the stream stays quiet', async () => {
    jest.useFakeTimers();
    const recover = jest.fn(async () => ({
      status: 'ok' as const,
      mode: 'agent' as const,
      answer_markdown: 'Saved answer.',
    }));
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '',
      body: {
        getReader() {
          return {
            read() {
              return new Promise(() => undefined);
            },
            releaseLock() {},
            async cancel() {},
          };
        },
      },
    });

    const pending = streamAgentLoop(
      { message: 'compare the groups', mode: 'agent', agentVersion: 'v2' },
      { recover }
    );
    await jest.advanceTimersByTimeAsync(STREAM_QUIET_MS);

    await expect(pending).resolves.toMatchObject({ answer_markdown: 'Saved answer.' });
    jest.useRealTimers();
  });

  it('captures a non-2xx stream with the session and distinct id', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(sseFetchResponse('nope', 503));
    await expect(
      streamAgentLoop({
        message: 'crosstab',
        mode: 'agent',
        agentVersion: 'v2',
        sessionId: 'sess-9',
      })
    ).rejects.toBeInstanceOf(ApiRequestError);
    expect(posthog.captureException).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ status: 503, session_id: 'sess-9', distinct_id: 'distinct-1' })
    );
    const headers = new Headers((global.fetch as jest.Mock).mock.calls[0][1].headers);
    expect(headers.get('X-Tensr-Distinct-Id')).toBe('distinct-1');
  });

  it('treats a proxied 503 continuing placeholder as unreachable, not a resume hop', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      sseFetchResponse(
        'data: {"type":"result","response":{"status":"continuing","mode":"agent","session_id":"sess-503","answer_markdown":"This turn is still running. Nothing has been reported yet."}}\n\n',
        200,
        { 'X-Tensr-Upstream-Status': '503' }
      )
    );
    await expect(
      streamAgentLoop({
        message: 'crosstab',
        mode: 'agent',
        agentVersion: 'v2',
        sessionId: 'sess-503',
      })
    ).rejects.toMatchObject({ status: 503 });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});
