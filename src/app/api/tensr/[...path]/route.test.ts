/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { getPostHogClient } from '@/lib/posthog-server';
import { GET, POST, forwardResponseHeaders, maxDuration, shouldDecodeBodyAsText } from './route';

jest.mock('@/lib/posthog-server', () => {
  const captureException = jest.fn();
  return { getPostHogClient: () => ({ captureException }) };
});

const FN_URL = 'https://abc123.lambda-url.us-east-1.on.aws/';
const API = 'https://5qv9lg3s55.execute-api.us-east-1.amazonaws.com';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(r => {
    resolve = r;
  });
  return { promise, resolve };
}

function sseBytes(payload: string): Uint8Array {
  return new TextEncoder().encode(`data: ${payload}\n\n`);
}

/** Emit all events immediately (for tests that only need a stream body). */
function immediateSse(events: string[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const e of events) controller.enqueue(sseBytes(e));
      controller.close();
    },
  });
}

/**
 * Emit event i, then wait for afterEmit[i] before event i+1.
 * Callers resolve each gate only after observing that event downstream.
 */
function gatedSse(
  events: string[],
  afterEmit: Array<Promise<void>>
): { stream: ReadableStream<Uint8Array>; upstreamClosed: () => boolean } {
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (let i = 0; i < events.length; i++) {
        controller.enqueue(sseBytes(events[i]!));
        if (i < afterEmit.length) await afterEmit[i];
      }
      closed = true;
      controller.close();
    },
  });
  return { stream, upstreamClosed: () => closed };
}

function post(path: string[]) {
  const req = new NextRequest(`http://localhost/api/tensr/${path.join('/')}`, {
    method: 'POST',
    headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'hi' }),
  });
  return POST(req, { params: Promise.resolve({ path }) });
}

