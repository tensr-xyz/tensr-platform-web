import { render } from '@testing-library/react';

import type { AnalysisReportChart } from '@/lib/analysis-report-types';

import { ReportChartCard } from './index';

beforeAll(() => {
  class RO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  // @ts-expect-error test stub
  global.ResizeObserver = RO;
});

const chart: AnalysisReportChart = {
  kind: 'scatter',
  title: 'Residuals vs fitted',
  x_label: 'Fitted value',
  y_label: 'Residual',
  points: [
    { x: 1, y: 0.2 },
    { x: 2, y: -0.1 },
    { x: 3, y: 0.4 },
  ],
};

describe('TEN-166 C2 diagnostic plot SVG copies', () => {
  it('draws one SVG for a diagnostic plot until export needs a second copy', () => {
    const { container } = render(<ReportChartCard chart={chart} />);
    expect(container.querySelectorAll('svg[data-chart-kind]')).toHaveLength(1);
  });
});
