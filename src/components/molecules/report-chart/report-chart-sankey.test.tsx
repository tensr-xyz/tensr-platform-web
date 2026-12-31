/**
 * TEN-170 C1: Sankey labels fully readable + routing-check (asked → answered).
 * Entry point: ReportChart (Tables → Chart → Sankey).
 */
import { render } from '@testing-library/react';
import { ReportChart } from './index';
import { sankeyHoverText, sankeyStageLabels } from './report-chart-sankey';
import { sankeyFromBannerSeries } from '@/lib/chart-banner-specialists';
import type { BannerChartSeries } from '@/lib/flow-survey';

function coffeeVisitSatisfactionChart() {
  return {
    kind: 'sankey' as const,
    title: 'Visit frequency → Satisfaction',
    source_label: 'Visit frequency',
    target_label: 'Satisfaction',
    nodes: [
      { id: 's:Less than once a month', name: 'Less than once a month' },
      { id: 's:Once a week', name: 'Once a week' },
      { id: 's:Daily', name: 'Daily' },
      { id: 't:Neither satisfied nor dissatisfied', name: 'Neither satisfied nor dissatisfied' },
      { id: 't:Very satisfied', name: 'Very satisfied' },
      { id: 't:Somewhat dissatisfied', name: 'Somewhat dissatisfied' },
    ],
    links: [
      {
        source: 's:Less than once a month',
        target: 't:Neither satisfied nor dissatisfied',
        value: 169,
      },
      { source: 's:Once a week', target: 't:Very satisfied', value: 88 },
      { source: 's:Daily', target: 't:Somewhat dissatisfied', value: 41 },
    ],
  };
}

