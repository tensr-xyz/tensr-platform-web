import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { fetchTableBook, usePageTableBook } from './use-project-data';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
  flowFetch: jest.fn(),
  readableApiError: (text: string) => text || 'error',
}));

jest.mock('@/lib/tables-async', () => {
  const actual = jest.requireActual('@/lib/tables-async') as typeof import('@/lib/tables-async');
  return {
    ...actual,
    // A queued open whose poll never settles used to leave Preparing table up (TEN-287 C2).
    resolveTablePayload: jest.fn(() => new Promise(() => undefined)),
  };
});

const flowFetch = (jest.requireMock('@/lib/flow-api') as { flowFetch: jest.Mock }).flowFetch;
const resolveTablePayload = (
  jest.requireMock('@/lib/tables-async') as { resolveTablePayload: jest.Mock }
).resolveTablePayload;

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrap({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

function pendingOpen() {
  flowFetch.mockResolvedValue({
    ok: false,
    status: 202,
    statusText: 'Accepted',
    text: async () => JSON.stringify({ status: 'pending', run_id: 'run-1' }),
  });
}

describe('TEN-287 queued table open', () => {
  beforeEach(() => {
    flowFetch.mockReset();
    resolveTablePayload.mockClear();
    pendingOpen();
  });

  it('stops a slide table poll when the open times out', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 40);
      return controller.signal;
    });
    const { result } = renderHook(() => usePageTableBook('d1', 'page1', 's1'), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(resolveTablePayload).toHaveBeenCalled(), { timeout: 2000 });
    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 2000 });
    expect(result.current.isPending).toBe(false);
    timeout.mockRestore();
  });

  it('stops a saved-table open when the poll times out', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await expect(fetchTableBook(client, 'd1', 's1', { timeoutMs: 40 })).rejects.toMatchObject({
      name: 'TimeoutError',
    });
    expect(resolveTablePayload).toHaveBeenCalled();
  });
});
