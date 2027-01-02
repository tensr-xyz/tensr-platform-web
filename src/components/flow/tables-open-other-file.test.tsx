/**
 * Opening a saved table that lives on another file must not change the project file.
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

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async () => ({})),
  flowFetch: jest.fn(),
}));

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

function book(id: string, label: string) {
  return {
    spec: { id, label, stubs: [{ column: 'gender' }], banners: [] },
    stubs: [{ column: 'gender', label }],
    rows: [{ id: 'r1', label: 'Women', kind: 'value', cells: [] }],
    table_number: 4,
    respondent_n: 175,
  };
}

describe('opening a saved table on another file', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchDatasetTableList.mockResolvedValue({ specs: [], saved_work_unmatched: [] });
    fetchDatasetBannerBooks.mockResolvedValue({ books: [] });
    fetchDatasetAudiencesCached.mockResolvedValue({ audiences: [] });
    fetchColumnValues.mockResolvedValue({ values: [] });
    fetchDatasetMetadata.mockResolvedValue({ columns: [] });
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-here',
        label: 'Gender here',
        datasetId: 'ds-full',
        filename: 'full.sav',
        number: 1,
      },
      {
        id: 'spec-other',
        label: 'Gender filtered',
        datasetId: 'ds-filter',
        filename: 'filter.sav',
        number: 4,
      },
    ]);
    fetchTableBook.mockImplementation(async (_client: unknown, datasetId: string, specId: string) =>
      book(specId, datasetId === 'ds-filter' ? 'Gender filtered' : 'Gender here')
    );
  });

  it('opens the other file table and leaves the project file alone', async () => {
    const onFile = jest.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <TablesBuilder datasetId="ds-full" projectId="proj-1" ready onFile={onFile} />
      </QueryClientProvider>
    );
    const row = await screen.findByText('T4');
    fireEvent.click(row.closest('button') || row);
    await waitFor(() =>
      expect(fetchTableBook).toHaveBeenCalledWith(
        expect.anything(),
        'ds-filter',
        'spec-other',
        expect.anything()
      )
    );
    expect(onFile).not.toHaveBeenCalled();
  });
});