describe('/api/tensr proxy: agent-loop stream', () => {
  const env = { ...process.env };
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_TENSR_API_URL = API;
    process.env.TENSR_ASSISTANT_STREAM_URL = FN_URL;
    fetchMock = jest.spyOn(global, 'fetch').mockImplementation(
      async () =>
        new Response(
          immediateSse(['{"type":"tool_start"}', '{"type":"tool_end"}', '{"type":"result"}']),
          {
            status: 200,
            headers: { 'Content-Type': 'text/event-stream' },
          }
        )
    );
  });

  afterEach(() => {
    fetchMock.mockRestore();
    process.env = { ...env };
  });

  it('calls the Function URL and hands each event on before the upstream finishes', async () => {
    const events = ['{"type":"tool_start"}', '{"type":"tool_end"}', '{"type":"result"}'];
    // Upstream emits event N+1 only after the reader has observed event N downstream.
    const gates = events.slice(0, -1).map(() => deferred());
    let upstreamClosed = (): boolean => true;
    fetchMock.mockImplementation(async () => {
      const gated = gatedSse(
        events,
        gates.map(g => g.promise)
      );
      upstreamClosed = gated.upstreamClosed;
      return new Response(gated.stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    });

    const res = await post(['assistant', 'agent-loop-v2', 'stream']);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://abc123.lambda-url.us-east-1.on.aws/api/assistant/agent-loop-v2/stream'
    );
    const sent = fetchMock.mock.calls[0][1] as RequestInit;
    expect(new Headers(sent.headers).get('Authorization')).toBe('Bearer t');
    expect(res.headers.get('Content-Type')).toContain('text/event-stream');
    expect(res.headers.get('X-Tensr-Upstream')).toBe('function-url');

    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    const received: string[] = [];
    let firstWhileUpstreamOpen = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!dec.decode(value).includes('data: ')) continue;
      received.push(events[received.length]!);
      if (received.length === 1) {
        // Streaming: first event arrives before upstream closes (not one blob at end).
        firstWhileUpstreamOpen = !upstreamClosed();
      }
      const gate = gates[received.length - 1];
      if (gate) gate.resolve();
    }
    expect(received).toHaveLength(3);
    expect(firstWhileUpstreamOpen).toBe(true);
    expect(upstreamClosed()).toBe(true);
  });

  it('sends the v2 stream to the Function URL without buffering', async () => {
    const res = await post(['assistant', 'agent-loop-v2', 'stream']);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://abc123.lambda-url.us-east-1.on.aws/api/assistant/agent-loop-v2/stream'
    );
    expect(res.headers.get('Content-Type')).toContain('text/event-stream');
    expect(res.headers.get('X-Tensr-Upstream')).toBe('function-url');
    await res.body?.cancel();
  });

  it('refuses the removed v1 agent-loop routes', async () => {
    const json = await post(['assistant', 'agent-loop']);
    expect(json.status).toBe(404);
    const stream = await post(['assistant', 'agent-loop', 'stream']);
    expect(stream.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses API Gateway for the v2 stream when no Function URL is set', async () => {
    delete process.env.TENSR_ASSISTANT_STREAM_URL;
    const res = await post(['assistant', 'agent-loop-v2', 'stream']);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/assistant/agent-loop-v2/stream`);
    expect(res.headers.get('X-Tensr-Upstream')).toBe('api-gateway');
  });

  it('forwards a 503 event-stream as 200 and records the original status', async () => {
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN = 'phc_test';
    const capture = getPostHogClient().captureException as jest.Mock;
    capture.mockClear();
    fetchMock.mockImplementation(
      async () =>
        new Response('data: {"type":"result","response":{"status":"ok"}}\n\n', {
          status: 503,
          headers: { 'Content-Type': 'text/event-stream' },
        })
    );
    const req = new NextRequest('http://localhost/api/tensr/assistant/agent-loop-v2/stream', {
      method: 'POST',
      headers: {
        authorization: 'Bearer t',
        'content-type': 'application/json',
        'x-tensr-distinct-id': 'user-1',
      },
      body: JSON.stringify({ message: 'hi', session_id: 'sess-9' }),
    });
    const res = await POST(req, {
      params: Promise.resolve({ path: ['assistant', 'agent-loop-v2', 'stream'] }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Tensr-Upstream-Status')).toBe('503');
    expect(capture).toHaveBeenCalledWith(
      expect.any(Error),
      'user-1',
      expect.objectContaining({ status: 503, session_id: 'sess-9', distinct_id: 'user-1' })
    );
    await res.body?.cancel();
  });

  it('treats an SSE first byte as 200 even when the upstream content type is not an event stream', async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(': ping\n\ndata: {"type":"result"}\n\n', {
          status: 503,
          headers: { 'Content-Type': 'text/plain' },
        })
    );
    const req = new NextRequest('http://localhost/api/tensr/assistant/agent-loop-v2/stream', {
      method: 'POST',
      headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'hi' }),
    });
    const res = await POST(req, {
      params: Promise.resolve({ path: ['assistant', 'agent-loop-v2', 'stream'] }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Tensr-Upstream-Status')).toBe('503');
    expect(res.headers.get('Content-Type')).toContain('text/event-stream');
    await res.body?.cancel();
  });

  it('turns a non-SSE 503 on a stream into a continuing event', async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response('{"detail":"unavailable"}', {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        })
    );
    const req = new NextRequest('http://localhost/api/tensr/assistant/agent-loop-v2/stream', {
      method: 'POST',
      headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'hi', session_id: 'sess-503' }),
    });
    const res = await POST(req, {
      params: Promise.resolve({ path: ['assistant', 'agent-loop-v2', 'stream'] }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Tensr-Upstream-Status')).toBe('503');
    const text = await res.text();
    expect(text).toContain('"status":"continuing"');
    expect(text).toContain('sess-503');
    expect(text).toContain('"response"');
    expect(text).toContain('still running');
  });
});

describe('tensr proxy body', () => {
  it('decodes only text and json', () => {
    expect(shouldDecodeBodyAsText('application/json; charset=utf-8')).toBe(true);
    expect(shouldDecodeBodyAsText('text/csv')).toBe(true);
    expect(shouldDecodeBodyAsText('text/event-stream')).toBe(true);
    expect(
      shouldDecodeBodyAsText('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    ).toBe(false);
    expect(shouldDecodeBodyAsText('application/pdf')).toBe(false);
    expect(
      shouldDecodeBodyAsText(
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      )
    ).toBe(false);
  });

  it.each([
    ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'banner.xlsx'],
    ['application/pdf', 'report.pdf'],
  ])('passes %s through byte-identical', async (contentType, filename) => {
    const payload = new Uint8Array([0xff, 0xfe, 0x00, 0x50, 0x4b, 0x03, 0x04, 0x80]);
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(payload, {
        status: 200,
        headers: { 'Content-Type': contentType },
      })
    );
    const req = new NextRequest(`http://localhost/api/tensr/reports/${filename}`);
    const res = await GET(req, { params: Promise.resolve({ path: ['reports', filename] }) });
    const got = new Uint8Array(await res.arrayBuffer());
    expect(Array.from(got)).toEqual(Array.from(payload));
    fetchMock.mockRestore();
  });
});

