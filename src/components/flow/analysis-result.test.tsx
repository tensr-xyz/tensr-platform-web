import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AnalysisResult, quoteColumnFit } from './analysis-result';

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

import { appendResultToDeck } from '@/lib/output-pptx';
import { workbookFromRunDocument } from '@/components/flow/export-dialog';

describe('theme table columns', () => {
  it('gives the count, the share, and the quote their own columns', () => {
    expect(quoteColumnFit('Count')).toBe('count');
    expect(quoteColumnFit('% of people who answered')).toBe('share');
    expect(quoteColumnFit('Quote')).toBe('quote');
    expect(quoteColumnFit('Theme')).toBe('label');

    render(
      <AnalysisResult
        tables={[
          {
            title: 'Themes',
            columns: ['Theme', 'Count', '% of people who answered', 'Quote'],
            rows: [['Waiting', '12', '40', 'Stood there until the order was ready']],
          },
        ]}
      />
    );

    const table = screen.getByRole('table');
    expect(table.closest('section')?.className).toContain('analysis-table-quote');
    expect(table.querySelector('col[data-fit="count"]')).not.toBeNull();
    expect(table.querySelector('col[data-fit="share"]')).not.toBeNull();
    expect(table.querySelector('col[data-fit="quote"]')).not.toBeNull();
    expect(screen.getByRole('columnheader', { name: 'Count' })).toHaveAttribute(
      'data-fit',
      'count'
    );
    expect(
      screen.getByRole('cell', { name: 'Stood there until the order was ready' })
    ).toHaveAttribute('data-fit', 'quote');
  });

  it('wraps a wide banner crosstab so the side panel can scroll every header', () => {
    render(
      <AnalysisResult
        tables={[
          {
            title: 'Region by brand',
            columns: ['Brand', 'North', 'Midlands', 'South', 'London', 'Scotland & Wales'],
            rows: [['Octavia', '12', '18', '21', '30', '9']],
          },
        ]}
      />
    );

    const table = screen.getByRole('table');
    const section = table.closest('section');
    expect(section?.className).toBe('analysis-table');
    expect(table.className).toContain('output-grid');
    expect(screen.getByRole('columnheader', { name: 'Scotland & Wales' })).toBeTruthy();

    const css = readFileSync('src/app/flow/flow.css', 'utf8');
    const block = css.match(/\.analysis-table \.output-grid \{[\s\S]*?\n\}/)?.[0];
    expect(block).toMatch(/width:\s*max-content/);
    expect(block).toMatch(/table-layout:\s*auto/);
    expect(block).not.toMatch(/table-layout:\s*fixed/);
    expect(css).toMatch(/\.analysis-table \{[\s\S]*?overflow-x:\s*auto/);
    expect(css).toMatch(/\.analysis-table \{[\s\S]*?scrollbar-gutter:\s*stable/);
  });

  it('keeps a pending R check out of the footnote once the reply has landed (TEN-245)', () => {
    render(
      <AnalysisResult
        tables={[
          {
            title: 'Reach',
            columns: ['Title', '%', '000s', 'Index'],
            rows: [['Title A', '53%', '2,570', '230']],
          },
        ]}
        footnote="Universe 105,700k"
        rCheck="pending"
        runId="run-1"
      />
    );
    expect(screen.getByText(/Universe 105,700k/)).toBeTruthy();
    expect(screen.queryByText(/R check running/)).toBeNull();
  });
});

describe('export menu for Can ask members', () => {
  const tables = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      title: `Table ${i + 1}`,
      columns: ['Item', 'Share %'],
      rows: [['A', '10']],
    }));

  it.each([1, 2, 3])('keeps the slide download but hides "Add to a deck" (%i tables)', count => {
    render(<AnalysisResult tables={tables(count)} datasetId="d1" askOnly />);
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(screen.getByRole('menuitem', { name: 'PowerPoint slide' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: /Add to a deck/ })).toBeNull();
  });

  it.each([1, 2])('still offers "Add to a deck" to everyone else (%i tables)', count => {
    render(<AnalysisResult tables={tables(count)} datasetId="d1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(screen.getByRole('menuitem', { name: /Add to a deck/ })).toBeTruthy();
  });

  it('keeps Excel clickable while Add to a deck is still in flight', async () => {
    let finishDeck: () => void = () => undefined;
    (appendResultToDeck as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          finishDeck = resolve;
        })
    );
    (workbookFromRunDocument as jest.Mock).mockClear();
    render(
      <AnalysisResult
        lead="Alpha is 40.0%."
        tables={[{ title: 'Reach', columns: ['Item', '%'], rows: [['Alpha', '40.0%']] }]}
        datasetId="ds-1"
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to a deck…' }));
    await waitFor(() => expect(appendResultToDeck).toHaveBeenCalled());
    // Deck export still open — Excel must not be disabled by that busy flag.
    fireEvent.click(screen.getByRole('menuitem', { name: 'Excel table' }));
    await waitFor(() => expect(workbookFromRunDocument).toHaveBeenCalled());
    await act(async () => {
      finishDeck();
    });
  });
});

