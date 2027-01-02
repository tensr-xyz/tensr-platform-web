import { render, screen } from '@testing-library/react';
import type { RunTable } from '@/components/flow/run-document';
import { AnalysisResult } from './analysis-result';
import { GABOR_GRANGER_PANEL_TABLES, gaborGrangerPanelFromTables } from './gabor-granger-panel';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/lib/analysis-runs', () => ({
  fetchAnalysisRun: jest.fn(async () => null),
  R_CHECK_POLL_MS: 2000,
  rCheckPhase: () => 'checking',
}));

function tables(options: {
  best: string;
  willing: string;
  rows: Array<[string, string, string]>;
}): RunTable[] {
  return [
    {
      title: 'Purchase curve',
      columns: ['Price', 'Willing to buy', 'Revenue'],
      rows: options.rows,
    },
    {
      title: 'Revenue-maximising price',
      columns: ['Statistic', 'Value'],
      rows: [
        ['Price', options.best],
        ['Willing to buy', options.willing],
      ],
    },
  ];
}

const CASES = [
  {
    name: 'grocery drink four-step ladder',
    input: {
      best: '4.000',
      willing: '30.0%',
      rows: [
        ['2.000', '70.0%', '1.400'],
        ['3.000', '50.0%', '1.500'],
        ['4.000', '30.0%', '1.200'],
        ['5.000', '15.0%', '0.750'],
      ] as Array<[string, string, string]>,
    },
  },
  {
    name: 'subscription app, proportion shares',
    input: {
      best: '7.99',
      willing: '45.0%',
      rows: [
        ['4.99', '80.0%', '3.992'],
        ['7.99', '45.0%', '3.596'],
        ['9.99', '25.0%', '2.498'],
        ['14.99', '10.0%', '1.499'],
      ] as Array<[string, string, string]>,
    },
  },
  {
    name: 'premium goods, wider ladder',
    input: {
      best: '49.00',
      willing: '42%',
      rows: [
        ['29.00', '75%', '21.75'],
        ['39.00', '58%', '22.62'],
        ['49.00', '42%', '20.58'],
        ['59.00', '28%', '16.52'],
        ['79.00', '12%', '9.48'],
      ] as Array<[string, string, string]>,
    },
  },
];

describe('gaborGrangerPanelFromTables', () => {
  it.each(CASES)('reads revenue-max, willing share and two curves: $name', ({ input }) => {
    const panel = gaborGrangerPanelFromTables(tables(input));
    expect(panel).not.toBeNull();
    expect(panel?.bestPriceText).toBeTruthy();
    expect(panel?.willingText).toContain('%');
    expect(panel?.series.map(row => row.label)).toEqual(['Willing to buy', 'Revenue']);
    expect(panel?.prices.length).toBeGreaterThanOrEqual(3);
    expect(panel?.bestPrice).not.toBeNull();
  });

  it('returns null when the purchase curve lacks revenue', () => {
    expect(
      gaborGrangerPanelFromTables([
        {
          title: 'Purchase curve',
          columns: ['Price', 'Willing to buy'],
          rows: [
            ['2', '50%'],
            ['3', '40%'],
          ],
        },
      ])
    ).toBeNull();
  });
});

describe('AnalysisResult with a Gabor-Granger run', () => {
  it.each(CASES)('renders the dedicated panel and hides duplicate tables: $name', ({ input }) => {
    render(
      <AnalysisResult
        lead={`Revenue-maximising price is ${input.best}. At that price ${input.willing} would buy.`}
        tables={tables(input)}
        charts={[
          {
            kind: 'line',
            title: 'Purchase and revenue',
            categories: input.rows.map(row => row[0]),
            series: [
              { name: 'Willing to buy', values: [70, 50, 30, 15] },
              { name: 'Revenue', values: [1.4, 1.5, 1.2, 0.75] },
            ],
          },
        ]}
      />
    );
    const panel = screen.getByTestId('gabor-granger-panel');
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveTextContent('Revenue-max price');
    expect(panel).toHaveTextContent('Willing to buy');
    expect(panel).toHaveTextContent('Revenue');
    for (const title of GABOR_GRANGER_PANEL_TABLES) {
      expect(screen.queryByText(title)).toBeNull();
    }
  });

  it('leaves an ordinary frequency table alone', () => {
    render(
      <AnalysisResult
        lead="Brew & Co is 42%."
        tables={[
          {
            title: 'Frequencies',
            columns: ['Answer', 'Percent'],
            rows: [
              ['Brew & Co', '42%'],
              ['Daily Grind', '31%'],
            ],
          },
        ]}
      />
    );
    expect(screen.queryByTestId('gabor-granger-panel')).toBeNull();
    expect(screen.getByText('Frequencies')).toBeInTheDocument();
  });
});
