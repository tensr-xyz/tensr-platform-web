/**
 * TEN-253 C11: fresh Tables load and a rail click go through the real table GET,
 * including a 202 poll. The saved-table list is clicked in the rendered rail.
 * A heading can switch on click before the book lands, so these checks wait for
 * the opened table's own base line.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
}));

jest.mock('@/utils/auth', () => {
  const actual = jest.requireActual('@/utils/auth') as Record<string, unknown>;
  return {
    ...actual,
    getStytchBearerForTensrApi: () => 'test-token',
  };
});

jest.mock('@/components/flow/agent-thread', () => ({
  AgentThread: () => null,
}));

import { TablesBuilder } from '@/components/flow/survey-screens';

function book(id: string, stub: string, banners: string[], label: string, number: number) {
  return {
    spec: {
      id,
      label,
      stubs: [{ column: stub }],
      banners: banners.map(column => ({ column })),
      statistics: ['column_proportion'],
    },
    stubs: [{ column: stub, label }],
    banner_columns: banners.map(column => ({ id: column, label: column })),
    rows: [
      {
        id: 'r1',
        label: 'Row',
        kind: 'value',
        cells: banners.map(column => ({ banner_id: column, percent: 20 })),
      },
    ],
    table_number: number,
    base_label: number === 6 ? 'Base: T6 coffee' : 'Base: T1 coffee',
  };
}

function jsonResponse(status: number, body: unknown) {
  const text = JSON.stringify(body);
  const response = {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    text: async () => text,
    json: async () => body,
    clone: () => jsonResponse(status, body),
  };
  return response;
}

const T1 = book('spec-t1', 'spend', ['region'], 'Monthly spend', 1);
const T6 = book('spec-t6', 'spend', ['age', 'gender', 'region'], 'Monthly spend', 6);

const FILE_SPECS = [
  { spec_id: 'spec-t1', label: 'Monthly spend', dataset_id: 'ds-coffee', table_number: 1 },
  { spec_id: 'spec-t6', label: 'Monthly spend', dataset_id: 'ds-coffee', table_number: 6 },
];

const PROJECT_SPECS = [
  ...FILE_SPECS,
  {
    spec_id: 'spec-other',
    label: 'Other file table',
    dataset_id: 'ds-other',
    table_number: 2,
  },
];

const fetchMock = jest.fn();

function renderBuilder() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TablesBuilder datasetId="ds-coffee" projectId="proj-1" ready />
    </QueryClientProvider>
  );
}

function clickRail(number: string) {
  fireEvent.click(screen.getByText(number).closest('button') || screen.getByText(number));
}

function otherDatasetGets() {
  return fetchMock.mock.calls.filter(([input]) => String(input).includes('ds-other'));
}

describe('TablesBuilder C11 real table GET', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/datasets/ds-other/')) {
        return jsonResponse(202, { status: 'pending', run_id: 'run-other' });
      }
      if (url.includes('/datasets/ds-coffee/metadata')) {
        return jsonResponse(200, {
          columns: [
            { name: 'spend', label: 'Monthly spend', type: 'numeric' },
            { name: 'age', label: 'Age band', type: 'numeric', value_labels: { '1': '18-34' } },
            { name: 'gender', label: 'Gender', type: 'numeric', value_labels: { '1': 'Female' } },
            { name: 'region', label: 'Region', type: 'numeric', value_labels: { '1': 'London' } },
          ],
        });
      }
      if (url.includes('/projects/proj-1/tables')) {
        return jsonResponse(200, { specs: PROJECT_SPECS });
      }
      if (url.includes('/datasets/ds-coffee/tables/spec-t1')) {
        return jsonResponse(202, { status: 'pending', run_id: 'run-t1' });
      }
      if (url.includes('/datasets/ds-coffee/tables/spec-t6')) {
        return jsonResponse(202, { status: 'pending', run_id: 'run-t6' });
      }
      if (url.includes('/datasets/ds-coffee/tables')) {
        return jsonResponse(200, { specs: FILE_SPECS, saved_work_unmatched: [] });
      }
      if (url.includes('/datasets/analysis-runs/run-t1')) {
        return jsonResponse(200, {
          id: 'run-t1',
          dataset_id: 'ds-coffee',
          op: 'banner_table',
          status: 'complete',
          result: T1,
        });
      }
      if (url.includes('/datasets/analysis-runs/run-t6')) {
        return jsonResponse(200, {
          id: 'run-t6',
          dataset_id: 'ds-coffee',
          op: 'banner_table',
          status: 'complete',
          result: T6,
        });
      }
      if (url.includes('/banner') || url.includes('/audiences')) {
        return jsonResponse(200, { books: [], audiences: [] });
      }
      return jsonResponse(200, {});
    });
  });

  it('fresh load opens the first saved table after a 202 and does not GET another dataset', async () => {
    renderBuilder();
    await waitFor(() => expect(screen.getByText('T1')).toBeTruthy(), { timeout: 4000 });
    await waitFor(() => expect(screen.getAllByText(/Base: T1 coffee/)[0]).toBeTruthy(), {
      timeout: 4000,
    });
    expect(screen.queryByText(/^Save a table$/)).toBeNull();
    expect(screen.queryByText('This table has no banner columns yet.')).toBeNull();
    expect(otherDatasetGets()).toEqual([]);
  });

  it('clicking T6 in the rendered list opens T6 after its own 202 poll', async () => {
    renderBuilder();
    await waitFor(() => expect(screen.getAllByText(/Base: T1 coffee/)[0]).toBeTruthy(), {
      timeout: 4000,
    });
    clickRail('T6');
    await waitFor(() => expect(screen.getAllByText(/Base: T6 coffee/)[0]).toBeTruthy(), {
      timeout: 4000,
    });
    expect(screen.queryAllByText(/Base: T1 coffee/)[0] ?? null).toBeNull();
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/tables/spec-t6'))).toBe(
      true
    );
    expect(otherDatasetGets()).toEqual([]);
  });

  it('clicking T6 paints the table within a second of the 202 run finishing', async () => {
    let t6Done = false;
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/datasets/ds-other/')) {
        return jsonResponse(202, { status: 'pending', run_id: 'run-other' });
      }
      if (url.includes('/datasets/ds-coffee/metadata')) {
        return jsonResponse(200, {
          columns: [
            { name: 'spend', label: 'Monthly spend', type: 'numeric' },
            { name: 'age', label: 'Age band', type: 'numeric', value_labels: { '1': '18-34' } },
            { name: 'gender', label: 'Gender', type: 'numeric', value_labels: { '1': 'Female' } },
            { name: 'region', label: 'Region', type: 'numeric', value_labels: { '1': 'London' } },
          ],
        });
      }
      if (url.includes('/projects/proj-1/tables')) {
        return jsonResponse(200, { specs: PROJECT_SPECS });
      }
      if (url.includes('/datasets/ds-coffee/tables/spec-t1')) {
        return jsonResponse(202, { status: 'pending', run_id: 'run-t1' });
      }
      if (url.includes('/datasets/ds-coffee/tables/spec-t6')) {
        return jsonResponse(202, { status: 'pending', run_id: 'run-t6' });
      }
      if (url.includes('/datasets/ds-coffee/tables')) {
        return jsonResponse(200, { specs: FILE_SPECS, saved_work_unmatched: [] });
      }
      if (url.includes('/datasets/analysis-runs/run-t1')) {
        return jsonResponse(200, {
          id: 'run-t1',
          dataset_id: 'ds-coffee',
          op: 'banner_table',
          status: 'complete',
          result: T1,
        });
      }
      if (url.includes('/datasets/analysis-runs/run-t6')) {
        if (!t6Done) {
          return jsonResponse(200, {
            id: 'run-t6',
            dataset_id: 'ds-coffee',
            op: 'banner_table',
            status: 'pending',
            result: {
              progress_message: '3 of 8 tables',
              tables_done: 3,
              tables_total: 8,
            },
          });
        }
        return jsonResponse(200, {
          id: 'run-t6',
          dataset_id: 'ds-coffee',
          op: 'banner_table',
          status: 'complete',
          result: T6,
        });
      }
      if (url.includes('/banner') || url.includes('/audiences')) {
        return jsonResponse(200, { books: [], audiences: [] });
      }
      return jsonResponse(200, {});
    });

    renderBuilder();
    await waitFor(() => expect(screen.getAllByText(/Base: T1 coffee/)[0]).toBeTruthy(), {
      timeout: 4000,
    });
    clickRail('T6');
    await waitFor(() => expect(screen.getByText('3 of 8 tables')).toBeTruthy(), { timeout: 4000 });
    expect(screen.queryAllByText(/Base: T6 coffee/)[0] ?? null).toBeNull();
    expect(screen.queryByText(/^Save a table$/)).toBeNull();
    // Let the analysis backoff grow past the first short polls, then finish the run.
    await new Promise(resolve => setTimeout(resolve, 3200));
    expect(screen.queryAllByText(/Base: T6 coffee/)[0] ?? null).toBeNull();
    const finishedAt = Date.now();
    t6Done = true;
    await waitFor(() => expect(screen.getAllByText(/Base: T6 coffee/)[0]).toBeTruthy(), {
      timeout: 12000,
    });
    expect(Date.now() - finishedAt).toBeLessThan(1200);
    expect(screen.queryAllByText(/Base: T1 coffee/)[0] ?? null).toBeNull();
    expect(otherDatasetGets()).toEqual([]);
  }, 20000);
});
