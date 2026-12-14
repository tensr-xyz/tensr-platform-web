/**
 * TEN-149 C3/C8: Segments → same report filter as Filter, so pinned tables and
 * live values re-run. Entry point is the Segments menu QA clicks.
 */
import type { ReactElement, ReactNode } from 'react';
import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { fetchAnalysisRun } from '@/lib/analysis-runs';
import { runDocument } from '@/components/flow/run-document';
import { reportFilterKey, reportFilterParam } from '@/lib/report-filter';
import { useReportFilterStore } from '@/stores/report-filter-store';
import { ReportEditor } from './report-editor';
import { ReportSegmentsControl, applySegmentToReportFilter } from './report-segments-control';

jest.mock('@/lib/flow-api', () => {
  const flowJson = jest.fn();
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
    readableApiError: (text: string) => text || 'error',
  };
});
jest.mock('@/lib/analysis-runs', () => ({ fetchAnalysisRun: jest.fn() }));
jest.mock('@/components/flow/run-document', () => ({
  ...jest.requireActual('@/components/flow/run-document'),
  runDocument: jest.fn(),
}));
/** Radix menus stay closed under jsdom clicks; keep the item hit path (L1). */
jest.mock('@/components/ui/rest', () => {
  const actual = jest.requireActual('@/components/ui/rest') as Record<string, unknown>;
  return {
    ...actual,
    DropdownMenu: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    DropdownMenuTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
    DropdownMenuContent: ({ children }: { children: ReactNode }) => (
      <div role="menu" data-testid="report-segments-menu">
        {children}
      </div>
    ),
    DropdownMenuItem: ({
      children,
      onSelect,
    }: {
      children: ReactNode;
      onSelect?: (event: Event) => void;
    }) => (
      <button
        type="button"
        role="menuitem"
        onPointerDown={() => onSelect?.(new Event('select'))}
        onClick={() => onSelect?.(new Event('select'))}
      >
        {children}
      </button>
    ),
  };
});

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;
const mockedFetchRun = fetchAnalysisRun as jest.MockedFunction<typeof fetchAnalysisRun>;
const mockedRunDocument = runDocument as jest.MockedFunction<typeof runDocument>;

