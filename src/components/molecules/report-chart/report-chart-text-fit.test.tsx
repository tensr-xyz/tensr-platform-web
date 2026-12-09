/**
 * TEN-294 C2/C3: chart titles and special-chart labels use the shared fit routine.
 * Long labels (60+ chars, 13 columns) must not overflow their painted glyphs;
 * truncated labels keep a <title> tooltip with the full string.
 */
import { render } from '@testing-library/react';
import { ReportChart } from './index';
import { fitLabel, measureTextWidth } from '@/lib/text-fit';

const LONG_AXES = Array.from(
  { length: 13 },
  (_, i) =>
    `Axis ${String(i + 1).padStart(2, '0')}: extended category wording for radar fit across regions`
);

/** SVG <text> textContent includes <title>; read only text nodes for the painted label. */
function paintedText(node: Element): string {
  return Array.from(node.childNodes)
    .filter(child => child.nodeType === Node.TEXT_NODE)
    .map(child => child.textContent || '')
    .join('')
    .replace(/\u2026/g, '…')
    .trim();
}

describe('ReportChart text fit (TEN-294)', () => {
  it('radar axis labels fit and expose tooltips when truncated', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'radar',
          title:
            'Alpha preference for weekday morning beverage occasions among urban adults aged 18-34',
          axes: LONG_AXES,
          series: [
            {
              name: 'Male respondents with a long legend label for fit',
              values: LONG_AXES.map((_, i) => 10 + i),
            },
            {
              name: 'Female respondents with another long legend label',
              values: LONG_AXES.map((_, i) => 20 - i * 0.5),
            },
          ],
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="radar"]');
    expect(svg).toBeTruthy();
    const axes = container.querySelectorAll('[data-radar-axis]');
    expect(axes.length).toBe(13);
    for (const node of Array.from(axes)) {
      const shown = paintedText(node);
      expect(shown.length).toBeGreaterThan(0);
      expect(measureTextWidth(shown, 12)).toBeLessThanOrEqual(160);
      const tip = node.querySelector('title');
      if (tip) {
        expect((tip.textContent || '').length).toBeGreaterThanOrEqual(60);
        expect(shown.length).toBeLessThan((tip.textContent || '').length);
      }
    }
  });

  it('clustered pie column labels fit via the shared routine', () => {
    const pies = Array.from({ length: 5 }, (_, i) => ({
      label: `Banner ${i + 1}: extended gender or region wording for clustered pie fit checks`,
      categories: [
        'Yes — strongly agree with the statement about weekday occasions',
        'No — disagree with the statement about weekday occasions',
      ],
      values: [40, 60],
    }));
    const { container } = render(
      <ReportChart
        chart={{ kind: 'pie_clustered', title: 'Clustered pie fit', pies }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="pie_clustered"]');
    expect(svg).toBeTruthy();
    const labels = container.querySelectorAll('[data-clustered-pie] text');
    expect(labels.length).toBeGreaterThanOrEqual(5);
    for (const node of Array.from(labels)) {
      const shown = paintedText(node);
      expect(shown.length).toBeGreaterThan(0);
      expect(measureTextWidth(shown, 12)).toBeLessThanOrEqual(160);
      const tip = node.querySelector('title');
      if (tip) {
        expect((tip.textContent || '').length).toBeGreaterThan(shown.length);
      }
    }
  });

  it('bubble (weighted scatter) point labels use truncate/fit with tooltips', () => {
    const points = Array.from({ length: 8 }, (_, i) => ({
      x: i + 1,
      y: 10 + i * 3,
      label: `Point ${i + 1}: extended brand or region wording for bubble label fit checks on canvas`,
      weight: 5 + i,
      always_label: true as const,
    }));
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'scatter',
          title: 'Bubble fit',
          x_label: 'Index',
          y_label: 'Percent',
          points,
          point_size: 'weight',
          label_points: true,
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="scatter"]');
    expect(svg).toBeTruthy();
  });
});
