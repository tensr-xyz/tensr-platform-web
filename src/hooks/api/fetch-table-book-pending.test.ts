/**
 * TEN-253 C11: fetchTableBook must poll HTTP 202 / pending opens (real resolveTablePayload).
 * @jest-environment node
 */
import { QueryClient } from '@tanstack/react-query';
import { fetchTableBook } from '@/hooks/api/use-project-data';
import { flowFetch } from '@/lib/flow-api';
import { waitForAnalysisRun } from '@/lib/analysis-runs';

jest.mock('@/lib/flow-api', () => ({
  flowFetch: jest.fn(),
  flowJson: jest.fn(),
  readableApiError: (text: string, statusText = '', status = 0) =>
    text.trim() || statusText.trim() || `HTTP ${status}`,
}));

jest.mock('@/lib/analysis-runs', () => ({
  waitForAnalysisRun: jest.fn(),
}));

const mockFetch = flowFetch as jest.Mock;
const mockWait = waitForAnalysisRun as jest.Mock;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const RICH = {
  ok: true,
  spec: {
    id: 'spec-wide',
    stubs: [{ column: 'spend' }],
    banners: [{ column: 'region' }, { column: 'gender' }, { column: 'age' }],
  },
  banner_columns: [
    { id: 'region', label: 'Region' },
    { id: 'gender', label: 'Gender' },
    { id: 'age', label: 'Age band' },
  ],
  rows: [{ id: 'r1', label: 'Row', cells: [{ banner_id: 'region', percent: 22 }] }],
};

