/**
 * TEN-146 C13: with Chart open, changing the row question redraws that question.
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
    resolveTablePayloadRetry: (...args: unknown[]) => resolveTablePayload(...args),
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

function book(stub: string, label: string, row: string) {
  return {
    spec: {
      id: `spec-${stub}`,
      label,
      stubs: [{ column: stub }],
      banners: [{ column: 'region' }],
      statistics: ['column_proportion'],
    },
    stubs: [{ column: stub, label }],
    banner_columns: [{ id: 'region', label: 'North' }],
    rows: [
      {
        id: 'r1',
        label: row,
        kind: 'code',
        cells: [{ banner_id: 'region', percent: 42, unweighted_n: 40 }],
      },
    ],
    base_label: 'Base: answered',
    answered_n: 40,
    respondent_n: 40,
  };
}

describe('TEN-146 C13 changing the row question redraws the chart', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = () => undefined;
    jest.clearAllMocks();
    fetchDatasetTableList.mockResolvedValue({ specs: [], saved_work_unmatched: [] });
    fetchDatasetBannerBooks.mockResolvedValue({ books: [] });
    fetchDatasetAudiencesCached.mockResolvedValue({ audiences: [] });
    fetchColumnValues.mockResolvedValue({ values: ['1', '2'] });
    fetchDatasetMetadata.mockResolvedValue({
      columns: [
        { name: 'spend', label: 'Monthly spend', type: 'numeric' },
        { name: 'likely', label: 'Likely to recommend', type: 'numeric' },
        { name: 'region', label: 'Region', type: 'numeric', value_labels: { '1': 'North' } },
      ],
      weight_columns: [],
      active_weight_column: null,
    });
    flowJson.mockImplementation(async (_path: string, init?: { body?: string }) => {
      const body = init?.body ? (JSON.parse(init.body) as { stubs?: { column?: string }[] }) : {};
      const stub = String(body.stubs?.[0]?.column || 'spend');
      if (stub === 'likely') return book('likely', 'Likely to recommend', 'Would recommend');
      return book('spend', 'Monthly spend', 'High spend');
    });
    loadProjectTables.mockResolvedValue([]);
  });

  it('shows the new question series without switching back to the table', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <TablesBuilder datasetId="ds-coffee" projectId="proj-1" ready />
      </QueryClientProvider>
    );
    fireEvent.click(await screen.findByRole('button', { name: /Monthly spend/ }));
    await waitFor(() => expect(screen.getByText('High spend')).toBeTruthy());
    fireEvent.click(screen.getAllByRole('button', { name: 'Chart' })[0]!);
    await waitFor(() => expect(screen.getByRole('group', { name: 'Chart type' })).toBeTruthy());
    expect(screen.getByText('High spend')).toBeTruthy();

    fireEvent.click(screen.getByRole('combobox', { name: 'Table stub' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Likely to recommend' }));
    await waitFor(() => expect(screen.getByText('Would recommend')).toBeTruthy());
    expect(screen.queryByText('High spend')).toBeNull();
  });
});
