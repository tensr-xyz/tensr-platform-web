import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const fetchTableBook = jest.fn();
const fetchDatasetTableList = jest.fn();
const fetchDatasetMetadata = jest.fn();
const fetchDatasetBannerBooks = jest.fn();
const fetchDatasetAudiencesCached = jest.fn();
const fetchColumnValues = jest.fn();
const loadProjectTables = jest.fn();
const flowJson = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
  flowFetch: jest.fn(),
}));

jest.mock('@/lib/tables-async', () => {
  const actual = jest.requireActual('@/lib/tables-async') as Record<string, unknown>;
  return {
    ...actual,
    resolveTablePayload: async (body: unknown) => body,
    resolveTablePayloadRetry: async (body: unknown) => body,
  };
});

jest.mock('@/components/flow/project-tables', () => {
  const actual = jest.requireActual('@/components/flow/project-tables');
  return { ...actual, loadProjectTables: (...args: unknown[]) => loadProjectTables(...args) };
});

jest.mock('@/hooks/api/use-project-data', () => {
  const actual = jest.requireActual('@/hooks/api/use-project-data');
  return {
    ...actual,
    fetchTableBook: (...args: unknown[]) => fetchTableBook(...args),
    fetchDatasetTableList: (...args: unknown[]) => fetchDatasetTableList(...args),
    fetchDatasetMetadata: (...args: unknown[]) => fetchDatasetMetadata(...args),
    fetchDatasetBannerBooks: (...args: unknown[]) => fetchDatasetBannerBooks(...args),
    fetchDatasetAudiencesCached: (...args: unknown[]) => fetchDatasetAudiencesCached(...args),
    fetchColumnValues: (...args: unknown[]) => fetchColumnValues(...args),
    seedTableBook: jest.fn(),
  };
});

jest.mock('@/components/flow/agent-thread', () => ({ AgentThread: () => null }));

import { TablesBuilder } from '@/components/flow/survey-screens';

const ON = ['column_proportion', 'projected_thousands', 'index', 'unweighted_base'];
const OFF = ['column_proportion', 'index', 'unweighted_base'];

function projectionBook(
  id: string,
  column: string,
  label: string,
  percent: number,
  thousands: number,
  statistics: string[]
) {
  return {
    spec: {
      id,
      label,
      stubs: [{ column, values: ['1'] }],
      banners: [],
      statistics,
      nest_banners: false,
      weight: { column: 'weight_pop' },
    },
    stubs: [{ column, label }],
    banner_columns: [{ id: 'total', label: 'Total' }],
    rows: [
      {
        id: `${column}:1`,
        label,
        kind: 'value',
        cells: [
          {
            banner_id: 'total',
            percent,
            projected_thousands: thousands,
            index: 100,
            unweighted_n: 400,
          },
        ],
      },
    ],
    table_number: id === 'spec-reach' ? 1 : 2,
    weight: {
      column: 'weight_pop',
      label: 'Population weight',
      weight_aware: true,
      is_projection: true,
      projection_unit: 'people',
      unweighted_n: 1197,
      weighted_n: 3020038,
    },
    answered_n: 1197,
    unweighted_n: 1197,
  };
}

const reachOn = projectionBook('spec-reach', 'read_paper', 'Harbour Press', 35.8, 11185, ON);
const otherOn = projectionBook('spec-other', 'read_daily', 'Canal Daily', 22.4, 6400, ON);

function copyBook<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function renderBuilder() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TablesBuilder datasetId="ds-file" projectId="proj-1" ready />
    </QueryClientProvider>
  );
}

describe('cell statistics on one saved table', () => {
  const books = new Map<string, Record<string, unknown>>();

  beforeEach(() => {
    jest.clearAllMocks();
    books.clear();
    books.set('spec-reach', copyBook(reachOn));
    books.set('spec-other', copyBook(otherOn));
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-reach',
        label: 'Harbour Press',
        datasetId: 'ds-file',
        filename: 'file.sav',
        number: 1,
      },
      {
        id: 'spec-other',
        label: 'Canal Daily',
        datasetId: 'ds-file',
        filename: 'file.sav',
        number: 2,
      },
    ]);
    fetchDatasetTableList.mockResolvedValue({ specs: [], saved_work_unmatched: [] });
    fetchDatasetBannerBooks.mockResolvedValue({ books: [] });
    fetchDatasetAudiencesCached.mockResolvedValue({ audiences: [] });
    fetchColumnValues.mockResolvedValue({ values: ['1'] });
    fetchDatasetMetadata.mockResolvedValue({
      columns: [
        {
          name: 'read_paper',
          label: 'Harbour Press',
          type: 'numeric',
          value_labels: { '1': 'Yes' },
        },
        { name: 'read_daily', label: 'Canal Daily', type: 'numeric', value_labels: { '1': 'Yes' } },
      ],
      weight_columns: ['weight_pop'],
      active_weight_column: 'weight_pop',
    });
    fetchTableBook.mockImplementation((_qc: unknown, _ds: string, id: string) =>
      Promise.resolve(copyBook(books.get(id)))
    );
    flowJson.mockImplementation((_url: string, init?: { body?: string }) => {
      const body = JSON.parse(String(init?.body || '{}')) as {
        spec_id?: string;
        statistics?: string[];
      };
      const id = String(body.spec_id || '');
      const current = books.get(id) || reachOn;
      const next = {
        ...copyBook(current),
        spec: { ...(current.spec as object), statistics: body.statistics || ON },
      };
      books.set(id, next);
      // The save response can still be the book from before this Apply.
      return Promise.resolve(copyBook(current));
    });
  });

  it('applies thousands on one table, keeps them off after reload, and leaves the other table', async () => {
    const first = renderBuilder();
    expect(await screen.findByText(/11,185k/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'In each cell ▾' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Projected 000s' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply to this table' }));

    await waitFor(() => expect(screen.queryByText(/11,185k/)).toBeNull());
    const posted = JSON.parse(String(flowJson.mock.calls.at(-1)?.[1]?.body || '{}')) as {
      statistics?: string[];
      spec_id?: string;
    };
    expect(posted.spec_id).toBe('spec-reach');
    expect(posted.statistics).not.toContain('projected_thousands');

    first.unmount();
    renderBuilder();
    await screen.findByRole('heading', { name: /Harbour Press/ });
    expect(screen.queryByText(/11,185k/)).toBeNull();

    fireEvent.click(screen.getByText('T2').closest('button') || screen.getByText('T2'));
    expect(await screen.findByText(/6,400k/)).toBeTruthy();

    fireEvent.click(screen.getByText('T1').closest('button') || screen.getByText('T1'));
    await waitFor(() => expect(screen.queryByText(/11,185k/)).toBeNull());
    expect(screen.getByText('36%')).toBeTruthy();
  });

  it('switches thousands back on for the open table only', async () => {
    books.set(
      'spec-reach',
      projectionBook('spec-reach', 'read_paper', 'Harbour Press', 35.8, 11185, OFF)
    );
    renderBuilder();
    expect(await screen.findByText('36%')).toBeTruthy();
    expect(screen.queryByText(/11,185k/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'In each cell ▾' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Projected 000s' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply to this table' }));

    expect(await screen.findByText(/11,185k/)).toBeTruthy();
    fireEvent.click(screen.getByText('T2').closest('button') || screen.getByText('T2'));
    expect(await screen.findByText(/6,400k/)).toBeTruthy();
  });
});
