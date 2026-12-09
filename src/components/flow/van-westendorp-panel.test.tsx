import { render, screen } from '@testing-library/react';
import type { RunTable } from '@/components/flow/run-document';
import { AnalysisResult } from './analysis-result';
import { VAN_WESTENDORP_PANEL_TABLES, vanWestendorpPanelFromTables } from './van-westendorp-panel';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/lib/analysis-runs', () => ({
  fetchAnalysisRun: jest.fn(async () => null),
  R_CHECK_POLL_MS: 2000,
  rCheckPhase: () => 'checking',
}));

function tables(options: {
  optimal: string;
  cheapness: string;
  expensiveness: string;
  intersection?: string;
  rows: Array<[string, string, string, string, string]>;
}): RunTable[] {
  return [
    {
      title: 'Price points',
      columns: ['Price point', 'Price'],
      rows: [
        ['Intersection', options.intersection ?? '3.200'],
        ['Optimal', options.optimal],
        ['Marginal cheapness', options.cheapness],
        ['Marginal expensiveness', options.expensiveness],
      ],
    },
    {
      title: 'Price curves',
      columns: ['Price', 'Too cheap', 'Cheap', 'Expensive', 'Too expensive'],
      rows: options.rows,
    },
  ];
}

const CASES = [
  {
    name: 'grocery drink mid ladder',
    input: {
      optimal: '3.500',
      cheapness: '2.500',
      expensiveness: '4.100',
      intersection: '3.200',
      rows: [
        ['2.000', '0.800', '0.900', '0.100', '0.000'],
        ['3.000', '0.400', '0.500', '0.400', '0.200'],
        ['4.000', '0.100', '0.200', '0.700', '0.600'],
        ['5.000', '0.050', '0.100', '0.850', '0.800'],
      ] as Array<[string, string, string, string, string]>,
    },
  },
  {
    name: 'subscription app, percent-marked shares',
    input: {
      optimal: '9.00',
      cheapness: '7.50',
      expensiveness: '11.00',
      intersection: '9.50',
      rows: [
        ['6.00', '90%', '95%', '5%', '2%'],
        ['9.00', '40%', '55%', '45%', '35%'],
        ['12.00', '10%', '20%', '80%', '70%'],
      ] as Array<[string, string, string, string, string]>,
    },
  },
  {
    name: 'premium goods, wider band',
    input: {
      optimal: '48.00',
      cheapness: '32.00',
      expensiveness: '62.00',
      intersection: '45.00',
      rows: [
        ['20.00', '0.95', '0.98', '0.05', '0.02'],
        ['40.00', '0.55', '0.65', '0.35', '0.25'],
        ['60.00', '0.15', '0.25', '0.75', '0.65'],
        ['80.00', '0.05', '0.10', '0.90', '0.85'],
      ] as Array<[string, string, string, string, string]>,
    },
  },
];

describe('vanWestendorpPanelFromTables', () => {
  it.each(CASES)('reads range, optimal and four labelled curves: $name', ({ input }) => {
    const panel = vanWestendorpPanelFromTables(tables(input));
    expect(panel).not.toBeNull();
    expect(panel?.optimalText).toBeTruthy();
    expect(panel?.rangeText).toContain('–');
    expect(panel?.series.map(row => row.label)).toEqual([
      'Too cheap',
      'Cheap',
      'Expensive',
      'Too expensive',
    ]);
    expect(panel?.prices.length).toBeGreaterThanOrEqual(3);
    for (const series of panel?.series || []) {
      expect(series.values.length).toBe(panel?.prices.length);
    }
  });

  it('is absent without both Price points and Price curves', () => {
    expect(vanWestendorpPanelFromTables([])).toBeNull();
    expect(
      vanWestendorpPanelFromTables([
        {
          title: 'Price points',
          columns: ['Price point', 'Price'],
          rows: [['Optimal', '3']],
        },
      ])
    ).toBeNull();
    expect(
      vanWestendorpPanelFromTables([
        {
          title: 'Price curves',
          columns: ['Price', 'Too cheap', 'Cheap', 'Expensive', 'Too expensive'],
          rows: [['2', '0.8', '0.9', '0.1', '0']],
        },
      ])
    ).toBeNull();
  });

  it('orders the acceptable range low to high even when expensiveness is first', () => {
    const panel = vanWestendorpPanelFromTables(
      tables({
        optimal: '4',
        cheapness: '5.5',
        expensiveness: '3.0',
        rows: [
          ['2', '0.9', '0.95', '0.1', '0.05'],
          ['4', '0.4', '0.5', '0.5', '0.4'],
          ['6', '0.1', '0.2', '0.8', '0.7'],
        ],
      })
    );
    expect(panel?.rangeLo).toBe(3);
    expect(panel?.rangeHi).toBe(5.5);
    expect(panel?.rangeText.startsWith('3')).toBe(true);
  });
});

describe('AnalysisResult with a Van Westendorp run', () => {
  it.each(CASES)('shows the panel and hides duplicate tables: $name', ({ input }) => {
    render(
      <AnalysisResult
        tables={tables(input)}
        charts={[
          {
            kind: 'line',
            title: 'Van Westendorp curves',
            categories: input.rows.map(row => row[0]),
            series: [
              { name: 'Too cheap', values: [0.8, 0.4, 0.1] },
              { name: 'Cheap', values: [0.9, 0.5, 0.2] },
              { name: 'Expensive', values: [0.1, 0.4, 0.7] },
              { name: 'Too expensive', values: [0, 0.2, 0.6] },
            ],
          },
        ]}
        lead={`Acceptable range is ${input.cheapness}–${input.expensiveness}; optimal price is ${input.optimal}.`}
      />
    );
    const panel = screen.getByTestId('van-westendorp-panel');
    expect(panel).toHaveTextContent('Price summary');
    expect(panel).toHaveTextContent('Price curves');
    expect(panel).toHaveTextContent('Too cheap');
    expect(panel).toHaveTextContent('Too expensive');
    expect(panel).toHaveTextContent('Acceptable range');
    expect(panel).toHaveTextContent('Optimal');
    // TEN-292: never render acceptance-criterion / developer copy on the card.
    expect(panel).not.toHaveTextContent('never column');
    expect(panel).not.toHaveTextContent('Four curves are labelled');
    for (const title of VAN_WESTENDORP_PANEL_TABLES) {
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
    expect(screen.queryByTestId('van-westendorp-panel')).toBeNull();
    expect(screen.getByRole('heading', { name: /Frequencies/ })).toBeInTheDocument();
  });
});
