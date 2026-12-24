/**
 * TEN-170 QA 17 Dec 18:30: Tables → Chart on Coffee T72 (satisfaction × Region)
 * and the suitable tables the ticket names. Each case is the failure QA saw.
 */
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { useState } from 'react';
import JSZip from 'jszip';
import { TableBars } from '@/components/flow/table-bars';
import { ReportChart } from '@/components/molecules/report-chart';
import { apiClient } from '@/lib/api-client';
import {
  BANNER_CHART_KINDS,
  chartFromBannerSeries,
  type BannerChartKind,
  type BannerChartSeries,
} from '@/lib/flow-survey';
import { specialistKindsBlockedReason, vennFromBannerSeries } from '@/lib/chart-banner-specialists';

jest.mock('@/lib/api-client', () => ({
  apiClient: {
    datasets: {
      chartData: jest.fn(),
    },
  },
}));

const REGIONS = ['North', 'Midlands', 'South', 'London', 'Scotland & Wales'];

/** T72 satisfaction × Region. Single-choice rows sum to 100 in every column. */
const satisfactionByRegion: BannerChartSeries[] = [
  ['Very dissatisfied', [6, 5, 7, 4, 8]],
  ['Dissatisfied', [12, 11, 10, 9, 13]],
  ['Neither satisfied nor dissatisfied', [22, 20, 21, 18, 19]],
  ['Satisfied', [38, 40, 36, 42, 35]],
  ['Very satisfied', [22, 24, 26, 27, 25]],
].map(([label, values]) => ({
  label: String(label),
  valueKind: 'percent' as const,
  values: REGIONS.map((name, index) => ({
    name,
    value: (values as number[])[index]!,
    n: (values as number[])[index]! * 4,
    columnBase: 400,
  })),
}));

function bitset(bits: number[]): string {
  let value = 0;
  bits.forEach((on, index) => {
    if (on) value |= 1 << index;
  });
  const bytes = Math.max(1, Math.ceil(bits.length / 8));
  const raw = Buffer.alloc(bytes);
  for (let i = 0; i < bytes; i += 1) raw[i] = (value >> (8 * i)) & 0xff;
  return raw.toString('base64');
}

/** Three brand-awareness sets. Respondent bits make the real overlaps, not independence. */
function brandsAware(): BannerChartSeries[] {
  // 8 respondents. A: 0-4 (5), B: 2-5 (4), C: 4-6 (3). A∩B = {2,3,4} = 3.
  const sets: [string, number[]][] = [
    ['Brew & Co', [1, 1, 1, 1, 1, 0, 0, 0]],
    ['Daily Grind', [0, 0, 1, 1, 1, 1, 0, 0]],
    ['Bean There', [0, 0, 0, 0, 1, 1, 1, 0]],
  ];
  return sets.map(([label, bits]) => ({
    label,
    valueKind: 'percent' as const,
    values: [
      {
        name: 'Total',
        value: (bits.reduce((sum, bit) => sum + bit, 0) / bits.length) * 100,
        n: bits.reduce((sum, bit) => sum + bit, 0),
        columnBase: bits.length,
        bitset: bitset(bits),
      },
    ],
  }));
}

const waveBrands: BannerChartSeries[] = [
  ['Brew & Co', [40, 44, 48]],
  ['Daily Grind', [30, 28, 33]],
  ['Bean There', [18, 22, 25]],
].map(([label, values]) => ({
  label: String(label),
  values: ['Wave 1', 'Wave 2', 'Wave 3'].map((name, index) => ({
    name,
    value: (values as number[])[index]!,
    n: (values as number[])[index]!,
  })),
}));

