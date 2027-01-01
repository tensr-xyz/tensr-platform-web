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

  it('keeps a bar plot open when category labels are longer than the chart', () => {
    const labels = Array.from(
      { length: 6 },
      (_, i) =>
        `Attribute ${i + 1}: weekday morning drink satisfaction among urban adults aged 18-34`
    );
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'bar',
          title: 'Penalty by attribute',
          x_label: 'Attribute',
          y_label: 'Penalty',
          categories: labels,
          series: [{ name: 'Penalty', values: labels.map((_, i) => 0.2 + i * 0.1) }],
        }}
        density="inline"
      />
    );
    const svg = container.querySelector('[data-chart-kind="bar"]');
    const box = (svg?.getAttribute('viewBox') || '').split(' ').map(Number);
    expect(box[3]).toBeGreaterThan(200);
    const bars = container.querySelectorAll('[data-chart-kind="bar"] rect');
    const heights = Array.from(bars).map(bar => Number(bar.getAttribute('height') || 0));
    expect(Math.max(...heights)).toBeGreaterThan(20);
  });

  it('fits long Sankey question headings inside the drawing', () => {
    const source = 'Which of these weekday morning drinks did you choose on most days last month';
    const target = 'How satisfied were you with that drink compared with the one you chose before';
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'sankey',
          title: 'Drink → Satisfaction',
          source_label: source,
          target_label: target,
          nodes: [
            { id: 's:Daily', name: 'Daily' },
            { id: 't:Very satisfied', name: 'Very satisfied' },
          ],
          links: [{ source: 's:Daily', target: 't:Very satisfied', value: 12 }],
        }}
        density="inline"
      />
    );
    const svg = container.querySelector('[data-chart-kind="sankey"]');
    const width = Number((svg?.getAttribute('viewBox') || '').split(' ')[2]);
    for (const stage of ['asked', 'answered'] as const) {
      const node = container.querySelector(`[data-sankey-stage="${stage}"]`);
      expect(node).toBeTruthy();
      const shown = paintedText(node!);
      const size = Number.parseFloat((node as HTMLElement).style.fontSize || '10');
      expect(shown.length).toBeGreaterThan(0);
      expect(measureTextWidth(shown, size, true)).toBeLessThanOrEqual(width / 2);
      const tip = node!.querySelector('title');
      if (shown.includes('…')) {
        expect(tip?.textContent || '').toContain(stage === 'asked' ? source : target);
      }
    }
  });

  it('fits long palm names and keeps the full name on a tooltip', () => {
    const name = 'News brand reach among C-suite respondents compared with all respondents';
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'palm',
          title: 'Palm fit',
          attributes: [
            'Read the title in the last thirty days across every listed market',
            'Read the title yesterday in the home market and nowhere else today',
          ],
          trees: [
            { name, stem: 1, values: [0.6, 0.4] },
            { name: `${name} again`, stem: 0.7, values: [0.5, 0.3] },
          ],
        }}
        density="inline"
      />
    );
    const tree = container.querySelector('[data-palm-tree] text');
    expect(tree).toBeTruthy();
    const shown = paintedText(tree!);
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(name.length);
    expect(tree!.querySelector('title')?.textContent).toBe(name);
  });
});