describe('fetchTableBook pending open (TEN-253 C11)', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockWait.mockReset();
  });

  it.each([
    {
      name: 'pending status body',
      status: 202,
      body: { status: 'pending', run_id: 'run-1', dataset_id: 'd' },
    },
    {
      name: '202 with only run_id',
      status: 202,
      body: { run_id: 'run-2', dataset_id: 'd' },
    },
    {
      name: 'queued alias',
      status: 202,
      body: { status: 'queued', run_id: 'run-3' },
    },
  ])('polls the analysis run for $name then returns the worker book', async ({ status, body }) => {
    mockFetch.mockResolvedValueOnce(jsonResponse(body, status));
    mockWait.mockResolvedValue({
      id: String(body.run_id),
      status: 'complete',
      result: RICH,
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const book = await fetchTableBook(client, 'd', 'spec-wide');
    expect(mockWait).toHaveBeenCalledWith(String(body.run_id), expect.any(Object));
    expect(book.banner_columns).toHaveLength(3);
    expect((book.spec as { stubs?: { column?: string }[] }).stubs?.[0]?.column).toBe('spend');
  });

  it('reports the pending run so Tables can show build progress', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({ status: 'pending', run_id: 'run-progress', dataset_id: 'd' }, 202)
    );
    mockWait.mockImplementation(
      async (_id: string, opts?: { onPending?: (run: unknown) => void }) => {
        opts?.onPending?.({
          status: 'pending',
          result: { tables_done: 2, tables_total: 5, progress_message: '2 of 5 tables' },
        });
        return { id: 'run-progress', status: 'complete', result: RICH };
      }
    );
    const seen: string[] = [];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const book = await fetchTableBook(client, 'd', 'spec-wide', {
      onPending: run => {
        const result =
          run?.result && typeof run.result === 'object'
            ? (run.result as { progress_message?: string })
            : {};
        if (result.progress_message) seen.push(result.progress_message);
      },
    });
    expect(seen).toContain('2 of 5 tables');
    expect(book.banner_columns).toHaveLength(3);
  });

  it('re-GETs when the completed run result is an empty shell, then returns the cached book', async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse({ status: 'pending', run_id: 'run-thin' }, 202))
      .mockResolvedValueOnce(jsonResponse(RICH, 200));
    mockWait.mockResolvedValue({
      id: 'run-thin',
      status: 'complete',
      result: { ok: true, rows: [], banner_columns: [] },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const book = await fetchTableBook(client, 'd', 'spec-wide');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(book.banner_columns).toHaveLength(3);
    expect((book.spec as { id?: string }).id).toBe('spec-wide');
  });

  it.each([
    {
      name: 'coded multi stub',
      rich: {
        ...RICH,
        spec: {
          id: 'spec-coded',
          stubs: [{ column: 'reason_codes', multiple_response: true, value_delimiter: '|' }],
          banners: [{ column: 'region' }],
        },
      },
    },
    {
      name: 'set stub with columns only',
      rich: {
        ...RICH,
        spec: {
          id: 'spec-set',
          stubs: [{ columns: ['brand_a', 'brand_b'] }],
          banners: [{ column: 'age' }],
        },
      },
    },
    {
      name: 'wide weighted banner',
      rich: RICH,
    },
  ])('re-GETs after a failed worker run and opens the warm cache ($name)', async ({ rich }) => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse({ status: 'pending', run_id: 'run-fail' }, 202))
      .mockResolvedValueOnce(jsonResponse(rich, 200));
    mockWait.mockResolvedValue({
      id: 'run-fail',
      status: 'failed',
      error: 'Could not open that saved table.',
      result: {},
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const book = await fetchTableBook(client, 'd', String((rich.spec as { id: string }).id));
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(book.spec).toEqual(rich.spec);
  });

  it('surfaces fingerprint failures as 409 so Tables can rebuild', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ status: 'pending', run_id: 'run-fp' }, 202));
    mockWait.mockResolvedValue({
      id: 'run-fp',
      status: 'failed',
      error:
        'This table was built against dataset ds-a (fingerprint aaa). The current data no longer matches.',
      result: {},
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await expect(fetchTableBook(client, 'd', 'spec-fp')).rejects.toMatchObject({ status: 409 });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it.each(['Columns not in dataset: sat_reason_codes', 'Columns not in dataset: coded_oe_brand'])(
    'stops immediately on missing-column 400 (%s)',
    async detail => {
      mockFetch.mockResolvedValueOnce(jsonResponse({ detail }, 400));
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      await expect(fetchTableBook(client, 'd', 'spec-coded')).rejects.toMatchObject({
        status: 400,
        message: expect.stringMatching(/columns not in dataset/i),
      });
      expect(mockFetch).toHaveBeenCalledTimes(1);
    }
  );

  it.each([
    { name: 'thin complete shell', result: { ok: true, rows: [], banner_columns: [] } },
    { name: 'offload stub', result: { result_offloaded: true, rows: [] } },
    { name: 'failed run empty', result: {}, failed: true },
  ])(
    'retries GET after a completed run with an unusable result ($name)',
    async ({ result, failed }) => {
      mockFetch
        .mockResolvedValueOnce(jsonResponse({ status: 'pending', run_id: 'run-retry' }, 202))
        .mockResolvedValueOnce(jsonResponse({ status: 'pending', run_id: 'run-retry-2' }, 202))
        .mockResolvedValueOnce(jsonResponse(RICH, 200));
      mockWait
        .mockResolvedValueOnce({
          id: 'run-retry',
          status: failed ? 'failed' : 'complete',
          error: failed ? 'Could not open that saved table.' : undefined,
          result,
        })
        .mockResolvedValueOnce({
          id: 'run-retry-2',
          status: 'complete',
          result: { ok: true, rows: [], banner_columns: [] },
        });
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      // Seed a prior failed query so the open path must drop the cached error.
      client.setQueryData(['project-data', 'tableBook', 'd', 'spec-wide'], undefined);
      client.getQueryCache().build(client, {
        queryKey: ['project-data', 'tableBook', 'd', 'spec-wide'],
        queryFn: async () => {
          throw Object.assign(new Error('cached fail'), { status: 202 });
        },
      });
      const book = await fetchTableBook(client, 'd', 'spec-wide');
      expect(mockFetch.mock.calls.length).toBeGreaterThanOrEqual(2);
      expect(book.banner_columns).toHaveLength(3);
    }
  );

  it.each([
    { name: 'wide banner', attemptsBeforeHit: 4 },
    { name: 'coded stub', attemptsBeforeHit: 5 },
    { name: 'held-out multi banner', attemptsBeforeHit: 6 },
  ])(
    'TEN-287: keeps re-GETting past three thin 202s until the cache warms ($name)',
    async ({ attemptsBeforeHit }) => {
      jest.useFakeTimers();
      try {
        for (let i = 0; i < attemptsBeforeHit; i += 1) {
          mockFetch.mockResolvedValueOnce(
            jsonResponse({ status: 'pending', run_id: `run-late-${i}` }, 202)
          );
          mockWait.mockResolvedValueOnce({
            id: `run-late-${i}`,
            status: 'complete',
            result: { ok: true, rows: [], banner_columns: [] },
          });
        }
        mockFetch.mockResolvedValueOnce(jsonResponse(RICH, 200));
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const pending = fetchTableBook(client, 'd', 'spec-wide');
        await jest.runAllTimersAsync();
        const book = await pending;
        expect(mockFetch).toHaveBeenCalledTimes(attemptsBeforeHit + 1);
        expect(book.banner_columns).toHaveLength(3);
      } finally {
        jest.useRealTimers();
      }
    }
  );
});
