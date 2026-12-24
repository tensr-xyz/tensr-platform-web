/**
 * TEN-158 C2: opening WinCross T1 after T2 must keep Aware among men
 * (brand_aware, sex = Male, base 2), not the rating table.
 */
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
const resolveTablePayload = jest.fn(async (body: unknown) => body);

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
    resolveTablePayload: (...args: unknown[]) => resolveTablePayload(...args),
    resolveTablePayloadRetry: async (body: unknown) => resolveTablePayload(body),
  };
});

jest.mock('@/components/flow/project-tables', () => {
  const actual = jest.requireActual('@/components/flow/project-tables');
  return {
    ...actual,
    loadProjectTables: (...args: unknown[]) => loadProjectTables(...args),
  };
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

jest.mock('@/components/flow/agent-thread', () => ({
  AgentThread: () => null,
}));

import { TablesBuilder } from '@/components/flow/survey-screens';

function awareBook() {
  return {
    spec: {
      id: 'spec-t1',
      label: 'Aware among men',
      stubs: [{ column: 'brand_aware' }],
      banners: [{ column: 'area' }],
      statistics: ['column_proportion'],
      filter: { filters: [{ column: 'sex', op: '=', value: 'Male' }] },
    },
    stubs: [{ column: 'brand_aware', label: 'brand_aware' }],
    banner_columns: [
      { id: 'area-n', label: 'N' },
      { id: 'area-s', label: 'S' },
    ],
    rows: [
      { id: '1', label: '1', kind: 'value', cells: [{ banner_id: 'area-n', percent: 100 }] },
      { id: '2', label: '2', kind: 'value', cells: [{ banner_id: 'area-s', percent: 100 }] },
    ],
    table_number: 1,
    filter_text: 'Sex = Male',
    n_rows_filtered: 2,
    respondent_n: 2,
    answered_n: 2,
    base_label: 'Base: answered, n = 2',
  };
}

function ratingBook() {
  return {
    spec: {
      id: 'spec-t2',
      label: 'Rating',
      stubs: [{ column: 'rating' }],
      banners: [{ column: 'area' }],
      statistics: ['column_proportion'],
    },
    stubs: [{ column: 'rating', label: 'rating' }],
    banner_columns: [
      { id: 'area-n', label: 'N' },
      { id: 'area-s', label: 'S' },
    ],
    rows: [
      { id: '3', label: '3', kind: 'value', cells: [{ banner_id: 'area-n', percent: 50 }] },
      { id: '4', label: '4', kind: 'value', cells: [{ banner_id: 'area-n', percent: 50 }] },
      { id: '5', label: '5', kind: 'value', cells: [{ banner_id: 'area-s', percent: 100 }] },
    ],
    table_number: 2,
    n_rows_filtered: 3,
    respondent_n: 3,
    answered_n: 3,
    base_label: 'Base: answered, n = 3',
  };
}

describe('TEN-158 C2 WinCross table open', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resolveTablePayload.mockImplementation(async (body: unknown) => body);
    fetchDatasetTableList.mockResolvedValue({ specs: [], saved_work_unmatched: [] });
    fetchDatasetBannerBooks.mockResolvedValue({ books: [] });
    fetchDatasetAudiencesCached.mockResolvedValue({ audiences: [] });
    fetchColumnValues.mockResolvedValue({ values: ['Male', 'Female'] });
    fetchDatasetMetadata.mockResolvedValue({
      columns: [
        {
          name: 'brand_aware',
          label: 'brand_aware',
          type: 'numeric',
          value_labels: { '1': '1', '2': '2' },
        },
        {
          name: 'rating',
          label: 'rating',
          type: 'numeric',
          value_labels: { '3': '3', '4': '4', '5': '5' },
        },
        { name: 'area', label: 'Area', type: 'string', value_labels: { N: 'N', S: 'S' } },
        {
          name: 'sex',
          label: 'Sex',
          type: 'string',
          value_labels: { Male: 'Male', Female: 'Female' },
        },
      ],
      weight_columns: [],
      active_weight_column: null,
    });
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-t1',
        label: 'brand_aware by Area (column %)',
        datasetId: 'ds-tracker',
        filename: 'tracker.csv',
        number: 1,
      },
      {
        id: 'spec-t2',
        label: 'Rating by Area (column %)',
        datasetId: 'ds-tracker',
        filename: 'tracker.csv',
        number: 2,
      },
    ]);
    fetchTableBook.mockImplementation((_qc: unknown, _ds: string, id: string) => {
      if (id === 'spec-t1') return Promise.resolve(awareBook());
      if (id === 'spec-t2') return Promise.resolve(ratingBook());
      return Promise.reject(new Error(`unknown ${id}`));
    });
    flowJson.mockImplementation(async (path: string, init?: RequestInit) => {
      if (String(path).includes('/tables') && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body || '{}')) as { stubs?: { column?: string }[] };
        const stub = payload.stubs?.[0]?.column;
        return stub === 'brand_aware' ? awareBook() : ratingBook();
      }
      return {};
    });
  });

  it('opens Aware among men after Rating, with the Male filter and base 2', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <TablesBuilder datasetId="ds-tracker" projectId="proj-c2" ready />
      </QueryClientProvider>
    );
    await waitFor(() => expect(screen.getByText(/T1 ·/)).toBeTruthy());
    fireEvent.click(screen.getByText('Rating by Area (column %)').closest('button')!);
    await waitFor(() => expect(screen.getByText(/T2 ·/)).toBeTruthy());
    fireEvent.click(screen.getByText('brand_aware by Area (column %)').closest('button')!);
    await waitFor(() => expect(screen.getByText(/T1 · brand_aware/)).toBeTruthy());
    expect(screen.getByText(/sex is Male/i)).toBeTruthy();
    expect(screen.queryByText(/sex is not Male/i)).toBeNull();
    expect(screen.getByText(/n = 2/)).toBeTruthy();
    expect(screen.queryByText(/T1 · rating/)).toBeNull();
  });
});
