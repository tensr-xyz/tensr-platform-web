import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useLiveTextBooks, usePageTableBook } from './use-project-data';
import { useReportFilterStore } from '@/stores/report-filter-store';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
  flowFetch: jest.fn(),
  readableApiError: (text: string) => text || 'error',
}));

const flowApi = jest.requireMock('@/lib/flow-api') as {
  flowJson: jest.Mock;
  flowFetch: jest.Mock;
};
const flowFetch = flowApi.flowFetch;

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 202 ? 'Accepted' : 'OK',
    text: async () => JSON.stringify(body),
  };
}

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrap({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const pick = (column: string, values: string[]) => [
  { column, label: column, answers: values.map(value => ({ value, label: value })) },
];

describe('a table read under a report filter', () => {
  beforeEach(() => {
    flowFetch.mockReset();
    flowFetch.mockResolvedValue(jsonResponse({ ok: true, rows: [{ id: 'r1' }] }));
    act(() => useReportFilterStore.setState({ byDataset: {} }));
  });

  it.each([
    ['region', ['1']],
    ['age', ['2', '3']],
    ['wave', ['w4', 'w5', 'w6']],
  ])('asks for the filtered book of a page table (%s)', async (column, values) => {
    act(() => useReportFilterStore.getState().set('d1', pick(column, values)));
    const { result } = renderHook(() => usePageTableBook('d1', 'page1', 's1'), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const path = String(flowFetch.mock.calls[0][0]);
    expect(path.startsWith('/datasets/d1/tables/s1?report_filter=')).toBe(true);
    expect(JSON.parse(decodeURIComponent(path.split('report_filter=')[1]))).toEqual([
      { column, values },
    ]);
  });

  it('reads the plain book when no filter is on, and the live-text books follow the filter', async () => {
    const plain = renderHook(() => usePageTableBook('d1', 'page1', 's1'), { wrapper: wrapper() });
    await waitFor(() => expect(plain.result.current.isSuccess).toBe(true));
    expect(flowFetch.mock.calls[0][0]).toBe('/datasets/d1/tables/s1');

    plain.unmount();
    flowFetch.mockClear();
    act(() => useReportFilterStore.getState().set('d1', pick('region', ['1'])));
    const live = renderHook(() => useLiveTextBooks('d1', ['s1', 's2']), { wrapper: wrapper() });
    await waitFor(() => expect(live.result.current.every(query => query.isSuccess)).toBe(true));
    const paths = flowFetch.mock.calls.map(call => String(call[0]));
    expect(paths).toHaveLength(2);
    expect(paths.every(path => path.includes('report_filter='))).toBe(true);
  });

  it("keeps another file's filter out of this file's reads", async () => {
    act(() => useReportFilterStore.getState().set('other', pick('region', ['1'])));
    const { result } = renderHook(() => usePageTableBook('d1', 'page1', 's1'), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(flowFetch.mock.calls[0][0]).toBe('/datasets/d1/tables/s1');
  });
});
