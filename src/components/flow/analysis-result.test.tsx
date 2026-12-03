import { readFileSync } from 'node:fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { AnalysisResult, quoteColumnFit } from './analysis-result';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('@/lib/analysis-runs', () => ({
  fetchAnalysisRun: jest.fn(async () => null),
  R_CHECK_POLL_MS: 2000,
  rCheckPhase: () => 'checking',
}));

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
});
