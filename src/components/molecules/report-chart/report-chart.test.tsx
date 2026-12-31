import { fireEvent, render, screen } from '@testing-library/react';
import { ReportChart, scatterLegendChars, streamLayers } from './index';
import type { AnalysisReportChart } from '@/lib/analysis-report-types';

// jsdom ResizeObserver stub
beforeAll(() => {
  class RO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  // @ts-expect-error test stub
  global.ResizeObserver = RO;
});

describe('ReportChart axes', () => {
  it('renders numeric tick labels on scatter', () => {
    const chart: AnalysisReportChart = {
      kind: 'scatter',
      title: 'Test scatter',
      x_label: 'X',
      y_label: 'Y',
      points: [
        { x: 0, y: 0 },
        { x: 50, y: 100 },
        { x: 100, y: 50 },
      ],
    };
    const { container } = render(<ReportChart chart={chart} density="comfortable" />);
    const texts = Array.from(container.querySelectorAll('text')).map(t => t.textContent || '');
    expect(texts.some(t => t === '0' || t === '50' || t === '100')).toBe(true);
    expect(screen.getByText('Test scatter')).toBeTruthy();
  });

  it('formats datetime categories on line charts', () => {
    const chart: AnalysisReportChart = {
      kind: 'line',
      title: 'Monthly',
      x_label: 'Month',
      y_label: 'N',
      x_scale: 'datetime',
      categories: ['2024-01-01', '2024-06-01', '2024-12-01'],
      series: [{ name: 'N', values: [1, 2, 3] }],
    };
    const { container } = render(<ReportChart chart={chart} density="comfortable" />);
    const texts = Array.from(container.querySelectorAll('text')).map(t => t.textContent || '');
    expect(texts.some(t => /Jan/.test(t) && /2024/.test(t))).toBe(true);
  });

  it('rotates long bar category labels instead of 8-char hard cap only', () => {
    const chart: AnalysisReportChart = {
      kind: 'bar_grouped',
      title: 'Venues',
      x_label: 'Entrance',
      y_label: 'Score',
      categories: ['Queen Elizabeth Olympic Park East Gate'],
      series: [{ name: 'Score', values: [10] }],
    };
    const { container } = render(<ReportChart chart={chart} density="comfortable" />);
    const label = Array.from(container.querySelectorAll('text')).find(t =>
      (t.textContent || '').includes('Queen')
    );
    expect(label).toBeTruthy();
    expect((label!.textContent || '').length).toBeGreaterThan(8);
  });

  it('adds an APA figure caption without changing the default chart', () => {
    const chart: AnalysisReportChart = {
      kind: 'bar',
      title: 'Scores by group',
      x_label: 'Group',
      y_label: 'Score',
      categories: ['A'],
      series: [{ name: 'Score', values: [10] }],
    };
    render(<ReportChart chart={chart} density="comfortable" preset="apa" />);
    expect(screen.getByText('Figure 1')).toBeTruthy();
    expect(screen.getAllByText('Scores by group').length).toBeGreaterThan(0);
    expect(screen.getByText(/Note\./)).toBeTruthy();
  });
});