describe('tensr proxy body', () => {
  it('decodes only text and json', () => {
    expect(shouldDecodeBodyAsText('application/json; charset=utf-8')).toBe(true);
    expect(shouldDecodeBodyAsText('text/csv')).toBe(true);
    expect(shouldDecodeBodyAsText('text/event-stream')).toBe(true);
    expect(shouldDecodeBodyAsText('multipart/form-data; boundary=abc')).toBe(false);
    expect(
      shouldDecodeBodyAsText('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    ).toBe(false);
    expect(shouldDecodeBodyAsText('application/pdf')).toBe(false);
    expect(
      shouldDecodeBodyAsText(
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      )
    ).toBe(false);
  });

  it('forwards a multipart upload without decoding the bytes as text', async () => {
    process.env.NEXT_PUBLIC_TENSR_API_URL = API;
    const payload = new Uint8Array([0xff, 0xfe, 0x00, 0x50, 0x4b, 0x03, 0x04]);
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
      );
    const req = new NextRequest('http://localhost/api/tensr/datasets/upload?scope=personal', {
      method: 'POST',
      headers: {
        authorization: 'Bearer t',
        'content-type': 'multipart/form-data; boundary=abc',
      },
      body: payload,
    });
    await POST(req, { params: Promise.resolve({ path: ['datasets', 'upload'] }) });
    const sent = fetchMock.mock.calls[0][1] as RequestInit;
    const raw = sent.body;
    const bytes = raw instanceof ArrayBuffer ? new Uint8Array(raw) : new Uint8Array(raw as Buffer);
    expect(Array.from(bytes)).toEqual(Array.from(payload));
    fetchMock.mockRestore();
  });

  it.each([
    ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'banner.xlsx'],
    ['application/pdf', 'report.pdf'],
  ])('passes %s through byte-identical', async (contentType, filename) => {
    const payload = new Uint8Array([0xff, 0xfe, 0x00, 0x50, 0x4b, 0x03, 0x04, 0x80]);
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(payload, {
        status: 200,
        headers: { 'Content-Type': contentType },
      })
    );
    const req = new NextRequest(`http://localhost/api/tensr/reports/${filename}`);
    const res = await GET(req, { params: Promise.resolve({ path: ['reports', filename] }) });
    const got = new Uint8Array(await res.arrayBuffer());
    expect(Array.from(got)).toEqual(Array.from(payload));
    fetchMock.mockRestore();
  });
});

