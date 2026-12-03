import { fireEvent, render, screen } from '@testing-library/react';
import { TableBars } from './table-bars';
import type { BannerChartSeries } from '@/lib/flow-survey';

jest.mock('@/components/flow/table-chart-panel', () => ({
  TableChartPanel: () => <div data-testid="chart" />,
}));

function seriesFor(labels: string[]): BannerChartSeries[] {
  return labels.map((label, index) => ({
    label,
    values: [
      { name: 'Total', value: 50 - index * 5 },
      { name: 'Audience', value: 60 - index * 7 },
    ],
  })) as BannerChartSeries[];
}

function highlightShown(): string {
  fireEvent.click(screen.getByRole('button', { name: /Ranked/ }));
  return screen.getByRole('combobox', { name: 'Highlighted answer' }).textContent || '';
}

describe('TableBars project highlight', () => {
  it.each([
    [['Alpha', 'Beta', 'Gamma'], 'Gamma'],
    [['North region', 'South region', 'East region'], 'south'],
    [['18-34', '35-54', '55+'], '55+'],
  ])('starts ranked charts on the project answer in %j', (labels, answer) => {
    const { unmount } = render(<TableBars series={seriesFor(labels)} projectHighlight={answer} />);
    const shown = highlightShown().toLowerCase();
    expect(shown).toContain(answer.toLowerCase());
    unmount();
  });

  it('keeps the top answer when this table does not have the project answer', () => {
    render(<TableBars series={seriesFor(['Alpha', 'Beta'])} projectHighlight="Not here" />);
    expect(highlightShown()).toContain('Alpha');
  });

  it('lets a table-level highlight beat the project one', () => {
    render(
      <TableBars
        series={seriesFor(['Alpha', 'Beta', 'Gamma'])}
        highlightAnswer="Beta"
        projectHighlight="Gamma"
      />
    );
    expect(highlightShown()).toContain('Beta');
  });
});
