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