function renderWithClient(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function documentWithPinAndLive(options?: { midSentence?: boolean; tableSpecId?: string }) {
  const mid = Boolean(options?.midSentence);
  const specId = String(options?.tableSpecId || '').trim();
  const live = mid
    ? {
        id: 'live',
        kind: 'text',
        text: 'Top 55.0% two box is among',
        binding: null,
        runs: [
          { text: 'Top ', bold: false, italic: false, underline: false },
          {
            text: '55.0%',
            bold: true,
            italic: false,
            underline: false,
            color: '#1E6B58',
            binding: {
              kind: 'cell',
              row_key: 'Brand',
              col_key: 'Total',
              ...(specId
                ? { table_spec_id: specId }
                : { run_id: 'run-pin', source_object_id: 'tbl' }),
            },
          },
          { text: ' two box is among', bold: false, italic: false, underline: false },
        ],
        frame: { x: 0.08, y: 0.12, w: 0.7, h: 0.1 },
      }
    : {
        id: 'live',
        kind: 'text',
        text: 'Top 55.0%',
        binding: {
          kind: 'cell',
          row_key: 'Brand',
          col_key: 'Total',
          ...(specId ? { table_spec_id: specId } : { run_id: 'run-pin', source_object_id: 'tbl' }),
        },
        frame: { x: 0.08, y: 0.12, w: 0.5, h: 0.08 },
      };
  return {
    ok: true,
    has_document: true,
    document: {
      pages: [
        {
          id: 'page-2',
          title: 'Reach overview',
          layout_id: 'title_and_content',
          objects: [
            live,
            {
              id: 'tbl',
              kind: 'table',
              ...(specId ? { table_spec_id: specId } : { run_id: 'run-pin' }),
              frame: { x: 0.08, y: 0.24, w: 0.84, h: 0.5 },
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

const SEGMENT_CASES = [
  {
    name: 'role Selected',
    column: {
      id: 'role=1',
      label: 'Leaders [NET]',
      column_label: 'Leaders [NET]',
      codes: [{ column: 'role', code: '1' }],
    },
    optionName: /Leaders/,
    everyone: '55.0%',
    kept: '71.0%',
  },
  {
    name: 'region North',
    column: {
      id: 'region=North',
      label: 'North',
      column_label: 'Region',
      codes: [{ column: 'region', code: 'North' }],
    },
    optionName: /^North$/,
    everyone: '40.0%',
    kept: '52.0%',
  },
  {
    name: 'wave w2',
    column: {
      id: 'wave=w2',
      label: 'Wave 2',
      column_label: 'Wave',
      codes: [{ column: 'wave', code: 'w2' }],
    },
    optionName: /Wave 2/,
    everyone: '33.0%',
    kept: '41.0%',
  },
] as const;

beforeEach(() => {
  act(() =>
    useReportFilterStore.setState({
      byDataset: {},
      segmentLabelByDataset: {},
      appliedAtByDataset: {},
    })
  );
  mockedFlowJson.mockReset();
  mockedFetchRun.mockReset();
  mockedRunDocument.mockReset();
  mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
    if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
      return documentWithPinAndLive();
    }
    if (init?.method === 'PUT') return { ok: true };
    if (/\/datasets\/[^/]+\/tables$/.test(String(path))) return { ok: true, specs: [] };
    return { ok: true };
  }) as unknown as typeof flowJson);
});

describe('applySegmentToReportFilter', () => {
  it.each(SEGMENT_CASES)('writes a report filter for $name', ({ column }) => {
    const filter = applySegmentToReportFilter('ds-1', column);
    expect(reportFilterKey(filter)).not.toBe('');
    expect(useReportFilterStore.getState().byDataset['ds-1']).toEqual(filter);
  });

  it('clears the filter on All segments', () => {
    applySegmentToReportFilter('ds-1', SEGMENT_CASES[0].column);
    expect(useReportFilterStore.getState().byDataset['ds-1']).toBeTruthy();
    applySegmentToReportFilter('ds-1', null);
    expect(useReportFilterStore.getState().byDataset['ds-1']).toBeUndefined();
  });
});

describe('Report → Segments re-runs pinned tables and live values (TEN-149 C3)', () => {
  it.each(SEGMENT_CASES)(
    'menu pick $name sets filter and re-fetches the pin',
    async ({ column, optionName, everyone, kept }) => {
      mockedFetchRun.mockImplementation(async (_id, opts) => {
        const filtered = Boolean(String(opts?.reportFilter || '').trim());
        const share = filtered ? kept : everyone;
        mockedRunDocument.mockReturnValue({
          tables: [
            {
              title: 'Reach by place',
              columns: ['', 'Total', 'UK'],
              rows: [
                ['Brand', share, '69.0%'],
                ['Other', '45.0%', '31.0%'],
              ],
            },
          ],
        } as never);
        return { op: 'banner_table', result: {}, report: {} } as never;
      });

      function Host() {
        const [segmentId, setSegmentId] = useState<string | null>(null);
        return (
          <>
            <ReportSegmentsControl
              datasetId="ds-seg"
              columns={[column]}
              segmentId={segmentId}
              onSegmentId={setSegmentId}
            />
            <ReportEditor datasetId="ds-seg" pins={[]} fileListReady />
          </>
        );
      }

      renderWithClient(<Host />);

      await waitFor(() => expect(mockedFetchRun).toHaveBeenCalled());
      const beforeFilter = mockedFetchRun.mock.calls.length;

      const option = screen.getByRole('menuitem', { name: optionName });
      fireEvent.pointerDown(option);
      fireEvent.click(option);

      await waitFor(() => {
        const filter = useReportFilterStore.getState().byDataset['ds-seg'];
        expect(filter).toBeTruthy();
        expect(reportFilterParam(filter!)).toContain(column.codes[0].column);
      });

      await waitFor(() => {
        expect(mockedFetchRun.mock.calls.length).toBeGreaterThan(beforeFilter);
        const withFilter = mockedFetchRun.mock.calls.some(
          call => call[1] && String(call[1].reportFilter || '').includes(column.codes[0].column)
        );
        expect(withFilter).toBe(true);
      });

      // QA check: the painted live chip must show the filtered share, not the
      // unfiltered number (banner alone is not enough — TEN-149 C3 third round).
      const keptShown = kept.replace(/\.0%/, '%');
      await waitFor(() => {
        const chip = document.querySelector('.report-editor-live-value');
        expect(chip?.textContent || '').toContain(keptShown.replace('%', ''));
        expect(chip?.textContent || '').not.toBe(everyone);
      });

      expect(screen.getByTestId('report-segments-trigger').textContent).toMatch(/Segments ·/);
    }
  );

  it('All segments clears the filter so pins reload unfiltered', () => {
    applySegmentToReportFilter('ds-seg', SEGMENT_CASES[0].column);

    function Host() {
      const [segmentId, setSegmentId] = useState<string | null>(SEGMENT_CASES[0].column.id);
      return (
        <ReportSegmentsControl
          datasetId="ds-seg"
          columns={[SEGMENT_CASES[0].column]}
          segmentId={segmentId}
          onSegmentId={setSegmentId}
        />
      );
    }
    renderWithClient(<Host />);
    const all = screen.getByRole('menuitem', { name: 'All segments' });
    fireEvent.pointerDown(all);
    fireEvent.click(all);
    expect(useReportFilterStore.getState().byDataset['ds-seg']).toBeUndefined();
  });

  it.each([
    { name: 'mid-sentence pin', midSentence: true, tableSpecId: '' },
    { name: 'mid-sentence saved table', midSentence: true, tableSpecId: 'spec-reach' },
    { name: 'held-out page saved table', midSentence: false, tableSpecId: 'spec-reach' },
  ])(
    'Segment pick updates painted live chip ($name) and keeps prose spaces',
    async ({ midSentence, tableSpecId }) => {
      const column = SEGMENT_CASES[0].column;
      const everyone = '55.0%';
      const kept = '71.0%';
      mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
        if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
          return documentWithPinAndLive({
            midSentence,
            tableSpecId: tableSpecId || undefined,
          });
        }
        if (String(path).includes('/tables/spec-reach')) {
          const filtered = String(path).includes('report_filter=');
          const share = filtered ? 71 : 55;
          return {
            ok: true,
            spec_id: 'spec-reach',
            banner_columns: [{ id: 'total', label: 'Total' }],
            rows: [
              {
                id: 'brand',
                label: 'Brand',
                cells: [{ banner_id: 'total', percent: share }],
              },
            ],
          };
        }
        if (init?.method === 'PUT') return { ok: true };
        if (/\/datasets\/[^/]+\/tables$/.test(String(path))) {
          return { ok: true, specs: [{ id: 'spec-reach', title: 'Reach' }] };
        }
        return { ok: true };
      }) as unknown as typeof flowJson);

      mockedFetchRun.mockImplementation(async (_id, opts) => {
        const filtered = Boolean(String(opts?.reportFilter || '').trim());
        const share = filtered ? kept : everyone;
        mockedRunDocument.mockReturnValue({
          tables: [
            {
              title: 'Reach by place',
              columns: ['', 'Total', 'UK'],
              rows: [
                ['Brand', share, '69.0%'],
                ['Other', '45.0%', '31.0%'],
              ],
            },
          ],
        } as never);
        return { op: 'banner_table', result: {}, report: {} } as never;
      });

      function Host() {
        const [segmentId, setSegmentId] = useState<string | null>(null);
        return (
          <>
            <ReportSegmentsControl
              datasetId="ds-mid"
              columns={[column]}
              segmentId={segmentId}
              onSegmentId={setSegmentId}
            />
            <ReportEditor datasetId="ds-mid" pins={[]} fileListReady />
          </>
        );
      }

      renderWithClient(<Host />);

      await waitFor(() => {
        const chip = document.querySelector('.report-editor-live-value');
        expect(chip?.textContent || '').toMatch(/55/);
      });

      const option = screen.getByRole('menuitem', { name: /Leaders/ });
      fireEvent.pointerDown(option);
      fireEvent.click(option);

      await waitFor(() => {
        const chip = document.querySelector('.report-editor-live-value');
        expect(chip?.textContent || '').toMatch(/71/);
        expect(chip?.textContent || '').not.toMatch(/55/);
      });

      if (midSentence) {
        const box = document.querySelector('.report-editor-object[data-kind="text"]');
        const prose = box?.textContent || '';
        expect(prose).toMatch(/Top\s+71/);
        expect(prose).toMatch(/71%\s+two box/);
        expect(prose).not.toMatch(/Top71/);
        expect(prose).not.toMatch(/71%two/);
      }

      // Binding provenance: select the live text → panel names table, cell, filter, segment, when.
      const box = document.querySelector(
        '.report-editor-object[data-kind="text"]'
      ) as HTMLElement | null;
      expect(box).toBeTruthy();
      fireEvent.pointerDown(box!);
      fireEvent.click(box!);
      await waitFor(() => {
        expect(screen.getByTestId('live-value-binding')).toBeInTheDocument();
      });
      const panel = screen.getByTestId('live-value-binding');
      expect(panel.textContent || '').toMatch(/Brand/i);
      expect(panel.textContent || '').toMatch(/Total/i);
      expect(panel.textContent || '').toMatch(/Leaders|Selected|Filter|Segment|Everyone/i);
      expect(panel.textContent || '').toMatch(/Last computed|Just now|Unfiltered/i);
    }
  );
});