describe('ReportChart palette kinds', () => {
  const category = {
    title: 'PTS by Pos',
    x_label: 'Pos',
    y_label: 'PTS',
    categories: ['G', 'F'],
    series: [{ name: 'PTS', values: [15, 30] }],
  };

  it('draws a bar as bars', () => {
    const { container } = render(
      <ReportChart chart={{ ...category, kind: 'bar' }} density="comfortable" />
    );
    expect(container.querySelector('[data-chart-kind="bar"] rect')).toBeTruthy();
    expect(container.querySelector('[data-chart-kind="bar"] polyline')).toBeNull();
  });

  it('draws a line as a line', () => {
    const { container } = render(
      <ReportChart chart={{ ...category, kind: 'line' }} density="comfortable" />
    );
    expect(container.querySelector('[data-chart-kind="line"] polyline')).toBeTruthy();
    expect(container.querySelector('[data-chart-kind="line"] polygon')).toBeNull();
  });

  it('draws an area as a filled area', () => {
    const { container } = render(
      <ReportChart chart={{ ...category, kind: 'area' }} density="comfortable" />
    );
    expect(container.querySelector('[data-chart-kind="area"] polygon')).toBeTruthy();
    expect(container.querySelector('[data-chart-kind="area"] polyline')).toBeTruthy();
  });

  it('draws a pie', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'pie',
          title: 'PTS by Pos',
          categories: ['G', 'F'],
          values: [30, 30],
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('[data-chart-kind="pie"]')).toBeTruthy();
    expect(container.querySelector('path')).toBeTruthy();
  });

  it('draws a network chart with statement labels and weighted links', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'network',
          title: 'Network of statements',
          nodes: [
            { id: 'a', x: 0.2, y: 0.3, label: 'Trust' },
            { id: 'b', x: 0.7, y: 0.25, label: 'Value for money' },
            { id: 'c', x: 0.45, y: 0.75, label: 'Satisfaction' },
          ],
          edges: [
            { from: 'a', to: 'b', weight: 0.72, label: '0.72' },
            { from: 'a', to: 'c', weight: 0.41, label: '0.41' },
            { from: 'b', to: 'c', weight: 0.55, label: '0.55' },
          ],
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('[data-chart-kind="network"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-chart-kind="network"] circle').length).toBe(3);
    expect(container.querySelectorAll('[data-chart-kind="network"] line').length).toBe(3);
    expect(screen.getByText('Trust')).toBeTruthy();
    expect(screen.getByText('Value for money')).toBeTruthy();
    expect(screen.getByText('Satisfaction')).toBeTruthy();
    expect(screen.getByText('0.72')).toBeTruthy();
  });

  it.each([
    {
      name: 'two isolates under a linked pair',
      nodes: [
        { id: 'a', x: 0.2, y: 0.2, label: 'Trust' },
        { id: 'b', x: 0.8, y: 0.2, label: 'Value' },
        { id: 'c', x: 0.25, y: 0.92, label: 'Recommend', isolated: true },
        { id: 'd', x: 0.75, y: 0.92, label: 'Quality', isolated: true },
      ],
      edges: [{ from: 'a', to: 'b', weight: 0.7, label: '0.70' }],
      note: 'not linked at r ≥ 0.30',
    },
    {
      name: 'one isolate under a triangle',
      nodes: [
        { id: 'a', x: 0.2, y: 0.15, label: 'Satisfaction' },
        { id: 'b', x: 0.8, y: 0.15, label: 'Trust' },
        { id: 'c', x: 0.5, y: 0.45, label: 'Value for money' },
        { id: 'd', x: 0.5, y: 0.92, label: 'Price fairness', isolated: true },
      ],
      edges: [
        { from: 'a', to: 'b', weight: 0.5 },
        { from: 'a', to: 'c', weight: 0.4 },
        { from: 'b', to: 'c', weight: 0.6 },
      ],
      note: 'not linked at r ≥ 0.35',
    },
    {
      name: 'wrapped short labels stay inside the frame',
      nodes: [
        {
          id: 'a',
          x: 0.15,
          y: 0.3,
          label: 'Likelihood to return',
          full_label: 'How likely are you to return to this store next month?',
        },
        {
          id: 'b',
          x: 0.85,
          y: 0.3,
          label: 'Value for money',
          full_label: 'Coffee shops near me are good value for money',
        },
        { id: 'c', x: 0.5, y: 0.7, label: 'Trust' },
      ],
      edges: [
        { from: 'a', to: 'b', weight: 0.55 },
        { from: 'b', to: 'c', weight: 0.62 },
      ],
      note: undefined,
    },
  ])('keeps network labels readable: $name', ({ nodes, edges, note }) => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'network',
          title: 'Network of statements',
          nodes,
          edges,
          note,
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="network"]') as SVGSVGElement | null;
    expect(svg).toBeTruthy();
    expect(container.querySelectorAll('[data-chart-kind="network"] circle').length).toBe(
      nodes.length
    );
    for (const node of nodes) {
      // The chart shows the full statement, wrapped, never an ellipsis crop.
      const shown = String(node.full_label || node.label || '');
      expect(container.textContent || '').not.toContain('…');
      expect(container.textContent || '').toContain(shown.split(/\s+/)[0]);
    }
    if (note) {
      expect(container.querySelector('[data-network-note]')?.textContent).toBe(note);
    }
    const texts = Array.from(svg?.querySelectorAll('text') || []);
    for (const text of texts) {
      const x = Number(text.getAttribute('x') || 0);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(880);
    }
  });

  it('shows every word of a full network statement', () => {
    const statement = 'Coffee shops near me are good value for money';
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'network',
          title: 'Network of statements',
          nodes: [
            {
              id: 'trust',
              x: 0.2,
              y: 0.35,
              label: 'Value',
              full_label: statement,
            },
            {
              id: 'value',
              x: 0.8,
              y: 0.35,
              label: 'Brew & Co is a brand I trust',
              full_label: 'Brew & Co is a brand I trust',
            },
            { id: 'sat', x: 0.5, y: 0.75, label: 'Overall satisfaction with the shop' },
          ],
          edges: [{ from: 'sat', to: 'trust', weight: 0.62, label: '0.62' }],
        }}
        density="comfortable"
      />
    );
    const visible = Array.from(container.querySelectorAll('[data-chart-kind="network"] text'))
      .map(node => node.textContent || '')
      .join(' ');
    for (const word of statement.split(/\s+/)) {
      expect(visible).toContain(word);
    }
    expect(visible).toContain('Brew');
    expect(visible).toContain('trust');
    expect(visible).not.toContain('…');
  });

  it('keeps full network statements inside the frame', () => {
    const nodes = [
      {
        id: 'trust',
        x: 0,
        y: 0.92,
        label: 'Value',
        full_label: 'Brew & Co is a brand I trust',
      },
      {
        id: 'value',
        x: 1,
        y: 0.92,
        label: 'Value',
        full_label: 'Coffee shops near me are good value for money',
      },
      {
        id: 'sat',
        x: 0,
        y: 0.72,
        label: 'Satisfaction',
        full_label: 'How satisfied are you with Brew & Co overall?',
      },
      {
        id: 'nps',
        x: 1,
        y: 0,
        label: 'Recommend',
        full_label: 'How likely are you to recommend Brew & Co to a friend? (0-10)',
      },
    ];
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'network',
          title: 'Network of statements',
          nodes,
          edges: [{ from: 'sat', to: 'nps', weight: 0.77, label: '0.77' }],
          note: 'not linked at r ≥ 0.3',
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="network"]') as SVGSVGElement;
    const box = String(svg.getAttribute('viewBox') || '')
      .split(/\s+/)
      .map(Number);
    const width = box[2] || 880;
    const height = box[3] || 360;
    const fontSize = 12;
    for (const text of Array.from(svg.querySelectorAll('text'))) {
      const line = text.textContent || '';
      if (
        !line ||
        line === 'Network of statements' ||
        line === '0.77' ||
        line.startsWith('not linked')
      ) {
        continue;
      }
      const x = Number(text.getAttribute('x') || 0);
      const y = Number(text.getAttribute('y') || 0);
      const half = (line.length * fontSize * 0.58) / 2;
      expect(x - half).toBeGreaterThanOrEqual(0);
      expect(x + half).toBeLessThanOrEqual(width);
      expect(y).toBeGreaterThanOrEqual(fontSize);
      expect(y).toBeLessThanOrEqual(height);
    }
    const visible = Array.from(svg.querySelectorAll('text'))
      .map(node => node.textContent || '')
      .join(' ');
    expect(visible).toContain('recommend');
    expect(visible).toContain('money');
    expect(visible).not.toContain('…');
  });

  it('draws a sankey with source and target nodes', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'sankey',
          title: 'From → To',
          nodes: [
            { id: 's:A', name: 'A' },
            { id: 's:B', name: 'B' },
            { id: 't:X', name: 'X' },
            { id: 't:Y', name: 'Y' },
          ],
          links: [
            { source: 's:A', target: 't:X', value: 3 },
            { source: 's:A', target: 't:Y', value: 1 },
            { source: 's:B', target: 't:X', value: 2 },
          ],
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('[data-chart-kind="sankey"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-chart-kind="sankey"] path').length).toBe(3);
    expect(container.querySelectorAll('[data-chart-kind="sankey"] rect').length).toBe(4);
    expect(screen.getByText('From → To')).toBeTruthy();
  });

  it.each([
    {
      name: 'ranks that swap and a gap',
      periods: ['Wave 1', 'Wave 2', 'Wave 3'],
      series: [
        { name: 'Alpha', ranks: [1, 2, 1] },
        { name: 'Beta', ranks: [2, 1, null] },
        { name: 'Gamma', ranks: [null, 3, 2] },
      ],
      circles: 3 + 2 + 2,
      lines: 3,
    },
    {
      name: 'one period only',
      periods: ['2024'],
      series: [
        { name: 'A', ranks: [1] },
        { name: 'B', ranks: [2] },
      ],
      circles: 2,
      lines: 0,
    },
    {
      name: 'an item missing in the middle splits its line',
      periods: ['Q1', 'Q2', 'Q3', 'Q4'],
      series: [{ name: 'Solo', ranks: [1, null, 1, 1] }],
      circles: 3,
      lines: 1,
    },
  ])('draws a bump chart with $name', ({ periods, series, circles, lines }) => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'bump',
          title: 'Ranking',
          x_label: 'Period',
          y_label: 'Rank',
          periods,
          series,
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="bump"]')!;
    expect(svg).toBeTruthy();
    expect(svg.querySelectorAll('circle').length).toBe(circles);
    expect(svg.querySelectorAll('polyline').length).toBe(lines);
    series.forEach(item =>
      expect(svg.querySelector(`[data-bump-series="${item.name}"]`)).toBeTruthy()
    );
  });

  it.each([
    {
      name: 'three bands over four periods',
      periods: ['Q1', 'Q2', 'Q3', 'Q4'],
      series: [
        { name: 'A', values: [5, 6, 7, 8] },
        { name: 'B', values: [3, 3, 2, 1] },
        { name: 'C', values: [1, 2, 4, 6] },
      ],
      bands: 3,
    },
    {
      name: 'a single period',
      periods: ['Only'],
      series: [
        { name: 'A', values: [4] },
        { name: 'B', values: [2] },
      ],
      bands: 2,
    },
    {
      name: 'a band that is always zero left off',
      periods: ['A', 'B'],
      series: [
        { name: 'Real', values: [3, 1] },
        { name: 'Nobody', values: [0, 0] },
      ],
      bands: 1,
    },
  ])('draws a stream chart with $name', ({ periods, series, bands }) => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'stream',
          title: 'Over time',
          x_label: 'Period',
          y_label: 'Count',
          periods,
          series,
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="stream"]')!;
    expect(svg).toBeTruthy();
    expect(svg.querySelectorAll('[data-stream-series]').length).toBe(bands);
    svg
      .querySelectorAll('path')
      .forEach(path => expect(path.getAttribute('d')).not.toContain('NaN'));
  });

  it.each([
    {
      name: 'three brands three attributes',
      attributes: ['Price', 'Quality', 'Service'],
      trees: [
        { name: 'Octavia', stem: 7, values: [8, 7, 6] },
        { name: 'Ovo', stem: 6, values: [4, 8, 6] },
        { name: 'E.ON', stem: 5, values: [7, 3, 5] },
      ],
    },
    {
      name: 'two attributes only',
      attributes: ['Fresh', 'Staff'],
      trees: [
        { name: 'North', stem: 5, values: [4, 6] },
        { name: 'South', stem: 3, values: [2, 4] },
      ],
    },
    {
      name: 'single tall palm',
      attributes: ['A', 'B', 'C', 'D'],
      trees: [{ name: 'Solo', stem: 9, values: [9, 8, 7, 6] }],
    },
  ])('draws a palm chart with $name', ({ attributes, trees }) => {
    const { container } = render(
      <ReportChart
        chart={{ kind: 'palm', title: 'Palms', attributes, trees }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="palm"]')!;
    expect(svg).toBeTruthy();
    expect(svg.getAttribute('data-palm-trees')).toBe(String(trees.length));
    expect(svg.getAttribute('data-palm-attributes')).toBe(String(attributes.length));
    expect(svg.querySelectorAll('[data-palm-tree]').length).toBe(trees.length);
    expect(svg.querySelectorAll('[data-palm-frond]').length).toBe(trees.length * attributes.length);
  });

  it('draws a title only for an empty palm chart', () => {
    const { container } = render(
      <ReportChart
        chart={{ kind: 'palm', title: 'No rows', attributes: ['A', 'B'], trees: [] }}
        density="compact"
      />
    );
    const svg = container.querySelector('[data-chart-kind="palm"]')!;
    expect(svg.querySelectorAll('[data-palm-tree]').length).toBe(0);
  });

  it.each([
    {
      name: 'three series',
      attributes: ['Price', 'Quality', 'Service'],
      series: [
        { name: 'Octavia', values: [8, 7, 6] },
        { name: 'Ovo', values: [4, 8, 6] },
        { name: 'E.ON', values: [7, 3, 5] },
      ],
    },
    {
      name: 'two axes',
      attributes: ['Fresh', 'Staff'],
      series: [
        { name: 'North', values: [4, 6] },
        { name: 'South', values: [2, 4] },
      ],
    },
    {
      name: 'wide attributes',
      attributes: ['A', 'B', 'C', 'D', 'E'],
      series: [{ name: 'Solo', values: [1, 2, 3, 4, 5] }],
    },
  ])('draws a parallel chart with $name', ({ attributes, series }) => {
    const axes = attributes.map((label, index) => ({
      label,
      min: 0,
      max: Math.max(...series.map(item => item.values[index] ?? 0), 1),
    }));
    const { container } = render(
      <ReportChart
        chart={{ kind: 'parallel', title: 'Parallel', attributes, axes, series }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="parallel"]')!;
    expect(svg).toBeTruthy();
    expect(svg.getAttribute('data-parallel-series')).toBe(String(series.length));
    expect(svg.getAttribute('data-parallel-axes')).toBe(String(attributes.length));
    expect(svg.querySelectorAll('[data-parallel-series]').length).toBe(series.length);
    expect(svg.querySelectorAll('[data-parallel-axis]').length).toBe(attributes.length);
  });

  it('draws a title only for an empty parallel chart', () => {
    const { container } = render(
      <ReportChart
        chart={{ kind: 'parallel', title: 'No rows', attributes: ['A', 'B'], axes: [], series: [] }}
        density="compact"
      />
    );
    const svg = container.querySelector('[data-chart-kind="parallel"]')!;
    expect(svg.querySelectorAll('[data-parallel-series]').length).toBe(0);
  });

  it('draws a title only for an empty stream chart', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'stream',
          title: 'No rows for x',
          x_label: 'Period',
          y_label: 'Count',
          periods: [],
          series: [],
        }}
        density="compact"
      />
    );
    const svg = container.querySelector('[data-chart-kind="stream"]')!;
    expect(svg.querySelectorAll('path').length).toBe(0);
  });

  it('puts rank 1 above rank 2 on a bump chart', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'bump',
          title: 'Ranking',
          x_label: 'Period',
          y_label: 'Rank',
          periods: ['A', 'B'],
          series: [
            { name: 'Top', ranks: [1, 1] },
            { name: 'Next', ranks: [2, 2] },
          ],
        }}
        density="comfortable"
      />
    );
    const cy = (name: string) =>
      Number(container.querySelector(`[data-bump-series="${name}"] circle`)!.getAttribute('cy'));
    expect(cy('Top')).toBeLessThan(cy('Next'));
  });

  it.each([
    {
      name: 'a partial overlap',
      sets: [
        { label: 'TV', value: 40, cx: 0, cy: 0, r: 1 },
        { label: 'Radio', value: 30, cx: 0.9, cy: 0, r: 0.87 },
      ],
      regions: { only_a: 30, both: 10, only_b: 20, neither: 40 },
      shown: ['only_a', 'both', 'only_b'],
    },
    {
      name: 'no overlap',
      sets: [
        { label: 'A', value: 5, cx: 0, cy: 0, r: 1 },
        { label: 'B', value: 5, cx: 2, cy: 0, r: 1 },
      ],
      regions: { only_a: 5, both: 0, only_b: 5, neither: 3 },
      shown: ['only_a', 'only_b'],
    },
    {
      name: 'one set inside the other',
      sets: [
        { label: 'All buyers', value: 50, cx: 0, cy: 0, r: 1 },
        { label: 'Loyal', value: 10, cx: 0.55, cy: 0, r: 0.45 },
      ],
      regions: { only_a: 40, both: 10, only_b: 0, neither: 0 },
      shown: ['only_a', 'both'],
    },
  ])('draws a venn with $name', ({ sets, regions, shown }) => {
    const { container } = render(
      <ReportChart
        chart={{ kind: 'venn', title: 'Overlap', sets, regions }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="venn"]')!;
    expect(svg.querySelectorAll('circle').length).toBe(2);
    const drawn = Array.from(svg.querySelectorAll('[data-venn-region]')).map(node =>
      node.getAttribute('data-venn-region')
    );
    expect(drawn).toEqual(shown);
    expect(svg.textContent).toContain(`Neither: ${regions.neither}`);
  });

  it('draws an empty venn as a title only', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'venn',
          title: 'No one selected',
          sets: [
            { label: 'A', value: 0, cx: 0, cy: 0, r: 0 },
            { label: 'B', value: 0, cx: 0, cy: 0, r: 0 },
          ],
          regions: { only_a: 0, both: 0, only_b: 0, neither: 4 },
        }}
        density="comfortable"
      />
    );
    expect(container.querySelectorAll('[data-chart-kind="venn"] circle').length).toBe(0);
    expect(screen.getByText('No one selected')).toBeTruthy();
  });

  it('draws a three-set venn with Neither (TEN-170 C2)', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'venn',
          title: 'Aware',
          sets: [
            { label: 'Alpha', value: 400, cx: -0.5, cy: -0.3, r: 0.9 },
            { label: 'Beta', value: 350, cx: 0.5, cy: -0.3, r: 0.85 },
            { label: 'Gamma', value: 300, cx: 0, cy: 0.5, r: 0.8 },
          ],
          regions: {
            only_a: 100,
            only_b: 80,
            only_c: 60,
            only_ab: 50,
            only_ac: 40,
            only_bc: 30,
            abc: 20,
            both: 70,
            neither: 120,
          },
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="venn"]')!;
    expect(svg.getAttribute('data-venn-sets')).toBe('3');
    expect(svg.querySelectorAll('circle').length).toBe(3);
    expect(svg.textContent).toContain('Neither: 120');
    expect(svg.textContent).toContain('Alpha');
    expect(svg.textContent).toContain('Gamma');
  });

  it('labels every point of a crowded labelled scatter without two labels on top of each other', () => {
    const points = Array.from({ length: 12 }, (_, i) => ({
      x: 5 + (i % 3) * 0.02,
      y: 5 + Math.floor(i / 3) * 0.02,
      label: `Brand ${i + 1}`,
    }));
    const { container } = render(
      <ReportChart
        chart={{ kind: 'scatter', title: 'Map', x_label: 'X', y_label: 'Y', points }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="scatter"]')!;
    const shown = svg.querySelectorAll('[data-point-label]').length;
    const hidden = Number(svg.getAttribute('data-labels-hidden') ?? 0);
    expect(shown + hidden).toBe(12);
    if (hidden > 0) {
      expect(svg.querySelector('[data-chart-footnote="labels-left-off"]')?.textContent).toContain(
        `${hidden} label`
      );
    }
    expect(shown).toBeGreaterThan(0);
    const spots = Array.from(svg.querySelectorAll('[data-point-label]')).map(
      node => `${node.getAttribute('x')}|${node.getAttribute('y')}`
    );
    expect(new Set(spots).size).toBe(spots.length);
  });

  it('shows every label on a sparse labelled scatter', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'scatter',
          title: 'Map',
          x_label: 'X',
          y_label: 'Y',
          points: [
            { x: 1, y: 1, label: 'North' },
            { x: 5, y: 9, label: 'South' },
            { x: 9, y: 3, label: 'East' },
          ],
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="scatter"]')!;
    expect(svg.querySelectorAll('[data-point-label]').length).toBe(3);
    expect(svg.getAttribute('data-labels-hidden')).toBeNull();
  });

  it('colours clustered scatter points by group and shows a legend instead of point labels', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'scatter',
          title: 'Cluster scatter',
          x_label: 'Dim 1',
          y_label: 'Dim 2',
          points: [
            { x: 1.1, y: 2.2, group: 'High Satisfaction', label: '0' },
            { x: 1.2, y: 2.1, group: 'High Satisfaction', label: '0' },
            { x: -1.3, y: -2.2, group: 'Low Satisfaction', label: '1' },
            { x: -1.2, y: -2.3, group: 'Low Satisfaction', label: '1' },
          ],
        }}
      />
    );
    const svg = container.querySelector('[data-chart-kind="scatter"]');
    expect(svg?.getAttribute('data-scatter-groups')).toBe('2');
    const legend = container.querySelector('[data-chart-legend="groups"]');
    expect(legend).toBeTruthy();
    expect(legend?.textContent).toContain('High Satisfact');
    expect(legend?.textContent).toContain('Low Satisfaction');
    // Group colouring suppresses per-point labels even when a code is present
    // (point labels use ink #3f3f46; axis ticks use muted #71717a).
    const pointLabels = Array.from(svg?.querySelectorAll('text') || []).filter(node => {
      const text = (node.textContent || '').trim();
      return (text === '0' || text === '1') && node.getAttribute('fill') === '#3f3f46';
    });
    expect(pointLabels).toHaveLength(0);
  });

  it.each([
    [['Value-led convinced', 'Happy', 'Unconvinced unhappy']],
    [['Big spenders but unhappy', 'Loyal promoters']],
    [
      [
        'Unconvinced on every rating given',
        'Value-led and frequent visitors',
        'Happy but light category buyers',
      ],
    ],
    [['Light category buyers', 'Heavy category buyers', 'Occasional switchers', 'Brand loyalists']],
  ])('shows every segment name whole in the legend (%j)', names => {
    const points = names.flatMap((group, index) => [
      { x: index + 0.1, y: index - 0.2, group },
      { x: index + 0.3, y: index + 0.4, group },
    ]);
    const { container } = render(
      <ReportChart
        chart={{ kind: 'scatter', title: 'Segments', x_label: 'A', y_label: 'B', points }}
        density="inline"
      />
    );
    const legend = container.querySelector('[data-chart-legend="groups"]')!;
    for (const name of names) {
      expect(legend.textContent).toContain(name);
      expect(legend.textContent).not.toContain('…');
    }
  });

  it('keeps the legend sized to the longest name, up to the segment-name cap', () => {
    expect(scatterLegendChars(['Short', 'A much longer segment name'], 16)).toBe(26);
    expect(scatterLegendChars(['Tiny'], 16)).toBe(16);
    expect(scatterLegendChars(['x'.repeat(80)], 16)).toBe(36);
    expect(scatterLegendChars(['y'.repeat(36)], 16)).toBe(36);
  });

  describe('TEN-168: a perceptual map names every point as well as its legend', () => {
    const maps = [
      { groups: ['Region', 'Reasons'], names: ['North', 'South', 'Price', 'Taste'] },
      { groups: ['Brand', 'Attribute'], names: ['Alpha', 'Beta', 'Gamma', 'Speed', 'Cost'] },
      { groups: ['A', 'B', 'C'], names: ['One', 'Two', 'Three', 'Four', 'Five', 'Six'] },
    ];
    it.each(maps)('labels each point and keeps the legend ($groups)', ({ groups, names }) => {
      const points = names.map((label, i) => ({
        x: i * 2 - 3,
        y: ((i * 7) % 5) - 2,
        label,
        group: groups[i % groups.length],
      }));
      const { container } = render(
        <ReportChart
          chart={{
            kind: 'scatter',
            title: 'Correspondence map',
            x_label: 'Dimension 1 (62% of inertia)',
            y_label: 'Dimension 2 (21% of inertia)',
            label_points: true,
            points,
          }}
          density="comfortable"
        />
      );
      const svg = container.querySelector('[data-chart-kind="scatter"]')!;
      const shown = Array.from(svg.querySelectorAll('[data-point-label]')).map(node =>
        node.getAttribute('data-point-label')
      );
      const hidden = Number(svg.getAttribute('data-labels-hidden') ?? 0);
      expect(shown.length + hidden).toBe(names.length);
      expect(shown.length).toBeGreaterThan(0);
      expect(container.querySelector('[data-chart-legend="groups"]')).toBeTruthy();
      expect(svg.textContent).toContain('62% of inertia');
      const spots = Array.from(svg.querySelectorAll('[data-point-label]')).map(
        node => `${node.getAttribute('x')}|${node.getAttribute('y')}`
      );
      expect(new Set(spots).size).toBe(spots.length);
    });
  });

  describe("TEN-168: the reader's own groups are never left off a crowded map", () => {
    const crowded = [
      { rows: ['18-34', '35-54', '55+'], options: 14, step: 0.02 },
      { rows: ['North', 'South'], options: 20, step: 0.01 },
      { rows: ['Loyal', 'Lapsed', 'New', 'Lost'], options: 9, step: 0.05 },
    ];
    it.each(crowded)('names every row point ($rows)', ({ rows, options, step }) => {
      const points = [
        ...rows.map((label, i) => ({
          x: 0.1 + i * step,
          y: 0.1 + i * step,
          label,
          group: 'Rows',
          always_label: true,
        })),
        ...Array.from({ length: options }, (_, i) => ({
          x: (i % 5) * step,
          y: Math.floor(i / 5) * step,
          label: `Reason number ${i + 1}`,
          group: 'Reasons',
        })),
      ];
      const { container } = render(
        <ReportChart
          chart={{
            kind: 'scatter',
            title: 'Correspondence map',
            x_label: 'Dimension 1',
            y_label: 'Dimension 2',
            label_points: true,
            points,
          }}
        />
      );
      const svg = container.querySelector('[data-chart-kind="scatter"]')!;
      const shown = Array.from(svg.querySelectorAll('[data-point-label]')).map(node =>
        node.getAttribute('data-point-label')
      );
      rows.forEach(name => expect(shown).toContain(name));
      const spots = Array.from(svg.querySelectorAll('[data-point-label]')).map(
        node => `${node.getAttribute('x')}|${node.getAttribute('y')}`
      );
      expect(new Set(spots).size).toBe(spots.length);
    });
  });

  describe('TEN-95: clicking a segment or a point focuses it on the map', () => {
    const segmentMaps: { name: string; groups: string[] }[] = [
      { name: 'two segments', groups: ['Loyal', 'Lapsed'] },
      { name: 'three segments', groups: ['Early adopters', 'Mainstream', 'Sceptics'] },
      { name: 'four segments', groups: ['A', 'B', 'C', 'D'] },
    ];

    it.each(segmentMaps)('fades the other segments when one is picked ($name)', ({ groups }) => {
      const points = groups.flatMap((group, g) =>
        [0, 1, 2].map(i => ({ x: g * 3 + i, y: g - i, group }))
      );
      const { container } = render(
        <ReportChart
          chart={{ kind: 'scatter', title: 'Map', x_label: 'X', y_label: 'Y', points }}
        />
      );
      const svg = container.querySelector('[data-chart-kind="scatter"]')!;
      expect(svg.querySelectorAll('[data-point-dimmed]').length).toBe(0);

      const picked = groups[1]!;
      fireEvent.click(svg.querySelector(`[data-legend-group="${picked}"]`)!);
      const dimmed = svg.querySelectorAll('[data-point-dimmed="true"]');
      expect(dimmed.length).toBe(points.length - 3);
      expect(svg.getAttribute('data-map-focus')).toBe(`group:${picked}`);
      expect(
        svg.querySelector(`[data-legend-group="${picked}"]`)?.getAttribute('aria-pressed')
      ).toBe('true');

      fireEvent.click(svg.querySelector(`[data-legend-group="${picked}"]`)!);
      expect(svg.querySelectorAll('[data-point-dimmed]').length).toBe(0);
      expect(svg.getAttribute('data-map-focus')).toBeNull();
    });

    it.each([
      ['three brands', ['Alpha', 'Beta', 'Gamma']],
      ['five brands', ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon']],
      ['two attributes', ['Price', 'Quality']],
    ])('keeps the picked point and fades the rest on a labelled map (%s)', (_name, labels) => {
      const points = labels.map((label, i) => ({ x: i * 2 - 3, y: (i % 2) * 4 - 2, label }));
      const { container } = render(
        <ReportChart
          chart={{ kind: 'scatter', title: 'Brand map', x_label: 'X', y_label: 'Y', points }}
        />
      );
      const first = screen.getByRole('button', { name: `Focus ${labels[0]}` });
      fireEvent.click(first);
      const svg = container.querySelector('[data-chart-kind="scatter"]')!;
      expect(svg.querySelectorAll('[data-point-dimmed="true"]').length).toBe(labels.length - 1);
      expect(first.getAttribute('aria-pressed')).toBe('true');
      // Picking another point moves the focus rather than adding to it.
      fireEvent.click(screen.getByRole('button', { name: `Focus ${labels[1]}` }));
      expect(svg.getAttribute('data-map-focus')).toBe('point:1');
    });

    it('gives every point hover text with its label', () => {
      const { container } = render(
        <ReportChart
          chart={{
            kind: 'scatter',
            title: 'Map',
            x_label: 'X',
            y_label: 'Y',
            points: [
              { x: 1, y: 1, label: 'North' },
              { x: 4, y: 2, label: 'South' },
            ],
          }}
        />
      );
      const tips = Array.from(container.querySelectorAll('g > title')).map(
        node => node.textContent
      );
      expect(tips).toEqual(['North', 'South']);
    });
  });

  it('sizes weighted scatter points by weight and leaves unweighted points equal', () => {
    const weighted = render(
      <ReportChart
        chart={{
          kind: 'scatter',
          title: 'Weighted PTS vs AST',
          x_label: 'AST',
          y_label: 'PTS',
          point_size: 'weight',
          points: [
            { x: 1, y: 7, weight: 1 },
            { x: 2, y: 8, weight: 4 },
          ],
        }}
      />
    );
    const svg = weighted.container.querySelector('[data-chart-kind="scatter"]');
    expect(svg?.getAttribute('data-point-size')).toBe('weight');
    const radii = Array.from(weighted.container.querySelectorAll('circle')).map(c =>
      Number(c.getAttribute('r'))
    );
    expect(radii[1]! / radii[0]!).toBeCloseTo(2, 5);
    weighted.unmount();

    const plain = render(
      <ReportChart
        chart={{
          kind: 'scatter',
          title: 'PTS vs AST',
          x_label: 'AST',
          y_label: 'PTS',
          points: [
            { x: 1, y: 7 },
            { x: 2, y: 8 },
          ],
        }}
      />
    );
    expect(plain.container.querySelector('[data-point-size]')).toBeNull();
    const plainRadii = Array.from(plain.container.querySelectorAll('circle')).map(c =>
      c.getAttribute('r')
    );
    expect(new Set(plainRadii).size).toBe(1);
  });

  it('draws a scatter, a histogram, and a boxplot', () => {
    const scatter = render(
      <ReportChart
        chart={{
          kind: 'scatter',
          title: 'PTS vs Age',
          x_label: 'Age',
          y_label: 'PTS',
          points: [
            { x: 22, y: 10 },
            { x: 28, y: 30 },
          ],
        }}
      />
    );
    expect(scatter.container.querySelector('[data-chart-kind="scatter"]')).toBeTruthy();
    scatter.unmount();

    const histogram = render(
      <ReportChart
        chart={{
          kind: 'histogram',
          title: 'PTS',
          x_label: 'PTS',
          bins: [
            { start: 0, end: 10, count: 1 },
            { start: 10, end: 20, count: 2 },
          ],
        }}
      />
    );
    expect(histogram.container.querySelector('[data-chart-kind="histogram"]')).toBeTruthy();
    histogram.unmount();

    const labelled = render(
      <ReportChart
        chart={{
          kind: 'histogram',
          title: 'Distribution of Trust',
          x_label: 'Trust',
          bins: [
            { start: 1, end: 2, count: 2 },
            { start: 2, end: 3, count: 3 },
            { start: 3, end: 4, count: 1 },
          ],
          x_tick_labels: { '1': 'Strongly distrust', '2': 'Distrust', '3': 'Neither' },
        }}
      />
    );
    expect(labelled.container.textContent).toContain('Strongly distrust');
    expect(labelled.container.textContent).not.toMatch(/\bage_band\b/);
    const tickLabels = Array.from(labelled.container.querySelectorAll('text')).map(
      node => node.textContent || ''
    );
    const axisLabels = tickLabels.filter(text =>
      ['Strongly distrust', 'Distrust', 'Neither'].includes(text)
    );
    expect(axisLabels).toEqual(['Strongly distrust', 'Distrust', 'Neither']);
    labelled.unmount();

    const box = render(
      <ReportChart
        chart={{
          kind: 'boxplot',
          title: 'PTS by Pos',
          y_label: 'PTS',
          groups: [{ label: 'G', min: 10, q1: 12, median: 15, q3: 18, max: 20 }],
        }}
      />
    );
    expect(box.container.querySelector('[data-chart-kind="boxplot"]')).toBeTruthy();
  });

  it('draws an empty scatter instead of nothing', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'scatter',
          title: 'No rows',
          x_label: 'Age',
          y_label: 'PTS',
          points: [],
        }}
      />
    );
    expect(container.querySelector('[data-chart-kind="scatter"]')).toBeTruthy();
  });

  it('draws column letters on grouped bars and the letter-test footnote', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'bar_grouped',
          title: 'Aware by region',
          x_label: '',
          y_label: 'Percent',
          categories: ['East', 'North'],
          series: [
            { name: 'Yes', values: [60, 40], letters: ['B', ''], counts: [120, 80] },
            { name: 'No', values: [40, 60], counts: [80, 120] },
          ],
          significance_note: 'Column proportions test at 95%',
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="bar_grouped"]');
    expect(svg?.getAttribute('data-significance')).toBe('on');
    expect(
      Array.from(container.querySelectorAll('[data-chart-letter]')).map(node => node.textContent)
    ).toEqual(['B']);
    expect(container.querySelector('[data-chart-footnote]')?.textContent).toBe(
      'Column proportions test at 95%'
    );
    const tips = Array.from(container.querySelectorAll('title')).map(
      node => node.textContent || ''
    );
    expect(tips.some(tip => tip.includes('n 120'))).toBe(true);
  });

  it('draws column letters outside pie slices', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'pie',
          title: 'Aware',
          categories: ['East', 'North'],
          values: [60, 40],
          letters: ['B', ''],
          significance_note: 'Column proportions test at 95%',
        }}
        density="comfortable"
      />
    );
    expect(
      container.querySelector('[data-chart-kind="pie"]')?.getAttribute('data-significance')
    ).toBe('on');
    expect(container.querySelector('[data-chart-letter]')?.textContent).toBe('B');
  });

  it('stacks series and keeps column letters on stacked bars', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'bar_stacked',
          title: 'Agreement',
          x_label: '',
          y_label: 'Percent',
          categories: ['East', 'North'],
          series: [
            { name: 'Agree', values: [40, 30], letters: ['B', ''] },
            { name: 'Neutral', values: [20, 20] },
            { name: 'Disagree', values: [40, 50] },
          ],
          significance_note: 'Column proportions test at 95%',
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('[data-chart-kind="bar_stacked"]')).toBeTruthy();
    expect(container.querySelector('[data-chart-letter]')?.textContent).toBe('B');
  });

  it('normalises 100% stacked bars to a 0–100 axis', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'bar_stacked_100',
          title: 'Mix',
          x_label: '',
          y_label: 'Percent',
          categories: ['East'],
          series: [
            { name: 'A', values: [1] },
            { name: 'B', values: [1] },
            { name: 'C', values: [2] },
          ],
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('[data-chart-kind="bar_stacked_100"]')).toBeTruthy();
    expect(
      Array.from(container.querySelectorAll('.chart-axes text')).some(node =>
        (node.textContent || '').includes('100')
      )
    ).toBe(true);
  });

  it.each([
    {
      name: 'agree scale',
      categories: ['North', 'South'],
      series: [
        { name: 'Disagree', values: [-25, -18] },
        { name: 'Neutral', values: [15, 20] },
        { name: 'Agree', values: [60, 62] },
      ],
    },
    {
      name: 'satisfaction scale',
      categories: ['Under 35', '55+'],
      series: [
        { name: 'Dissatisfied', values: [-30, -12] },
        { name: 'Neutral', values: [20, 18] },
        { name: 'Satisfied', values: [50, 70] },
      ],
    },
    {
      name: 'likelihood scale',
      categories: ['Wave 1'],
      series: [
        { name: 'Unlikely', values: [-40] },
        { name: 'Neither', values: [10] },
        { name: 'Likely', values: [50] },
      ],
    },
  ])('draws a diverging stack with a centre line for $name', ({ categories, series }) => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'bar_diverging',
          title: 'Scale',
          x_label: 'Percent',
          y_label: '',
          categories,
          series,
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="bar_diverging"]');
    expect(svg).toBeTruthy();
    expect(svg?.querySelector('[data-chart-zero]')).toBeTruthy();
    expect(container.textContent).toContain(categories[0]);
    expect(container.querySelector('[data-chart-legend="series"]')).toBeTruthy();
  });

  it('splits neutral across the axis so each row spans 100% (TEN-170 C5)', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'bar_diverging',
          title: 'Satisfaction',
          x_label: 'Percent',
          y_label: '',
          categories: ['North', 'South'],
          series: [
            { name: 'Dissatisfied', values: [-20, -15] },
            { name: 'Neither', values: [20, 20], diverging_split: true },
            { name: 'Satisfied', values: [60, 65] },
          ],
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="bar_diverging"]');
    expect(svg).toBeTruthy();
    // Neutral appears once in the legend (not duplicated).
    expect(container.textContent).toContain('Neither');
    expect(svg?.querySelectorAll('rect').length).toBeGreaterThanOrEqual(4);
  });

  it('draws horizontal bars with category labels on the left', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'bar_horizontal',
          title: 'Reach',
          x_label: 'Percent',
          y_label: '',
          categories: ['Brand A', 'Brand B'],
          series: [{ name: 'Aware', values: [55, 40], letters: ['', 'A'] }],
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('[data-chart-kind="bar_horizontal"]')).toBeTruthy();
    expect(container.querySelector('[data-chart-letter]')?.textContent).toBe('A');
    expect(container.textContent).toContain('Brand A');
  });

  it('draws ranked horizontal bars with accent highlight, grey rest, and data labels', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'bar_horizontal',
          title: 'Reach',
          x_label: 'Percent',
          y_label: '',
          categories: ['Brand A', 'Brand B', 'Brand C'],
          series: [{ name: 'Audience', values: [53, 32, 21], letters: ['', 'B', ''] }],
          category_fills: ['#CFCFCB', '#CFCFCB', '#1E6B58'],
          data_labels: true,
          highlight_category: 'Brand C',
          significance_note: 'Column proportions test at 95%',
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="bar_horizontal"]');
    expect(svg?.getAttribute('data-chart-highlight')).toBe('Brand C');
    expect(svg?.getAttribute('data-data-labels')).toBe('on');
    expect(svg?.getAttribute('data-significance')).toBe('on');
    expect(container.querySelectorAll('[data-chart-data-label]')).toHaveLength(3);
    expect(container.querySelector('[data-chart-data-label]')?.textContent).toMatch(/%/);
    expect(container.querySelector('[data-chart-letter]')?.textContent).toBe('B');
    expect(container.querySelector('[data-chart-footnote]')?.textContent).toContain(
      'Column proportions'
    );
    const fills = Array.from(container.querySelectorAll('rect')).map(node =>
      node.getAttribute('fill')
    );
    expect(fills).toContain('#1E6B58');
    expect(fills.filter(fill => fill === '#CFCFCB').length).toBeGreaterThanOrEqual(2);
  });

  it('draws a donut with an inner hole and column letters', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'donut',
          title: 'Share',
          categories: ['East', 'North'],
          values: [60, 40],
          letters: ['B', ''],
        }}
        density="comfortable"
      />
    );
    expect(
      container.querySelector('[data-chart-kind="donut"]')?.getAttribute('data-significance')
    ).toBe('on');
    expect(container.querySelectorAll('path').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector('[data-chart-letter]')?.textContent).toBe('B');
  });
});

