import { render, screen } from '@testing-library/react';
import type { RunTable } from '@/components/flow/run-document';
import { AnalysisResult } from './analysis-result';
import { DRIVERS_PANEL_TABLES, driversPanelFromTables } from './drivers-panel';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/lib/analysis-runs', () => ({
  fetchAnalysisRun: jest.fn(async () => null),
  R_CHECK_POLL_MS: 2000,
  rCheckPhase: () => 'checking',
}));

function tables(options: {
  r2: string;
  n: string;
  fP?: string;
  rows: Array<[string, string, string]>;
}): RunTable[] {
  const fitRows: Array<[string, string]> = [
    ['R²', options.r2],
    ['n', options.n],
  ];
  if (options.fP) fitRows.splice(1, 0, ['F-test p', options.fP]);
  return [
    {
      title: 'Driver importance',
      columns: ['Driver', '% of explained variance', 'Direction'],
      rows: options.rows,
    },
    {
      title: 'Model fit',
      columns: ['Statistic', 'Value'],
      rows: fitRows,
    },
  ];
}

const CASES = [
  {
    name: 'rating battery, strong fit',
    input: {
      r2: '0.592',
      n: '500',
      fP: '0.001',
      rows: [
        ['Value for money', '45.000', 'Positive'],
        ['Brand trust', '28.000', 'Positive'],
        ['How often they visit', '18.000', 'Positive'],
        ['Monthly spend', '9.000', 'Negative'],
      ] as Array<[string, string, string]>,
    },
  },
  {
    name: 'two predictors, mid fit with percent marks',
    input: {
      r2: '0.210',
      n: '120',
      fP: '<0.001',
      rows: [
        ['Ease of use', '62%', 'Positive'],
        ['Recommendation likelihood', '38%', 'Negative'],
      ] as Array<[string, string, string]>,
    },
  },
  {
    name: 'weak fit, three noisy drivers',
    input: {
      r2: '0.012',
      n: '80',
      fP: '0.84',
      rows: [
        ['Store visits last month', '41.000', 'Positive'],
        ['Monthly spend index', '33.000', 'Negative'],
        ['Acts in my interest', '26.000', 'Positive'],
      ] as Array<[string, string, string]>,
    },
  },
];

describe('driversPanelFromTables', () => {
  it.each(CASES)('reads labelled importance and fit: $name', ({ input }) => {
    const panel = driversPanelFromTables(tables(input));
    expect(panel).not.toBeNull();
    expect(panel?.r2Text).toBe(input.r2);
    expect(panel?.nText).toBe(input.n);
    expect(panel?.rows.map(row => row.label)).toEqual(input.rows.map(row => row[0]));
    expect(panel?.weakFit).toBe(Math.abs(Number(input.r2)) < 0.05);
    for (const row of panel?.rows || []) {
      expect(row.shareText).toMatch(/%/);
      expect(row.label).not.toMatch(/^[a-z]+_[a-z0-9]+$/i);
    }
  });

  it('keeps a share under 1 as the percent the table already wrote', () => {
    const panel = driversPanelFromTables(
      tables({
        r2: '0.40',
        n: '200',
        rows: [
          ['Small driver', '0.6', 'Positive'],
          ['Top driver', '99.4', 'Positive'],
        ],
      })
    );
    expect(panel?.rows.map(row => row.share)).toEqual([99.4, 0.6]);
    expect(panel?.rows.map(row => row.shareText)).toEqual(['99.4%', '0.6%']);
  });

  it('is absent without both Driver importance and Model fit', () => {
    expect(driversPanelFromTables([])).toBeNull();
    expect(
      driversPanelFromTables([
        {
          title: 'Driver importance',
          columns: ['Driver', '% of explained variance', 'Direction'],
          rows: [['Trust', '70', 'Positive']],
        },
      ])
    ).toBeNull();
    expect(
      driversPanelFromTables([
        { title: 'Model fit', columns: ['Statistic', 'Value'], rows: [['R²', '0.4']] },
      ])
    ).toBeNull();
  });

  it('keeps ranking by share even when the table rows arrive unsorted', () => {
    const panel = driversPanelFromTables(
      tables({
        r2: '0.40',
        n: '200',
        rows: [
          ['Small driver', '10.000', 'Positive'],
          ['Top driver', '55.000', 'Positive'],
          ['Mid driver', '35.000', 'Negative'],
        ],
      })
    );
    expect(panel?.rows.map(row => row.label)).toEqual(['Top driver', 'Mid driver', 'Small driver']);
  });
});

describe('AnalysisResult with a drivers run', () => {
  it.each(CASES)('shows the panel and hides duplicate tables: $name', ({ input }) => {
    render(
      <AnalysisResult
        tables={tables(input)}
        charts={[
          {
            kind: 'bar',
            title: 'Driver importance',
            categories: input.rows.map(row => row[0]),
            series: [{ name: '% of explained variance', values: [1, 2, 3] }],
          },
        ]}
        lead={`These predictors explain the outcome (R² = ${input.r2}, n = ${input.n}).`}
      />
    );
    const panel = screen.getByTestId('drivers-panel');
    expect(panel).toHaveTextContent(input.r2);
    expect(panel).toHaveTextContent(input.n);
    expect(panel).toHaveTextContent('Importance by driver');
    for (const [label] of input.rows) expect(panel).toHaveTextContent(label);
    // Tables the panel draws are not rendered again as analysis tables.
    for (const title of DRIVERS_PANEL_TABLES) {
      expect(
        screen.queryByRole('heading', {
          name: (_content, element) =>
            element?.closest('.analysis-table') != null &&
            (element.textContent || '').includes(title),
        })
      ).toBeNull();
    }
  });

  it('leaves an ordinary table output unchanged', () => {
    render(
      <AnalysisResult
        tables={[{ title: 'Frequencies', columns: ['Value', 'Count'], rows: [['Yes', '4']] }]}
      />
    );
    expect(screen.queryByTestId('drivers-panel')).toBeNull();
    expect(screen.getByRole('heading', { name: /Frequencies/ })).toBeInTheDocument();
  });
});
