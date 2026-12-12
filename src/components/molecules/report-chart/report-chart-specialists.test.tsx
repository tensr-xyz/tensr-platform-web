import { render, screen, fireEvent } from '@testing-library/react';
import { ReportChart } from './index';

describe('TEN-170 specialist chart renders', () => {
  it.each([
    {
      kind: 'sparkline' as const,
      chart: {
        kind: 'sparkline' as const,
        title: 'Sparks',
        periods: ['W1', 'W2', 'W3'],
        series: [
          { name: 'North', values: [1, 2, 3] },
          { name: 'South', values: [3, 2, 1] },
        ],
      },
      attr: 'sparkline',
    },
    {
      kind: 'pyramid' as const,
      chart: {
        kind: 'pyramid' as const,
        title: 'Funnel',
        bands: [
          { label: 'Aware', value: 100 },
          { label: 'Used', value: 40 },
        ],
      },
      attr: 'pyramid',
    },
    {
      kind: 'mekko' as const,
      chart: {
        kind: 'mekko' as const,
        title: 'Mekko',
        columns: [
          {
            label: 'North',
            width: 50,
            segments: [
              { label: 'A', value: 20, share: 0.4 },
              { label: 'B', value: 30, share: 0.6 },
            ],
          },
        ],
      },
      attr: 'mekko',
    },
    {
      kind: 'bean' as const,
      chart: {
        kind: 'bean' as const,
        title: 'Beans',
        groups: [
          {
            label: 'North',
            points: [1, 2, 3, 4],
            density: [
              { y: 1, width: 0.2 },
              { y: 3, width: 0.8 },
            ],
            median: 2.5,
          },
        ],
      },
      attr: 'bean',
    },
    {
      kind: 'bar_crosstab' as const,
      chart: {
        kind: 'bar_crosstab' as const,
        title: 'Crosstab',
        categories: ['North', 'South'],
        series: [
          { name: 'Yes', values: [40, 55] },
          { name: 'No', values: [60, 45] },
        ],
      },
      attr: 'bar_crosstab',
    },
  ])('draws $kind', ({ chart, attr }) => {
    const { container } = render(<ReportChart chart={chart} />);
    expect(container.querySelector(`[data-chart-kind="${attr}"]`)).toBeTruthy();
  });

  it('time window moves with Earlier / Later', () => {
    render(
      <ReportChart
        chart={{
          kind: 'time_window',
          title: 'Window',
          periods: ['W1', 'W2', 'W3', 'W4'],
          series: [{ name: 'A', values: [1, 2, 3, 4] }],
          window_start: 2,
          window_end: 3,
        }}
      />
    );
    expect(screen.getByText('W3 – W4')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Move window earlier' }));
    expect(screen.getByText('W2 – W3')).toBeTruthy();
  });

  it('bar race steps through periods', () => {
    render(
      <ReportChart
        chart={{
          kind: 'bar_race',
          title: 'Race',
          frames: [
            { period: 'Wave 1', bars: [{ name: 'A', value: 10 }] },
            { period: 'Wave 2', bars: [{ name: 'A', value: 20 }] },
          ],
        }}
      />
    );
    expect(screen.getByText('Wave 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next period' }));
    expect(screen.getByText('Wave 2')).toBeTruthy();
  });
});