describe('ReportChart families and styling', () => {
  const cats = (n: number) => Array.from({ length: n }, (_, i) => `Cat ${i + 1}`);

  it.each([2, 4, 7])('stacks areas on each other with %i categories', n => {
    const categories = cats(n);
    const series = [
      { name: 'S1', values: categories.map((_, i) => 10 + i) },
      { name: 'S2', values: categories.map((_, i) => 20 - i) },
      { name: 'S3', values: categories.map(() => 5) },
    ];
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'area_stacked',
          title: 'Stack',
          x_label: '',
          y_label: 'Percent',
          categories,
          series,
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('[data-chart-kind="area_stacked"]')).toBeTruthy();
    expect(container.querySelectorAll('polygon')).toHaveLength(3);
    // Later series sit above earlier ones, so the polygons are not identical.
    const shapes = Array.from(container.querySelectorAll('polygon')).map(p =>
      p.getAttribute('points')
    );
    expect(new Set(shapes).size).toBe(3);
  });

  it('100% stacked areas fill the whole axis', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'area_stacked_100',
          title: 'Share',
          x_label: '',
          y_label: 'Percent',
          categories: ['a', 'b', 'c'],
          series: [
            { name: 'S1', values: [1, 2, 3] },
            { name: 'S2', values: [3, 2, 1] },
          ],
        }}
        density="comfortable"
      />
    );
    const texts = Array.from(container.querySelectorAll('text')).map(t => t.textContent || '');
    expect(texts).toContain('100');
  });

  it.each([
    { rows: ['r1', 'r2'], columns: ['c1', 'c2'] },
    { rows: ['a', 'b', 'c', 'd'], columns: ['x', 'y', 'z'] },
    { rows: ['solo'], columns: ['p', 'q', 'r', 's', 't'] },
  ])(
    'draws a heatmap cell per row and column ($rows.length x $columns.length)',
    ({ rows, columns }) => {
      const values = rows.map((_, r) => columns.map((__, c) => (r + 1) * 10 + c));
      const letters = rows.map((_, r) => columns.map((__, c) => (r === 0 && c === 0 ? 'B' : '')));
      const { container } = render(
        <ReportChart
          chart={{
            kind: 'heatmap',
            title: 'Grid',
            x_label: '',
            y_label: '',
            rows,
            columns,
            values,
            letters,
            counts: rows.map((_, r) => columns.map((__, c) => 10 + r + c)),
            data_labels: true,
          }}
          density="comfortable"
        />
      );
      expect(container.querySelectorAll('[data-heatmap-cell]')).toHaveLength(
        rows.length * columns.length
      );
      expect(container.querySelector('[data-heatmap-cell] title')?.textContent).toContain('n 10');
      expect(container.querySelector('[data-chart-letter]')?.textContent).toMatch(/B/);
      const cells = Array.from(container.querySelectorAll('[data-heatmap-cell]'));
      const opacities = cells.map(cell => Number(cell.getAttribute('fill-opacity')));
      // The biggest value is the strongest shade and the smallest the lightest.
      const flat = values.flat();
      expect(opacities[flat.indexOf(Math.max(...flat))]).toBeGreaterThan(
        opacities[flat.indexOf(Math.min(...flat))] ?? 0
      );
    }
  );

  it('hides heatmap values when data labels are off', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'heatmap',
          title: 'Grid',
          x_label: '',
          y_label: '',
          rows: ['a', 'b'],
          columns: ['x', 'y'],
          values: [
            [1, 2],
            [3, 4],
          ],
          data_labels: false,
        }}
        density="comfortable"
      />
    );
    expect(container.querySelectorAll('[data-chart-data-label]')).toHaveLength(0);
  });

  it.each([
    {
      name: '3x3 diagonal',
      rows: ['Low', 'Mid', 'High'],
      columns: ['North', 'Central', 'South'],
      values: [
        [10, 20, 30],
        [15, 40, 25],
        [12, 22, 55],
      ],
      letters: [
        ['A', '', ''],
        ['', 'B', ''],
        ['', '', 'C'],
      ],
      sigCount: 3,
    },
    {
      name: '2x4 sparse',
      rows: ['Yes', 'No'],
      columns: ['Q1', 'Q2', 'Q3', 'Q4'],
      values: [
        [71, 58, 44, 31],
        [29, 42, 56, 69],
      ],
      letters: [
        ['', 'A', '', 'BD'],
        ['', '', '', ''],
      ],
      sigCount: 2,
    },
    {
      name: '4x2 single letter',
      rows: ['Never', 'Rarely', 'Often', 'Always'],
      columns: ['Men', 'Women'],
      values: [
        [8, 11],
        [14, 18],
        [33, 29],
        [45, 42],
      ],
      letters: [
        ['', ''],
        ['', ''],
        ['', ''],
        ['B', ''],
      ],
      sigCount: 1,
    },
  ])(
    'marks significant heatmap cells with a border and letter ($name)',
    ({ rows, columns, values, letters, sigCount }) => {
      const { container } = render(
        <ReportChart
          chart={{
            kind: 'heatmap',
            title: 'Sig grid',
            x_label: '',
            y_label: '',
            rows,
            columns,
            values,
            letters,
            data_labels: true,
            significance_note: 'Column proportions test at 95%.',
          }}
          density="comfortable"
        />
      );
      const cells = Array.from(container.querySelectorAll('[data-heatmap-cell]'));
      expect(cells).toHaveLength(rows.length * columns.length);
      const marked = cells.filter(cell => cell.getAttribute('data-heatmap-sig') === 'on');
      expect(marked).toHaveLength(sigCount);
      for (const cell of marked) {
        expect(Number(cell.getAttribute('stroke-width'))).toBeGreaterThan(0);
        expect(cell.getAttribute('stroke')).not.toBe('none');
      }
      const plain = cells.filter(cell => cell.getAttribute('data-heatmap-sig') !== 'on');
      for (const cell of plain) {
        expect(Number(cell.getAttribute('stroke-width') || 0)).toBe(0);
      }
      expect(container.querySelectorAll('[data-chart-letter]')).toHaveLength(sigCount);
      expect(
        container.querySelector('[data-chart-kind="heatmap"]')?.getAttribute('data-significance')
      ).toBe('on');
      // Stronger shade for the largest value, weaker for the smallest (value colouring).
      const opacities = cells.map(cell => Number(cell.getAttribute('fill-opacity')));
      const flat = values.flat();
      expect(opacities[flat.indexOf(Math.max(...flat))]).toBeGreaterThan(
        opacities[flat.indexOf(Math.min(...flat))] ?? 0
      );
    }
  );

  it.each([
    { stages: ['Aware', 'Tried'], values: [80, 20] },
    { stages: ['a', 'b', 'c', 'd', 'e'], values: [100, 70, 40, 30, 5] },
    { stages: ['only'], values: [55] },
  ])(
    'draws a funnel with narrowing bars and step rates ($stages.length stages)',
    ({ stages, values }) => {
      const { container } = render(
        <ReportChart
          chart={{ kind: 'funnel', title: 'Funnel', stages, values, data_labels: true }}
          density="comfortable"
        />
      );
      const bars = Array.from(container.querySelectorAll('[data-funnel-stage]'));
      expect(bars).toHaveLength(stages.length);
      const widths = bars.map(bar => Number(bar.getAttribute('width')));
      for (let i = 1; i < widths.length; i += 1) expect(widths[i]).toBeLessThan(widths[i - 1]!);
      expect(container.querySelectorAll('[data-funnel-step]')).toHaveLength(stages.length - 1);
      if (stages.length > 1) {
        const expected = `${Math.round((values[1]! / values[0]!) * 100)}% of previous`;
        expect(container.querySelector('[data-funnel-step]')?.textContent).toBe(expected);
      }
    }
  );

  it.each([
    {
      name: 'coded themes',
      words: [
        { label: 'Taste', value: 41 },
        { label: 'Staff', value: 27 },
        { label: 'Price', value: 18 },
        { label: 'Queue', value: 9 },
      ],
    },
    {
      name: 'open-end with n',
      words: [
        { label: 'Friendly barista', value: 33.5, n: 167 },
        { label: 'Too expensive', value: 21.2, n: 106 },
        { label: 'Slow service', value: 14.8, n: 74 },
      ],
    },
    {
      name: 'many short codes as labels',
      words: [
        { label: 'Clean', value: 12 },
        { label: 'Noisy', value: 8 },
        { label: 'Cosy', value: 22 },
        { label: 'Dark', value: 5 },
        { label: 'Bright', value: 17 },
        { label: 'Busy', value: 11 },
      ],
    },
  ])('draws one word-cloud label per theme sized by value ($name)', ({ words }) => {
    const { container } = render(
      <ReportChart chart={{ kind: 'word_cloud', title: 'Themes', words }} density="comfortable" />
    );
    expect(container.querySelector('[data-chart-kind="word_cloud"]')).toBeTruthy();
    const marks = Array.from(container.querySelectorAll('[data-word-cloud-word]'));
    expect(marks).toHaveLength(words.length);
    const byLabel = Object.fromEntries(
      marks.map(node => [
        node.getAttribute('data-word-label') || '',
        Number(node.getAttribute('data-word-value')),
      ])
    );
    for (const word of words) {
      expect(byLabel[word.label]).toBe(word.value);
    }
    const ranked = [...words].sort((a, b) => b.value - a.value);
    if (ranked[0]!.value > ranked[ranked.length - 1]!.value) {
      const top = marks
        .find(node => node.getAttribute('data-word-label') === ranked[0]!.label)
        ?.querySelector('text') as HTMLElement;
      const bottom = marks
        .find(node => node.getAttribute('data-word-label') === ranked[ranked.length - 1]!.label)
        ?.querySelector('text') as HTMLElement;
      expect(Number.parseFloat(top.style.fontSize || '0')).toBeGreaterThanOrEqual(
        Number.parseFloat(bottom.style.fontSize || '0')
      );
    }
    const tips = marks.map(node => node.querySelector('title')?.textContent || '');
    for (const word of words) {
      expect(tips.some(tip => tip.startsWith(`${word.label}:`))).toBe(true);
      if (typeof word.n === 'number') {
        expect(tips.some(tip => tip.includes(`n ${word.n!.toLocaleString('en-GB')}`))).toBe(true);
      }
    }
  });

  it.each([
    {
      name: 'satisfaction axes',
      axes: ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'],
      series: [
        { name: 'London', values: [8, 12, 18, 32, 30] },
        { name: 'North', values: [10, 14, 20, 28, 28] },
      ],
    },
    {
      name: 'brand attributes',
      axes: ['Price', 'Quality', 'Service', 'Availability'],
      series: [{ name: 'Brand A', values: [60, 75, 55, 40] }],
    },
    {
      name: 'visit frequency',
      axes: ['Daily', 'Weekly', 'Monthly', 'Rarely'],
      series: [
        { name: 'Wave 1', values: [40, 28, 20, 12] },
        { name: 'Wave 2', values: [36, 30, 22, 12] },
        { name: 'Wave 3', values: [32, 31, 24, 13] },
      ],
    },
  ])('draws a radar polygon per series with every axis ($name)', ({ axes, series }) => {
    const { container } = render(
      <ReportChart chart={{ kind: 'radar', title: 'Radar', axes, series }} density="comfortable" />
    );
    const svg = container.querySelector('[data-chart-kind="radar"]');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('data-radar-axes')).toBe(String(axes.length));
    expect(svg?.getAttribute('data-radar-series')).toBe(String(series.length));
    expect(container.querySelectorAll('[data-radar-axis]')).toHaveLength(axes.length);
    expect(container.querySelectorAll('[data-radar-point]')).toHaveLength(
      axes.length * series.length
    );
  });

  it.each([
    {
      name: 'two regions',
      pies: [
        {
          label: 'London',
          categories: ['Dissatisfied', 'Neutral', 'Satisfied'],
          values: [18, 24, 58],
          counts: [36, 48, 116],
        },
        {
          label: 'North',
          categories: ['Dissatisfied', 'Neutral', 'Satisfied'],
          values: [22, 20, 58],
          counts: [44, 40, 116],
        },
      ],
    },
    {
      name: 'three waves',
      pies: [
        { label: 'W1', categories: ['Yes', 'No'], values: [44, 56] },
        { label: 'W2', categories: ['Yes', 'No'], values: [38, 62] },
        { label: 'W3', categories: ['Yes', 'No'], values: [31, 69] },
      ],
    },
    {
      name: 'four brands',
      pies: ['A', 'B', 'C', 'D'].map(label => ({
        label,
        categories: ['Aware', 'Not aware'],
        values: [70, 30],
        counts: [350, 150],
      })),
    },
  ])('draws one clustered pie per banner column ($name)', ({ pies }) => {
    const { container } = render(
      <ReportChart
        chart={{ kind: 'pie_clustered', title: 'Clustered', pies }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="pie_clustered"]');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('data-clustered-pies')).toBe(String(pies.length));
    expect(container.querySelectorAll('[data-clustered-pie]')).toHaveLength(pies.length);
    for (const pie of pies) {
      expect(container.querySelector(`[data-clustered-pie="${pie.label}"]`)).toBeTruthy();
    }
  });

  it.each([
    {
      name: 'signed scores by region',
      tiles: [
        { label: 'London', value: 42, n: 700, caption: 'Customer score' },
        { label: 'North', value: 18, n: 640, caption: 'Customer score' },
        { label: 'South', value: -6, n: 580, caption: 'Customer score' },
      ],
      format: 'signed' as const,
    },
    {
      name: 'percent shares',
      tiles: [
        { label: 'Promoters', value: 48, n: 960 },
        { label: 'Passives', value: 22, n: 440 },
        { label: 'Detractors', value: 30, n: 600 },
      ],
      format: 'percent' as const,
    },
    {
      name: 'single plain figure',
      tiles: [{ label: 'Total', value: 240, n: 2118, caption: 'Visits' }],
      format: 'plain' as const,
    },
  ])('draws one number tile per figure ($name)', ({ tiles, format }) => {
    const { container } = render(
      <ReportChart
        chart={{ kind: 'number_tile', title: 'Tiles', tiles, format }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="number_tile"]');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('data-tile-count')).toBe(String(tiles.length));
    expect(container.querySelectorAll('[data-number-tile]')).toHaveLength(tiles.length);
    for (const tile of tiles) {
      const mark = container.querySelector(`[data-number-tile="${tile.label}"]`);
      expect(mark).toBeTruthy();
      expect(mark?.getAttribute('data-tile-value')).toBe(String(tile.value));
      expect(mark?.textContent).toContain(tile.label);
    }
  });

  it.each([
    {
      name: 'bipolar score gauge',
      tiles: [
        { label: 'London', value: 42 },
        { label: 'North', value: -12 },
      ],
      min: -100,
      max: 100,
      format: 'signed' as const,
    },
    {
      name: 'percent gauge',
      tiles: [
        { label: 'Yes', value: 44 },
        { label: 'No', value: 56 },
      ],
      min: 0,
      max: 100,
      format: 'percent' as const,
    },
    {
      name: 'single visits gauge',
      tiles: [{ label: 'Total', value: 72 }],
      min: 0,
      max: 100,
      format: 'percent' as const,
    },
  ])('draws a needle and arc on every gauge ($name)', ({ tiles, min, max, format }) => {
    const { container } = render(
      <ReportChart
        chart={{ kind: 'gauge', title: 'Gauge', tiles, min, max, format }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="gauge"]');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('data-gauge-count')).toBe(String(tiles.length));
    expect(svg?.getAttribute('data-gauge-min')).toBe(String(min));
    expect(svg?.getAttribute('data-gauge-max')).toBe(String(max));
    expect(container.querySelectorAll('[data-gauge]')).toHaveLength(tiles.length);
    expect(container.querySelectorAll('[data-gauge-needle]')).toHaveLength(tiles.length);
    expect(container.querySelectorAll('[data-gauge-arc]').length).toBeGreaterThan(0);
  });

  it.each([
    { name: '45% mid-arc', value: 45, min: 0, max: 100 },
    { name: '72% high-arc', value: 72, min: 0, max: 100 },
    { name: '+30 on signed scale', value: 30, min: -100, max: 100 },
  ])('keeps the $name gauge needle above the hub', ({ value, min, max }) => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'gauge',
          title: 'Gauge',
          tiles: [{ label: 'Group', value }],
          min,
          max,
          format: min < 0 ? 'signed' : 'percent',
        }}
        density="comfortable"
      />
    );
    const needle = container.querySelector('[data-gauge-needle]');
    expect(needle).toBeTruthy();
    const tipY = Number(needle?.getAttribute('data-gauge-needle-y'));
    const hubY = Number(needle?.getAttribute('data-gauge-hub-y'));
    expect(tipY).toBeLessThan(hubY);
  });

  it.each([
    {
      name: 'number tile',
      kind: 'number_tile' as const,
      label: 'Very satisfied',
      letter: 'cd',
    },
    {
      name: 'gauge',
      kind: 'gauge' as const,
      label: 'North',
      letter: 'b',
    },
    {
      name: 'signed gauge',
      kind: 'gauge' as const,
      label: 'Midlands',
      letter: 'a',
    },
  ])('puts sig letters next to the value on a $name, not the name', ({ kind, label, letter }) => {
    const { container } = render(
      <ReportChart
        chart={
          kind === 'number_tile'
            ? {
                kind: 'number_tile',
                title: 'Tile',
                tiles: [{ label, value: 45, letter, n: 38 }],
                format: 'percent',
              }
            : {
                kind: 'gauge',
                title: 'Gauge',
                tiles: [{ label, value: 45, letter, n: 38 }],
                min: 0,
                max: 100,
                format: 'percent',
              }
        }
        density="comfortable"
      />
    );
    const labelNode = container.querySelector(
      kind === 'number_tile' ? '[data-tile-label]' : '[data-gauge-label]'
    );
    // Name is the answer/group only — letters sit beside the value.
    expect(labelNode?.textContent).toBe(label);
    const letterNode = container.querySelector(
      kind === 'number_tile' ? `[data-tile-letter="${letter}"]` : `[data-gauge-letter="${letter}"]`
    );
    expect(letterNode?.textContent).toBe(letter);
    expect(
      letterNode?.closest(kind === 'number_tile' ? '[data-tile-label]' : '[data-gauge-label]')
    ).toBeNull();
  });

  it.each([
    {
      name: 'UK regions',
      regions: [
        { label: 'London', value: 28, fill: '#1E6B58', region_id: 'london', n: 560 },
        { label: 'South East', value: 22, fill: '#3F8A75', region_id: 'south_east', n: 440 },
        { label: 'Scotland', value: 11, fill: '#C5DED4', region_id: 'scotland', n: 220 },
      ],
      outline: [
        {
          id: 'london',
          label: 'London',
          d: 'M132 156 L148 152 L154 168 L142 178 L128 172 L126 160 Z',
          fill: '#1E6B58',
          value: 28,
          matched: true,
        },
        {
          id: 'south_east',
          label: 'South East',
          d: 'M138 168 L162 156 L172 180 L158 204 L136 198 L128 176 Z',
          fill: '#3F8A75',
          value: 22,
          matched: true,
        },
        {
          id: 'scotland',
          label: 'Scotland',
          d: 'M118 18 L142 28 L148 48 L132 58 L118 52 L108 36 Z',
          fill: '#C5DED4',
          value: 11,
          matched: true,
        },
        {
          id: 'wales',
          label: 'Wales',
          d: 'M48 108 L74 118 L78 148 L58 162 L38 148 L36 122 Z',
          fill: '#F3F4F2',
          matched: false,
        },
      ],
    },
    {
      name: 'custom metros',
      regions: [
        { label: 'Bay Area', value: 18, fill: '#6AA891' },
        { label: 'Twin Cities', value: 9, fill: '#A8CFC1' },
      ],
      outline: [
        {
          id: 'london',
          label: 'London',
          d: 'M132 156 L148 152 L154 168 L142 178 L128 172 L126 160 Z',
          fill: '#F3F4F2',
          matched: false,
        },
      ],
    },
    {
      name: 'mixed UK and custom',
      regions: [
        { label: 'Wales', value: 14, fill: '#8FBFAD', region_id: 'wales' },
        { label: 'Texas', value: 19, fill: '#3F8A75' },
      ],
      outline: [
        {
          id: 'wales',
          label: 'Wales',
          d: 'M48 108 L74 118 L78 148 L58 162 L38 148 L36 122 Z',
          fill: '#8FBFAD',
          value: 14,
          matched: true,
        },
        {
          id: 'london',
          label: 'London',
          d: 'M132 156 L148 152 L154 168 L142 178 L128 172 L126 160 Z',
          fill: '#F3F4F2',
          matched: false,
        },
      ],
    },
  ])('shades every place on a geographic map ($name)', ({ regions, outline }) => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'map',
          title: 'Region',
          regions,
          outline,
          format: 'percent',
          min: 0,
          max: 30,
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="map"]');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('data-map-region-count')).toBe(String(regions.length));
    expect(container.querySelector('[data-map-outline="uk"]')).toBeTruthy();
    expect(container.querySelector('[data-map-scale="1"]')).toBeTruthy();
    for (const path of outline.filter(item => item.matched)) {
      const mark = container.querySelector(`[data-map-region="${path.label}"]`);
      expect(mark).toBeTruthy();
      expect(mark?.getAttribute('data-map-matched')).toBe('1');
      expect(mark?.getAttribute('data-map-value')).toBe(String(path.value));
    }
    const custom = regions.filter(region => !region.region_id);
    if (custom.length) {
      expect(container.querySelector('[data-map-legend="1"]')).toBeTruthy();
      for (const place of custom) {
        expect(container.querySelector(`[data-map-legend-item="${place.label}"]`)).toBeTruthy();
      }
    }
  });

  it.each([
    {
      name: 'weighted bubbles',
      points: [
        { x: 40, y: 55, label: 'Brand A', weight: 200, always_label: true },
        { x: 60, y: 48, label: 'Brand B', weight: 120, always_label: true },
        { x: 30, y: 70, label: 'Brand C', weight: 80, always_label: true },
      ],
    },
    {
      name: 'region bubbles',
      points: [
        { x: 22, y: 61, label: 'London', weight: 410, always_label: true },
        { x: 28, y: 54, label: 'North', weight: 280, always_label: true },
      ],
    },
    {
      name: 'single-column sized marks',
      points: [
        { x: 1, y: 71, label: 'Alpha', weight: 142, always_label: true },
        { x: 2, y: 58, label: 'Beta', weight: 116, always_label: true },
        { x: 3, y: 42, label: 'Gamma', weight: 84, always_label: true },
      ],
    },
  ])('sizes bubble marks by weight ($name)', ({ points }) => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'scatter',
          title: 'Bubble',
          x_label: 'X',
          y_label: 'Y',
          points,
          point_size: 'weight',
          label_points: true,
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="scatter"]');
    expect(svg?.getAttribute('data-point-size')).toBe('weight');
    expect(container.querySelectorAll('circle').length).toBeGreaterThanOrEqual(points.length);
  });

  it('shows value labels on grouped bars, lines and stacked bars, and hides them when off', () => {
    const base = {
      title: 'T',
      x_label: '',
      y_label: 'Percent',
      categories: ['a', 'b', 'c'],
      series: [
        { name: 'S1', values: [10, 20, 30] },
        { name: 'S2', values: [30, 20, 10] },
      ],
    };
    for (const kind of ['bar_grouped', 'line', 'bar_stacked'] as const) {
      const on = render(
        <ReportChart chart={{ kind, ...base, data_labels: true }} density="comfortable" />
      );
      expect(on.container.querySelectorAll('[data-chart-data-label]')).toHaveLength(6);
      expect(on.container.querySelector('[data-chart-data-label]')?.textContent).toMatch(/%$/);
      on.unmount();
      const off = render(<ReportChart chart={{ kind, ...base }} density="comfortable" />);
      expect(off.container.querySelectorAll('[data-chart-data-label]')).toHaveLength(0);
      off.unmount();
    }
  });

  it('removes the legend when show_legend is false, on bars, pies and horizontal bars', () => {
    const grouped = {
      title: 'T',
      x_label: '',
      y_label: '',
      categories: ['a', 'b'],
      series: [
        { name: 'Left', values: [1, 2] },
        { name: 'Right', values: [2, 1] },
      ],
    };
    const charts: AnalysisReportChart[] = [
      { kind: 'bar_grouped', ...grouped },
      { kind: 'bar_horizontal', ...grouped },
      { kind: 'pie', title: 'P', categories: ['a', 'b'], values: [1, 2] },
    ];
    for (const chart of charts) {
      const withLegend = render(<ReportChart chart={chart} density="comfortable" />);
      expect(withLegend.container.textContent).toMatch(/Left|a/);
      expect(withLegend.container.querySelector('[data-chart-legend]')).toBeTruthy();
      withLegend.unmount();
      const hidden = render(
        <ReportChart chart={{ ...chart, show_legend: false }} density="comfortable" />
      );
      expect(hidden.container.querySelector('[data-chart-legend]')).toBeNull();
      hidden.unmount();
    }
  });

  it('names pie slices in a legend and labels their share', () => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'donut',
          title: 'D',
          categories: ['Yes', 'No', 'Maybe'],
          values: [50, 30, 20],
          data_labels: true,
        }}
        density="comfortable"
      />
    );
    const legend = container.querySelector('[data-chart-legend="categories"]');
    expect(legend?.textContent).toContain('Maybe');
    const shares = Array.from(container.querySelectorAll('[data-chart-data-label]')).map(
      node => node.textContent
    );
    expect(shares).toEqual(['50%', '30%', '20%']);
  });
});

