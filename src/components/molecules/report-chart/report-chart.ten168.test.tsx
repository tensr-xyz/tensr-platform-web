import { render } from '@testing-library/react';
import { ReportChart } from './index';

beforeAll(() => {
  class RO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  // @ts-expect-error test stub
  global.ResizeObserver = RO;
});

describe('TEN-168 C9 moonplot and trend arrows', () => {
  it.each([
    {
      name: 'two brands',
      points: [
        { x: -0.4, y: 0.2, label: 'North', always_label: true },
        { x: 0.5, y: -0.1, label: 'South', always_label: true },
      ],
      moons: [
        { x: 0.1, y: 0.4, label: 'Fresh', fill: 0.8, always_label: true },
        { x: -0.2, y: -0.3, label: 'Cheap', fill: 0.3, always_label: true },
      ],
    },
    {
      name: 'three brands',
      points: [
        { x: 0, y: 0, label: 'East', always_label: true },
        { x: 1, y: 0, label: 'West', always_label: true },
        { x: 0.5, y: 0.8, label: 'Central', always_label: true },
      ],
      moons: [{ x: 0.4, y: 0.2, label: 'Local', fill: 0.5, always_label: true }],
    },
    {
      name: 'sparse moons',
      points: [{ x: 0.2, y: -0.2, label: 'Brand A', always_label: true }],
      moons: [
        { x: -0.5, y: 0.5, label: 'Attr 1', fill: 0.1 },
        { x: 0.6, y: 0.1, label: 'Attr 2', fill: 0.9 },
      ],
    },
  ])('renders a moonplot for $name', ({ points, moons }) => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'moonplot',
          title: 'Moonplot',
          x_label: 'Dimension 1',
          y_label: 'Dimension 2',
          points,
          moons,
          label_points: true,
        }}
      />
    );
    const svg = container.querySelector('[data-chart-kind="moonplot"]');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('data-moon-count')).toBe(String(moons.length));
    expect(container.querySelector('[data-moon-label]')).toBeTruthy();
  });

  it.each([
    {
      label: 'North',
      arrows: [{ x0: 0, y0: 0, x1: 0.4, y1: 0.2, label: 'North' }],
    },
    {
      label: 'South',
      arrows: [
        { x0: -0.2, y0: 0.1, x1: 0.1, y1: -0.3, label: 'South' },
        { x0: 0.2, y0: 0.2, x1: 0.5, y1: 0.4, label: 'East' },
      ],
    },
    {
      label: 'West',
      arrows: [{ x0: 0.8, y0: -0.4, x1: 0.2, y1: 0.1, label: 'West' }],
    },
  ])('draws trend arrows labelled $label on a scatter map', ({ arrows }) => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'scatter',
          title: 'Trend correspondence map',
          x_label: 'Dim 1',
          y_label: 'Dim 2',
          points: [
            { x: 0, y: 0, label: 'North', always_label: true, group: 'Wave 1' },
            { x: 0.4, y: 0.2, label: 'North', always_label: true, group: 'Wave 2' },
          ],
          arrows,
          label_points: true,
        }}
      />
    );
    const svg = container.querySelector('[data-chart-kind="scatter"]');
    expect(svg).toBeTruthy();
    expect(container.querySelectorAll('[data-trend-arrow]').length).toBe(arrows.length);
  });
});
