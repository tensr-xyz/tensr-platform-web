import { render, screen } from '@testing-library/react';
import type { RunTable } from '@/components/flow/run-document';
import { AnalysisResult } from './analysis-result';
import { MAXDIFF_PANEL_TABLES, maxdiffPanelFromTables } from './maxdiff-panel';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/lib/analysis-runs', () => ({
  fetchAnalysisRun: jest.fn(async () => null),
  R_CHECK_POLL_MS: 2000,
  rCheckPhase: () => 'checking',
}));

function tables(options: {
  shares: Array<[string, string]>;
  counts?: Array<[string, string, string]>;
}): RunTable[] {
  const out: RunTable[] = [
    {
      title: 'Preference share',
      columns: ['Item', 'Share'],
      rows: options.shares,
    },
  ];
  if (options.counts) {
    out.push({
      title: 'Best and worst counts',
      columns: ['Item', 'Best', 'Worst'],
      rows: options.counts,
    });
  }
  return out;
}

const CASES = [
  {
    name: 'features, percent marks, ranked shares',
    input: {
      shares: [
        ['Price', '28.4%'],
        ['Battery life', '22.1%'],
        ['Screen size', '18.6%'],
        ['Camera quality', '16.2%'],
        ['Brand', '14.7%'],
      ] as Array<[string, string]>,
      counts: [
        ['Price', '186', '42'],
        ['Battery life', '142', '61'],
        ['Screen size', '118', '79'],
        ['Camera quality', '97', '94'],
        ['Brand', '71', '128'],
      ] as Array<[string, string, string]>,
    },
  },
  {
    name: 'apps, fractions that become percents',
    input: {
      shares: [
        ['Navigation app', '0.41'],
        ['Music streaming', '0.33'],
        ['Mobile games', '0.26'],
      ] as Array<[string, string]>,
      counts: [
        ['Navigation app', '48', '12'],
        ['Music streaming', '31', '22'],
        ['Mobile games', '19', '40'],
      ] as Array<[string, string, string]>,
    },
  },
  {
    name: 'snacks, unsorted shares still rank top-first',
    input: {
      shares: [
        ['Mixed nuts', '12.0%'],
        ['Salted crisps', '41.5%'],
        ['Dark chocolate', '28.0%'],
        ['Fresh fruit', '18.5%'],
      ] as Array<[string, string]>,
      counts: [
        ['Salted crisps', '55', '10'],
        ['Dark chocolate', '40', '18'],
        ['Fresh fruit', '22', '30'],
        ['Mixed nuts', '11', '48'],
      ] as Array<[string, string, string]>,
    },
  },
  {
    name: 'labels never look like item codes; shares stay one decimal',
    input: {
      shares: [
        ['Taste', '26.1%'],
        ['Price', '24.3%'],
        ['Health', '28.4%'],
        ['Convenience', '21.2%'],
      ] as Array<[string, string]>,
      counts: [
        ['Taste', '92', '21'],
        ['Price', '71', '38'],
        ['Health', '54', '49'],
        ['Convenience', '41', '58'],
      ] as Array<[string, string, string]>,
    },
  },
];

describe('maxdiffPanelFromTables', () => {
  it.each(CASES)('reads labelled shares and counts: $name', ({ input }) => {
    const panel = maxdiffPanelFromTables(tables(input));
    expect(panel).not.toBeNull();
    expect(panel?.shares.map(row => row.label)).toEqual(
      [...input.shares]
        .map(([label, share]) => ({
          label,
          share: Number(String(share).replace('%', '')) * (String(share).includes('%') ? 1 : 100),
        }))
        .sort((a, b) => b.share - a.share)
        .map(row => row.label)
    );
    for (const row of panel?.shares || []) {
      expect(row.shareText).toMatch(/%/);
      expect(row.label).not.toMatch(/^[a-z]+_[a-z0-9]+$/i);
      expect(row.label).not.toMatch(/^\d+(\.\d+)?$/);
      const decimals = row.shareText.replace('%', '').split('.')[1] || '';
      expect(decimals.length).toBeLessThanOrEqual(1);
    }
    expect(panel?.counts.map(row => row.label)[0]).toBe(panel?.shares[0]?.label);
    const total = (panel?.shares || []).reduce((sum, row) => sum + row.share, 0);
    expect(total).toBeGreaterThan(99);
    expect(total).toBeLessThan(101);
  });

  it('is absent without a Preference share table', () => {
    expect(maxdiffPanelFromTables([])).toBeNull();
    expect(
      maxdiffPanelFromTables([
        {
          title: 'Best and worst counts',
          columns: ['Item', 'Best', 'Worst'],
          rows: [['Price', '10', '2']],
        },
      ])
    ).toBeNull();
  });

  it.each([
    {
      name: 'features, weighted thousands',
      counts: [
        ['Taste', '1,030.3', '900.0'],
        ['Price', '1.0', '500.5'],
        ['Brand', '1,006.0', '2.0'],
      ] as Array<[string, string, string]>,
    },
    {
      name: 'apps, weighted small decimals',
      counts: [
        ['Maps', '48.5', '12.0'],
        ['Music', '31.0', '22.5'],
        ['Games', '19.5', '40.0'],
      ] as Array<[string, string, string]>,
    },
    {
      name: 'snacks, weighted whole-looking decimals',
      counts: [
        ['Crisps', '55.0', '10.0'],
        ['Chocolate', '40.0', '18.0'],
        ['Fruit', '22.0', '30.0'],
      ] as Array<[string, string, string]>,
    },
  ])('shows weighted best/worst title and note: $name', ({ counts }) => {
    const shareRows = counts.map(
      ([label], index) => [label, `${40 - index * 5}.0%`] as [string, string]
    );
    const runTables = tables({ shares: shareRows, counts }).map(table =>
      table.title === 'Best and worst counts'
        ? { ...table, title: 'Best and worst counts (weighted)' }
        : table
    );
    const panel = maxdiffPanelFromTables(runTables);
    expect(panel?.countsWeighted).toBe(true);
    render(
      <AnalysisResult
        tables={runTables}
        lead={`${counts[0][0]} leads with preference share ${shareRows[0][1]}.`}
      />
    );
    const card = screen.getByTestId('maxdiff-panel');
    expect(card).toHaveTextContent('Best and worst counts (weighted)');
    expect(card).toHaveTextContent(/Counts are weighted/);
    for (const [, best, worst] of counts) {
      expect(card).toHaveTextContent(best);
      expect(card).toHaveTextContent(worst);
    }
  });
});

