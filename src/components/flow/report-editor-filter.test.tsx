/**
 * TEN-152: Report → Filter must re-run every table and chart on the Slides canvas.
 * QA (7 Dec): banner updated but the canvas kept the unfiltered numbers.
 */
import type { ReactElement } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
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

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

function book(opts: {
  percent: number;
  base: number;
  title?: string;
  row?: string;
  banners?: Array<{ id: string; label: string; n: number }>;
}) {
  const banners = opts.banners || [{ id: 'total', label: 'Total', n: opts.base }];
  return {
    ok: true,
    spec_id: 'spec-ft',
    title: opts.title || 'Favourable toward brand by Country',
    base_label: `Base: all respondents (${opts.base.toLocaleString('en-GB')})`,
    banner_columns: banners.map(col => ({
      id: col.id,
      label: col.label,
      bases: { column: { unweighted_n: col.n, weighted_n: col.n } },
    })),
    rows: [
      {
        id: 'selected',
        label: opts.row || 'Selected',
        kind: 'value',
        cells: banners.map(col => ({
          banner_id: col.id,
          percent: opts.percent,
          bases: { column: { unweighted_n: col.n } },
        })),
      },
      {
        id: 'not',
        label: 'Not selected',
        kind: 'value',
        cells: banners.map(col => ({
          banner_id: col.id,
          percent: 100 - opts.percent,
          bases: { column: { unweighted_n: col.n } },
        })),
      },
    ],
    weight: { weight_aware: false, weighted_n: opts.base, unweighted_n: opts.base },
  };
}

function documentWith(kind: 'table' | 'chart') {
  return {
    ok: true,
    has_document: true,
    document: {
      pages: [
        {
          id: 'page-ft',
          title: 'FT × Country',
          layout_id: 'title_and_content',
          objects: [
            {
              id: 'headline',
              kind: 'text',
              frame: { x: 0.06, y: 0.06, w: 0.88, h: 0.08 },
              text: 'FT × Country',
              z_index: 1,
            },
            {
              id: 'output',
              kind,
              table_spec_id: 'spec-ft',
              frame: { x: 0.06, y: 0.2, w: 0.88, h: 0.6 },
              z_index: 2,
              keep_live: true,
            },
          ],
        },
      ],
      default_labels: { net: 'NET', total: 'Total' },
    },
  };
}

function renderEditor(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const pick = (column: string, values: string[], label = column) => [
  { column, label, answers: values.map(value => ({ value, label: value })) },
];

beforeEach(() => {
  act(() => useReportFilterStore.setState({ byDataset: {} }));
  mockedFlowJson.mockReset();
});

describe('Slides canvas re-runs when Report → Filter is applied (TEN-152)', () => {
  it.each([
    {
      name: 'a table on Gender = Male',
      kind: 'table' as const,
      filter: pick('gender', ['Male'], 'Gender'),
      everyone: { percent: 43, base: 4875 },
      kept: { percent: 51, base: 3201 },
    },
    {
      name: 'a chart on Region = North',
      kind: 'chart' as const,
      filter: pick('region', ['North'], 'Region'),
      everyone: { percent: 38, base: 9100 },
      kept: { percent: 44, base: 2100 },
      // Chart bars use one decimal place (38.0%), tables round (38%).
      everyoneShown: '38.0%',
      keptShown: '44.0%',
    },
    {
      name: 'a table on Wave = w4 without the ticket wording',
      kind: 'table' as const,
      filter: pick('wave', ['w4'], 'Wave'),
      everyone: { percent: 22, base: 15000 },
      kept: { percent: 29, base: 1800 },
    },
  ])('$name', async ({ kind, filter, everyone, kept, everyoneShown, keptShown }) => {
    const before = everyoneShown || `${everyone.percent}%`;
    const after = keptShown || `${kept.percent}%`;
    mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
      const url = String(path);
      if (url.includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return documentWith(kind);
      }
      if (url.includes('/tables/spec-ft')) {
        if (url.includes('report_filter=')) {
          return book({ percent: kept.percent, base: kept.base });
        }
        return book({ percent: everyone.percent, base: everyone.base });
      }
      if (/\/datasets\/[^/]+\/tables(\?.*)?$/.test(url)) {
        return { ok: true, specs: [{ spec_id: 'spec-ft', label: 'FT × Country', number: 1 }] };
      }
      return { ok: true };
    }) as typeof flowJson);

    renderEditor(<ReportEditor datasetId="ds-ft" pins={[]} />);
    await screen.findByText(before);
    expect(screen.queryByText(after)).toBeNull();

    act(() => useReportFilterStore.getState().set('ds-ft', filter));

    await waitFor(() => {
      expect(screen.getByText(after)).toBeTruthy();
    });
    expect(screen.queryByText(before)).toBeNull();

    const filteredCalls = mockedFlowJson.mock.calls
      .map(call => String(call[0]))
      .filter(path => path.includes('/tables/spec-ft') && path.includes('report_filter='));
    expect(filteredCalls.length).toBeGreaterThan(0);
    const encoded = filteredCalls[0]!.split('report_filter=')[1];
    expect(JSON.parse(decodeURIComponent(encoded!))).toEqual(
      filter.map(q => ({ column: q.column, values: q.answers.map(a => a.value) }))
    );
  });

  it('a chart with pin bars still follows the report filter, not the frozen pin', async () => {
    mockedFlowJson.mockImplementation((async (path: string, init?: { method?: string }) => {
      const url = String(path);
      if (url.includes('/report/document') && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          has_document: true,
          document: {
            pages: [
              {
                id: 'page-pin',
                title: 'Pinned chart',
                objects: [
                  {
                    id: 'ch',
                    kind: 'chart',
                    table_spec_id: 'spec-ft',
                    pin_id: 'pin-1',
                    frame: { x: 0.1, y: 0.2, w: 0.8, h: 0.6 },
                    z_index: 1,
                  },
                ],
              },
            ],
          },
        };
      }
      if (url.includes('/tables/spec-ft')) {
        if (url.includes('report_filter=')) {
          return book({ percent: 61, base: 900, row: 'Selected' });
        }
        return book({ percent: 43, base: 4875, row: 'Selected' });
      }
      return { ok: true, specs: [] };
    }) as typeof flowJson);

    renderEditor(
      <ReportEditor
        datasetId="ds-ft"
        pins={[
          {
            id: 'pin-1',
            bars: [{ label: 'Selected', percent: 43 }],
            baseFooter: 'Base: all respondents (4,875)',
          },
        ]}
      />
    );
    await screen.findByText('43.0%');

    act(() => useReportFilterStore.getState().set('ds-ft', pick('gender', ['Female'], 'Gender')));

    await waitFor(() => {
      expect(screen.getByText('61.0%')).toBeTruthy();
    });
    expect(screen.queryByText('43.0%')).toBeNull();
  });
});
