/**
 * TEN-156 C1: after T9 is open, clicking T11 polls the analysis run.
 * A 200 whose body is the Lambda offload envelope `{status: external, result_url}`
 * must be followed. Leaving that envelope unfollowed keeps Opening table up,
 * with the previous stub and an empty Banner.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const fetchDatasetTableList = jest.fn();
const fetchDatasetMetadata = jest.fn();
const fetchDatasetBannerBooks = jest.fn();
const fetchDatasetAudiencesCached = jest.fn();
const fetchColumnValues = jest.fn();
const loadProjectTables = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
}));

jest.mock('@/utils/auth', () => ({
  getStytchBearerForTensrApi: () => 'test-token',
  getTensrApiHeaders: () => ({}),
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

const DATASET = 'ds-ft';
const GENDER_ID = 'spec-gender';
const T9_ID = 'spec-t9';
const RUN_ID = 'run-gender-open';
const RESULT_URL = 'https://books.example/gender-run.json';

function jsonResponse(body: unknown, status = 200): Response {
  const text = JSON.stringify(body);
  const response = {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 202 ? 'Accepted' : 'OK',
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    text: async () => text,
    json: async () => JSON.parse(text),
    clone() {
      return jsonResponse(body, status);
    },
  };
  return response as unknown as Response;
}

const T9_BOOK = {
  ok: true,
  entered: true,
  spec: {
    id: T9_ID,
    label: 'Entered',
    entered: true,
    stubs: [{ column: 'entered', label: 'entered' }],
    banners: [],
    statistics: ['column_proportion'],
  },
  stubs: [{ column: 'entered', label: 'entered' }],
  banner_columns: [],
  rows: [{ id: 'r1', label: 'Row', kind: 'value', cells: [] }],
  cells: [{ stub_row_id: 'r1', banner_id: 'total', percent: 10 }],
  table_number: 9,
};

const GENDER_BOOK = {
  ok: true,
  spec_id: GENDER_ID,
  spec: {
    id: GENDER_ID,
    label: 'Gender',
    stubs: [{ column: 'gender', label: 'Gender' }],
    banners: [
      { label: 'Male', columns: [], filter: { column: 'gender', op: '=', value: 2 } },
      { label: 'Female', columns: [], filter: { column: 'gender', op: '=', value: 1 } },
      { label: 'United Kingdom', columns: [], filter: { column: 'market', op: '=', value: 1 } },
      { label: 'United States', columns: [], filter: { column: 'market', op: '=', value: 2 } },
    ],
    statistics: ['column_proportion'],
    weight: { column: 'weight_pop' },
  },
  stubs: [{ column: 'gender', label: 'Gender' }],
  banner_columns: [
    { id: 'total', label: 'Total' },
    { id: 'logic:Male', label: 'Male' },
    { id: 'logic:Female', label: 'Female' },
    { id: 'logic:United Kingdom', label: 'United Kingdom' },
    { id: 'logic:United States', label: 'United States' },
  ],
  rows: [
    {
      id: 'gender:1.0',
      label: 'Female',
      kind: 'value',
      cells: [
        { stub_row_id: 'gender:1.0', banner_id: 'total', percent: 32 },
        { stub_row_id: 'gender:1.0', banner_id: 'logic:Male', percent: 0 },
        { stub_row_id: 'gender:1.0', banner_id: 'logic:Female', percent: 100 },
        { stub_row_id: 'gender:1.0', banner_id: 'logic:United Kingdom', percent: 31.5 },
        { stub_row_id: 'gender:1.0', banner_id: 'logic:United States', percent: 32.2 },
      ],
    },
    {
      id: 'gender:2.0',
      label: 'Male',
      kind: 'value',
      cells: [
        { stub_row_id: 'gender:2.0', banner_id: 'total', percent: 68 },
        { stub_row_id: 'gender:2.0', banner_id: 'logic:Male', percent: 100 },
        { stub_row_id: 'gender:2.0', banner_id: 'logic:Female', percent: 0 },
        { stub_row_id: 'gender:2.0', banner_id: 'logic:United Kingdom', percent: 68.5 },
        { stub_row_id: 'gender:2.0', banner_id: 'logic:United States', percent: 67.8 },
      ],
    },
  ],
  cells: [
    { stub_row_id: 'gender:1.0', banner_id: 'total', percent: 32 },
    { stub_row_id: 'gender:1.0', banner_id: 'logic:Male', percent: 0 },
    { stub_row_id: 'gender:1.0', banner_id: 'logic:Female', percent: 100 },
    { stub_row_id: 'gender:1.0', banner_id: 'logic:United Kingdom', percent: 31.5 },
    { stub_row_id: 'gender:1.0', banner_id: 'logic:United States', percent: 32.2 },
  ],
  weight: { column: 'weight_pop', label: 'Population weight' },
};

const COMPLETE_RUN = {
  id: RUN_ID,
  dataset_id: DATASET,
  op: 'banner_table',
  created_at: '2026-12-17T16:55:00Z',
  status: 'complete',
  result: GENDER_BOOK,
  report: {},
};

const META = {
  columns: [
    {
      name: 'gender',
      label: 'Gender',
      type: 'numeric',
      value_labels: { '1': 'Female', '2': 'Male' },
    },
    {
      name: 'market',
      label: 'Country of residence',
      type: 'numeric',
      value_labels: { '1': 'United Kingdom', '2': 'United States' },
    },
    { name: 'entered', label: 'entered', type: 'string', value_labels: {} },
    { name: 'weight_pop', label: 'Population weight', type: 'numeric', value_labels: {} },
  ],
  weight_columns: ['weight_pop'],
  active_weight_column: 'weight_pop',
};

function renderBuilder() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TablesBuilder datasetId={DATASET} projectId="proj-ft" ready />
    </QueryClientProvider>
  );
}

describe('TEN-156 T11 open when the analysis-run 200 is an external result', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchDatasetTableList.mockResolvedValue({
      specs: [
        { id: T9_ID, spec_id: T9_ID, label: 'Entered', dataset_id: DATASET, table_number: 9 },
        {
          id: GENDER_ID,
          spec_id: GENDER_ID,
          label: 'Gender (column %)',
          dataset_id: DATASET,
          table_number: 11,
        },
      ],
      saved_work_unmatched: [],
    });
    loadProjectTables.mockResolvedValue([
      { id: T9_ID, label: 'Entered', datasetId: DATASET, filename: 'ft_sample.zsav', number: 9 },
      {
        id: GENDER_ID,
        label: 'Gender (column %)',
        datasetId: DATASET,
        filename: 'ft_sample.zsav',
        number: 11,
      },
    ]);
    fetchDatasetBannerBooks.mockResolvedValue({ books: [] });
    fetchDatasetAudiencesCached.mockResolvedValue({ audiences: [] });
    fetchColumnValues.mockResolvedValue({ values: [] });
    fetchDatasetMetadata.mockResolvedValue(META);
    (global.fetch as jest.Mock).mockImplementation(async (input: RequestInfo) => {
      const url = String(input);
      if (url === RESULT_URL) return jsonResponse(COMPLETE_RUN, 200);
      if (url.includes(`/analysis-runs/${RUN_ID}`)) {
        return jsonResponse({
          ok: true,
          status: 'external',
          result_url: RESULT_URL,
          size_bytes: 6000001,
        });
      }
      if (url.includes(`/tables/${T9_ID}`)) return jsonResponse(T9_BOOK, 200);
      if (url.includes(`/tables/${GENDER_ID}`)) {
        return jsonResponse(
          {
            status: 'pending',
            run_id: RUN_ID,
            dataset_id: DATASET,
            spec_id: GENDER_ID,
            analysis_type: 'banner_table',
          },
          202
        );
      }
      return jsonResponse({}, 200);
    });
  });

  it('opens Gender after T9 when the run poll returns status external and result_url', async () => {
    renderBuilder();
    await waitFor(() => expect(screen.getByText(/T9 ·/)).toBeTruthy());
    await waitFor(() => expect(screen.getByLabelText('Remove entered')).toBeTruthy());

    fireEvent.click(screen.getByText('T11').closest('button') || screen.getByText('T11'));
    await waitFor(() => expect(screen.getByTestId('tables-opening')).toBeTruthy());
    expect(screen.getByLabelText('Remove entered')).toBeTruthy();

    await waitFor(
      () => {
        expect(screen.queryByTestId('tables-opening')).toBeNull();
        expect(screen.getByLabelText('Remove Gender')).toBeTruthy();
      },
      { timeout: 8000 }
    );
    expect(screen.queryByLabelText('Remove entered')).toBeNull();
    expect(screen.getAllByText('Male').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Female').length).toBeGreaterThan(0);
    expect(screen.getAllByText('United Kingdom').length).toBeGreaterThan(0);
    expect(screen.getAllByText('United States').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/32/).length).toBeGreaterThan(0);
    expect(screen.queryByText('Opening table')).toBeNull();
  }, 15000);
});
