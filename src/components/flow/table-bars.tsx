'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChoiceSelect } from '@/components/ui/select';
import { ReportChart } from '@/components/molecules/report-chart';
import {
  BANNER_CHART_KINDS,
  BANNER_CHART_SORTS,
  type BannerChartKind,
  type BannerChartSeries,
  type BannerChartSort,
  chartFromBannerSeries,
  matchHighlightLabel,
  rankedHighlightCategoryLabels,
  smallMultipleSeries,
  styleBannerChart,
} from '@/lib/flow-survey';
import { CHART_COLOURBLIND_SAFE } from '@/lib/chart-theme';

const KIND_PATH: Record<BannerChartKind, string> = {
  bar: 'M3 12V7M7 12V3M11 12V5',
  stacked: 'M3 12V8h3v4H3zm4 0V5h3v7H7zm4 0V3h3v9h-3z',
  stacked_100: 'M3 12V2h3v10H3zm4 0V2h3v10H7zm4 0V2h3v10h-3z',
  horizontal: 'M2 3h8M2 7h11M2 11h5',
  ranked: 'M2 3h11M2 7h8M2 11h5',
  line: 'M2 11l3-4 3 2 4-6',
  area: 'M2 12l3-5 3 2 4-6v9H2z',
  area_stacked: 'M2 12l3-3 3 1 4-3v5H2zM2 8l3-3 3 1 4-3',
  area_stacked_100: 'M2 12V2h10v10H2zM2 7l3-1 3 1 4-1',
  funnel: 'M2 3h10M3.5 7h7M5 11h4',
  heatmap: 'M2 2h4v4H2zM8 2h4v4H8zM2 8h4v4H2zM8 8h4v4H8z',
  pie: 'M7 2a5 5 0 1 1 0 10A5 5 0 0 1 7 2zm0 0v5l4 2',
  donut: 'M7 2a5 5 0 1 1 0 10A5 5 0 0 1 7 2zm0 2.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
};

const FILL_KINDS = new Set<BannerChartKind>([
  'area',
  'area_stacked',
  'pie',
  'donut',
  'stacked',
  'stacked_100',
  'heatmap',
]);

type PaletteMode = 'default' | 'colourblind';

