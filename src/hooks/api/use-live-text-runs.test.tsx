import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { gridFromRunDocumentTables, useLiveTextRuns } from './use-live-text-runs';
import { useReportFilterStore } from '@/stores/report-filter-store';

jest.mock('@/lib/analysis-runs', () => ({
  fetchAnalysisRun: jest.fn(),
}));
jest.mock('@/components/flow/run-document', () => {
  const actual = jest.requireActual('@/components/flow/run-document') as Record<string, unknown>;
  return {
    ...actual,
    runDocument: jest.fn(({ result }: { result?: { tables?: unknown } }) => ({
      tables: result?.tables || [],
    })),
  };
});

const fetchAnalysisRun = (
  jest.requireMock('@/lib/analysis-runs') as { fetchAnalysisRun: jest.Mock }
).fetchAnalysisRun;

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrap({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const pick = (column: string, values: string[]) => [
  { column, label: column, answers: values.map(value => ({ value, label: value })) },
];

describe('gridFromRunDocumentTables', () => {
  it.each([
    {
      name: 'skips Columns key map',
      tables: [
        { title: 'Columns', rows: [['1', 'Code']] },
        {
          title: 'Shares',
          columns: ['', 'Total'],
          rows: [['Brand', '14.2%']],
        },
      ],
      wantFirst: ['', 'Total'],
    },
    {
      name: 'uses first table when untitled',
      tables: [{ columns: ['', 'Male'], rows: [['Yes', '40%']] }],
      wantFirst: ['', 'Male'],
    },
    {
      name: 'empty list',
      tables: [],
      wantFirst: null as string[] | null,
    },
  ])('$name', ({ tables, wantFirst }) => {
    const grid = gridFromRunDocumentTables(tables);
    if (!wantFirst) {
      expect(grid).toBeNull();
      return;
    }
    expect(grid?.[0]).toEqual(wantFirst);
  });
});

describe('useLiveTextRuns', () => {
  beforeEach(() => {
    fetchAnalysisRun.mockReset();
    fetchAnalysisRun.mockResolvedValue({
      op: 'banner',
      report: { meta: { title: 'Pin' } },
      result: {
        tables: [
          {
            title: 'Shares',
            columns: ['', 'Total'],
            rows: [['Brand One', '14.2%']],
          },
        ],
      },
      created_at: '2026-01-01',
    });
    act(() => useReportFilterStore.setState({ byDataset: {} }));
  });

  it.each([
    ['role', ['exec']],
    ['country', ['UK', 'US']],
    ['wave', ['w1']],
  ])('re-runs pinned live-text runs under the report filter (%s)', async (column, values) => {
    act(() => useReportFilterStore.getState().set('d1', pick(column, values)));
    const { result } = renderHook(() => useLiveTextRuns('d1', ['run-1', 'run-2']), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.every(query => query.isSuccess)).toBe(true));
    expect(fetchAnalysisRun).toHaveBeenCalledTimes(2);
    for (const call of fetchAnalysisRun.mock.calls) {
      expect(call[1]).toEqual({
        reportFilter: expect.stringContaining(column),
      });
    }
    expect(result.current[0]!.data).toMatchObject({ run_id: 'run-1' });
  });
});
