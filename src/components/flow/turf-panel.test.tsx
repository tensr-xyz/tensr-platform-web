import { render, screen } from '@testing-library/react';
import type { RunTable } from '@/components/flow/run-document';
import { AnalysisResult } from './analysis-result';
import { TURF_PANEL_TABLES, turfPanelFromTables } from './turf-panel';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/lib/analysis-runs', () => ({
  fetchAnalysisRun: jest.fn(async () => null),
  R_CHECK_POLL_MS: 2000,
  rCheckPhase: () => 'checking',
}));

function tables(options: {
  reach: string;
  frequency: string;
  size: number;
  steps: Array<[string, string, string]>;
  runners?: boolean;
}): RunTable[] {
  const items = options.steps.map(step => step[0]);
  const out: RunTable[] = [
    {
      title: 'Reach and frequency',
      columns: ['Statistic', 'Value'],
      rows: [
        ['Reach', options.reach],
        ['Mean frequency', options.frequency],
        ['Portfolio size', String(options.size)],
      ],
    },
    {
      title: 'Selected items',
      columns: ['Item', 'Order'],
      rows: items.map((item, index) => [item, String(index + 1)]),
    },
  ];
  if (options.steps.length) {
    out.push({
      title: 'Incremental reach',
      columns: ['Step', 'Item added', 'Reach', 'Incremental'],
      rows: options.steps.map(([item, reach, added], index) => [
        String(index + 1),
        item,
        reach,
        added,
      ]),
    });
  }
  if (options.runners) {
    out.push({
      title: 'Runner-up portfolios',
      columns: ['Rank', 'Reach', 'Mean frequency', 'Items'],
      rows: [['2', '70.0%', '0.900', 'A, C']],
    });
  }
  return out;
}

const CASES = [
  {
    name: 'two titles, weighted decimals',
    input: {
      reach: '83.0%',
      frequency: '1.145',
      size: 2,
      steps: [
        ['Alpha', '59.5%', '59.5%'],
        ['Beta', '83.0%', '23.5%'],
      ] as Array<[string, string, string]>,
    },
  },
  {
    name: 'three titles, small shares',
    input: {
      reach: '12.4%',
      frequency: '0.140',
      size: 3,
      steps: [
        ['Gamma', '7.0%', '7.0%'],
        ['Delta', '10.1%', '3.1%'],
        ['Epsilon', '12.4%', '2.3%'],
      ] as Array<[string, string, string]>,
    },
  },
  {
    name: 'single title, 100% reach',
    input: {
      reach: '100.0%',
      frequency: '1.000',
      size: 1,
      steps: [['Zeta', '100.0%', '100.0%']] as Array<[string, string, string]>,
    },
  },
];

describe('turfPanelFromTables', () => {
  it.each(CASES)('reads the labelled tables: $name', ({ input }) => {
    const panel = turfPanelFromTables(tables(input));
    expect(panel).not.toBeNull();
    expect(panel?.reachText).toBe(input.reach);
    expect(panel?.frequencyText).toBe(input.frequency);
    expect(panel?.size).toBe(input.size);
    expect(panel?.items).toEqual(input.steps.map(step => step[0]));
    expect(panel?.steps.map(step => step.label)).toEqual(input.steps.map(step => step[0]));
    expect(panel?.steps.map(step => step.reachText)).toEqual(input.steps.map(step => step[1]));
  });

  it('is absent for any other output', () => {
    expect(turfPanelFromTables([])).toBeNull();
    expect(
      turfPanelFromTables([
        { title: 'Frequencies', columns: ['Value', 'Count'], rows: [['Yes', '4']] },
      ])
    ).toBeNull();
    // A reach row that is not a percent is not a TURF panel.
    expect(
      turfPanelFromTables([
        { title: 'Reach and frequency', columns: ['Statistic', 'Value'], rows: [['Reach', 'n/a']] },
      ])
    ).toBeNull();
  });

  it('still shows the headline when the step table is missing', () => {
    const panel = turfPanelFromTables(
      tables({ reach: '40.0%', frequency: '0.500', size: 2, steps: [] })
    );
    expect(panel?.steps).toEqual([]);
    expect(panel?.reachText).toBe('40.0%');
  });
});

describe('AnalysisResult with a TURF run', () => {
  it.each(CASES)('shows the panel and keeps the other tables: $name', ({ input }) => {
    render(<AnalysisResult tables={tables({ ...input, runners: true })} />);
    const panel = screen.getByTestId('turf-panel');
    expect(panel).toHaveTextContent(`Best ${input.size}-title portfolio`);
    expect(panel).toHaveTextContent(input.reach);
    expect(panel).toHaveTextContent(input.frequency);
    for (const [item] of input.steps) expect(panel).toHaveTextContent(item);
    // The tables the panel shows are not drawn twice; the rest stay.
    for (const title of TURF_PANEL_TABLES) {
      expect(screen.queryByRole('heading', { name: title })).toBeNull();
    }
    expect(screen.getByRole('heading', { name: /Runner-up portfolios/ })).toBeInTheDocument();
  });

  it('draws an ordinary table output unchanged', () => {
    render(
      <AnalysisResult
        tables={[{ title: 'Frequencies', columns: ['Value', 'Count'], rows: [['Yes', '4']] }]}
      />
    );
    expect(screen.queryByTestId('turf-panel')).toBeNull();
    expect(screen.getByRole('heading', { name: /Frequencies/ })).toBeInTheDocument();
  });
});