/** Same banner cells as a chart, with a type picker (bar / stacked / ranked / …). */
export function TableBars({
  series,
  title = '',
  significanceNote,
  highlightAnswer,
  projectHighlight,
  axisLabel,
  onAddToReport,
}: {
  series: BannerChartSeries[];
  title?: string;
  /** Same column-letter test footnote as the table. */
  significanceNote?: string;
  /** Optional project/book highlight label for ranked charts. */
  highlightAnswer?: string;
  /**
   * The project's highlighted answer (TEN-206). Used when this table has that answer;
   * a table without it keeps the automatic top answer.
   */
  projectHighlight?: string;
  /** Names the answers axis (the question) when the table has a single column. */
  axisLabel?: string;
  onAddToReport?: () => void;
}) {
  const [kind, setKind] = useState<BannerChartKind>('bar');
  const [added, setAdded] = useState(false);
  const [palette, setPalette] = useState<PaletteMode>('default');
  const [sort, setSort] = useState<BannerChartSort>('table');
  /** null = the kind's own default (on for ranked, funnel and heatmap). */
  const [dataLabels, setDataLabels] = useState<boolean | null>(null);
  const [legend, setLegend] = useState(true);
  const [multiples, setMultiples] = useState(false);
  const panels = useMemo(() => smallMultipleSeries(series), [series]);
  const canSplit = panels.length > 1;
  const splitting = multiples && canSplit;
  const rankedLabels = useMemo(() => rankedHighlightCategoryLabels(series), [series]);
  /** The user's own pick; empty means none. */
  const [picked, setHighlight] = useState('');
  const tableAnswer = String(highlightAnswer || '').trim();
  const projectAnswer = String(matchHighlightLabel(rankedLabels, projectHighlight) || '').trim();
  // Order: the user's pick, then the table's own answer, then the project's answer (TEN-206),
  // otherwise undefined so the chart highlights its largest bar (TEN-146).
  const activeHighlight =
    kind === 'ranked'
      ? [picked, tableAnswer, projectAnswer].find(label => label && rankedLabels.includes(label))
      : undefined;
  const chartStyle = useMemo(
    () => ({
      sort,
      legend,
      ...(dataLabels === null ? {} : { dataLabels }),
    }),
    [sort, legend, dataLabels]
  );
  const chart = useMemo(
    () =>
      styleBannerChart(
        chartFromBannerSeries(series, kind, {
          title,
          significanceNote,
          highlightAnswer: activeHighlight,
          axisLabel,
        }),
        chartStyle
      ),
    [series, kind, title, significanceNote, activeHighlight, chartStyle, axisLabel]
  );
  const panelCharts = useMemo(
    () =>
      splitting
        ? panels.map(panel => ({
            label: panel.label,
            chart: styleBannerChart(
              chartFromBannerSeries(panel.series, kind, {
                title: panel.label,
                significanceNote,
                highlightAnswer: activeHighlight,
              }),
              { ...chartStyle, legend: false }
            ),
          }))
        : [],
    [splitting, panels, kind, significanceNote, activeHighlight, chartStyle]
  );
  const seriesColors =
    kind === 'ranked' || palette === 'default' ? undefined : [...CHART_COLOURBLIND_SAFE];

  return (
    <div className="table-chart">
      <div className="table-chart-head">
        <div className="chart-types" role="group" aria-label="Chart type">
          {BANNER_CHART_KINDS.map(option => (
            <Button
              key={option.value}
              className="chart-type"
              type="button"
              data-active={kind === option.value}
              aria-pressed={kind === option.value}
              onClick={() => setKind(option.value)}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path
                  d={KIND_PATH[option.value]}
                  fill={FILL_KINDS.has(option.value) ? 'currentColor' : 'none'}
                  fillOpacity={option.value === 'area' ? 0.25 : 1}
                  fillRule={option.value === 'donut' ? 'evenodd' : undefined}
                  stroke="currentColor"
                  strokeWidth={1.3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {option.label}
            </Button>
          ))}
        </div>
        <div className="table-chart-head-actions">
          {kind === 'ranked' && rankedLabels.length > 1 ? (
            <label className="table-chart-highlight">
              <span>Highlight</span>
              <ChoiceSelect
                className="flow-input"
                aria-label="Highlighted answer"
                value={
                  activeHighlight ||
                  String(
                    (chart as { highlight_category?: string } | null)?.highlight_category || ''
                  )
                }
                onValueChange={setHighlight}
                options={rankedLabels.map(label => ({ value: label, label }))}
                placeholder="Highlighted answer"
              />
            </label>
          ) : null}
          {kind !== 'ranked' ? (
            <div className="table-chart-palette" role="group" aria-label="Colour palette">
              <Button
                className="flow-btn"
                type="button"
                data-active={palette === 'default'}
                aria-pressed={palette === 'default'}
                onClick={() => setPalette('default')}
              >
                Default palette
              </Button>
              <Button
                className="flow-btn"
                type="button"
                data-active={palette === 'colourblind'}
                aria-pressed={palette === 'colourblind'}
                onClick={() => setPalette('colourblind')}
              >
                Colourblind-safe
              </Button>
            </div>
          ) : null}
          {onAddToReport ? (
            <Button
              className="flow-btn"
              type="button"
              onClick={() => {
                onAddToReport();
                setAdded(true);
              }}
            >
              {added ? 'In report' : 'Add to report'}
            </Button>
          ) : null}
        </div>
      </div>
      <div className="table-chart-tools" role="group" aria-label="Chart styling">
        <label className="table-chart-highlight">
          <span>Order</span>
          <ChoiceSelect
            className="flow-input"
            aria-label="Chart order"
            value={sort}
            onValueChange={value => setSort(value as BannerChartSort)}
            options={BANNER_CHART_SORTS.map(option => ({
              value: option.value,
              label: option.label,
            }))}
            placeholder="Order"
          />
        </label>
        <Button
          className="flow-btn"
          type="button"
          data-active={dataLabels ?? (kind === 'ranked' || kind === 'funnel' || kind === 'heatmap')}
          aria-pressed={
            dataLabels ?? (kind === 'ranked' || kind === 'funnel' || kind === 'heatmap')
          }
          onClick={() =>
            setDataLabels(
              !(dataLabels ?? (kind === 'ranked' || kind === 'funnel' || kind === 'heatmap'))
            )
          }
        >
          Data labels
        </Button>
        <Button
          className="flow-btn"
          type="button"
          data-active={legend}
          aria-pressed={legend}
          onClick={() => setLegend(!legend)}
        >
          Legend
        </Button>
        <Button
          className="flow-btn"
          type="button"
          data-active={splitting}
          aria-pressed={splitting}
          disabled={!canSplit}
          title={canSplit ? 'One chart per group' : 'Needs two or more rows and two or more groups'}
          onClick={() => setMultiples(!multiples)}
        >
          Small multiples
        </Button>
      </div>
      {splitting ? (
        <div className="table-chart-multiples" data-small-multiples={panelCharts.length}>
          {panelCharts.map(panel =>
            panel.chart ? (
              <ReportChart
                key={panel.label}
                chart={panel.chart}
                density="inline"
                seriesColors={seriesColors}
              />
            ) : null
          )}
        </div>
      ) : chart ? (
        <ReportChart chart={chart} density="comfortable" seriesColors={seriesColors} />
      ) : null}
    </div>
  );
}
