/**
 * TEN-192: a saved audience on the Tables banner shows its base, the same
 * size the add-banner picker already prints.
 */
import { render, screen, waitFor } from '@testing-library/react';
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

const META = {
  columns: [
    {
      name: 'sat_brewco',
      label: 'How satisfied are you with Brew & Co overall?',
      type: 'numeric',
      value_labels: { '1': 'Very dissatisfied', '5': 'Very satisfied' },
    },
  ],
  weight_columns: [],
  active_weight_column: null,
};

function audienceBook() {
  return {
    spec: {
      id: 'spec-audience',
      label: 'Satisfaction',
      stubs: [{ column: 'sat_brewco' }],
      banners: [{ audience: 'north', label: 'North' }],
      statistics: ['column_proportion'],
      nest_banners: false,
      decimals: { column_proportion: 0 },
      base_population: 'answered',
    },
    stubs: [{ column: 'sat_brewco', label: 'Satisfaction' }],
    banner_columns: [{ id: 'north', label: 'North' }],
    rows: [
      {
        id: 'r1',
        label: 'Satisfied',
        kind: 'value',
        cells: [{ banner_id: 'north', percent: 40 }],
      },
    ],
    table_number: 1,
    base_population: 'answered',
    base_label: 'Base: answered · 154',
    answered_n: 154,
    respondent_n: 500,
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

describe('TablesBuilder audience banner chip base', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resolveTablePayload.mockImplementation(async (body: unknown) => body);
    fetchDatasetTableList.mockResolvedValue({ specs: [], saved_work_unmatched: [] });
    fetchDatasetBannerBooks.mockResolvedValue({ books: [] });
    fetchColumnValues.mockResolvedValue({ values: ['1', '5'] });
    fetchDatasetMetadata.mockResolvedValue(META);
    loadProjectTables.mockResolvedValue([
      {
        id: 'spec-audience',
        label: 'Satisfaction',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 1,
      },
    ]);
    fetchTableBook.mockResolvedValue(audienceBook());
    fetchDatasetAudiencesCached.mockResolvedValue({
      audiences: [
        {
          name: 'north',
          label: 'North',
          n: 154,
          projected_people: null,
        },
      ],
    });
    flowJson.mockResolvedValue({});
  });

  it('prints the audience base on the banner chip', async () => {
    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T1 ·/)).toBeTruthy());
    const remove = screen.getByRole('button', { name: 'Remove North' });
    const chip = remove.closest('.tables-chip-wrap');
    expect(chip).toBeTruthy();
    expect(chip?.querySelector('.tables-chip-label')?.textContent).toBe('North · n 154');
  });

  it('prints the projected base and n when the audience has both', async () => {
    fetchDatasetAudiencesCached.mockResolvedValue({
      audiences: [
        {
          name: 'north',
          label: 'North',
          n: 154,
          projected_people: 240_000,
        },
      ],
    });
    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T1 ·/)).toBeTruthy());
    const remove = screen.getByRole('button', { name: 'Remove North' });
    const chip = remove.closest('.tables-chip-wrap');
    expect(chip?.querySelector('.tables-chip-label')?.textContent).toBe('North · 240k · n 154');
  });
});