describe('TEN-170 C1 Sankey readable labels + routing check', () => {
  it('shows full node labels and counts (no char-clip ellipsis on Coffee-shaped flows)', () => {
    const { container } = render(
      <ReportChart chart={coffeeVisitSatisfactionChart()} density="comfortable" />
    );
    const svg = container.querySelector('[data-chart-kind="sankey"]');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('data-routing-check')).toBe('asked-answered');

    // QA 13 Dec 06:20: these were cut as "Neither (169", "Very satisfie", "Less than…"
    // Labels may wrap across tspans; the full string lives on data-sankey-label.
    const labels = [...container.querySelectorAll('[data-sankey-label]')].map(
      el => el.getAttribute('data-sankey-label') || ''
    );
    expect(labels).toEqual(
      expect.arrayContaining([
        'Neither satisfied nor dissatisfied (169)',
        'Very satisfied (88)',
        'Less than once a month (169)',
      ])
    );
    expect(labels.join('|')).not.toMatch(/Less than…|Very satisfie[^d]|Neither \(169[^)]/);
  });

  it('renders Asked → Answered routing-check stage headers', () => {
    const { container } = render(
      <ReportChart chart={coffeeVisitSatisfactionChart()} density="comfortable" />
    );
    const asked = container.querySelector('[data-sankey-stage="asked"]');
    const answered = container.querySelector('[data-sankey-stage="answered"]');
    expect(asked?.textContent).toMatch(/Asked/);
    expect(asked?.textContent).toMatch(/Visit frequency/);
    expect(answered?.textContent).toMatch(/Answered/);
    expect(answered?.textContent).toMatch(/Satisfaction/);
  });

  it.each([
    {
      name: 'explicit source/target fields',
      chart: {
        kind: 'sankey' as const,
        title: 'Flow',
        source_label: 'Screening',
        target_label: 'Follow-up',
        nodes: [
          { id: 's:Yes', name: 'Yes' },
          { id: 't:Complete', name: 'Complete' },
        ],
        links: [{ source: 's:Yes', target: 't:Complete', value: 12 }],
      },
      asked: /Asked · Screening/,
      answered: /Answered · Follow-up/,
    },
    {
      name: 'title arrow when fields omitted',
      chart: {
        kind: 'sankey' as const,
        title: 'Weighted Region → Profession (top 3 of 9 flows)',
        nodes: [
          { id: 's:North', name: 'North' },
          { id: 't:Nurse', name: 'Nurse' },
        ],
        links: [{ source: 's:North', target: 't:Nurse', value: 5 }],
      },
      asked: /Asked · Region/,
      answered: /Answered · Profession/,
    },
    {
      name: 'generic Asked/Answered when no labels',
      chart: {
        kind: 'sankey' as const,
        title: 'Flows',
        nodes: [
          { id: 's:A', name: 'A' },
          { id: 't:B', name: 'B' },
        ],
        links: [{ source: 's:A', target: 't:B', value: 2 }],
      },
      asked: /^Asked$/,
      answered: /^Answered$/,
    },
  ])('routing stages: $name', ({ chart, asked, answered }) => {
    const { container } = render(<ReportChart chart={chart} density="compact" />);
    expect(container.querySelector('[data-routing-check="asked-answered"]')).toBeTruthy();
    expect(container.querySelector('[data-sankey-stage="asked"]')?.textContent).toMatch(asked);
    expect(container.querySelector('[data-sankey-stage="answered"]')?.textContent).toMatch(
      answered
    );
  });

  it('wraps long labels inside the gutter instead of clipping mid-word at the edge', () => {
    const longLeft = 'Respondents who visit less than once a month on average across all stores';
    const longRight = 'Neither satisfied nor dissatisfied with the most recent visit overall';
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'sankey',
          title: 'Usage → Rating',
          source_label: 'Usage',
          target_label: 'Rating',
          nodes: [
            { id: `s:${longLeft}`, name: longLeft },
            { id: `t:${longRight}`, name: longRight },
          ],
          links: [{ source: `s:${longLeft}`, target: `t:${longRight}`, value: 42 }],
        }}
        density="comfortable"
      />
    );
    const labels = [...container.querySelectorAll('[data-sankey-label]')].map(
      el => el.getAttribute('data-sankey-label') || ''
    );
    expect(labels.some(t => t.includes(longLeft) && t.includes('(42)'))).toBe(true);
    expect(labels.some(t => t.includes(longRight) && t.includes('(42)'))).toBe(true);
    // No mid-word ellipsis stump of the kind QA saw ("Less than…", "Very satisfie").
    expect(labels.join('|')).not.toMatch(/…/);
  });

  it('banner converter sets routing labels from Visit → Satisfaction title', () => {
    const series: BannerChartSeries[] = [
      {
        label: 'Less than once a month',
        values: [
          { name: 'Very satisfied', value: 10, n: 10 },
          { name: 'Neither satisfied nor dissatisfied', value: 20, n: 20 },
        ],
      },
      {
        label: 'Daily',
        values: [
          { name: 'Very satisfied', value: 30, n: 30 },
          { name: 'Neither satisfied nor dissatisfied', value: 5, n: 5 },
        ],
      },
    ];
    const chart = sankeyFromBannerSeries(series, {
      title: 'Visit frequency → Satisfaction',
    });
    expect(chart?.kind).toBe('sankey');
    if (chart?.kind !== 'sankey') return;
    expect(chart.source_label).toMatch(/Visit frequency/i);
    expect(chart.target_label).toMatch(/Satisfaction/i);
    const stages = sankeyStageLabels(chart);
    expect(stages.source).toMatch(/Visit frequency/i);
    expect(stages.target).toMatch(/Satisfaction/i);
  });

  it.each([
    {
      nodes: [
        { id: 's:Alpha', name: 'Alpha' },
        { id: 's:Beta', name: 'Beta' },
        { id: 't:Quiet answer', name: 'Quiet answer' },
        { id: 't:Loud answer', name: 'Loud answer' },
      ],
      links: [
        { source: 's:Alpha', target: 't:Quiet answer', value: 12 },
        { source: 's:Alpha', target: 't:Loud answer', value: 5 },
        { source: 's:Beta', target: 't:Quiet answer', value: 7 },
      ],
      node: 'Alpha: 17 · n 17',
      flow: 'Alpha → Quiet answer: 12 · n 12',
    },
    {
      nodes: [
        { id: 's:North depot', name: 'North depot' },
        { id: 't:Returned', name: 'Returned' },
      ],
      links: [{ source: 's:North depot', target: 't:Returned', value: 3.5 }],
      node: 'North depot: 3.5 · n 3.5',
      flow: 'North depot → Returned: 3.5 · n 3.5',
    },
  ])('puts the label, value and n on each Sankey hover (%#)', ({ nodes, links, node, flow }) => {
    const { container } = render(
      <ReportChart
        chart={{
          kind: 'sankey',
          title: 'Stage → Outcome',
          source_label: 'Stage',
          target_label: 'Outcome',
          nodes,
          links,
        }}
        density="comfortable"
      />
    );
    const titles = [...container.querySelectorAll('[data-chart-kind="sankey"] title')].map(
      el => el.textContent || ''
    );
    expect(titles).toEqual(expect.arrayContaining([node, flow]));
    for (const title of titles) {
      expect(title).toMatch(/: .+ · n [\d,.]+$/);
    }
    expect(sankeyHoverText('Alpha', 17)).toBe('Alpha: 17 · n 17');
  });

  it('fails-if unsuitable: single-column table still blocked for Sankey', () => {
    const series: BannerChartSeries[] = [
      { label: 'Only row', values: [{ name: 'Total', value: 100, n: 100 }] },
    ];
    // specialistKindsBlockedReason is covered elsewhere; converter returns null.
    expect(sankeyFromBannerSeries(series)).toBeNull();
  });
});
