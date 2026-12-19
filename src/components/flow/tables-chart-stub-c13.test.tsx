/**
 * TEN-146 C13: removing the stub while Chart is open keeps the current chart type.
 * Drives TablesBuilder the way Coffee → Tables → Chart does.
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

function book(id: string, stub: string, label: string, banners: string[]) {
  return {
    spec: {
      id,
      label,
      stubs: [{ column: stub }],
      banners: banners.map(column => ({ column })),
      statistics: ['column_proportion'],
      nest_banners: false,
      decimals: { column_proportion: 0 },
      base_population: 'answered',
    },
    stubs: [{ column: stub, label }],
    banner_columns: banners.map(column => ({ id: column, label: column })),
    rows: [
      {
        id: 'r1',
        label: 'Satisfied',
        kind: 'code',
        cells: banners.map(column => ({ banner_id: column, percent: 42, unweighted_n: 40 })),
      },
      {
        id: 'r2',
        label: 'Dissatisfied',
        kind: 'code',
        cells: banners.map(column => ({ banner_id: column, percent: 18, unweighted_n: 16 })),
      },
    ],
    table_number: 6,
    base_population: 'answered',
    base_label: 'Base: answered · 480 weighted (unweighted 500)',
    answered_n: 500,
    respondent_n: 800,
    weight: { weight_aware: true, weighted_n: 480, unweighted_n: 500 },
  };
}

function renderBuilder() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TablesBuilder datasetId="ds-coffee" projectId="proj-1" ready />
    </QueryClientProvider>
  );
}

const META = {
  columns: [
    {
      name: 'sat',
      label: 'Satisfaction',
      type: 'numeric',
      value_labels: { '1': 'Dissatisfied', '2': 'Satisfied' },
    },
    {
      name: 'reason',
      label: 'Satisfaction reason',
      type: 'string',
      value_labels: { a: 'Price', b: 'Taste' },
    },
    { name: 'region', label: 'Region', type: 'numeric', value_labels: { '1': 'North' } },
    { name: 'shift', label: 'Shift', type: 'numeric', value_labels: { '1': 'Early' } },
  ],
  weight_columns: [],
  active_weight_column: null,
};

describe('TEN-146 C13 removing a stub keeps the chart type', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchDatasetTableList.mockResolvedValue({ specs: [], saved_work_unmatched: [] });
    fetchDatasetBannerBooks.mockResolvedValue({ books: [] });
    fetchDatasetAudiencesCached.mockResolvedValue({ audiences: [] });
    fetchColumnValues.mockResolvedValue({ values: ['1', '2'] });
    fetchDatasetMetadata.mockResolvedValue(META);
    flowJson.mockResolvedValue({});
  });

  it.each([
    {
      name: 'satisfaction by region',
      id: 'spec-sat',
      stub: 'sat',
      label: 'Satisfaction',
      banners: ['region'],
      kind: 'Heatmap',
    },
    {
      name: 'reason by shift',
      id: 'spec-reason',
      stub: 'reason',
      label: 'Satisfaction reason',
      banners: ['shift'],
      kind: 'Line',
    },
  ])(
    'keeps $kind after the stub is removed ($name)',
    async ({ id, stub, label, banners, kind }) => {
      const saved = book(id, stub, label, banners);
      loadProjectTables.mockResolvedValue([
        {
          id,
          label,
          datasetId: 'ds-coffee',
          filename: 'coffee.sav',
          number: 6,
        },
      ]);
      fetchTableBook.mockResolvedValue(saved);

      renderBuilder();
      await waitFor(() => expect(screen.getByLabelText(`Remove ${label}`)).toBeTruthy());

      fireEvent.click(screen.getAllByRole('button', { name: 'Chart' })[0]!);
      await waitFor(() => expect(screen.getByRole('group', { name: 'Chart type' })).toBeTruthy());
      fireEvent.click(screen.getByRole('button', { name: kind }));
      expect(screen.getByRole('button', { name: kind }).getAttribute('aria-pressed')).toBe('true');

      fireEvent.click(screen.getByRole('button', { name: `Remove ${label}` }));

      await waitFor(() => {
        expect(screen.getByRole('group', { name: 'Chart type' })).toBeTruthy();
      });
      expect(screen.getByRole('button', { name: kind }).getAttribute('aria-pressed')).toBe('true');
      expect(screen.queryByRole('button', { name: 'Scatter' })).toBeNull();
    }
  );
});