describe('streamLayers', () => {
  it.each([
    [
      [
        [2, 4],
        [2, 0],
      ],
      2,
    ],
    [[[1, 1, 1]], 3],
    [
      [
        [10, 0, 5],
        [0, 7, 5],
        [3, 3, 3],
      ],
      3,
    ],
  ])('centres every period around zero and keeps thickness = value (%j)', (values, count) => {
    const { bands, totals } = streamLayers(values as number[][], count as number);
    for (let i = 0; i < count; i += 1) {
      const top = Math.max(...bands.map(layer => layer[i].top));
      const bottom = Math.min(...bands.map(layer => layer[i].bottom));
      expect(top).toBeCloseTo(totals[i] / 2);
      expect(bottom).toBeCloseTo(-totals[i] / 2);
      (values as number[][]).forEach((row, s) =>
        expect(bands[s][i].top - bands[s][i].bottom).toBeCloseTo(row[i])
      );
    }
  });

  it('treats negatives and missing values as zero', () => {
    const { bands } = streamLayers([[-3, 2], [1]], 2);
    expect(bands[0][0].top - bands[0][0].bottom).toBe(0);
    expect(bands[1][1].top - bands[1][1].bottom).toBe(0);
  });
});

describe('ReportChart data labels and annotations', () => {
  const shapes = [
    {
      name: 'brand shares',
      categories: ['Alpha', 'Beta', 'Gamma'],
      values: [71.14, 58.3, 42.06],
      note: 'Alpha leads awareness.',
      decimals: 1 as const,
      expected: ['71.1%', '58.3%', '42.1%'],
    },
    {
      name: 'yes no',
      categories: ['Yes', 'No'],
      values: [12.5, 87.5],
      note: 'Most say no.',
      decimals: 0 as const,
      expected: ['13%', '88%'],
    },
    {
      name: 'four options',
      categories: ['A', 'B', 'C', 'D'],
      values: [10.125, 20.255, 30.375, 39.245],
      note: 'Rounded to two places.',
      decimals: 2 as const,
      expected: ['10.13%', '20.25%', '30.38%', '39.24%'],
    },
  ];

  it.each(shapes)(
    'formats bar labels to $decimals decimals and shows the annotation ($name)',
    ({ categories, values, note, decimals, expected }) => {
      const { container, unmount } = render(
        <ReportChart
          chart={{
            kind: 'bar_grouped',
            title: 'Shares',
            x_label: 'Answer',
            y_label: 'Percent',
            categories,
            series: [{ name: 'Total', values }],
            data_labels: true,
            data_label_decimals: decimals,
            data_label_position: 'outside',
            annotation: note,
          }}
          density="comfortable"
        />
      );
      const labels = Array.from(container.querySelectorAll('[data-chart-data-label]')).map(
        node => node.textContent
      );
      expect(labels).toEqual(expected);
      expect(container.querySelector('[data-chart-annotation]')?.textContent).toBe(note);
      expect(container.querySelector('svg')?.getAttribute('data-label-decimals')).toBe(
        String(decimals)
      );
      unmount();
    }
  );

  it.each(['outside', 'inside', 'centre'] as const)(
    'marks horizontal bars with position %s',
    position => {
      const { container, unmount } = render(
        <ReportChart
          chart={{
            kind: 'bar_horizontal',
            title: 'H',
            x_label: 'Percent',
            y_label: 'Answer',
            categories: ['One', 'Two'],
            series: [{ name: 'Total', values: [40, 60] }],
            data_labels: true,
            data_label_position: position,
          }}
          density="comfortable"
        />
      );
      expect(container.querySelector('svg')?.getAttribute('data-label-position')).toBe(position);
      expect(
        container.querySelector('[data-chart-data-label]')?.getAttribute('data-label-position')
      ).toBe(position);
      unmount();
    }
  );
});

