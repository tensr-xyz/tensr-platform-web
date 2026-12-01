import { QueryClient } from '@tanstack/react-query';
import { PROJECT_STALE_MS, projectQueryKeys } from '@/lib/project-query-cache';
import { clearSessionMe } from '@/lib/session-me-cache';
import {
  ensureMe,
  ensureProjectAskerLog,
  ensureProjectDetail,
  ensureProjectMembers,
  ensureWorkspaceDatasets,
  fetchMe,
  fetchProjectOutputs,
  fetchResponsesSheetPage,
  projectOutputsFileKey,
  responsesSheetPageKey,
  seedProjectOutputs,
  shouldRetryProjectQuery,
} from './use-project-data';
import { flowJson } from '@/lib/flow-api';
import { fetchMeProfile } from '@/lib/business-api';
import { cachedReportRuns } from '@/components/flow/report-pins';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

const mockFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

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

  it('shares members and asker-log under project keys', async () => {
    mockFlowJson
      .mockResolvedValueOnce({ members: [{ user_id: 'u1', role: 'editor' }] })
      .mockResolvedValueOnce({ turns: [{ turn_id: 't1', question: 'Q', answer: 'A' }] });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const members = await ensureProjectMembers(client, 'p1');
    const again = await ensureProjectMembers(client, 'p1');
    const turns = await ensureProjectAskerLog(client, 'p1');
    expect(members).toEqual([{ user_id: 'u1', role: 'editor' }]);
    expect(again).toBe(members);
    expect(turns).toHaveLength(1);
    expect(mockFlowJson).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(projectQueryKeys.members('p1'))).toEqual(members);
    expect(client.getQueryData(projectQueryKeys.askerLog('p1'))).toEqual(turns);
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
