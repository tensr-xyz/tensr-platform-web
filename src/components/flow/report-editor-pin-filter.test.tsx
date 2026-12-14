/**
 * TEN-149 C3: Report → Filter re-runs pinned chat / analysis-run tables, not only
 * saved tableSpecId tables.
 */
import type { ReactElement } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { fetchAnalysisRun } from '@/lib/analysis-runs';
import { runDocument } from '@/components/flow/run-document';
import { ReportEditor } from './report-editor';
import { useReportFilterStore } from '@/stores/report-filter-store';

jest.mock('@/lib/flow-api', () => {
  const flowJson = jest.fn();
  // TEN-287 page/live table reads use flowFetch; keep fixtures in sync with flowJson.
  const flowFetch = jest.fn(async (path: string, init?: RequestInit) => {
    const body = await flowJson(path, {
      method: init?.method,
      body: typeof init?.body === 'string' ? init.body : undefined,
    });
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      text: async () => JSON.stringify(body ?? {}),
    };
  });
  return {
    flowJson,
    flowFetch,
    readableApiError: (text: string, statusText = '', status = 0) =>
      text.trim() || statusText.trim() || `Request failed (${status})`,
  };
});
jest.mock('@/lib/analysis-runs', () => ({ fetchAnalysisRun: jest.fn() }));
jest.mock('@/components/flow/run-document', () => ({
  ...jest.requireActual('@/components/flow/run-document'),
  runDocument: jest.fn(),
}));

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;
const mockedFetchRun = fetchAnalysisRun as jest.MockedFunction<typeof fetchAnalysisRun>;
const mockedRunDocument = runDocument as jest.MockedFunction<typeof runDocument>;

function renderEditor(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function documentWithRunTable() {
  return {
    ok: true,
    has_document: true,
    document: {
      pages: [
        {
          id: 'page-run',
          title: 'Pinned banner',
          layout_id: 'title_and_content',
          objects: [
            {
              id: 'table-run',
              kind: 'table',
              run_id: 'run-pin',
              frame: { x: 0.08, y: 0.2, w: 0.84, h: 0.5 },
              table_style: { preset: 'default' },
              table_rules: [],
              table_edits: {},
              z_index: 1,
            },
          ],
        },
      ],
      default_labels: { net: 'NET', total: 'Total' },
    },
  };
}

beforeEach(() => {
  act(() => useReportFilterStore.setState({ byDataset: {} }));
  mockedFlowJson.mockReset();
  mockedFetchRun.mockReset();
  mockedRunDocument.mockReset();
  mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
    if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
      return documentWithRunTable();
    }
    if (init?.method === 'PUT') return { ok: true };
    if (/\/datasets\/[^/]+\/tables$/.test(String(path))) return { ok: true, specs: [] };
    return { ok: true };
  }) as unknown as typeof flowJson);
});

describe('pinned analysis-run tables follow Report → Filter (TEN-149 C3)', () => {
  it.each([
    {
      name: 'gender Male',
      filter: [{ column: 'gender', label: 'Gender', answers: [{ value: 'Male', label: 'Male' }] }],
      everyone: '55.0%',
      kept: '61.0%',
    },
    {
      name: 'region North',
      filter: [
        { column: 'region', label: 'Region', answers: [{ value: 'North', label: 'North' }] },
      ],
      everyone: '40.0%',
      kept: '48.0%',
    },
    {
      name: 'wave w4',
      filter: [{ column: 'wave', label: 'Wave', answers: [{ value: 'w4', label: 'w4' }] }],
      everyone: '33.0%',
      kept: '37.0%',
    },
  ])('re-fetches the run with report_filter for $name', async ({ filter, everyone, kept }) => {
    mockedFetchRun.mockImplementation(async (_id, _opts) => {
      return {
        op: 'banner_table',
        result: {},
        report: { meta: { title: 'FT × Country' } },
        id: 'run-pin',
      } as never;
    });
    mockedRunDocument.mockImplementation(() => {
      const last = mockedFetchRun.mock.calls.at(-1);
      const filtered = Boolean((last?.[1] as { reportFilter?: string } | undefined)?.reportFilter);
      const percent = filtered ? kept : everyone;
      return {
        title: 'FT × Country',
        summary: '',
        tables: [
          {
            title: 'FT × Country',
            columns: ['', 'Total'],
            rows: [['Selected', percent]],
          },
        ],
      } as never;
    });

    renderEditor(<ReportEditor datasetId="ds-ft" pins={[]} />);
    await screen.findByText(everyone);

    act(() => useReportFilterStore.getState().set('ds-ft', filter));

    await waitFor(() => {
      expect(screen.getByText(kept)).toBeTruthy();
    });
    expect(mockedFetchRun).toHaveBeenCalledWith(
      'run-pin',
      expect.objectContaining({ reportFilter: expect.stringContaining(filter[0]!.column) })
    );
  });
});
