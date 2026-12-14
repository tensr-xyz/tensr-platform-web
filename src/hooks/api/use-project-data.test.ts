import { QueryClient } from '@tanstack/react-query';
import {
  invalidateDatasetTables,
  PROJECT_STALE_MS,
  projectQueryKeys,
} from '@/lib/project-query-cache';
import { clearSessionMe } from '@/lib/session-me-cache';
import {
  ensureMe,
  ensureProjectDetail,
  ensureProjectMembers,
  ensureWorkspaceDatasets,
  fetchColumnDependencies,
  fetchColumnValues,
  fetchDatasetMetadata,
  fetchDatasetTableList,
  fetchMe,
  fetchProjectSessions,
  fetchReportDocument,
  fetchTableBook,
  prefetchReportTableBooks,
  REPORT_DOCUMENT_CLIENT_TIMEOUT_MS,
  seedTableBook,
  splitCachedTableBooks,
  fetchProjectOutputs,
  fetchResponsesSheetPage,
  projectOutputsFileKey,
  responsesSheetPageKey,
  seedProjectOutputs,
  shouldRetryProjectQuery,
} from './use-project-data';
import { flowFetch, flowJson } from '@/lib/flow-api';
import { fetchMeProfile } from '@/lib/business-api';
import { cachedReportRuns } from '@/components/flow/report-pins';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
  flowFetch: jest.fn(),
  readableApiError: (text: string, statusText = '', status = 0) =>
    text.trim() || statusText.trim() || `HTTP ${status}`,
}));

const mockFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;
const mockFlowFetch = flowFetch as jest.MockedFunction<typeof flowFetch>;

