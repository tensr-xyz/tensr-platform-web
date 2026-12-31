import { render, screen } from '@testing-library/react';
import { AnalysisResult } from '@/components/flow/analysis-result';
import { resultViewFromToolResults } from '@/components/flow/result-tables';
import { ReportChart } from '@/components/molecules/report-chart';
import { planCategoryLabels } from '@/utils/chart-axis';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/lib/analysis-runs', () => ({
  fetchAnalysisRun: jest.fn(async () => null),
  R_CHECK_POLL_MS: 2000,
  rCheckPhase: () => 'checking',
}));

jest.mock('@/lib/output-pptx', () => ({
  exportResultAsPptx: jest.fn(async () => undefined),
  appendResultToDeck: jest.fn(async () => undefined),
}));

jest.mock('@/components/flow/export-dialog', () => ({
  workbookFromRunDocument: jest.fn(async () => undefined),
}));

const TITLES = [
  'Harbour Press',
  'Canal Daily',
  'Quay Ledger',
  'Depot Weekly',
  'Pier Review',
  'Wharf Journal',
  'Dockside Times',
  'Slipway Gazette',
  'Berth Morning Post',
];

const SHARES = [41.2, 36.4, 28.1, 22.8, 19.5, 16.2, 12.4, 9.7, 6.3];

function reachChart(categories: string[], values: number[]) {
  return {
    kind: 'bar_grouped' as const,
    title: 'Reach among harbour readers',
    x_label: 'Title',
    y_label: 'Percent',
    categories,
    series: [{ name: 'Reach', values }],
  };
}

function reachPayload() {
  const lettered = TITLES.map((title, index) => `${title} (${String.fromCharCode(65 + index)})`);
  return {
    report: {
      charts: [reachChart(TITLES.slice(0, 5), SHARES.slice(0, 5)), reachChart(lettered, SHARES)],
      tables: [
        {
          title: 'Reach among harbour readers',
          columns: ['Title', 'Reach %', 'Projected'],
          rows: TITLES.map((title, index) => [title, `${SHARES[index]}%`, String(100 + index)]),
        },
        {
          title: 'Reach among harbour readers',
          columns: ['Title', 'Reach %', 'Projected'],
          rows: [
            ...lettered.map((title, index) => [
              title,
              `${SHARES[index]}% ${String.fromCharCode(66 + (index % 3))}`,
              String(100 + index),
            ]),
            ['Unweighted base', '240', '240'],
          ],
        },
      ],
    },
    result: {
      column_tests: [
        { statistic: 18.2, p_value: 0.0004 },
        { statistic: 11.6, p_value: 0.003 },
      ],
    },
  };
}

describe('TEN-242 C6 reach card', () => {
  it('keeps one reach chart with every title and one reach table', () => {
    const view = resultViewFromToolResults([reachPayload()]);
    expect(view.charts).toHaveLength(1);
    const chart = view.charts[0] as { categories?: string[] };
    expect(chart.categories).toEqual(TITLES);
    const reachTables = view.tables.filter(table => table.title === 'Reach among harbour readers');
    expect(reachTables).toHaveLength(1);
    expect(reachTables[0]?.rows.map(row => row[0])).toEqual(
      expect.arrayContaining(
        TITLES.map((title, index) => `${title} (${String.fromCharCode(65 + index)})`)
      )
    );
    expect(view.tables.some(table => table.title === 'Test')).toBe(false);
  });

  it('shows the table once when the lead also contains that table', () => {
    render(
      <AnalysisResult
        lead={
          'Harbour Press leads.\n\n| Title | Reach % |\n| --- | --- |\n| Harbour Press | 37.1% |'
        }
        tables={[
          {
            title: 'Reach among harbour readers',
            columns: ['Title', 'Reach %'],
            rows: [['Harbour Press', '37.1%']],
          },
        ]}
      />
    );
    expect(screen.getByText('Harbour Press leads.')).toBeTruthy();
    expect(screen.getAllByRole('table')).toHaveLength(1);
  });

  it('prints percents at the project decimals', () => {
    render(
      <AnalysisResult
        outputStyle="apa7"
        projectDecimalPlaces={1}
        tables={[
          {
            title: 'Reach among harbour readers',
            columns: ['Title', 'Reach %'],
            rows: [['Harbour Press', '37.1%']],
          },
        ]}
      />
    );
    expect(screen.getByRole('cell', { name: '37.1%' })).toBeTruthy();
    expect(screen.queryByRole('cell', { name: '37.10%' })).toBeNull();
  });

  it('keeps a stored two-decimal share at one decimal after the project loads', () => {
    render(
      <AnalysisResult
        outputStyle="apa7"
        projectDecimalPlaces={2}
        tables={[
          {
            title: 'Reach among harbour readers',
            columns: ['Title', 'Reach %'],
            rows: [['Harbour Press', '53.60%']],
          },
        ]}
      />
    );
    expect(screen.getByRole('cell', { name: '53.6%' })).toBeTruthy();
    expect(screen.queryByRole('cell', { name: '53.60%' })).toBeNull();
  });

  it('prints a stored two-decimal share at one decimal', () => {
    render(
      <AnalysisResult
        outputStyle="apa7"
        tables={[
          {
            title: 'Reach among harbour readers',
            columns: ['Title', 'Reach %'],
            rows: [['Harbour Press', '53.60%']],
          },
        ]}
      />
    );
    expect(screen.getByRole('cell', { name: '53.6%' })).toBeTruthy();
    expect(screen.queryByRole('cell', { name: '53.60%' })).toBeNull();
  });

  it('shows every category label in full on a nine-title chart', () => {
    const plan = planCategoryLabels(TITLES, 28, 9, 'inline', 44);
    expect(plan.showEvery).toBe(1);
    expect(plan.maxChars).toBeGreaterThanOrEqual(Math.max(...TITLES.map(title => title.length)));
    const { container } = render(
      <ReportChart chart={reachChart(TITLES, SHARES)} density="inline" />
    );
    const painted = Array.from(container.querySelectorAll('text'))
      .map(node =>
        Array.from(node.childNodes)
          .filter(child => child.nodeType === Node.TEXT_NODE)
          .map(child => child.textContent || '')
          .join('')
      )
      .join('\n');
    for (const title of TITLES) {
      expect(painted).toContain(title);
    }
  });

  it('keeps the Bloomberg reach label in full', () => {
    const label = 'Bloomberg (Digital, Markets, Businessweek)';
    const { container } = render(
      <ReportChart chart={reachChart([label, 'Financial Times'], [40.7, 37.1])} density="inline" />
    );
    const painted = Array.from(container.querySelectorAll('text'))
      .map(node =>
        Array.from(node.childNodes)
          .filter(child => child.nodeType === Node.TEXT_NODE)
          .map(child => child.textContent || '')
          .join('')
      )
      .join('\n');
    expect(painted).toContain(label);
  });
});