describe('TEN-170 QA 17 Dec chart picker', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('C2: does not offer Venn for single-choice satisfaction, and draws no overlap', () => {
    render(<TableBars series={satisfactionByRegion} title="Satisfaction by Region" />);
    const venn = screen.getByRole('button', { name: 'Venn' });
    expect(venn).toBeDisabled();
    expect(venn.getAttribute('title') || '').toMatch(/multi-select|overlap/i);
    expect(specialistKindsBlockedReason(satisfactionByRegion, 'venn')).toMatch(
      /multi-select|overlap/i
    );
    const chart = vennFromBannerSeries(satisfactionByRegion);
    if (chart?.kind === 'venn') {
      expect(chart.regions.both).toBe(0);
    } else {
      expect(chart).toBeNull();
    }
  });

  it('C2: Venn of three brand-awareness sets draws the real overlaps', () => {
    const series = brandsAware();
    render(<TableBars series={series} title="Brands aware" />);
    expect(screen.getByRole('button', { name: 'Venn' })).not.toBeDisabled();
    const chart = vennFromBannerSeries(series);
    expect(chart?.kind).toBe('venn');
    if (chart?.kind !== 'venn') return;
    expect(chart.sets.map(set => set.label)).toEqual(['Brew & Co', 'Daily Grind', 'Bean There']);
    // Real counts from the respondent bits, not |A|·|B|/N.
    expect(chart.regions.abc).toBe(1);
    expect(chart.regions.only_ab).toBe(2);
    expect(chart.regions.only_a).toBe(2);
    expect(chart.regions.neither).toBe(1);
    const independenceBoth = (5 * 4) / 8;
    expect(chart.regions.both).not.toBeCloseTo(independenceBoth, 5);
  });

  it('C4/C8: time charts stay off when neither banner nor stub is a date or wave', () => {
    render(<TableBars series={satisfactionByRegion} title="Satisfaction by Region" />);
    for (const label of ['Bump', 'Stream', 'Sparklines', 'Time Window', 'Bar Race']) {
      const button = screen.getByRole('button', { name: label });
      expect(button).toBeDisabled();
      expect(button.getAttribute('title') || '').toMatch(/date|wave/i);
    }
    const bump = chartFromBannerSeries(satisfactionByRegion, 'bump');
    if (bump?.kind === 'bump') {
      expect(bump.periods).not.toEqual(REGIONS);
    }
  });

  it('C4/C8: time charts are offered when the banner is a wave, and Bump uses those waves', () => {
    render(<TableBars series={waveBrands} title="Brand awareness by wave" />);
    for (const label of ['Bump', 'Stream', 'Sparklines', 'Time Window', 'Bar Race']) {
      expect(screen.getByRole('button', { name: label })).not.toBeDisabled();
    }
    fireEvent.click(screen.getByRole('button', { name: 'Bump' }));
    const bump = chartFromBannerSeries(waveBrands, 'bump');
    expect(bump?.kind).toBe('bump');
    if (bump?.kind !== 'bump') return;
    expect(bump.periods).toEqual(['Wave 1', 'Wave 2', 'Wave 3']);
  });

  it('C3: palm keeps satisfaction labels and the Region legend readable', () => {
    const chart = chartFromBannerSeries(satisfactionByRegion, 'palm', {
      title: 'Satisfaction by Region',
    });
    expect(chart?.kind).toBe('palm');
    if (chart?.kind !== 'palm') return;
    const { container } = render(<ReportChart chart={chart} density="comfortable" />);
    const svg = container.querySelector('[data-chart-kind="palm"]');
    expect(svg).toBeTruthy();
    const text = svg?.textContent || '';
    expect(text).toContain('Very dissatisfied');
    expect(text).toContain('Neither satisfied nor dissatisfied');
    expect(text).toContain('Scotland & Wales');
    expect(text).not.toMatch(/Very dissatis…|Neither satis…|Scotland & …/);
    const viewBox = (svg?.getAttribute('viewBox') || '').split(/\s+/).map(Number);
    const height = viewBox[3] || 0;
    const legend = [...(svg?.querySelectorAll('[data-palm-legend]') || [])];
    expect(legend.length).toBe(REGIONS.length);
    for (const item of legend) {
      const y = Number(item.getAttribute('data-palm-legend-y') || 0);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(height - 4);
    }
  });

  it('C1: Sankey of visit frequency by satisfaction labels Asked and Answered', () => {
    const series: BannerChartSeries[] = [
      ['Less than once a month', [12, 8, 20]],
      ['Weekly', [30, 18, 6]],
      ['Daily', [22, 10, 4]],
    ].map(([label, values]) => ({
      label: String(label),
      values: ['Very satisfied', 'Neither satisfied nor dissatisfied', 'Dissatisfied'].map(
        (name, index) => ({
          name,
          value: (values as number[])[index]!,
          n: (values as number[])[index]!,
        })
      ),
    }));
    const chart = chartFromBannerSeries(series, 'sankey', {
      title: 'Visit frequency → Satisfaction',
    });
    expect(chart?.kind).toBe('sankey');
    if (chart?.kind !== 'sankey') return;
    expect(chart.source_label).toMatch(/Visit frequency/i);
    expect(chart.target_label).toMatch(/Satisfaction/i);
    const { container } = render(<ReportChart chart={chart} density="comfortable" />);
    expect(container.querySelector('[data-sankey-stage="asked"]')?.textContent).toMatch(
      /Asked · Visit frequency/
    );
    expect(container.querySelector('[data-sankey-stage="answered"]')?.textContent).toMatch(
      /Answered · Satisfaction/
    );
    expect(container.textContent || '').toMatch(/Daily/);
  });

  it('C7: the picker lists Labelled Scatter and Labelled Bubble', () => {
    const labels = BANNER_CHART_KINDS.map(item => item.label);
    expect(labels).toContain('Labelled Scatter');
    expect(labels).toContain('Labelled Bubble');
    render(<TableBars series={satisfactionByRegion} />);
    expect(screen.getByRole('button', { name: 'Labelled Scatter' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Labelled Bubble' })).toBeTruthy();
  });

  it('C7: a correspondence-style map with 15 labels draws them without overlap', () => {
    const points = Array.from({ length: 15 }, (_, index) => ({
      x: (index % 5) * 1.4 - 2.8,
      y: Math.floor(index / 5) * 1.2 - 1.2,
      label: `Category ${index + 1}`,
      always_label: true as const,
    }));
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'scatter',
          title: 'Correspondence map',
          x_label: 'Dim 1',
          y_label: 'Dim 2',
          label_points: true,
          points,
        }}
        density="comfortable"
      />
    );
    const labels = [...container.querySelectorAll('[data-point-label]')];
    expect(labels.map(node => node.getAttribute('data-point-label')).sort()).toEqual(
      points.map(point => point.label).sort()
    );
    const boxes = labels.map(node => {
      const x = Number(node.getAttribute('x') || 0);
      const y = Number(node.getAttribute('y') || 0);
      const text = node.textContent || '';
      const width = text.length * 6.2;
      const anchor = node.getAttribute('text-anchor') || 'start';
      const left = anchor === 'end' ? x - width : anchor === 'middle' ? x - width / 2 : x;
      return { left, right: left + width, top: y - 10, bottom: y + 2 };
    });
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlap =
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        expect(overlap).toBe(false);
      }
    }
  });

  it('C7: Labelled Bubble sizes points by the table base', () => {
    const scatter = chartFromBannerSeries(satisfactionByRegion, 'labelled_scatter', {
      title: 'Satisfaction',
    });
    const bubble = chartFromBannerSeries(satisfactionByRegion, 'labelled_bubble', {
      title: 'Satisfaction',
    });
    expect(scatter?.kind).toBe('scatter');
    expect(bubble?.kind).toBe('scatter');
    if (scatter?.kind !== 'scatter' || bubble?.kind !== 'scatter') return;
    expect(scatter.point_size).toBeUndefined();
    expect(bubble.point_size).toBe('weight');
    const { container } = render(<ReportChart chart={bubble} density="comfortable" />);
    expect(container.querySelector('[data-point-size="weight"]')).toBeTruthy();
  });

  it('reload: the chosen specialist chart is still selected after the table chart remounts', () => {
    const key = 'table:ten-170-reload';
    window.localStorage.removeItem(`tensr-chart-view:${key}`);
    const first = render(
      <TableBars series={satisfactionByRegion} title="Satisfaction by Region" settingsKey={key} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sankey' }));
    expect(screen.getByRole('button', { name: 'Sankey' })).toHaveAttribute('data-active', 'true');
    first.unmount();
    render(
      <TableBars series={satisfactionByRegion} title="Satisfaction by Region" settingsKey={key} />
    );
    expect(screen.getByRole('button', { name: 'Sankey' })).toHaveAttribute('data-active', 'true');
  });

  it('reload: Tables keeps Sankey when the parent owns the chart type', () => {
    const key = 'table:ten-170-reload-parent';
    window.localStorage.removeItem(`tensr-chart-view:${key}`);
    function Harness() {
      const [kind, setKind] = useState<BannerChartKind>('bar');
      return (
        <TableBars
          series={satisfactionByRegion}
          title="T72 · Satisfaction by Region"
          settingsKey={key}
          chartKind={kind}
          onChartKindChange={setKind}
        />
      );
    }
    const first = render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Sankey' }));
    expect(screen.getByRole('button', { name: 'Sankey' })).toHaveAttribute('data-active', 'true');
    first.unmount();
    render(<Harness />);
    expect(screen.getByRole('button', { name: 'Sankey' })).toHaveAttribute('data-active', 'true');
  });

  it('C1: a Visit frequency by Satisfaction table labels the routing check', () => {
    const series: BannerChartSeries[] = [
      ['Less than once a month', [12, 8, 20]],
      ['Weekly', [30, 18, 6]],
      ['Daily', [22, 10, 4]],
    ].map(([label, values]) => ({
      label: String(label),
      values: ['Very satisfied', 'Neither satisfied nor dissatisfied', 'Dissatisfied'].map(
        (name, index) => ({
          name,
          value: (values as number[])[index]!,
          n: (values as number[])[index]!,
        })
      ),
    }));
    const chart = chartFromBannerSeries(series, 'sankey', {
      title: 'T72 · Visit frequency by Satisfaction',
      axisLabel: 'Visit frequency',
    });
    expect(chart?.kind).toBe('sankey');
    if (chart?.kind !== 'sankey') return;
    expect(chart.source_label).toMatch(/Visit frequency/i);
    expect(chart.target_label).toMatch(/Satisfaction/i);
    const { container } = render(<ReportChart chart={chart} density="comfortable" />);
    expect(container.querySelector('[data-sankey-stage="asked"]')?.textContent).toMatch(
      /Asked · .*Visit frequency/
    );
    expect(container.querySelector('[data-sankey-stage="answered"]')?.textContent).toMatch(
      /Answered · Satisfaction/
    );
  });

  it('C2: a slim brands-aware table asks chart-data for the real three-set overlaps', async () => {
    const series: BannerChartSeries[] = [
      ['Brew & Co', 62, 'aware_brew'],
      ['Daily Grind', 51, 'aware_grind'],
      ['Bean There', 44, 'aware_bean'],
    ].map(([label, value, column]) => ({
      label: String(label),
      column: String(column),
      valueKind: 'percent' as const,
      values: [{ name: 'Total', value: Number(value), n: Number(value), columnBase: 100 }],
    }));
    (apiClient.datasets.chartData as jest.Mock).mockResolvedValue({
      chart: {
        kind: 'venn',
        title: 'Overlap',
        sets: [
          { label: 'Brew & Co', value: 5, cx: -0.5, cy: -0.3, r: 1 },
          { label: 'Daily Grind', value: 4, cx: 0.5, cy: -0.3, r: 0.9 },
          { label: 'Bean There', value: 3, cx: 0, cy: 0.5, r: 0.8 },
        ],
        regions: {
          only_a: 2,
          only_b: 1,
          only_c: 1,
          only_ab: 2,
          only_ac: 0,
          only_bc: 1,
          abc: 1,
          both: 3,
          neither: 1,
        },
      },
    });
    render(<TableBars series={series} title="Brands aware" datasetId="coffee-qa" />);
    expect(screen.getByRole('button', { name: 'Venn' })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Venn' }));
    await waitFor(() => {
      expect(apiClient.datasets.chartData).toHaveBeenCalledWith(
        'coffee-qa',
        expect.objectContaining({
          kind: 'venn',
          x: 'aware_brew',
          y: 'aware_grind',
          attribute_columns: ['aware_bean'],
        })
      );
    });
    await waitFor(() => {
      expect(document.querySelector('[data-venn-region="abc"]')?.textContent).toBe('1');
    });
  });

  it('C5: brand funnel pyramid, Likert diverging and Mekko render from the open table', () => {
    const funnel: BannerChartSeries[] = [
      ['Heard of', [80, 70]],
      ['Tried', [45, 40]],
      ['Buy regularly', [22, 18]],
    ].map(([label, values]) => ({
      label: String(label),
      values: ['Brew & Co', 'Daily Grind'].map((name, index) => ({
        name,
        value: (values as number[])[index]!,
        n: (values as number[])[index]!,
      })),
    }));
    const pyramid = chartFromBannerSeries(funnel, 'pyramid', { title: 'Brand funnel' });
    expect(pyramid?.kind).toBe('pyramid');
    if (pyramid?.kind === 'pyramid') {
      expect(pyramid.bands.every(band => band.value > 0)).toBe(true);
    }
    const mekko = chartFromBannerSeries(satisfactionByRegion, 'mekko', {
      title: 'Satisfaction by Region',
    });
    expect(mekko?.kind).toBe('mekko');
    const diverging = chartFromBannerSeries(satisfactionByRegion, 'diverging', {
      title: 'Satisfaction by Region',
    });
    expect(diverging?.kind).toBe('bar_diverging');
    const { container } = render(<ReportChart chart={diverging!} density="comfortable" />);
    expect(container.textContent || '').toMatch(/Neither satisfied nor dissatisfied/);
  });

  it('C6: Spend by Region draws a bean, a 2D histogram and a categorised histogram', () => {
    const spend: BannerChartSeries[] = [
      ['10', [12, 8, 5]],
      ['25', [18, 14, 11]],
      ['40', [9, 22, 16]],
      ['60', [5, 11, 8]],
    ].map(([label, values]) => ({
      label: String(label),
      values: ['North', 'Midlands', 'South'].map((name, index) => ({
        name,
        value: (values as number[])[index]!,
        n: (values as number[])[index]!,
      })),
    }));
    for (const kind of ['bean', 'histogram_2d', 'categorised_histogram'] as const) {
      const chart = chartFromBannerSeries(spend, kind, { title: 'Spend by Region' });
      expect(chart?.kind).toBe(kind);
      const { container } = render(<ReportChart chart={chart!} density="comfortable" />);
      expect(container.querySelector(`[data-chart-kind="${kind}"]`)).toBeTruthy();
    }
  });

  it('C4: the time window moves when the end handle is dragged', () => {
    const chart = chartFromBannerSeries(waveBrands, 'time_window', {
      title: 'Brand awareness by wave',
    });
    expect(chart?.kind).toBe('time_window');
    if (chart?.kind !== 'time_window') return;
    const { container } = render(<ReportChart chart={chart} density="comfortable" />);
    const root = container.querySelector('[data-chart-kind="time_window"]');
    const svg = root?.querySelector('svg');
    const handle = container.querySelector('[data-time-window-handle="end"]');
    expect(handle).toBeTruthy();
    const before = root?.getAttribute('data-time-window');
    Object.defineProperty(svg, 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, width: 560, height: 280, right: 560, bottom: 280 }),
    });
    fireEvent.pointerDown(handle!, { clientX: 540, pointerId: 1 });
    fireEvent.pointerMove(svg!, { clientX: 280, pointerId: 1 });
    fireEvent.pointerUp(svg!, { pointerId: 1 });
    expect(root?.getAttribute('data-time-window')).not.toBe(before);
  });

  it('C8: Bar Race plays through the waves', () => {
    jest.useFakeTimers();
    const chart = chartFromBannerSeries(waveBrands, 'bar_race', {
      title: 'Brand awareness by wave',
    });
    expect(chart?.kind).toBe('bar_race');
    if (chart?.kind !== 'bar_race') return;
    const { container } = render(<ReportChart chart={chart} density="comfortable" />);
    const root = container.querySelector('[data-chart-kind="bar_race"]');
    expect(root?.getAttribute('data-bar-race-period')).toBe('Wave 1');
    fireEvent.click(screen.getByRole('button', { name: 'Play race' }));
    act(() => {
      jest.advanceTimersByTime(700);
    });
    expect(root?.getAttribute('data-bar-race-period')).toBe('Wave 2');
  });

  it('PPTX: the open specialist chart drawing is in the PowerPoint file', async () => {
    const chart = chartFromBannerSeries(satisfactionByRegion, 'sankey', {
      title: 'T72 · Satisfaction by Region',
      axisLabel: 'Satisfaction',
    });
    expect(chart?.kind).toBe('sankey');
    if (chart?.kind !== 'sankey') return;
    const { container } = render(
      <TableBars series={satisfactionByRegion} title="Satisfaction by Region" />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sankey' }));
    const openChart = container.querySelector('svg[data-chart-kind="sankey"]');
    expect(openChart).toBeTruthy();
    const blobs: Blob[] = [];
    const createObjectURL = URL.createObjectURL;
    const revokeObjectURL = URL.revokeObjectURL;
    const click = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      blobs.push(blob as Blob);
      return 'blob:ten-170-chart';
    };
    URL.revokeObjectURL = () => undefined;
    HTMLAnchorElement.prototype.click = () => undefined;
    try {
      fireEvent.click(screen.getByRole('button', { name: 'PowerPoint' }));
      await waitFor(() => expect(blobs.length).toBe(1));
    } finally {
      URL.createObjectURL = createObjectURL;
      URL.revokeObjectURL = revokeObjectURL;
      HTMLAnchorElement.prototype.click = click;
    }
    const zip = await JSZip.loadAsync(blobs[0]!);
    const slide = await zip.file('ppt/slides/slide1.xml')!.async('string');
    expect(slide).toContain('<p:pic>');
    expect(slide).toContain('Chart kind: sankey');
    const svgPart = zip.file('ppt/media/chart.svg');
    const pngPart = zip.file('ppt/media/chart.png');
    expect(svgPart || pngPart).toBeTruthy();
    if (svgPart) {
      const drawing = await svgPart.async('string');
      expect(drawing).toContain('data-chart-kind="sankey"');
      expect(drawing).toMatch(/Asked ·/);
      expect(drawing).toMatch(/Satisfied|Region/);
    } else {
      const png = await pngPart!.async('uint8array');
      expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    }
  });
});