function jsonResponse(body: unknown, status = 200): Response {
  // jsdom may lack Response; the WHATWG polyfill from undici/node is enough for text().
  const payload = JSON.stringify(body);
  if (typeof Response !== 'undefined') {
    return new Response(payload, {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 202 ? 'Accepted' : 'OK',
    async text() {
      return payload;
    },
    async json() {
      return body;
    },
  } as Response;
}

describe('shouldRetryProjectQuery', () => {
  it('retries a 5xx once, then stops', () => {
    const err = Object.assign(new Error('Tensr could not load this right now.'), { status: 500 });
    expect(shouldRetryProjectQuery(0, err)).toBe(true);
    expect(shouldRetryProjectQuery(1, err)).toBe(false);
  });

  it('never retries a 4xx', () => {
    const err = Object.assign(new Error('Project not found'), { status: 404 });
    expect(shouldRetryProjectQuery(0, err)).toBe(false);
  });
});

describe('shared Details cache ensure helpers', () => {
  beforeEach(() => {
    mockFlowJson.mockReset();
    clearSessionMe();
  });

  it('fetches /api/me once when two callers ensure the same session key', async () => {
    mockFlowJson.mockResolvedValue({ user_id: 'u1', user: { id: 'u1', email: 'a@b.co' } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const [first, second] = await Promise.all([ensureMe(client), ensureMe(client)]);
    expect(first.user_id).toBe('u1');
    expect(second.user_id).toBe('u1');
    expect(mockFlowJson).toHaveBeenCalledTimes(1);
    expect(mockFlowJson).toHaveBeenCalledWith('/api/me');
    expect(client.getQueryData(projectQueryKeys.me())).toEqual(first);
    expect(PROJECT_STALE_MS.session).toBe(Number.POSITIVE_INFINITY);
  });

  it('shares one /api/me between auth profile and flow fetchMe', async () => {
    const profile = {
      user: { userId: 'u1', email: 'a@b.co', firstName: 'A', lastName: 'B' },
      entitlements: { plan_code: 'pro' },
      subscription: null,
      user_id: 'u1',
    };
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => profile,
      text: async () => '',
      status: 200,
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const fromAuth = await fetchMeProfile();
    const fromFlow = await fetchMe();
    expect(fromAuth.user.userId).toBe('u1');
    expect(fromFlow.user_id).toBe('u1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0] || '')).toContain('/api/me');
  });

  it('caches workspace tips list across ensure callers', async () => {
    mockFlowJson.mockResolvedValue([
      { dataset_id: 'd1', project_id: 'p1' },
      { dataset_id: 'd2', project_id: 'p2' },
    ]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const [first, second] = await Promise.all([
      ensureWorkspaceDatasets(client),
      ensureWorkspaceDatasets(client),
    ]);
    expect(first).toHaveLength(2);
    expect(second).toBe(first);
    expect(mockFlowJson).toHaveBeenCalledTimes(1);
    expect(mockFlowJson).toHaveBeenCalledWith('/datasets?scope=all');
    expect(client.getQueryData(projectQueryKeys.workspaceDatasets())).toEqual(first);
  });

  it('unwraps { datasets } workspace payloads and keeps preview cache keys stable', async () => {
    mockFlowJson.mockResolvedValue({ datasets: [{ dataset_id: 'wave-a' }] });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const rows = await ensureWorkspaceDatasets(client);
    expect(rows).toEqual([{ dataset_id: 'wave-a' }]);
    client.setQueryData(projectQueryKeys.preview('wave-a'), {
      headers: ['Age'],
      rows: [[34]],
    });
    expect(client.getQueryData(projectQueryKeys.preview('wave-a'))).toEqual({
      headers: ['Age'],
      rows: [[34]],
    });
  });

  it('fetches /api/projects/:id once when two callers ensure the same detail key', async () => {
    mockFlowJson.mockResolvedValue({
      project: { id: 'p1', name: 'Study' },
      datasets: [{ dataset_id: 'd1' }],
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const [first, second] = await Promise.all([
      ensureProjectDetail(client, 'p1'),
      ensureProjectDetail(client, 'p1'),
    ]);
    expect(first.project?.id).toBe('p1');
    expect(second).toEqual(first);
    expect(mockFlowJson).toHaveBeenCalledTimes(1);
    expect(mockFlowJson).toHaveBeenCalledWith('/api/projects/p1');
    expect(client.getQueryData(projectQueryKeys.detail('p1'))).toEqual(first);
  });

  it('shares members under a project key', async () => {
    mockFlowJson.mockResolvedValueOnce({ members: [{ user_id: 'u1', role: 'editor' }] });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const members = await ensureProjectMembers(client, 'p1');
    const again = await ensureProjectMembers(client, 'p1');
    expect(members).toEqual([{ user_id: 'u1', role: 'editor' }]);
    expect(again).toBe(members);
    expect(mockFlowJson).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(projectQueryKeys.members('p1'))).toEqual(members);
  });
});

describe('Responses sheet page cache slots', () => {
  beforeEach(() => {
    mockFlowJson.mockReset();
  });

  it('builds distinct page keys for offset, limit, and filter sets', () => {
    expect(responsesSheetPageKey(0, 50)).toBe('0:50:[]');
    expect(responsesSheetPageKey(100, 25, '[{"field":"region"}]')).toBe(
      '100:25:[{"field":"region"}]'
    );
    expect(responsesSheetPageKey(0, 1000, '[{"op":"eq"}]')).not.toBe(
      responsesSheetPageKey(0, 50, '[{"op":"eq"}]')
    );
  });

  it('fetches a synthetic sheet page into the shared shape', async () => {
    mockFlowJson.mockResolvedValue({
      columns: [{ name: 'q1', label: 'Favourite drink' }],
      headers: ['Favourite drink'],
      variable_names: ['q1'],
      rows: [['Tea'], ['Coffee']],
      n_rows: 2,
    });
    const page = await fetchResponsesSheetPage('ds-wave', 0, 50);
    expect(page).toEqual({
      columns: [{ name: 'q1', label: 'Favourite drink' }],
      headers: ['Favourite drink'],
      variableNames: ['q1'],
      rows: [['Tea'], ['Coffee']],
      n: 2,
    });
    expect(String(mockFlowJson.mock.calls[0]?.[0] || '')).toContain(
      '/datasets/ds-wave/preview?offset=0&limit=50'
    );
  });

  it('keeps filtered wide pages and later offsets as separate cache entries', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const first = {
      columns: [],
      headers: ['A'],
      variableNames: ['a'],
      rows: [[1]],
      n: 1,
    };
    const second = {
      columns: [],
      headers: ['A'],
      variableNames: ['a'],
      rows: [[2]],
      n: 9,
    };
    const filtered = {
      columns: [],
      headers: ['A'],
      variableNames: ['a'],
      rows: [[3]],
      n: 3,
    };
    client.setQueryData(projectQueryKeys.sheetPage('ds-a', responsesSheetPageKey(0, 50)), first);
    client.setQueryData(projectQueryKeys.sheetPage('ds-a', responsesSheetPageKey(50, 50)), second);
    client.setQueryData(
      projectQueryKeys.sheetPage('ds-a', responsesSheetPageKey(0, 1000, '[{"op":"eq"}]')),
      filtered
    );
    expect(
      client.getQueryData(projectQueryKeys.sheetPage('ds-a', responsesSheetPageKey(0, 50)))
    ).toEqual(first);
    expect(
      client.getQueryData(projectQueryKeys.sheetPage('ds-a', responsesSheetPageKey(50, 50)))
    ).toEqual(second);
    expect(
      client.getQueryData(
        projectQueryKeys.sheetPage('ds-a', responsesSheetPageKey(0, 1000, '[{"op":"eq"}]'))
      )
    ).toEqual(filtered);
  });
});

describe('Outputs list shared cache', () => {
  beforeEach(() => {
    mockFlowJson.mockReset();
  });

  it('joins dataset ids for the Outputs file key', () => {
    expect(projectOutputsFileKey([])).toBe('');
    expect(
      projectOutputsFileKey([
        { id: 'wave-a', name: 'Wave A' },
        { id: 'wave-b', name: 'Wave B' },
      ])
    ).toBe('wave-a,wave-b');
    expect(
      projectOutputsFileKey([
        { id: '', name: 'Missing' },
        { id: 'only', name: 'Only' },
      ])
    ).toBe('only');
  });

  it('prefers overview runs and labels them with file names', async () => {
    mockFlowJson.mockResolvedValueOnce({
      ok: true,
      runs: [
        {
          id: 'run-1',
          op: 'banner',
          title: 'Brand × Region',
          created_at: '2026-03-02T10:00:00Z',
          status: 'complete',
          dataset_id: 'ds-north',
        },
      ],
    });
    const payload = await fetchProjectOutputs('proj-1', [
      { id: 'ds-north', name: 'North wave' },
      { id: 'ds-south', name: 'South wave' },
    ]);
    expect(payload.runs).toHaveLength(1);
    expect(payload.runs[0]?.file).toBe('North wave');
    expect(payload.raw).toHaveLength(1);
    expect(String(mockFlowJson.mock.calls[0]?.[0] || '')).toContain(
      '/api/projects/proj-1/overview'
    );
  });

  it('falls back to per-file /runs when overview has none', async () => {
    mockFlowJson
      .mockResolvedValueOnce({ ok: true, runs: [] })
      .mockResolvedValueOnce({
        runs: [
          {
            id: 'run-a',
            op: 'correlation',
            title: 'Age × Score',
            created_at: '2026-01-01T00:00:00Z',
            status: 'complete',
          },
        ],
      })
      .mockResolvedValueOnce({
        runs: [
          {
            id: 'run-b',
            op: 'ttest',
            title: 'A vs B',
            created_at: '2026-02-01T00:00:00Z',
            status: 'complete',
          },
        ],
      });
    const payload = await fetchProjectOutputs('proj-2', [
      { id: 'ds-1', name: 'File one' },
      { id: 'ds-2', name: 'File two' },
    ]);
    expect(payload.runs.map(run => run.id)).toEqual(['run-b', 'run-a']);
    expect(payload.runs[0]?.file).toBe('File two');
    expect(payload.runs[1]?.file).toBe('File one');
    expect(mockFlowJson.mock.calls.some(call => String(call[0]).includes('/runs'))).toBe(true);
  });

  it('seeds the Outputs query key from overview runs without refetching', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const raw = [
      {
        id: 'run-seed',
        op: 'nps',
        title: 'NPS',
        created_at: '2026-04-01T12:00:00Z',
        status: 'complete',
        dataset_id: 'ds-x',
      },
    ];
    const payload = seedProjectOutputs(client, 'proj-seed', 'ds-x', raw, [
      { id: 'ds-x', name: 'Seed file' },
    ]);
    expect(payload.runs[0]?.file).toBe('Seed file');
    expect(client.getQueryData(projectQueryKeys.outputs('proj-seed', 'ds-x'))).toEqual(payload);
    expect(cachedReportRuns('proj-seed')).toEqual(raw);
  });
});

jest.mock('@/lib/tables-async', () => {
  const actual = jest.requireActual('@/lib/tables-async') as Record<string, unknown>;
  return {
    ...actual,
    // Identity so shared-cache tests stay about fetchQuery, not the worker poller.
    resolveTablePayload: async (body: unknown) => body,
  };
});

describe('Tables and Report shared reads', () => {
  const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
  beforeEach(() => {
    mockFlowJson.mockReset();
    mockFlowFetch.mockReset();
  });

  it.each([
    ['one file, three callers', 'd1', 3],
    ['another file, two callers', 'd2', 2],
    ['a single caller', 'd3', 1],
  ])('reads file metadata once for %s', async (_n, id, callers) => {
    mockFlowJson.mockResolvedValue({ columns: [{ name: 'a' }] });
    const client = makeClient();
    for (let i = 0; i < callers; i += 1) await fetchDatasetMetadata(client, id);
    expect(mockFlowJson).toHaveBeenCalledTimes(1);
    expect(mockFlowJson).toHaveBeenCalledWith(`/datasets/${id}/metadata`);
    expect(client.getQueryData(projectQueryKeys.columns(id))).toEqual({ columns: [{ name: 'a' }] });
  });

  it('shares one in-flight table list between concurrent callers and keys per file', async () => {
    mockFlowJson.mockResolvedValue({ specs: [] });
    const client = makeClient();
    await Promise.all([fetchDatasetTableList(client, 'a'), fetchDatasetTableList(client, 'a')]);
    await fetchDatasetTableList(client, 'b');
    expect(mockFlowJson).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['Q1', '/datasets/d/columns/Q1/values'],
    ['q 2/a', '/datasets/d/columns/q%202%2Fa/values'],
    ['Ünï', `/datasets/d/columns/${encodeURIComponent('Ünï')}/values`],
  ])('reads values for column %s once and encodes the name', async (column, path) => {
    mockFlowJson.mockResolvedValue({ values: ['1'], n: 4 });
    const client = makeClient();
    await fetchColumnValues(client, 'd', column);
    await fetchColumnValues(client, 'd', column);
    expect(mockFlowJson).toHaveBeenCalledTimes(1);
    expect(mockFlowJson).toHaveBeenCalledWith(path);
  });

  it('keys values and dependencies per column', async () => {
    mockFlowJson.mockResolvedValue({});
    const client = makeClient();
    await fetchColumnValues(client, 'd', 'a');
    await fetchColumnValues(client, 'd', 'b');
    await fetchColumnDependencies(client, 'd', 'a');
    await fetchColumnDependencies(client, 'd', 'a');
    expect(mockFlowJson).toHaveBeenCalledTimes(3);
  });

  it('opens a saved table once, then again only after the table was written', async () => {
    mockFlowFetch
      .mockResolvedValueOnce(
        jsonResponse({
          ok: true,
          spec: { id: 's', stubs: [{ column: 'spend' }], banners: [{ column: 'age' }] },
          banner_columns: [{ id: 'age' }],
          rows: [{ id: 'r1' }],
          v: 1,
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          ok: true,
          spec: { id: 's', stubs: [{ column: 'spend' }], banners: [{ column: 'age' }] },
          banner_columns: [{ id: 'age' }],
          rows: [{ id: 'r1' }],
          v: 2,
        })
      );
    const client = makeClient();
    expect((await fetchTableBook(client, 'd', 's')).v).toBe(1);
    expect((await fetchTableBook(client, 'd', 's')).v).toBe(1);
    expect(mockFlowFetch).toHaveBeenCalledTimes(1);
    await invalidateDatasetTables(client, 'd', { specId: 's' });
    expect((await fetchTableBook(client, 'd', 's')).v).toBe(2);
    expect(mockFlowFetch).toHaveBeenCalledTimes(2);
  });

  it('does not cache a failed table open and keeps the original error', async () => {
    mockFlowFetch
      .mockResolvedValueOnce(jsonResponse({ detail: 'Source changed' }, 409))
      .mockResolvedValueOnce(
        jsonResponse({
          ok: true,
          spec: { id: 's', stubs: [{ column: 'spend' }] },
          rows: [{ id: 'r1' }],
        })
      );
    const client = makeClient();
    await expect(fetchTableBook(client, 'd', 's')).rejects.toMatchObject({ status: 409 });
    await expect(fetchTableBook(client, 'd', 's')).resolves.toMatchObject({ ok: true });
  });

  it.each([
    {
      name: 'pending JSON',
      first: { status: 202, body: { status: 'pending', run_id: 'run-a' } },
    },
    {
      name: '202 with only run_id',
      first: { status: 202, body: { run_id: 'run-b' } },
    },
    {
      name: 'queued alias',
      first: { status: 202, body: { status: 'queued', run_id: 'run-c' } },
    },
  ])('follows HTTP 202 and retries when the run book is thin ($name)', async ({ first }) => {
    const rich = {
      ok: true,
      spec: {
        id: 'spec-t1',
        stubs: [{ column: 'spend' }],
        banners: [{ column: 'region' }, { column: 'gender' }, { column: 'age' }],
      },
      banner_columns: [{ id: 'region' }, { id: 'gender' }, { id: 'age' }],
      rows: [{ id: 'r1', label: 'Row', cells: [{ percent: 12 }] }],
    };
    // resolveTablePayload is identity in this file — first return is unusable, second GET is rich.
    mockFlowFetch
      .mockResolvedValueOnce(jsonResponse(first.body, first.status))
      .mockResolvedValueOnce(jsonResponse(rich, 200));
    const client = makeClient();
    const book = await fetchTableBook(client, 'd', 'spec-t1');
    expect(book.spec).toEqual(rich.spec);
    expect(mockFlowFetch).toHaveBeenCalledTimes(2);
    expect(String(mockFlowFetch.mock.calls[0]?.[0] || '')).toContain('/tables/spec-t1');
  });

  it.each([
    [0, 3],
    [2, 3],
    [3, 3],
    [1, 5],
  ])('splits %i cached books from %i listed tables', (cachedCount, total) => {
    const client = makeClient();
    const rows = Array.from({ length: total }, (_, index) => ({
      specId: `s${index}`,
      datasetId: index % 2 ? 'dB' : 'dA',
    }));
    rows
      .slice(0, cachedCount)
      .forEach(row => seedTableBook(client, row.datasetId, row.specId, { id: row.specId }));
    const { cached, missing } = splitCachedTableBooks(client, rows);
    expect(cached.size).toBe(cachedCount);
    expect(missing.map(row => row.specId)).toEqual(rows.slice(cachedCount).map(row => row.specId));
  });

  it('treats an invalidated book as missing so the Report refetches just that one', async () => {
    const client = makeClient();
    const rows = [
      { specId: 'a', datasetId: 'd' },
      { specId: 'b', datasetId: 'd' },
    ];
    rows.forEach(row => seedTableBook(client, row.datasetId, row.specId, { id: row.specId }));
    await invalidateDatasetTables(client, 'd', { specId: 'b' });
    const { cached, missing } = splitCachedTableBooks(client, rows);
    expect([...cached.keys()]).toEqual(['a']);
    expect(missing.map(row => row.specId)).toEqual(['b']);
  });

  it('serves chat sessions from the shared key without a second request', async () => {
    mockFlowJson.mockResolvedValue({ sessions: [{ session_id: 'x' }] });
    const client = makeClient();
    await fetchProjectSessions(client, 'p');
    const again = await fetchProjectSessions(client, 'p');
    expect(again).toEqual([{ session_id: 'x' }]);
    expect(mockFlowJson).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(projectQueryKeys.sessions('p'))).toEqual(again);
  });
});

describe('prefetchReportTableBooks', () => {
  const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
  beforeEach(() => {
    mockFlowJson.mockReset();
    mockFlowFetch.mockReset();
  });

  const overview = (n: number, stale = 0) => ({
    ok: true,
    tables: Array.from({ length: n }, (_, index) => ({
      spec_id: `s${index}`,
      dataset_id: 'dA',
      stale: index < stale,
    })),
  });

  function bookForPath(path: string) {
    const match = String(path).match(/\/tables\/([^/?]+)$/);
    const id = match?.[1] || 'unknown';
    return {
      id,
      spec: { id, stubs: [{ column: 'spend' }], banners: [{ column: 'age' }] },
      banner_columns: [{ id: 'age' }],
      rows: [{ id: 'r1', cells: [{ percent: 1 }] }],
    };
  }

  it.each([
    [3, 0, 3],
    [5, 2, 3],
    [20, 0, 12],
  ])(
    'GETs %i live books (%i stale skipped) up to %i, never via tables/open',
    async (n, stale, sent) => {
      const client = makeClient();
      client.setQueryData(projectQueryKeys.overview('p', 'dA'), overview(n, stale));
      mockFlowFetch.mockImplementation((async (path: string) =>
        jsonResponse(bookForPath(path))) as never);
      await prefetchReportTableBooks(client, 'p', 'dA', 'dA');
      const openCalls = mockFlowFetch.mock.calls.filter(call =>
        String(call[0]).includes('/tables/open')
      );
      expect(openCalls).toHaveLength(0);
      const bookCalls = mockFlowFetch.mock.calls.filter(call =>
        /\/datasets\/[^/]+\/tables\/[^/?]+$/.test(String(call[0]))
      );
      expect(bookCalls).toHaveLength(sent);
      expect(client.getQueryData(projectQueryKeys.tableBook('dA', `s${stale}`))).toEqual(
        bookForPath(`/datasets/dA/tables/s${stale}`)
      );
      // a second hover only fetches what the first pass left uncached
      mockFlowFetch.mockClear();
      await prefetchReportTableBooks(client, 'p', 'dA', 'dA');
      const remaining = Math.max(0, n - stale - sent);
      expect(mockFlowFetch).toHaveBeenCalledTimes(Math.min(12, remaining));
    }
  );

  it('does nothing before the overview is cached', async () => {
    await prefetchReportTableBooks(makeClient(), 'p', 'dA', 'dA');
    expect(mockFlowFetch).not.toHaveBeenCalled();
  });

  it('caps a large live set (40+) at the prefetch limit without tables/open', async () => {
    const client = makeClient();
    client.setQueryData(projectQueryKeys.overview('p', 'dA,dB,dC'), overview(48, 0));
    mockFlowFetch.mockImplementation((async (path: string) =>
      jsonResponse({ ...bookForPath(path), row_count: 10_000 })) as never);
    await prefetchReportTableBooks(client, 'p', 'dA,dB,dC', 'dA');
    expect(mockFlowFetch.mock.calls.some(call => String(call[0]).includes('/tables/open'))).toBe(
      false
    );
    expect(mockFlowFetch).toHaveBeenCalledTimes(12);
  });
});

describe('report/document client timeout (TEN-287)', () => {
  beforeEach(() => {
    mockFlowJson.mockReset();
    mockFlowJson.mockResolvedValue({
      ok: true,
      has_document: true,
      document: { pages: [{ id: 'p1', title: 'Cover', objects: [] }] },
    });
  });

  it.each([
    { name: 'small deck', pages: 2 },
    { name: 'mid deck', pages: 12 },
    { name: 'large deck', pages: 40 },
  ])('fetchReportDocument does not abort at 15s ($name)', async ({ pages }) => {
    expect(REPORT_DOCUMENT_CLIENT_TIMEOUT_MS).toBeGreaterThan(15_000);
    mockFlowJson.mockResolvedValue({
      ok: true,
      has_document: true,
      document: {
        pages: Array.from({ length: pages }, (_, i) => ({
          id: `p${i}`,
          title: `Page ${i}`,
          objects: [],
        })),
      },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await fetchReportDocument(client, `ds-report-${pages}`);
    expect(mockFlowJson).toHaveBeenCalled();
    const [, init] = mockFlowJson.mock.calls[0]!;
    const signal = (init as { signal?: AbortSignal } | undefined)?.signal;
    expect(signal).toBeInstanceOf(AbortSignal);
    // The old 15 s abort turned a slow Coffee GET into "Couldn't load this report".
    expect(REPORT_DOCUMENT_CLIENT_TIMEOUT_MS).toBeGreaterThanOrEqual(60_000);
  });
});
