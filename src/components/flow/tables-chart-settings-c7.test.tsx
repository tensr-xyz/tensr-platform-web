/**
 * TEN-146 C7: data labels and the annotation survive Save table, then reload.
 * Coffee round 19, How satisfied are you with Brew & Co overall? × Region, Column %.
 * Each table open and save returns a new run_id; the spec id stays the same.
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

const SPEC_ID = 'spec-t4';
const NOTE = 'QA note: London spends most';
const REGIONS = [
  { id: 'north', label: 'North', n: 154 },
  { id: 'midlands', label: 'Midlands', n: 131 },
  { id: 'south', label: 'South', n: 163 },
  { id: 'london', label: 'London', n: 249 },
  { id: 'scotland', label: 'Scotland & Wales', n: 103 },
] as const;

const SATISFACTION_ROWS: { id: string; label: string; percents: number[] }[] = [
  { id: 'vd', label: 'Very dissatisfied', percents: [2.5, 0, 1.5, 2.2, 0] },
  { id: 'd', label: 'Dissatisfied', percents: [8.6, 4.3, 12.4, 17.4, 3.7] },
  { id: 'n', label: 'Neither', percents: [21.7, 37.0, 41.9, 33.1, 24.5] },
  { id: 's', label: 'Satisfied', percents: [45.3, 41.2, 34.6, 37.0, 50.2] },
  { id: 'vs', label: 'Very satisfied', percents: [21.7, 17.5, 9.6, 10.3, 21.5] },
];

function satisfactionBook(runId: string) {
  return {
    spec: {
      id: SPEC_ID,
      label: 'How satisfied are you with Brew & Co overall?',
      stubs: [{ column: 'sat' }],
      banners: [{ column: 'region' }],
      statistics: ['column_proportion'],
      nest_banners: false,
      decimals: { column_proportion: 1 },
      base_population: 'answered',
    },
    stubs: [{ column: 'sat', label: 'How satisfied are you with Brew & Co overall?' }],
    banner_columns: REGIONS.map(region => ({ id: region.id, label: region.label })),
    rows: SATISFACTION_ROWS.map(row => ({
      id: row.id,
      label: row.label,
      kind: 'code',
      cells: REGIONS.map((region, index) => ({
        banner_id: region.id,
        percent: row.percents[index],
        unweighted_n: region.n,
      })),
    })),
    table_number: 4,
    title: 'How satisfied are you with Brew & Co overall? × Region',
    base_population: 'answered',
    base_label: 'Base: answered · 470 weighted (unweighted 500)',
    answered_n: 500,
    respondent_n: 800,
    weight: { weight_aware: true, weighted_n: 470, unweighted_n: 500 },
    run_id: runId,
    significance_display: 'letters',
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
      label: 'How satisfied are you with Brew & Co overall?',
      type: 'numeric',
      value_labels: {
        '1': 'Very dissatisfied',
        '2': 'Dissatisfied',
        '3': 'Neither',
        '4': 'Satisfied',
        '5': 'Very satisfied',
      },
    },
    {
      name: 'region',
      label: 'Region',
      type: 'numeric',
      value_labels: {
        '1': 'North',
        '2': 'Midlands',
        '3': 'South',
        '4': 'London',
        '5': 'Scotland & Wales',
      },
    },
  ],
  weight_columns: [],
  active_weight_column: null,
};

describe('TEN-146 C7 chart settings survive save then reload', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
    fetchDatasetTableList.mockResolvedValue({ specs: [], saved_work_unmatched: [] });
    fetchDatasetBannerBooks.mockResolvedValue({ books: [] });
    fetchDatasetAudiencesCached.mockResolvedValue({ audiences: [] });
    fetchColumnValues.mockResolvedValue({ values: ['1', '2', '3', '4', '5'] });
    fetchDatasetMetadata.mockResolvedValue(META);
    loadProjectTables.mockResolvedValue([
      {
        id: SPEC_ID,
        label: 'How satisfied are you with Brew & Co overall?',
        datasetId: 'ds-coffee',
        filename: 'coffee.sav',
        number: 4,
      },
    ]);
  });

  it('keeps satisfaction data labels and the London annotation after Save table and reload', async () => {
    let openRun = 1;
    fetchTableBook.mockImplementation(async () => {
      const book = satisfactionBook(`run-open-${openRun}`);
      openRun += 1;
      return book;
    });

    const saves: { save?: boolean; spec_id?: string }[] = [];
    flowJson.mockImplementation((path: string, init?: RequestInit) => {
      if (String(path).includes('/tables') && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body || '{}')) as {
          save?: boolean;
          spec_id?: string;
        };
        if (payload.save) saves.push(payload);
        return Promise.resolve(
          satisfactionBook(payload.save ? 'run-save-2' : `run-preview-${saves.length + 1}`)
        );
      }
      return Promise.resolve({});
    });

    const first = renderBuilder();
    await waitFor(() => expect(screen.getByRole('heading', { name: /T4 ·/ })).toBeTruthy());

    if (!screen.queryByRole('button', { name: /^Save table$/ })) {
      fireEvent.click(screen.getByRole('button', { name: /^\d+ dp$/ }));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: /^Save table$/ })).toBeTruthy()
      );
    }

    fireEvent.click(screen.getAllByRole('button', { name: 'Chart' })[0]!);
    await waitFor(() => expect(screen.getByRole('group', { name: 'Chart type' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Data labels' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Chart annotation' }), {
      target: { value: NOTE },
    });
    await waitFor(() => {
      expect(first.container.querySelector('[data-chart-annotation]')?.textContent).toBe(NOTE);
    });
    expect(first.container.querySelectorAll('[data-chart-data-label]').length).toBeGreaterThan(5);
    expect(first.container.textContent).toContain('45.3%');

    fireEvent.click(screen.getByRole('button', { name: /^Save table$/ }));
    await waitFor(() => expect(saves.some(row => row.save && row.spec_id === SPEC_ID)).toBe(true));
    expect(first.container.querySelector('[data-chart-annotation]')?.textContent).toBe(NOTE);

    first.unmount();

    const second = renderBuilder();
    await waitFor(() => expect(screen.getByText(/T4 ·/)).toBeTruthy());
    fireEvent.click(screen.getAllByRole('button', { name: 'Chart' })[0]!);
    await waitFor(() => expect(screen.getByRole('group', { name: 'Chart type' })).toBeTruthy());
    await waitFor(() => {
      expect(second.container.querySelector('[data-chart-annotation]')?.textContent).toBe(NOTE);
    });
    expect(screen.getByRole('button', { name: 'Data labels' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(second.container.querySelectorAll('[data-chart-data-label]').length).toBeGreaterThan(5);
    expect(second.container.textContent).toContain('45.3%');
    second.unmount();
  });
});