describe('a result prints in the chosen academic style (TEN-251)', () => {
  const crosstab = (columns: string[], rows: string[][], title = 'Satisfaction by group') => [
    { title, columns, rows },
  ];
  const association = [
    { label: 'χ²', value: '12.50' },
    { label: 'df', value: '3' },
    { label: 'p-value', value: '0.006' },
    { label: 'N', value: '480' },
  ];

  it.each([
    ['apa7', '.006', 'χ²(3, N = 480) = 12.50, p = .006', 'horizontal', 'Table 1'],
    ['harvard', '0.006', 'χ²(3, N = 480) = 12.50, p = 0.006', 'horizontal', 'Table 1:'],
    ['mla', '0.006', 'χ²(3, N = 480) = 12.50, p = 0.006', 'horizontal', 'Table 1.'],
    ['spss', '.006', 'Sig. (2-tailed)', 'grid', 'Satisfaction by group'],
  ])(
    '%s: p cells, the reported result and the table rules',
    (style, p, reported, rules, caption) => {
      const { container } = render(
        <AnalysisResult
          outputStyle={style as 'apa7'}
          metrics={association}
          tables={crosstab(
            ['Group', 'n', 'p-value'],
            [
              ['North', '120', '0.006'],
              ['South', '360', '0.0061'],
            ]
          )}
        />
      );
      expect(screen.getAllByRole('cell', { name: p }).length).toBeGreaterThan(0);
      expect(screen.getByTestId('analysis-reported').textContent).toContain(reported);
      expect(container.querySelector('section')?.getAttribute('data-rules')).toBe(rules);
      expect(container.querySelector('h3')?.textContent).toContain(caption);
    }
  );

  const comparison = {
    kind: 'comparison' as const,
    test: 'one-way ANOVA',
    outcome: 'Overall satisfaction',
    grouping: 'Region',
    statistic: {
      symbol: 'F',
      value: 7.505,
      df: [4, 495],
      p: 0.00001,
      effects: [['η²', 0.057] as [string, number]],
      n: null,
    },
    groups: [
      { label: 'Scotland & Wales', n: 90, mean: 3.96, sd: 0.91 },
      { label: 'South', n: 110, mean: 3.5, sd: 1.1 },
      { label: 'London', n: 100, mean: 3.32, sd: 1.2 },
    ],
    weighted: true,
  };

  it('writes the full write-up from the result figures and shows the API lead unchanged', () => {
    const { container } = render(
      <AnalysisResult
        outputStyle="apa7"
        lead={
          'Overall satisfaction differs by Region. Overall satisfaction by Region: Weighted F(4, 495) = 7.505, p < .001, η² = 0.057, unlikely to be chance. Means: Scotland & Wales 3.960, London 3.320. n = 500.'
        }
        writeUp={comparison}
        metrics={[
          { label: 'F statistic', value: '7.505' },
          { label: 'p-value', value: '< .001' },
        ]}
        tables={crosstab(['Group', 'n', 'M', 'SD'], [['London', '100', '3.32', '1.20']])}
      />
    );
    const reported = screen.getByTestId('analysis-reported');
    expect(reported.textContent).toContain(
      'A one-way ANOVA showed that overall satisfaction differed by region, F(4, 495) = 7.505, p < .001, η² = .057.'
    );
    expect(reported.textContent).toContain(
      'Scotland & Wales (M = 3.960, SD = 0.910) had the highest mean'
    );
    expect(reported.innerHTML).toContain('<i>F</i>(4, 495)');
    expect(reported.innerHTML).not.toContain('<i>η²</i>');
    const lead = container.querySelector('.analysis-lead')?.textContent ?? '';
    expect(lead).toBe(
      'Overall satisfaction differs by Region. Overall satisfaction by Region: Weighted F(4, 495) = 7.505, p < .001, η² = 0.057, unlikely to be chance. Means: Scotland & Wales 3.960, London 3.320. n = 500.'
    );
  });

  it('prints the reported chi-square at the same places as the lead', () => {
    render(
      <AnalysisResult
        outputStyle="apa7"
        lead="Satisfaction differs by Region: χ²(16) = 38.535, p = .033."
        metrics={[
          { label: 'χ²', value: '38.535' },
          { label: 'df', value: '16' },
          { label: 'p-value', value: '.033' },
        ]}
        tables={crosstab(['Region', 'Satisfied'], [['North', '44.7%']])}
      />
    );
    const reported = screen.getByTestId('analysis-reported').textContent ?? '';
    expect(reported).toContain('38.535');
    expect(reported).not.toContain('38.54');
  });

  it('italicises statistic symbols in the heading row for styles that do', () => {
    const { container, rerender } = render(
      <AnalysisResult
        outputStyle="apa7"
        tables={crosstab(['Group', 'n', 'M', 'SD'], [['North', '12', '4.1', '0.9']])}
      />
    );
    expect(container.querySelectorAll('th i').length).toBe(3);
    rerender(
      <AnalysisResult
        outputStyle="spss"
        tables={crosstab(['Group', 'n', 'M', 'SD'], [['North', '12', '4.1', '0.9']])}
      />
    );
    expect(container.querySelectorAll('th i').length).toBe(0);
  });

  it('writes no result sentence when the run has no test statistic', () => {
    render(
      <AnalysisResult
        outputStyle="apa7"
        metrics={[{ label: 'Respondents', value: '480' }]}
        tables={crosstab(['Group', 'n'], [['North', '120']])}
      />
    );
    expect(screen.queryByTestId('analysis-reported')).toBeNull();
  });

  it('follows the project style when none is passed, with no re-run', () => {
    window.localStorage.setItem(
      'tensr.outputStyle',
      JSON.stringify({ projects: { p9: 'harvard' } })
    );
    render(
      <AnalysisResult
        projectId="p9"
        metrics={association}
        tables={crosstab(['Group', 'p'], [['North', '.006']])}
      />
    );
    expect(screen.getByTestId('analysis-reported').textContent).toContain('p = 0.006');
    expect(screen.getByRole('cell', { name: '0.006' })).toBeTruthy();
    window.localStorage.clear();
  });

  it.each([
    ['run-north', '1'],
    ['run-south', '0'],
    ['run-west', '3'],
  ])(
    'card decimals control persists for %s across remount (override %s)',
    async (runId, places) => {
      Element.prototype.hasPointerCapture = () => false;
      Element.prototype.setPointerCapture = () => undefined;
      Element.prototype.releasePointerCapture = () => undefined;
      Element.prototype.scrollIntoView = () => undefined;
      const view = render(
        <AnalysisResult
          runId={runId}
          outputStyle="apa7"
          metrics={association}
          tables={crosstab(
            ['Group', 'n', 'Mean', 'p-value'],
            [
              ['North', '120', '12.345', '0.006'],
              ['South', '360', '10.987', '0.006'],
            ]
          )}
        />
      );
      const trigger = screen.getByRole('combobox', { name: 'Decimal places' });
      await act(async () => {
        fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' });
        fireEvent.click(trigger);
      });
      await act(async () => {
        fireEvent.click(await screen.findByRole('option', { name: places }));
      });
      expect(screen.getByRole('combobox', { name: 'Decimal places' })).toHaveTextContent(places);
      // Mean cells re-round; p stays three places in APA (.006).
      expect(screen.getAllByRole('cell', { name: '.006' }).length).toBeGreaterThan(0);
      view.unmount();
      render(
        <AnalysisResult
          runId={runId}
          outputStyle="apa7"
          metrics={association}
          tables={crosstab(
            ['Group', 'n', 'Mean', 'p-value'],
            [
              ['North', '120', '12.345', '0.006'],
              ['South', '360', '10.987', '0.006'],
            ]
          )}
        />
      );
      expect(screen.getByRole('combobox', { name: 'Decimal places' })).toHaveTextContent(places);
      expect(JSON.parse(window.localStorage.getItem('tensr.resultDecimals') || '{}')[runId]).toBe(
        Number(places)
      );
    }
  );
});