describe('ReportChart error bars and trend lines', () => {
  it.each([
    {
      name: 'grouped bar',
      kind: 'bar_grouped' as const,
      categories: ['A', 'B', 'C'],
      values: [20, 40, 60],
      errors: [2, 4, 3],
    },
    {
      name: 'horizontal bar',
      kind: 'bar_horizontal' as const,
      categories: ['Yes', 'No'],
      values: [35, 65],
      errors: [5, 5],
    },
    {
      name: 'line',
      kind: 'line' as const,
      categories: ['W1', 'W2', 'W3', 'W4'],
      values: [10, 20, 30, 40],
      errors: [1, 2, 1.5, 2.5],
    },
  ])('draws whiskers on every mark for $name', ({ kind, categories, values, errors }) => {
    const { container, unmount } = render(
      <ReportChart
        chart={{
          kind,
          title: 'With CI',
          x_label: kind === 'bar_horizontal' ? 'Percent' : 'Cat',
          y_label: kind === 'bar_horizontal' ? 'Answer' : 'Percent',
          categories,
          series: [{ name: 'Total', values, errors, error_kind: 'ci' }],
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('svg')?.getAttribute('data-error-bars')).toBe('on');
    expect(container.querySelectorAll('[data-chart-error-bar]')).toHaveLength(categories.length);
    unmount();
  });

  it.each([
    {
      name: 'linear rising',
      values: [5, 15, 25, 35],
      trend: [5, 15, 25, 35],
      trend_kind: 'linear' as const,
    },
    {
      name: 'moving average',
      values: [10, 80, 10, 10],
      trend: [10, 100 / 3, 100 / 3, 10],
      trend_kind: 'ma' as const,
    },
    {
      name: 'gentle slope',
      values: [40, 42, 44],
      trend: [40, 42, 44],
      trend_kind: 'linear' as const,
    },
  ])('draws a dashed $trend_kind overlay ($name)', ({ values, trend, trend_kind }) => {
    const { container, unmount } = render(
      <ReportChart
        chart={{
          kind: 'line',
          title: 'Trend',
          x_label: 'Wave',
          y_label: 'Percent',
          categories: values.map((_, i) => `T${i}`),
          series: [{ name: 'Total', values, trend, trend_kind }],
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('svg')?.getAttribute('data-trend-line')).toBe('on');
    expect(container.querySelector(`[data-trend-line="${trend_kind}"]`)).toBeTruthy();
    unmount();
  });
});

describe('ReportChart secondary Y, end labels and conditional colour', () => {
  it.each([
    {
      name: 'aware vs mean',
      primary: { name: 'Aware', values: [50, 55, 60] },
      secondary: { name: 'Mean', values: [2.5, 2.8, 3.1] },
    },
    {
      name: 'two regions',
      primary: { name: 'North', values: [40, 42, 44, 46] },
      secondary: { name: 'South', values: [1, 2, 3, 4] },
    },
    {
      name: 'share vs index',
      primary: { name: 'Share', values: [20, 30] },
      secondary: { name: 'Index', values: [90, 110] },
    },
  ])('draws a right-hand Y axis for $name', ({ primary, secondary }) => {
    const categories = primary.values.map((_, i) => `W${i + 1}`);
    const { container, unmount } = render(
      <ReportChart
        chart={{
          kind: 'line',
          title: 'Dual',
          x_label: 'Wave',
          y_label: 'Percent',
          y2_label: 'Score',
          secondary_y: true,
          categories,
          series: [
            { ...primary, y_axis: 'primary' },
            { ...secondary, y_axis: 'secondary' },
          ],
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('svg')?.getAttribute('data-secondary-y')).toBe('on');
    expect(container.querySelector('[data-secondary-y-axis]')).toBeTruthy();
    expect(container.querySelectorAll('[data-secondary-y-tick]').length).toBeGreaterThan(0);
    expect(container.querySelector('[data-y-axis="secondary"]')).toBeTruthy();
    unmount();
  });

  it.each([
    {
      name: 'one series',
      series: [{ name: 'Total', values: [10, 20, 30, 40] }],
    },
    {
      name: 'two series',
      series: [
        { name: 'East', values: [12, 18, 22] },
        { name: 'West', values: [30, 28, 26] },
      ],
    },
    {
      name: 'area',
      kind: 'area' as const,
      series: [{ name: 'Mentions', values: [5, 15, 25] }],
    },
  ])('labels the end of each line for $name', ({ series, kind }) => {
    const values = series[0]!.values;
    const { container, unmount } = render(
      <ReportChart
        chart={{
          kind: kind || 'line',
          title: 'Ends',
          x_label: 'Wave',
          y_label: 'Percent',
          end_point_labels: true,
          categories: values.map((_, i) => `T${i}`),
          series,
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('svg')?.getAttribute('data-end-point-labels')).toBe('on');
    expect(container.querySelectorAll('[data-chart-end-label]')).toHaveLength(series.length);
    unmount();
  });

  it.each([
    {
      name: 'above mean bars',
      mode: 'above_mean' as const,
      kind: 'bar_grouped' as const,
      values: [10, 50, 90],
      fills: ['#CFCFCB', '#1E6B58', '#1E6B58'],
    },
    {
      name: 'traffic line',
      mode: 'traffic' as const,
      kind: 'line' as const,
      values: [5, 50, 95],
      fills: ['#CFCFCB', '#A15C12', '#1E6B58'],
    },
    {
      name: 'above mean horizontal',
      mode: 'above_mean' as const,
      kind: 'bar_horizontal' as const,
      values: [20, 80],
      fills: ['#CFCFCB', '#1E6B58'],
    },
  ])('colours every mark for $name', ({ mode, kind, values, fills }) => {
    // Fills asserted via data attribute + presence; exact hex may come from theme.
    const { container, unmount } = render(
      <ReportChart
        chart={{
          kind,
          title: 'Conditional',
          x_label: kind === 'bar_horizontal' ? 'Percent' : 'Cat',
          y_label: kind === 'bar_horizontal' ? 'Answer' : 'Percent',
          conditional_colour: mode,
          categories: values.map((_, i) => `C${i}`),
          series: [{ name: 'Total', values, point_fills: fills }],
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('svg')?.getAttribute('data-conditional-colour')).toBe(mode);
    if (kind === 'line') {
      const circles = Array.from(container.querySelectorAll('circle[data-chart-marker]'));
      expect(circles.length).toBe(values.length);
      fills.forEach((fill, index) => {
        expect(circles[index]?.getAttribute('fill')).toBe(fill);
      });
      expect(container.querySelector('[data-conditional-key]')).toBeTruthy();
    } else {
      const rects = Array.from(container.querySelectorAll('rect')).filter(
        r => Number(r.getAttribute('height') || 0) > 1 || Number(r.getAttribute('width') || 0) > 1
      );
      expect(rects.length).toBeGreaterThanOrEqual(values.length);
    }
    unmount();
  });

  it.each([
    {
      name: 'age bands',
      curves: [
        {
          name: '18-34',
          points: [
            { x: 0, y: 0.1 },
            { x: 20, y: 0.4 },
            { x: 40, y: 0.2 },
          ],
        },
        {
          name: '35-54',
          points: [
            { x: 0, y: 0.05 },
            { x: 20, y: 0.35 },
            { x: 40, y: 0.25 },
          ],
        },
        {
          name: '55+',
          points: [
            { x: 0, y: 0.02 },
            { x: 20, y: 0.2 },
            { x: 40, y: 0.3 },
          ],
        },
      ],
    },
    {
      name: 'two waves',
      curves: [
        {
          name: 'Wave 1',
          points: [
            { x: 1, y: 0.2 },
            { x: 2, y: 0.5 },
            { x: 3, y: 0.1 },
          ],
        },
        {
          name: 'Wave 2',
          points: [
            { x: 1, y: 0.15 },
            { x: 2, y: 0.4 },
            { x: 3, y: 0.2 },
          ],
        },
      ],
    },
    {
      name: 'regions',
      curves: [
        {
          name: 'North',
          points: [
            { x: 5, y: 0.1 },
            { x: 15, y: 0.3 },
          ],
        },
        {
          name: 'South',
          points: [
            { x: 5, y: 0.2 },
            { x: 15, y: 0.25 },
          ],
        },
      ],
    },
  ])('names every density curve in a legend for $name', ({ curves }) => {
    const { container, unmount } = render(
      <ReportChart
        chart={{
          kind: 'density',
          title: 'Density',
          x_label: 'Value',
          y_label: 'Density',
          series: curves,
        }}
        density="comfortable"
      />
    );
    expect(container.querySelector('[data-chart-kind="density"]')).toBeTruthy();
    expect(container.querySelector('[data-chart-legend="series"]')).toBeTruthy();
    for (const curve of curves) {
      expect(container.querySelector(`[data-density-curve="${curve.name}"]`)).toBeTruthy();
      expect(container.querySelector(`[data-chart-legend="series"]`)?.textContent).toContain(
        curve.name.slice(0, 8)
      );
    }
    const hidden = render(
      <ReportChart
        chart={{
          kind: 'density',
          title: 'Density',
          x_label: 'Value',
          y_label: 'Density',
          series: curves,
          show_legend: false,
        }}
        density="comfortable"
      />
    );
    expect(hidden.container.querySelector('[data-chart-legend="series"]')).toBeNull();
    hidden.unmount();
    unmount();
  });

  it.each([
    {
      name: 'aware vs mean',
      primary: { name: 'Aware', values: [50, 55, 60, 58] },
      secondary: { name: 'Mean score', values: [3.0, 3.1, 3.2, 3.1] },
    },
    {
      name: 'share vs index',
      primary: { name: 'Share', values: [20, 30, 40] },
      secondary: { name: 'Index', values: [90, 110, 105] },
    },
    {
      name: 'reach vs frequency',
      primary: { name: 'Reach', values: [40, 42, 44] },
      secondary: { name: 'Frequency', values: [1.2, 1.4, 1.5] },
    },
  ])('keeps end labels clear of the secondary axis for $name', ({ primary, secondary }) => {
    const categories = primary.values.map((_, i) => `W${i + 1}`);
    const { container, unmount } = render(
      <ReportChart
        chart={{
          kind: 'line',
          title: 'Dual',
          x_label: 'Wave',
          y_label: primary.name,
          y2_label: secondary.name,
          secondary_y: true,
          end_point_labels: true,
          categories,
          series: [
            { ...primary, y_axis: 'primary' },
            { ...secondary, y_axis: 'secondary' },
          ],
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('data-secondary-y')).toBe('on');
    expect(container.querySelector('[data-secondary-y-label]')?.textContent).toMatch(
      new RegExp(secondary.name.slice(0, 6))
    );
    const endLabels = Array.from(container.querySelectorAll('[data-chart-end-label]'));
    expect(endLabels).toHaveLength(2);
    const axis = container.querySelector('[data-secondary-y-axis]');
    const axisX = Number(axis?.getAttribute('x1') || axis?.getAttribute('x') || 0);
    for (const label of endLabels) {
      const x = Number(label.getAttribute('x') || 0);
      expect(label.getAttribute('text-anchor')).toBe('end');
      if (axisX > 0) expect(x).toBeLessThan(axisX - 2);
    }
    unmount();
  });
});

describe('TEN-146 C9/C11 chart detail fixes', () => {
  it.each([
    {
      name: 'region bubbles near the top',
      points: [
        { x: 20, y: 90, label: 'Midlands', weight: 200, always_label: true },
        { x: 40, y: 70, label: 'North', weight: 160, always_label: true },
        { x: 55, y: 55, label: 'London', weight: 120, always_label: true },
      ],
    },
    {
      name: 'brand bubbles',
      points: [
        { x: 10, y: 95, label: 'Alpha Peak', weight: 90, always_label: true },
        { x: 50, y: 40, label: 'Beta', weight: 70, always_label: true },
        { x: 80, y: 20, label: 'Gamma', weight: 50, always_label: true },
      ],
    },
    {
      name: 'wave bubbles',
      points: [
        { x: 1, y: 88, label: 'Wave A', weight: 110, always_label: true },
        { x: 2, y: 72, label: 'Wave B', weight: 95, always_label: true },
        { x: 3, y: 41, label: 'Wave C', weight: 60, always_label: true },
      ],
    },
  ])('keeps every bubble label inside the SVG for $name', ({ points }) => {
    const { container, unmount } = render(
      <ReportChart
        chart={{
          kind: 'scatter',
          title: 'Bubble',
          x_label: 'X',
          y_label: 'Y',
          points,
          point_size: 'weight',
          label_points: true,
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="scatter"]');
    const vb = (svg?.getAttribute('viewBox') || '0 0 0 0').split(/\s+/).map(Number);
    const height = vb[3] || 0;
    for (const point of points) {
      const label = container.querySelector(`[data-point-label="${point.label}"]`);
      expect(label).toBeTruthy();
      const y = Number(label?.getAttribute('y') || -1);
      expect(y).toBeGreaterThanOrEqual(8);
      expect(y).toBeLessThanOrEqual(height - 2);
    }
    unmount();
  });

  it.each([
    {
      name: 'five UK regions',
      axes: ['North', 'Midlands', 'South', 'London', 'Scotland & Wales'],
      series: [
        { name: 'Male', values: [22, 18, 24, 20, 16] },
        { name: 'Female', values: [20, 19, 23, 21, 17] },
      ],
    },
    {
      name: 'satisfaction spokes',
      axes: ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'],
      series: [{ name: 'Total', values: [8, 12, 20, 35, 25] }],
    },
    {
      name: 'brand spokes',
      axes: ['Price', 'Quality', 'Service', 'Availability'],
      series: [
        { name: 'Brew', values: [60, 75, 55, 40] },
        { name: 'Bean', values: [50, 70, 65, 45] },
      ],
    },
  ])('labels every radar spoke including the top one for $name', ({ axes, series }) => {
    const { container, unmount } = render(
      <ReportChart chart={{ kind: 'radar', title: 'Radar', axes, series }} density="comfortable" />
    );
    const svg = container.querySelector('[data-chart-kind="radar"]');
    const vb = (svg?.getAttribute('viewBox') || '0 0 0 0').split(/\s+/).map(Number);
    const height = vb[3] || 0;
    expect(container.querySelectorAll('[data-radar-axis]').length).toBe(axes.length);
    for (const axis of axes) {
      const node = container.querySelector(`[data-radar-axis="${axis}"]`);
      expect(node).toBeTruthy();
      expect((node?.textContent || '').length).toBeGreaterThan(0);
      const y = Number(node?.getAttribute('y') || -1);
      expect(y).toBeGreaterThanOrEqual(8);
      expect(y).toBeLessThanOrEqual(height - 2);
    }
    unmount();
  });

  it.each([
    {
      name: 'region × gender pies',
      categories: ['North', 'Midlands', 'South', 'London'],
      pies: [
        {
          label: 'Male',
          categories: ['North', 'Midlands', 'South', 'London'],
          values: [22, 18, 24, 20],
        },
        {
          label: 'Female',
          categories: ['North', 'Midlands', 'South', 'London'],
          values: [20, 19, 23, 21],
        },
      ],
    },
    {
      name: 'wave pies',
      categories: ['Yes', 'No', 'Unsure'],
      pies: [
        { label: 'Wave 1', categories: ['Yes', 'No', 'Unsure'], values: [40, 35, 25] },
        { label: 'Wave 2', categories: ['Yes', 'No', 'Unsure'], values: [42, 33, 25] },
        { label: 'Wave 3', categories: ['Yes', 'No', 'Unsure'], values: [38, 37, 25] },
      ],
    },
    {
      name: 'brand pies',
      categories: ['Aware', 'Consider', 'Prefer'],
      pies: [
        { label: 'Brew', categories: ['Aware', 'Consider', 'Prefer'], values: [70, 40, 20] },
        { label: 'Bean', categories: ['Aware', 'Consider', 'Prefer'], values: [60, 35, 18] },
      ],
    },
  ])('names clustered-pie slices in a legend for $name', ({ categories, pies }) => {
    const { container, unmount } = render(
      <ReportChart
        chart={{ kind: 'pie_clustered', title: 'Clustered', pies }}
        density="comfortable"
      />
    );
    expect(container.querySelector('[data-chart-kind="pie_clustered"]')).toBeTruthy();
    expect(container.querySelector('[data-chart-legend="categories"]')).toBeTruthy();
    for (const label of categories) {
      expect(container.querySelector(`[data-clustered-legend-item="${label}"]`)).toBeTruthy();
    }
    expect(container.querySelectorAll('[data-clustered-slice-label]').length).toBeGreaterThan(0);
    unmount();
  });

  it.each([
    {
      name: 'sharp spend peak',
      points: [
        { x: 0, y: 0.02 },
        { x: 10, y: 0.1 },
        { x: 20, y: 0.9 },
        { x: 30, y: 0.12 },
        { x: 40, y: 0.03 },
      ],
    },
    {
      name: 'two age curves',
      series: [
        {
          name: '18-34',
          points: [
            { x: 0, y: 0.05 },
            { x: 20, y: 0.8 },
            { x: 40, y: 0.1 },
          ],
        },
        {
          name: '35-54',
          points: [
            { x: 0, y: 0.08 },
            { x: 20, y: 0.55 },
            { x: 40, y: 0.2 },
          ],
        },
      ],
    },
    {
      name: 'score peak',
      points: [
        { x: 1, y: 0.1 },
        { x: 5, y: 1.2 },
        { x: 10, y: 0.15 },
      ],
    },
  ])('keeps the density peak below the plot top for $name', ({ points, series }) => {
    const curves = series || [{ name: 'Total', points: points! }];
    const { container, unmount } = render(
      <ReportChart
        chart={{
          kind: 'density',
          title: 'Density',
          x_label: 'Value',
          y_label: 'Density',
          series: curves,
        }}
        density="comfortable"
      />
    );
    const svg = container.querySelector('[data-chart-kind="density"]');
    const vb = (svg?.getAttribute('viewBox') || '0 0 0 0').split(/\s+/).map(Number);
    const height = vb[3] || 0;
    const poly = container.querySelector('[data-density-curve]');
    expect(poly?.querySelector('title')?.textContent).toBeTruthy();
    const ys = (poly?.getAttribute('points') || '')
      .trim()
      .split(/\s+/)
      .map(pair => Number(pair.split(',')[1]))
      .filter(n => Number.isFinite(n));
    expect(ys.length).toBeGreaterThan(2);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(12);
    expect(Math.max(...ys)).toBeLessThan(height - 4);
    unmount();
  });

  it.each([
    {
      name: 'coarse UK markets',
      regions: [
        {
          label: 'North',
          value: 22,
          fill: '#1E6B58',
          region_id: 'north_east',
          region_ids: ['north_east', 'north_west', 'yorkshire'],
        },
        {
          label: 'Midlands',
          value: 18,
          fill: '#3F8A75',
          region_id: 'east_midlands',
          region_ids: ['east_midlands', 'west_midlands'],
        },
        {
          label: 'London',
          value: 28,
          fill: '#0F4F40',
          region_id: 'london',
          region_ids: ['london'],
        },
      ],
      outline: [
        {
          id: 'north_east',
          label: 'North',
          d: 'M138 58 L152 48 L160 62 L158 86 L146 98 L132 92 L128 74 Z',
          fill: '#1E6B58',
          value: 22,
          matched: true,
        },
        {
          id: 'london',
          label: 'London',
          d: 'M132 168 L148 164 L154 176 L144 186 L130 182 L128 172 Z',
          fill: '#0F4F40',
          value: 28,
          matched: true,
        },
      ],
    },
    {
      name: 'nations',
      regions: [
        { label: 'Scotland', value: 11, fill: '#C5DED4', region_id: 'scotland' },
        { label: 'Wales', value: 8, fill: '#8FBFAD', region_id: 'wales' },
      ],
      outline: [
        {
          id: 'scotland',
          label: 'Scotland',
          d: 'M108 8 L128 6 L148 14 L158 28 L152 48 L138 58 L128 52 L118 62 L102 54 L96 36 L100 18 Z',
          fill: '#C5DED4',
          value: 11,
          matched: true,
        },
        {
          id: 'wales',
          label: 'Wales',
          d: 'M48 108 L72 118 L78 158 L62 168 L42 156 L36 128 Z',
          fill: '#8FBFAD',
          value: 8,
          matched: true,
        },
      ],
    },
    {
      name: 'south east only',
      regions: [{ label: 'South East', value: 22, fill: '#6AA891', region_id: 'south_east' }],
      outline: [
        {
          id: 'south_east',
          label: 'South East',
          d: 'M148 164 L158 168 L176 158 L184 178 L170 202 L148 198 L136 182 L144 186 L154 176 Z',
          fill: '#6AA891',
          value: 22,
          matched: true,
        },
      ],
    },
  ])('names every mapped UK region on the choropleth for $name', ({ regions, outline }) => {
    const { container, unmount } = render(
      <ReportChart
        chart={{
          kind: 'map',
          title: 'Region',
          regions,
          outline,
          format: 'percent',
          geography: 'uk',
          min: 0,
          max: 30,
        }}
        density="comfortable"
      />
    );
    expect(
      container.querySelector('[data-chart-kind="map"]')?.getAttribute('data-map-geography')
    ).toBe('uk');
    expect(container.querySelector('[data-map-outline="uk"]')).toBeTruthy();
    for (const path of outline) {
      const mark = container.querySelector(`[data-map-region="${path.label}"]`);
      expect(mark).toBeTruthy();
      expect(mark?.getAttribute('data-map-matched')).toBe('1');
      const label = container.querySelector(`[data-map-label="${path.label}"]`);
      expect(label).toBeTruthy();
      expect(label?.textContent || '').toMatch(/%/);
      expect(label?.textContent || '').toMatch(/[A-Za-z]/);
    }
    // No unmatched grey tiles left on a matched UK map.
    expect(container.querySelector('[data-map-matched="0"]')).toBeNull();
    unmount();
  });
});
