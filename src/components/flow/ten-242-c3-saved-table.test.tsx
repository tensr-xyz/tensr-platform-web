import { render, screen } from '@testing-library/react';
import { AnalysisReportView } from '@/components/organisms/analysis-report-view';
import { normalizeStoredAnalysisRun } from '@/lib/analysis-runs';
import type { AnalysisReport } from '@/lib/analysis-report-types';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(async () => ({})),
  flowFetch: jest.fn(),
}));

const TITLES: Array<[string, number, number, number, number]> = [
  ['Financial Times', 13.449385089408825, 18.505554676629927, 4196.20816, 558.8748],
  ['The New York Times', 35.84992130684318, 53.595238926274604, 11185.17548, 1618.5966299999998],
  ['Forbes', 25.386079510104256, 33.55487115727073, 7920.45683, 1013.3698899999999],
  ['CNBC', 21.199829233718443, 29.783327004329276, 6614.34674, 899.4678200000001],
  [
    'Bloomberg (Digital, Markets, Businessweek)',
    22.672434742291053,
    34.69597034122176,
    7073.799660000001,
    1047.83152,
  ],
  ['The Economist', 18.393395844378023, 25.343512803177923, 5738.739519999999, 765.38374],
  [
    'The Wall Street Journal',
    31.039531769437247,
    50.286107815282556,
    9684.333939999999,
    1518.65961,
  ],
  ['Reuters', 16.136656684221183, 20.07287696162799, 5034.6369, 606.20853],
  ['The Guardian (UK)', 5.698335143818905, 2.057886296394361, 1777.88057, 62.14894999999999],
];

const CATEGORIES = TITLES.map(([title]) => title);

/** GET /datasets/analysis-runs/{id} after the wire slim: table shells, book on result. */
function slimSavedRun() {
  const chart = {
    kind: 'bar_grouped' as const,
    title: 'Reach among US C-suite executives',
    x_label: 'Question',
    y_label: 'Percent',
    categories: CATEGORIES,
    series: [{ name: 'US C-suite', values: TITLES.map(([, , audience]) => audience) }],
    weighting: 'weighted',
  };
  const report = {
    meta: {
      analysis_key: 'banner_table',
      title: 'Reach among US C-suite executives',
      subtitle: 'Reach among US C-suite executives',
      generated_at: '2026-12-20T13:41:43.724959+00:00',
      rows_dataset: 15437,
    },
    summary:
      'Banner crosstab of Financial Times, The New York Times, Forbes, CNBC, Bloomberg (Digital, Markets, Businessweek), The Economist, The Wall Street Journal, Reuters, The Guardian (UK) by US C-suite with column percentages and significance letters (1,197 people in base).',
    metrics: [],
    trust: { notes: [], warnings: [] },
    chart,
    charts: [chart],
    tables: [
      {
        id: 'banner_table',
        title: 'Reach among US C-suite executives',
        columns: ['Stub', 'Total', 'US C-suite'],
        rows: [],
      },
      {
        id: 'equivalent_syntax',
        title: 'Equivalent R and SPSS syntax',
        columns: ['System', 'Syntax'],
        rows: [],
      },
    ],
  } satisfies AnalysisReport;
  return {
    id: 'f35ca69b-ce7e-4f2e-b2e2-f885c5409ad7',
    dataset_id: 'cf2a4fb5-1204-4793-ba17-0a157a9525b4',
    op: 'banner_table',
    created_at: '2026-12-20T13:41:45.654184+00:00',
    status: 'complete',
    report,
    result: {
      title: 'Reach among US C-suite executives',
      audience_label: 'US C-suite executives',
      banner_columns: [
        {
          id: 'total',
          label: 'Total',
          bases: { column: { unweighted_n: 15437, weighted_n: 31200000.09 } },
        },
        {
          id: 'logic:US C-suite',
          label: 'US C-suite',
          bases: { column: { unweighted_n: 1197, weighted_n: 3020038.09 } },
        },
      ],
      rows: TITLES.map(([label, totalPct, audiencePct, totalK, audienceK]) => ({
        id: label,
        label,
        kind: 'value',
        code: '1',
        cells: [
          { banner_id: 'total', percent: totalPct, projected_thousands: totalK },
          {
            banner_id: 'logic:US C-suite',
            percent: audiencePct,
            projected_thousands: audienceK,
          },
        ],
      })),
      weight: {
        column: 'weight_pop',
        label: 'Population weight (people)',
        weighted_n: 3020038.09,
        unweighted_n: 1197,
        is_projection: true,
        projection_unit: 'people',
        universe_thousands: 3020.03809,
      },
      base_label: 'base 3,020,038 weighted (unweighted 1,197)',
    },
  };
}

describe('TEN-242 C3 saved output page', () => {
  it('renders the nine-title reach table when the saved run kept only the book', () => {
    const saved = slimSavedRun();
    const run = normalizeStoredAnalysisRun(saved);
    expect(run).not.toBeNull();
    const { container } = render(
      <AnalysisReportView report={run!.report} rawResult={run!.result} outputStyle="apa7" />
    );
    expect(screen.getByText(/1,197 people in base/)).toBeTruthy();
    expect(container.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
    expect(screen.getByRole('cell', { name: 'Financial Times' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'The Guardian (UK)' })).toBeTruthy();
    expect(container.textContent).toMatch(/18\.5%/);
    expect(container.textContent).toMatch(/53\.6%/);
    const painted = Array.from(container.querySelectorAll('text'))
      .map(node => node.textContent || '')
      .join('\n');
    for (const title of CATEGORIES) {
      expect(painted).toContain(title);
    }
  });
});
