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
  itemNoun?: string;
  frequencySentence?: string;
  runners?: boolean;
}): RunTable[] {
  const items = options.steps.map(step => step[0]);
  const noun = options.itemNoun ?? 'item';
  const sentence =
    options.frequencySentence ??
    `On average, people who use either ${noun} use ${options.frequency} of the two.`;
  const out: RunTable[] = [
    {
      title: 'Reach and frequency',
      columns: ['Statistic', 'Value'],
      rows: [
        ['Reach', options.reach],
        ['Mean frequency', options.frequency],
        ['Portfolio size', String(options.size)],
        ['Item noun', noun],
        ['Frequency sentence', sentence],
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
    name: 'two brands, awareness',
    input: {
      reach: '88.2%',
      frequency: '1.295',
      size: 2,
      itemNoun: 'brand',
      frequencySentence: 'On average, people who know either brand know 1.3 of the two.',
      steps: [
        ['North Roast', '61.0%', '61.0%'],
        ['South Blend', '88.2%', '27.2%'],
      ] as Array<[string, string, string]>,
    },
  },
  {
    name: 'three titles, readership',
    input: {
      reach: '46.0%',
      frequency: '0.600',
      size: 3,
      itemNoun: 'title',
      frequencySentence: 'On average, people who read any of these titles read 0.6 of the three.',
      steps: [
        ['Global Ledger', '28.0%', '28.0%'],
        ['Capital Daily', '40.0%', '12.0%'],
        ['Markets Journal', '46.0%', '6.0%'],
      ] as Array<[string, string, string]>,
    },
  },
  {
    name: 'two products, purchase',
    input: {
      reach: '71.0%',
      frequency: '1.420',
      size: 2,
      itemNoun: 'product',
      frequencySentence: 'On average, people who buy either product buy 1.4 of the two.',
      steps: [
        ['Alpha Kit', '48.0%', '48.0%'],
        ['Beta Pack', '71.0%', '23.0%'],
      ] as Array<[string, string, string]>,
    },
  },
];

describe('turfPanelFromTables', () => {
  it.each(CASES)('reads the labelled tables: $name', ({ input }) => {
    const panel = turfPanelFromTables(tables(input));
    expect(panel).not.toBeNull();
    expect(panel?.reachText).toBe(input.reach);
    expect(panel?.frequencyText).toBe(input.frequency);
    expect(panel?.frequencySentence).toBe(input.frequencySentence);
    expect(panel?.itemNoun).toBe(input.itemNoun);
    expect(panel?.size).toBe(input.size);
    expect(panel?.items).toEqual(input.steps.map(step => step[0]));
    expect(panel?.steps.map(step => step.label)).toEqual(input.steps.map(step => step[0]));
    expect(panel?.steps.map(step => step.reachText)).toEqual(input.steps.map(step => step[1]));
    expect(panel?.waterfall.map(step => step.label)).toEqual(input.steps.map(step => step[0]));
  });

  it('prefers the Waterfall table and reads Upset membership', () => {
    const base = tables({
      reach: '80.0%',
      frequency: '1.100',
      size: 2,
      itemNoun: 'brand',
      steps: [
        ['Alpha', '50.0%', '50.0%'],
        ['Beta', '80.0%', '30.0%'],
      ],
    });
    const withCharts: RunTable[] = [
      ...base.filter(table => table.title !== 'Incremental reach'),
      {
        title: 'Waterfall',
        columns: ['Step', 'Item added', 'Reach', 'Incremental'],
        rows: [
          ['1', 'Alpha', '50.0%', '50.0%'],
          ['2', 'Beta', '80.0%', '30.0%'],
        ],
      },
      {
        title: 'Upset',
        columns: ['Rank', 'Reach', 'Mean frequency', 'Alpha', 'Beta', 'Gamma'],
        rows: [
          ['1', '80.0%', '1.100', '●', '●', ''],
          ['2', '70.0%', '0.900', '●', '', '●'],
        ],
      },
    ];
    const panel = turfPanelFromTables(withCharts);
    expect(panel?.waterfall.map(s => s.label)).toEqual(['Alpha', 'Beta']);
    expect(panel?.upsetLabels).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(panel?.upset[0]?.membership.map(m => m.present)).toEqual([true, true, false]);
  });

  it('defaults the noun to item when the API omits it', () => {
    const panel = turfPanelFromTables(
      tables({
        reach: '40.0%',
        frequency: '0.500',
        size: 2,
        steps: [
          ['Alpha', '25.0%', '25.0%'],
          ['Beta', '40.0%', '15.0%'],
        ],
      }).map(table =>
        table.title === 'Reach and frequency'
          ? {
              ...table,
              rows: table.rows.filter(
                row => !['Item noun', 'Frequency sentence'].includes(String(row[0]))
              ),
            }
          : table
      )
    );
    expect(panel?.itemNoun).toBe('item');
    expect(panel?.frequencySentence).toBe('');
  });

  it('is absent for any other output', () => {
    expect(turfPanelFromTables([])).toBeNull();
    expect(
      turfPanelFromTables([
        { title: 'Frequencies', columns: ['Value', 'Count'], rows: [['Yes', '4']] },
      ])
    ).toBeNull();
    expect(
      turfPanelFromTables([
        { title: 'Reach and frequency', columns: ['Statistic', 'Value'], rows: [['Reach', 'n/a']] },
      ])
    ).toBeNull();
  });

  it('still shows the headline when the step table is missing', () => {
    const panel = turfPanelFromTables(
      tables({
        reach: '40.0%',
        frequency: '0.500',
        size: 2,
        itemNoun: 'item',
        steps: [],
      })
    );
    expect(panel?.steps).toEqual([]);
    expect(panel?.reachText).toBe('40.0%');
  });
});

describe('AnalysisResult with a TURF run', () => {
  it.each(CASES)('shows noun headings and the plain frequency sentence: $name', ({ input }) => {
    render(<AnalysisResult tables={tables({ ...input, runners: true })} />);
    const panel = screen.getByTestId('turf-panel');
    expect(panel).toHaveTextContent(`Best ${input.size}-${input.itemNoun} portfolio`);
    expect(panel).toHaveTextContent(`Waterfall · reach added by each ${input.itemNoun}`);
    expect(panel).toHaveTextContent(input.reach);
    expect(panel).toHaveTextContent(input.frequencySentence!);
    // Hardcoded media "title" only when the noun really is title.
    if (input.itemNoun !== 'title') {
      expect(panel).not.toHaveTextContent('title portfolio');
      expect(panel).not.toHaveTextContent('each title');
    }
    for (const [item] of input.steps) expect(panel).toHaveTextContent(item);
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