describe('AnalysisResult with a MaxDiff run', () => {
  it.each(CASES)('shows the panel and hides duplicate tables: $name', ({ input }) => {
    render(
      <AnalysisResult
        tables={tables(input)}
        charts={[
          {
            kind: 'bar',
            title: 'Preference share',
            categories: input.shares.map(row => row[0]),
            series: [{ name: 'Share %', values: [1, 2, 3] }],
          },
        ]}
        lead={`${input.shares[0][0]} leads with preference share ${input.shares[0][1]}.`}
      />
    );
    const panel = screen.getByTestId('maxdiff-panel');
    expect(panel).toHaveTextContent('Preference share');
    expect(panel).not.toHaveTextContent('Items are shown by label, never by code');
    expect(panel).toHaveTextContent('Best and worst counts');
    for (const [label] of input.shares) expect(panel).toHaveTextContent(label);
    for (const title of MAXDIFF_PANEL_TABLES) {
      expect(
        screen.queryByRole('heading', {
          name: (_content, element) =>
            element?.closest('.analysis-table') != null &&
            (element.textContent || '').includes(title),
        })
      ).toBeNull();
    }
  });

  it('hides leftover utility tables when the share panel is on the card', () => {
    render(
      <AnalysisResult
        tables={[
          {
            title: 'Utilities',
            columns: ['Item', 'Utility', 'Score'],
            rows: [
              ['Price', '0.429', '1029.322'],
              ['Taste', '0.279', '670.744'],
            ],
          },
          {
            title: 'Preference score',
            columns: ['Item', 'Score (0-100)'],
            rows: [
              ['Price', '18.6'],
              ['Taste', '16.0'],
            ],
          },
          {
            title: 'Preference share',
            columns: ['Item', 'Share'],
            rows: [
              ['Price', '18.6%'],
              ['Taste', '16.0%'],
            ],
          },
          {
            title: 'Best and worst counts',
            columns: ['Item', 'Best', 'Worst'],
            rows: [
              ['Price', '12', '2'],
              ['Taste', '8', '4'],
            ],
          },
        ]}
        lead="Price leads with preference share 18.6%."
      />
    );
    expect(screen.getByTestId('maxdiff-panel')).toHaveTextContent('Preference share');
    for (const title of ['Utilities', 'Preference score']) {
      expect(
        screen.queryByRole('heading', {
          name: (_content, element) =>
            element?.closest('.analysis-table') != null &&
            (element.textContent || '').includes(title),
        })
      ).toBeNull();
    }
  });

  it('keeps the utilities table when individual utilities have no share panel', () => {
    render(
      <AnalysisResult
        tables={[
          {
            title: 'Utilities',
            columns: ['Item', 'Utility'],
            rows: [
              ['Price', '1.20'],
              ['Taste', '0.40'],
            ],
          },
        ]}
        lead="Individual utilities finished."
      />
    );
    expect(screen.queryByTestId('maxdiff-panel')).toBeNull();
    expect(screen.getByRole('heading', { name: /Utilities/ })).toBeInTheDocument();
  });

  it('leaves an ordinary table output unchanged', () => {
    render(
      <AnalysisResult
        tables={[{ title: 'Frequencies', columns: ['Value', 'Count'], rows: [['Yes', '4']] }]}
      />
    );
    expect(screen.queryByTestId('maxdiff-panel')).toBeNull();
    expect(screen.getByRole('heading', { name: /Frequencies/ })).toBeInTheDocument();
  });
});