describe('an R check that printed different figures holds the figures back (TEN-192)', () => {
  const shapes = [
    {
      name: 'a crosstab',
      tables: [{ title: 'Reach', columns: ['Title', 'Total'], rows: [['Alpha', '41.2']] }],
      lead: 'Alpha reaches 41.2%.',
      cell: '41.2',
    },
    {
      name: 'a frequency table',
      tables: [{ title: 'Region', columns: ['Label', '%'], rows: [['North', '63.0']] }],
      lead: 'North is the largest share at 63.0%.',
      cell: '63.0',
    },
    {
      name: 'a comparison of means',
      tables: [{ title: 'Spend', columns: ['Group', 'Mean'], rows: [['Under 35', '7.4']] }],
      lead: '',
      cell: '7.4',
    },
  ];

  it.each(shapes)('hides $name until the person asks, then keeps a notice', shape => {
    render(
      <AnalysisResult
        lead={shape.lead}
        tables={shape.tables}
        rCheck="not_verified"
        rStatement="The check did not match."
        rReason="figures_differ"
      />
    );
    expect(screen.getByTestId('analysis-held')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText(shape.cell)).toBeNull();
    if (shape.lead) expect(screen.queryByText(shape.lead)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show figures anyway' }));
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByTestId('analysis-held-strip')).toBeTruthy();
    expect(screen.queryByTestId('analysis-held')).toBeNull();
  });

  it.each([
    ['verified', ''],
    ['not_verified', 'r_execution_failed'],
    ['not_verified', 'verify_failed'],
    ['unknown', ''],
  ])('holds nothing back for %s (%s)', (kind, reason) => {
    render(
      <AnalysisResult
        lead="Alpha reaches 41.2%."
        tables={[{ title: 'Reach', columns: ['Title', 'Total'], rows: [['Alpha', '41.2']] }]}
        rCheck={kind}
        rReason={reason}
      />
    );
    expect(screen.queryByTestId('analysis-held')).toBeNull();
    expect(screen.getByRole('table')).toBeTruthy();
  });

  it.each([
    ['not_verified', 'r_execution_failed', 'The check did not match.'],
    ['not_verified', 'verify_failed', 'The check did not match.'],
    ['unknown', 'rscript_absent', 'R check unavailable.'],
  ])('never labels %s (%s) as R mismatch', (kind, reason, statement) => {
    render(
      <AnalysisResult
        lead="Alpha reaches 41.2%."
        tables={[{ title: 'Reach', columns: ['Title', 'Total'], rows: [['Alpha', '41.2']] }]}
        footnote="Weight: Population weight"
        rCheck={kind}
        rReason={reason}
        rStatement={statement}
      />
    );
    expect(screen.queryByText(/R mismatch/i)).toBeNull();
    expect(screen.getByRole('table')).toBeTruthy();
  });

  it('labels figures_differ as R mismatch', () => {
    render(
      <AnalysisResult
        lead="Alpha reaches 41.2%."
        tables={[{ title: 'Reach', columns: ['Title', 'Total'], rows: [['Alpha', '41.2']] }]}
        footnote="Weight: Population weight"
        rCheck="not_verified"
        rReason="figures_differ"
        rStatement="Generated R does not reproduce F (max |Δ| = 0.12)."
      />
    );
    expect(screen.getByText(/R mismatch/i)).toBeTruthy();
  });
});

describe('TEN-174 C9 script buttons', () => {
  it('shows R script and Python side by side and opens each', () => {
    render(
      <AnalysisResult
        tables={[
          {
            title: 'Satisfaction',
            columns: ['Answer', 'Total'],
            rows: [['Very satisfied', '40']],
          },
        ]}
        script={'print("r")'}
        pythonScript={'print("py")'}
      />
    );
    expect(screen.getByRole('button', { name: 'R script' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Python' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Python' }));
    expect(screen.getByText('print("py")')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'R script' }));
    expect(screen.getByText('print("r")')).toBeTruthy();
  });
});