describe('/api/tensr proxy: dataset JSON', () => {
  const env = { ...process.env };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_TENSR_API_URL = API;
  });

  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('forwards Server-Timing on a JSON schema response', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response('{"schema":[]}', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Server-Timing': 'load_df;dur=20.0, schema;dur=1.5',
        },
      })
    );
    const req = new NextRequest('http://localhost/api/tensr/datasets/ds-1/schema');
    const res = await GET(req, {
      params: Promise.resolve({ path: ['datasets', 'ds-1', 'schema'] }),
    });
    expect(res.headers.get('Server-Timing')).toBe('load_df;dur=20.0, schema;dur=1.5');
    expect(await res.json()).toEqual({ schema: [] });
  });

  it('promotes X-Server-Timing when the gateway drops Server-Timing', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response('{"schema":[]}', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Server-Timing': 'load_df;dur=20.0, schema;dur=1.5',
        },
      })
    );
    const req = new NextRequest('http://localhost/api/tensr/datasets/ds-1/schema');
    const res = await GET(req, {
      params: Promise.resolve({ path: ['datasets', 'ds-1', 'schema'] }),
    });
    expect(res.headers.get('Server-Timing')).toBe('load_df;dur=20.0, schema;dur=1.5');
  });
});

describe('TEN-277: proxied body never claims to be gzipped after Node decompressed it', () => {
  const env = { ...process.env };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_TENSR_API_URL = API;
    process.env.TENSR_ASSISTANT_STREAM_URL = FN_URL;
  });

  it('TEN-277 C1: proxy maxDuration covers the measured multi-hop worst case (300s)', () => {
    // Measured live cuts at ~190–226s were multi-hop resumes after the old 60s proxy
    // closed a quiet stream. Keep this at/above the stream Lambda (240s) + deadline (200s).
    expect(maxDuration).toBe(300);
  });

  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it.each([
    [
      'dataset metadata',
      ['datasets', 'ds-meta-1', 'metadata'],
      { columns: [{ name: 'market', type: 'categorical' }], row_count: 12 },
    ],
    [
      'project overview',
      ['projects', 'proj-ov-9', 'overview'],
      { markets: ['UK', 'DE'], tables: 3, status: 'ready' },
    ],
    [
      'saved analysis run',
      ['datasets', 'analysis-runs', 'run-gz-3'],
      { status: 'complete', result: { kind: 'crosstab', n: 40 } },
    ],
  ])(
    'plain JSON for %s arrives without content-encoding even when upstream claimed gzip',
    async (_label, path, payload) => {
      const body = JSON.stringify(payload);
      jest.spyOn(global, 'fetch').mockResolvedValue(
        // Simulates Node fetch after auto-decompress: plain body, leftover gzip headers.
        new Response(body, {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Content-Encoding': 'gzip',
            'Content-Length': String(Math.max(8, Math.floor(body.length / 4))),
            'Cache-Control': 'no-store',
          },
        })
      );
      const req = new NextRequest(`http://localhost/api/tensr/${path.join('/')}`);
      const res = await GET(req, { params: Promise.resolve({ path }) });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-encoding')).toBeNull();
      expect(res.headers.get('Content-Encoding')).toBeNull();
      expect(res.headers.get('content-length')).toBeNull();
      expect(await res.json()).toEqual(payload);
    }
  );

  it.each([
    ['saved table book', ['datasets', 'ds-big-1', 'tables', 'spec-wide']],
    ['analysis run', ['datasets', 'analysis-runs', 'run-wide-9']],
    ['dataset metadata', ['datasets', 'ds-meta-gz', 'metadata']],
  ])('asks upstream for gzip on non-stream GET %s so large JSON fits', async (_label, path) => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const req = new NextRequest(`http://localhost/api/tensr/${path.join('/')}`, {
      headers: { authorization: 'Bearer t' },
    });
    await GET(req, { params: Promise.resolve({ path }) });
    expect(fetchSpy).toHaveBeenCalled();
    const init = fetchSpy.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = new Headers(init?.headers);
    expect(headers.get('Accept-Encoding')).toBe('gzip');
  });

  it.each([
    ['gzip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'book.xlsx'],
    ['br', 'application/pdf', 'slides.pdf'],
    ['deflate', 'application/octet-stream', 'blob.bin'],
  ])(
    'binary %s download drops content-encoding so the browser does not re-decode',
    async (encoding, contentType, filename) => {
      const payload = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0xff, 0x00, 0x11, 0x22]);
      jest.spyOn(global, 'fetch').mockResolvedValue(
        new Response(payload, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Content-Encoding': encoding,
            'Content-Length': '3',
          },
        })
      );
      const req = new NextRequest(`http://localhost/api/tensr/reports/${filename}`);
      const res = await GET(req, { params: Promise.resolve({ path: ['reports', filename] }) });
      expect(res.headers.get('content-encoding')).toBeNull();
      expect(res.headers.get('content-length')).toBeNull();
      expect(Array.from(new Uint8Array(await res.arrayBuffer()))).toEqual(Array.from(payload));
    }
  );

  it.each([
    {
      path: ['public', 'shares', 'tok-a'],
      password: 'secret-a',
      viewer: 'v-browser-a',
    },
    {
      path: ['public', 'shares', 'tok-b', 'unlock'],
      password: 'secret-b',
      viewer: 'v-browser-b',
    },
    {
      path: ['public', 'shares', 'tok-c', 'view'],
      password: '',
      viewer: 'v-browser-c',
    },
  ])(
    'forwards share password and viewer key on public share GETs (TEN-171 C7)',
    async ({ path, password, viewer }) => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
      const incoming: Record<string, string> = {
        authorization: 'Bearer guest',
        'x-share-viewer-key': viewer,
      };
      if (password) incoming['x-share-password'] = password;
      const req = new NextRequest(`http://localhost/api/tensr/${path.join('/')}`, {
        headers: incoming,
      });
      await GET(req, { params: Promise.resolve({ path }) });
      const init = fetchSpy.mock.calls[0]?.[1] as RequestInit | undefined;
      const headers = new Headers(init?.headers);
      expect(headers.get('X-Share-Viewer-Key')).toBe(viewer);
      if (password) {
        expect(headers.get('X-Share-Password')).toBe(password);
      } else {
        expect(headers.get('X-Share-Password')).toBeNull();
      }
    }
  );

  it.each([
    [': keepalive\n\ndata: {"type":"progress"}\n\n'],
    ['data: {"type":"result","response":{"status":"ok","answer_markdown":"Lead."}}\n\n'],
    ['event: ping\ndata: {}\n\n'],
  ])('SSE branch strips content-encoding for stream body %j', async sseBody => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(sseBody, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'Content-Encoding': 'gzip',
          'Content-Length': '12',
        },
      })
    );
    const res = await post(['assistant', 'agent-loop-v2', 'stream']);
    expect(res.headers.get('content-encoding')).toBeNull();
    expect(res.headers.get('content-length')).toBeNull();
    expect(res.headers.get('Content-Type')).toContain('text/event-stream');
    const text = await res.text();
    expect(text).toContain(sseBody.trim().slice(0, 8));
  });

  it.each([
    ['gzip', '2048'],
    ['br', '99'],
    ['deflate, gzip', '1'],
  ])(
    'forwardResponseHeaders drops content-encoding=%s and content-length=%s',
    (encoding, length) => {
      const from = new Headers({
        'Content-Type': 'application/json',
        'Content-Encoding': encoding,
        'Content-Length': length,
        'X-Server-Timing': 'load;dur=1',
        'X-Custom': 'keep',
      });
      const out = forwardResponseHeaders(from);
      expect(out.get('content-encoding')).toBeNull();
      expect(out.get('content-length')).toBeNull();
      expect(out.get('Content-Type')).toBe('application/json');
      expect(out.get('X-Custom')).toBe('keep');
      expect(out.get('Server-Timing')).toBe('load;dur=1');
    }
  );
});
