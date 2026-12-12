/**
 * TEN-279 C4: Add to Report → Report shows every preference-share bar (not top 4).
 * Varied synthetic item sets — never the QA fixture wording/numbers.
 */
import type { ReactElement } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { flowJson } from '@/lib/flow-api';
import { SHARE_BAR_PAGE_FRAC, chartAndTableFrames, pageFromPin } from '@/lib/report-document';
import { ReportEditor } from './report-editor';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

const CASES = [
  {
    name: 'eight device features',
    labels: [
      'Battery life',
      'Screen size',
      'Camera',
      'Price point',
      'Brand trust',
      'Storage',
      'Colour options',
      'Weight',
    ],
  },
  {
    name: 'twelve apps',
    labels: Array.from({ length: 12 }, (_, i) => `App ${i + 1}`),
  },
  {
    name: 'six snacks (no ticket words)',
    labels: ['Crisps', 'Nuts', 'Fruit', 'Chocolate', 'Yoghurt', 'Biscuits'],
  },
];

function renderEditor(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('TEN-279 C4 share chart shows every bar on Add to Report', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
  });

  it.each(CASES)('pageFromPin sizes the chart for $name', ({ labels }) => {
    const share = Math.round(1000 / labels.length) / 10;
    const bars = labels.map(label => ({ label, percent: share }));
    const page = pageFromPin({
      id: 'pin-md',
      runId: 'run-md',
      op: 'maxdiff_count',
      headline: `${labels[0]} leads`,
      support: 'Shares sum to 100%.',
      bars,
      deck: true,
      keepLive: true,
    });
    expect(page).not.toBeNull();
    const chart = page!.objects.find(obj => obj.kind === 'chart');
    const table = page!.objects.find(obj => obj.kind === 'table');
    expect(chart).toBeTruthy();
    expect(table).toBeTruthy();
    const chartH = Number(chart!.frame.h);
    const budget = Math.min(labels.length * SHARE_BAR_PAGE_FRAC + 0.02, 0.68 - 0.04 - 0.18);
    expect(chartH).toBeGreaterThanOrEqual(Math.min(budget, 0.46) - 1e-9);
    if (labels.length >= 8) {
      expect(chartH).toBeGreaterThan(0.68 * 0.48);
    }
    const expected = chartAndTableFrames(
      { x: 0.06, y: 0.22, w: 0.88, h: 0.68 },
      { nBars: labels.length }
    );
    expect(chartH).toBeCloseTo(expected.chart.h, 6);
  });

  it.each(CASES)(
    'Report canvas paints every bar for $name (check: Add to Report → Report)',
    async ({ labels }) => {
      const share = Math.round(1000 / labels.length) / 10;
      const bars = labels.map(label => ({ label, percent: share }));
      const page = pageFromPin({
        id: 'pin-md',
        runId: 'run-md',
        op: 'maxdiff_count',
        headline: `${labels[0]} leads with preference share ${share}%`,
        support: 'Shares sum to 100%.',
        bars,
        deck: true,
        keepLive: true,
      });
      expect(page).not.toBeNull();

      mockedFlowJson.mockImplementation(async (path: string, init?: { method?: string }) => {
        if (String(path).includes('/report/document') && (!init?.method || init.method === 'GET')) {
          return {
            ok: true,
            has_document: true,
            document: {
              pages: [
                {
                  id: page!.id,
                  title: page!.title,
                  layout_id: page!.layoutId,
                  objects: page!.objects.map(obj => ({
                    id: obj.id,
                    kind: obj.kind,
                    frame: obj.frame,
                    text: obj.text,
                    run_id: obj.runId,
                    pin_id: obj.pinId,
                    z_index: obj.zIndex,
                    table_style: { preset: 'default' },
                    table_rules: [],
                    table_edits: {},
                  })),
                },
              ],
              default_labels: { net: 'NET', total: 'Total' },
            },
          };
        }
        if (/\/datasets\/[^/]+\/tables(\?.*)?$/.test(String(path))) {
          return { ok: true, specs: [] };
        }
        if (init?.method === 'PUT') {
          return { ok: true, document: {}, n_pages: 1 };
        }
        return { ok: true };
      });

      renderEditor(
        <ReportEditor
          datasetId="ds-md"
          pins={[
            {
              id: 'pin-md',
              runId: 'run-md',
              headline: `${labels[0]} leads`,
              support: 'Shares sum to 100%.',
              citation: 'MaxDiff',
              afterId: 'end',
              deck: true,
              topline: true,
              keepLive: true,
              op: 'maxdiff_count',
              bars,
            },
          ]}
        />
      );

      const chart = await screen.findByTestId('report-share-chart');
      expect(chart.getAttribute('data-bar-count')).toBe(String(labels.length));
      if (labels.length > 4) {
        expect(chart.getAttribute('data-compact')).toBe('true');
      }
      const rows = within(chart).getAllByTestId('report-share-chart-row');
      expect(rows).toHaveLength(labels.length);
      for (const label of labels) {
        expect(within(chart).getByText(label)).toBeTruthy();
      }
      // Frame sizing + compact rows: content fits without silent clip (scrollHeight).
      await waitFor(() => {
        expect(chart.scrollHeight).toBeLessThanOrEqual(chart.clientHeight + 2);
      });
    }
  );
});
