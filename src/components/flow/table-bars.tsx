'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ReportChart } from '@/components/molecules/report-chart';
import { groupMapChartRegions } from '@/lib/chart-banner-map';
import {
  BANNER_CHART_ERROR_BARS,
  BANNER_CHART_KINDS,
  BANNER_CHART_SORTS,
  BANNER_CHART_TRENDS,
  type BannerChartConditional,
  type BannerChartErrorBars,
  type BannerChartKind,
  type BannerChartSeries,
  type BannerChartSort,
  type BannerChartTrend,
  chartAxisTitles,
  chartFromBannerSeries,
  finishBannerChart,
  matchHighlightLabel,
  rankedHighlightCategoryLabels,
  smallMultipleSeries,
} from '@/lib/flow-survey';
import {
  BANNER_CHART_CONDITIONAL,
  chartSupportsConditionalColour,
  chartSupportsEndPointLabels,
  chartSupportsSecondaryY,
} from '@/lib/chart-banner-axis-settings';
import { chartSupportsErrorBars, chartSupportsTrendLine } from '@/lib/chart-banner-overlays';
import { distributionKindsBlockedReason } from '@/lib/chart-banner-distribution';
import {
  densityKindsBlockedReason,
  mapKindsBlockedReason,
  pieKindsBlockedReason,
  shareKindsBlockedReason,
} from '@/lib/chart-banner-special';
import {
  BANNER_SPECIALIST_KINDS,
  specialistKindsBlockedReason,
  type BannerSpecialistKind,
} from '@/lib/chart-banner-specialists';
import {
  CHART_LABEL_DECIMALS,
  CHART_LABEL_POSITIONS,
  type ChartDataLabelDecimals,
  type ChartDataLabelPosition,
} from '@/lib/chart-data-labels';
import { CHART_COLOURBLIND_SAFE } from '@/lib/chart-theme';
import {
  loadChartViewSettings,
  loadDefaultChartStyle,
  saveChartViewSettings,
  saveDefaultChartStyle,
} from '@/lib/chart-view-settings';
import { seriesIsMeansMetric } from '@/lib/chart-banner-means';
import { downloadChartPptx } from '@/lib/chart-pptx';
import { CHART_TEXT_SCALES, type ChartTextSize } from '@/utils/chart-axis';
import './table-bars.css';

const PIE_KINDS = new Set<BannerChartKind>(['pie', 'donut', 'clustered_pie']);
const SHARE_KINDS = new Set<BannerChartKind>([
  'funnel',
  'word_cloud',
  'stacked_100',
  'area_stacked_100',
]);
const MAP_KINDS = new Set<BannerChartKind>(['map']);
const DENSITY_KINDS = new Set<BannerChartKind>(['density', 'violin']);
const DISTRIBUTION_KINDS = new Set<BannerChartKind>(['histogram', 'box']);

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
  // Scattered short strokes for a word cloud (Paper TEN-146 word cloud).
  word_cloud: 'M2 4h4M7 3h5M3 7h3M8 8h4M2 11h5M9 11h3',
  pie: 'M7 2a5 5 0 1 1 0 10A5 5 0 0 1 7 2zm0 0v5l4 2',
  donut: 'M7 2a5 5 0 1 1 0 10A5 5 0 0 1 7 2zm0 2.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  // Two small pies side by side (clustered pie).
  clustered_pie:
    'M4 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zm6 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
  // Center line with bars left and right (Paper TEN-146 diverging Likert).
  diverging: 'M7 1v12M2 4h4M2 7h4M2 10h4M8 4h4M8 7h4M8 10h4',
  // Sized circles for bubble.
  bubble: 'M4 7a2.5 2.5 0 1 1 0.01 0M10 5a1.8 1.8 0 1 1 0.01 0M9 10a1.2 1.2 0 1 1 0.01 0',
  // Spider web for radar.
  radar: 'M7 2l4 3.2-1.5 4.8H4.5L3 5.2 7 2zm0 2v5M4.2 5.5l5.6 3.2M9.8 5.5L4.2 8.7',
  // Smooth density curve.
  density: 'M2 11c1-4 2-7 3.5-7S8 9 9 7s1.5-4 3-4 1.5 4 2 8',
  // Violin outline.
  violin: 'M7 2c2 2 3 4 3 5.5S9 10 7 12C5 10 4 9 4 7.5S5 4 7 2z',
  // Histogram bars.
  histogram: 'M2 11V7h2v4H2zm3 0V4h2v7H5zm3 0V6h2v5H8zm3 0V3h2v8h-2z',
  // Box plot.
  box: 'M7 2v2M7 12v-2M4 4h6v6H4zM4 7h6',
  // Pictograph person.
  pictograph: 'M7 3.5a1.5 1.5 0 1 1 0.01 0M4 12c0-2 1.5-3.5 3-3.5s3 1.5 3 3.5',
  // Dot plot.
  dot: 'M3 4h8M3 7h8M3 10h8M10 4a1 1 0 1 1 0.01 0M7 7a1 1 0 1 1 0.01 0M5 10a1 1 0 1 1 0.01 0',
  // Snake / dumbbell.
  snake:
    'M3 4h8M3 8h8M3 12h8M4 4a1 1 0 1 1 0.01 0M10 4a1 1 0 1 1 0.01 0M4 8a1 1 0 1 1 0.01 0M9 8a1 1 0 1 1 0.01 0',
  // Big figure for a number tile.
  number_tile: 'M3 9h8M5 5h4M4 12h6',
  // Semicircle gauge.
  gauge: 'M2 11a5 5 0 0 1 10 0M7 11V6',
  // Stylised land outline for geographic map.
  map: 'M4 3l3 1 2 3-1 3-3 1-2-2-1-3 2-3zm7 2l2 1 1 3-2 4-2 1-1-3 0-4 2-2zM3 11l2 1v2H3z',
  // TEN-170 specialists (Tables → Chart picker).
  sankey: 'M2 3h3l3 4 3-4h3M2 11h3l3-4 3 4h3',
  venn: 'M5 7a2.5 2.5 0 1 1 0.01 0M9 7a2.5 2.5 0 1 1 0.01 0',
  palm: 'M7 12V6M4 4l3 2 3-2M3 8l4 1 4-1',
  parallel: 'M3 3v8M7 3v8M11 3v8M3 5h8M3 9h8',
  stream: 'M2 7c2-3 3 3 5 0s3 3 5 0',
  sparkline: 'M2 10l2-4 2 2 2-5 2 3 2-2',
  bump: 'M2 10l3-6 3 4 3-5 3 3',
  time_window: 'M2 3h10v8H2zM5 3v8M9 3v8',
  pyramid: 'M7 2l5 10H2z',
  mekko: 'M2 3h4v8H2zM7 5h3v6H7zM11 7h2v4h-2z',
  bean: 'M5 3c2 0 3 2 3 4s-1 4-3 4-3-2-3-4 1-4 3-4zm4 0c2 0 3 2 3 4s-1 4-3 4',
  histogram_2d: 'M2 2h4v4H2zM7 2h5v3H7zM2 7h3v5H2zM6 8h6v4H6z',
  categorised_histogram: 'M2 11V6h2v5H2zm4 0V4h2v7H6zm4 0V7h2v4h-2z',
  labelled_scatter: 'M3 10l3-5 2 2 3-4M4 10a1 1 0 1 1 0.01 0M10 4a1 1 0 1 1 0.01 0',
  labelled_bubble: 'M3 10a2 2 0 1 1 0.01 0M9 5a3 3 0 1 1 0.01 0M4 10l3-5',
  bar_crosstab: 'M2 11V7h2v4H2zm3 0V4h2v7H5zm5 0V6h2v5H10zm0-7h2v2h-2z',
  bar_race: 'M2 4h6M2 7h9M2 10h4M10 4v6',
  bar_skews: 'M3 11V5l2 1 2-2v7H3zm6 0V3l2 2 2-1v7H9z',
};

const FILL_KINDS = new Set<BannerChartKind>([
  'area',
  'area_stacked',
  'pie',
  'donut',
  'clustered_pie',
  'stacked',
  'stacked_100',
  'heatmap',
  'bubble',
  'violin',
  'number_tile',
  'gauge',
  'map',
  'mekko',
  'pyramid',
  'bean',
  'histogram_2d',
]);

type PaletteMode = 'default' | 'colourblind' | 'custom';

const TEXT_SIZES: { value: ChartTextSize; label: string }[] = [
  { value: 'small', label: 'Small' },
  { value: 'default', label: 'Default' },
  { value: 'large', label: 'Large' },
];

/** A starting set for "Custom"; the user changes any of them or adds more. */
const CUSTOM_START = ['#0072B2', '#E69F00', '#1E6B58'];
const MAX_CUSTOM_COLOURS = 8;

/** Same banner cells as a chart, with a type picker (bar / stacked / ranked / …). */
export function TableBars({
  series,
  title = '',
  significanceNote,
  highlightAnswer,
  projectHighlight,
  axisLabel,
  settingsKey,
  onAddToReport,
  chartKind,
  onChartKindChange,
  datasetId,
  weightColumn,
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
  /** Persist data labels / annotation across reload for this table. */
  settingsKey?: string;
  onAddToReport?: () => void;
  /** Tables keeps the chosen type when the stub chip is cleared (TEN-146 C13). */
  chartKind?: BannerChartKind;
  onChartKindChange?: (kind: BannerChartKind) => void;
  /** Live file, so Venn can count real overlaps when the table has no membership bits. */
  datasetId?: string;
  weightColumn?: string | null;
}) {
  const [innerKind, setInnerKind] = useState<BannerChartKind>('bar');
  const kind = chartKind ?? innerKind;
  const setKind = (next: BannerChartKind) => {
    setInnerKind(next);
    onChartKindChange?.(next);
  };
  const [added, setAdded] = useState(false);
  const [palette, setPalette] = useState<PaletteMode>('default');
  const [sort, setSort] = useState<BannerChartSort>('table');
  /** null = the kind's own default (on for ranked, funnel and heatmap). */
  const [dataLabels, setDataLabels] = useState<boolean | null>(null);
  const [labelPosition, setLabelPosition] = useState<ChartDataLabelPosition>('outside');
  const [labelDecimals, setLabelDecimals] = useState<ChartDataLabelDecimals>(1);
  const [annotation, setAnnotation] = useState('');
  const [pinnedNotes, setPinnedNotes] = useState<{ label: string; text: string }[]>([]);
  const [pinLabel, setPinLabel] = useState('');
  const [pinText, setPinText] = useState('');
  const [legend, setLegend] = useState(true);
  const [multiples, setMultiples] = useState(false);
  const [pictographStyle, setPictographStyle] = useState<'single' | 'repeated' | 'bar'>('bar');
  const [conditionalIcons, setConditionalIcons] = useState(false);
  const [errorBars, setErrorBars] = useState<BannerChartErrorBars>('none');
  const [trendLine, setTrendLine] = useState<BannerChartTrend>('none');
  const [secondaryY, setSecondaryY] = useState(false);
  const [endPointLabels, setEndPointLabels] = useState(false);
  const [conditionalColour, setConditionalColour] = useState<BannerChartConditional>('none');
  /** undefined = the chart's own text; a string (even empty) is the user's. */
  const [titleText, setTitleText] = useState<string | undefined>();
  const [answersTitle, setAnswersTitle] = useState<string | undefined>();
  const [valuesTitle, setValuesTitle] = useState<string | undefined>();
  const [textSize, setTextSize] = useState<ChartTextSize>('default');
  const [customColours, setCustomColours] = useState<string[]>(CUSTOM_START);
  const [hydrated, setHydrated] = useState(!settingsKey);
  const [hidden, setHidden] = useState<string[]>([]);
  const meansTable = seriesIsMeansMetric(series);
  const hideChoices = meansTable
    ? [...new Set(series.flatMap(row => row.values.map(cell => cell.name)))]
    : series.map(row => row.label);
  const shown = useMemo(() => {
    if (!hidden.length) return series;
    if (meansTable) {
      return series.map(row => ({
        ...row,
        values: row.values.filter(cell => !hidden.includes(cell.name)),
      }));
    }
    return series.filter(row => !hidden.includes(row.label));
  }, [series, hidden, meansTable]);
  const [vennChart, setVennChart] = useState<AnalysisReportChart | null>(null);
  const chartRoot = useRef<HTMLDivElement>(null);
  const panels = useMemo(() => smallMultipleSeries(shown), [shown]);
  const canSplit = panels.length > 1;
  const splitting = multiples && canSplit;
  const rankedLabels = useMemo(() => rankedHighlightCategoryLabels(series), [series]);
  /** The user's own pick; empty means none. */
  const [picked, setHighlight] = useState('');
  const [mapFocus, setMapFocus] = useState('');
  const [pickedRegions, setPickedRegions] = useState<string[]>([]);
  const [groupedLabels, setGroupedLabels] = useState<string[]>([]);
  const tableAnswer = String(highlightAnswer || '').trim();
  const projectAnswer = String(matchHighlightLabel(rankedLabels, projectHighlight) || '').trim();
  // Order: the user's pick, then the table's own answer, then the project's answer (TEN-206),
  // otherwise undefined so the chart highlights its largest bar (TEN-146).
  const activeHighlight =
    kind === 'ranked'
      ? [picked, tableAnswer, projectAnswer].find(label => label && rankedLabels.includes(label))
      : undefined;
  const mapFocusLabels = useMemo(() => series.map(row => row.label).filter(Boolean), [series]);
  const activeMapFocus =
    kind === 'map' && mapFocusLabels.length > 1
      ? [mapFocus, ...mapFocusLabels].find(label => label && mapFocusLabels.includes(label))
      : undefined;
  const pieBlocked = useMemo(() => pieKindsBlockedReason(series), [series]);
  const shareBlocked = useMemo(() => shareKindsBlockedReason(series), [series]);
  const mapBlocked = useMemo(() => mapKindsBlockedReason(series), [series]);
  const densityBlocked = useMemo(() => densityKindsBlockedReason(series), [series]);
  const distributionBlocked = useMemo(() => distributionKindsBlockedReason(series), [series]);
  const labelsOn = dataLabels ?? (kind === 'ranked' || kind === 'funnel' || kind === 'heatmap');
  useEffect(() => {
    if (pieBlocked && PIE_KINDS.has(kind)) setKind('bar');
  }, [pieBlocked, kind]);
  useEffect(() => {
    if (shareBlocked && SHARE_KINDS.has(kind)) setKind('bar');
  }, [shareBlocked, kind]);
  useEffect(() => {
    if (mapBlocked && MAP_KINDS.has(kind)) setKind('bar');
  }, [mapBlocked, kind]);
  useEffect(() => {
    if (densityBlocked && DENSITY_KINDS.has(kind)) setKind('bar');
  }, [densityBlocked, kind]);
  useEffect(() => {
    if (distributionBlocked && DISTRIBUTION_KINDS.has(kind)) setKind('bar');
  }, [distributionBlocked, kind]);
  useEffect(() => {
    if (
      BANNER_SPECIALIST_KINDS.has(kind as BannerSpecialistKind) &&
      specialistKindsBlockedReason(series, kind as BannerSpecialistKind)
    ) {
      setKind('bar');
    }
  }, [series, kind]);
  useEffect(() => {
    setHydrated(false);
    const stored = loadChartViewSettings(settingsKey) || loadDefaultChartStyle();
    if (stored) {
      if (stored.sort) setSort(stored.sort);
      if (stored.dataLabels !== undefined) setDataLabels(stored.dataLabels);
      if (stored.labelPosition) setLabelPosition(stored.labelPosition);
      if (stored.labelDecimals === 0 || stored.labelDecimals === 1 || stored.labelDecimals === 2) {
        setLabelDecimals(stored.labelDecimals);
      }
      if (typeof stored.annotation === 'string') setAnnotation(stored.annotation);
      if (Array.isArray(stored.pinnedNotes)) {
        setPinnedNotes(
          stored.pinnedNotes.filter(
            note => note && typeof note.label === 'string' && typeof note.text === 'string'
          )
        );
      }
      if (typeof stored.legend === 'boolean') setLegend(stored.legend);
      if (stored.errorBars === 'none' || stored.errorBars === 'se' || stored.errorBars === 'ci') {
        setErrorBars(stored.errorBars);
      }
      if (
        stored.trendLine === 'none' ||
        stored.trendLine === 'linear' ||
        stored.trendLine === 'ma' ||
        stored.trendLine === 'loess' ||
        stored.trendLine === 'spline'
      ) {
        setTrendLine(stored.trendLine);
      }
      if (typeof stored.secondaryY === 'boolean') setSecondaryY(stored.secondaryY);
      if (typeof stored.endPointLabels === 'boolean') setEndPointLabels(stored.endPointLabels);
      if (
        stored.conditionalColour === 'none' ||
        stored.conditionalColour === 'above_mean' ||
        stored.conditionalColour === 'traffic'
      ) {
        setConditionalColour(stored.conditionalColour);
      }
      if (stored.title !== undefined) setTitleText(stored.title);
      if (stored.answersTitle !== undefined) setAnswersTitle(stored.answersTitle);
      if (stored.valuesTitle !== undefined) setValuesTitle(stored.valuesTitle);
      if (
        typeof stored.chartKind === 'string' &&
        BANNER_CHART_KINDS.some(option => option.value === stored.chartKind)
      ) {
        setKind(stored.chartKind as BannerChartKind);
      }
    }
    setHydrated(true);
  }, [settingsKey]);
  useEffect(() => {
    if (!settingsKey || !hydrated) return;
    saveChartViewSettings(settingsKey, {
      chartKind: kind,
      dataLabels,
      labelPosition,
      labelDecimals,
      annotation,
      pinnedNotes,
      legend,
      sort,
      errorBars,
      trendLine,
      secondaryY,
      endPointLabels,
      conditionalColour,
      ...(titleText === undefined ? {} : { title: titleText }),
      ...(answersTitle === undefined ? {} : { answersTitle }),
      ...(valuesTitle === undefined ? {} : { valuesTitle }),
    });
  }, [
    settingsKey,
    hydrated,
    kind,
    dataLabels,
    labelPosition,
    labelDecimals,
    annotation,
    pinnedNotes,
    legend,
    sort,
    errorBars,
    trendLine,
    secondaryY,
    endPointLabels,
    conditionalColour,
    titleText,
    answersTitle,
    valuesTitle,
  ]);
  const chartStyle = useMemo(
    () => ({
      sort,
      legend,
      errorBars,
      trendLine,
      secondaryY,
      endPointLabels,
      conditionalColour,
      ...(dataLabels === null ? {} : { dataLabels }),
      ...(labelsOn ? { labelPosition, labelDecimals } : {}),
      ...(annotation.trim() ? { annotation } : { annotation: '' }),
      pinnedNotes,
      ...(answersTitle === undefined ? {} : { answersTitle }),
      ...(valuesTitle === undefined ? {} : { valuesTitle }),
    }),
    [
      sort,
      legend,
      errorBars,
      trendLine,
      secondaryY,
      endPointLabels,
      conditionalColour,
      dataLabels,
      labelsOn,
      labelPosition,
      labelDecimals,
      annotation,
      pinnedNotes,
      answersTitle,
      valuesTitle,
    ]
  );
  useEffect(() => {
    if (kind !== 'venn' || !datasetId) {
      setVennChart(null);
      return;
    }
    const columns = [
      ...new Set(series.map(row => String(row.column || '').trim()).filter(Boolean)),
    ];
    if (columns.length < 2 || columns.length > 3) {
      setVennChart(null);
      return;
    }
    if (series.every(row => row.values.some(cell => cell.bitset))) {
      setVennChart(null);
      return;
    }
    let cancelled = false;
    void apiClient.datasets
      .chartData(datasetId, {
        kind: 'venn',
        x: columns[0]!,
        y: columns[1]!,
        ...(columns[2] ? { attribute_columns: [columns[2]] } : {}),
        ...(weightColumn ? { weight_column: weightColumn } : {}),
      })
      .then(result => {
        if (!cancelled && result.chart?.kind === 'venn') setVennChart(result.chart);
      })
      .catch(() => {
        if (!cancelled) setVennChart(null);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, datasetId, weightColumn, series]);
  const chart = useMemo(() => {
    const built = finishBannerChart(
      kind === 'venn' && vennChart
        ? vennChart
        : chartFromBannerSeries(shown, kind, {
            title,
            significanceNote,
            highlightAnswer: activeHighlight,
            axisLabel,
            focusLabel: activeMapFocus,
            pictographStyle: kind === 'pictograph' ? pictographStyle : undefined,
            conditionalIcons: kind === 'pictograph' ? conditionalIcons : undefined,
          }),
      titleText === undefined ? chartStyle : { ...chartStyle, title: titleText },
      shown
    );
    return kind === 'map' && groupedLabels.length >= 2 && built
      ? groupMapChartRegions(built, groupedLabels)
      : built;
  }, [
    shown,
    kind,
    vennChart,
    title,
    significanceNote,
    activeHighlight,
    activeMapFocus,
    chartStyle,
    axisLabel,
    titleText,
    pictographStyle,
    conditionalIcons,
    groupedLabels,
  ]);
  const showErrorBarsControl = chartSupportsErrorBars(chart);
  const showTrendControl = chartSupportsTrendLine(chart);
  const showSecondaryYControl = chartSupportsSecondaryY(chart);
  const showEndPointControl = chartSupportsEndPointLabels(chart);
  const showConditionalControl = chartSupportsConditionalColour(chart);
  /** What the axes say before any edit, so the fields start with the real text. */
  const defaultTitles = useMemo(
    () =>
      chartAxisTitles(
        chartFromBannerSeries(series, kind, {
          title,
          significanceNote,
          highlightAnswer: activeHighlight,
          axisLabel,
        })
      ),
    [series, kind, title, significanceNote, activeHighlight, axisLabel]
  );
  const panelCharts = useMemo(
    () =>
      splitting
        ? panels.map(panel => {
            const panelChart = chartFromBannerSeries(panel.series, kind, {
              title: panel.label,
              significanceNote,
              highlightAnswer: activeHighlight,
              axisLabel,
              keepOutline: kind === 'map',
            });
            // A split panel keeps one banner cell. A radar needs three axes, so a
            // one-row means panel cannot draw. Keep the table's group axes on that
            // panel, the same way a map panel keeps the whole outline.
            const chart =
              panelChart ||
              (kind === 'radar'
                ? chartFromBannerSeries(shown, kind, {
                    title: panel.label,
                    significanceNote,
                    highlightAnswer: activeHighlight,
                    axisLabel,
                  })
                : null);
            return {
              label: panel.label,
              chart: finishBannerChart(
                chart,
                { ...chartStyle, legend: false },
                chart === panelChart ? panel.series : shown
              ),
            };
          })
        : [],
    [splitting, panels, shown, kind, significanceNote, activeHighlight, chartStyle, axisLabel]
  );
  const seriesColors =
    kind === 'ranked' || palette === 'default'
      ? undefined
      : palette === 'custom'
        ? customColours
        : [...CHART_COLOURBLIND_SAFE];
  const textScale = CHART_TEXT_SCALES[textSize];

  return (
    <div className="table-chart" ref={chartRoot}>
      <div className="table-chart-head">
        <div className="chart-types" role="group" aria-label="Chart type">
          {BANNER_CHART_KINDS.map(option => {
            const pieOff = Boolean(pieBlocked && PIE_KINDS.has(option.value));
            const shareOff = Boolean(shareBlocked && SHARE_KINDS.has(option.value));
            const mapOff = Boolean(mapBlocked && MAP_KINDS.has(option.value));
            const densityOff = Boolean(densityBlocked && DENSITY_KINDS.has(option.value));
            const distributionOff = Boolean(
              distributionBlocked && DISTRIBUTION_KINDS.has(option.value)
            );
            const specialistReason = BANNER_SPECIALIST_KINDS.has(
              option.value as BannerSpecialistKind
            )
              ? specialistKindsBlockedReason(series, option.value as BannerSpecialistKind)
              : null;
            const specialistOff = Boolean(specialistReason);
            const blocked =
              pieOff || shareOff || mapOff || densityOff || distributionOff || specialistOff;
            const blockedReason = pieOff
              ? pieBlocked
              : shareOff
                ? shareBlocked
                : mapOff
                  ? mapBlocked
                  : densityOff
                    ? densityBlocked
                    : distributionOff
                      ? distributionBlocked
                      : specialistReason;
            return (
              <Button
                key={option.value}
                className="chart-type"
                type="button"
                data-active={kind === option.value}
                aria-pressed={kind === option.value}
                disabled={blocked}
                title={blocked ? blockedReason || undefined : undefined}
                onClick={() => {
                  if (blocked) return;
                  setKind(option.value);
                }}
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
            );
          })}
        </div>
        <div className="table-chart-head-actions">
          <Button
            className="flow-btn"
            type="button"
            disabled={!chart}
            onClick={() => {
              if (!chart) return;
              void downloadChartPptx(chart, `${title || 'chart'}.pptx`, chartRoot.current);
            }}
          >
            PowerPoint
          </Button>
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
          {kind === 'map' && mapFocusLabels.length > 1 ? (
            <label className="table-chart-highlight">
              <span>Shade by</span>
              <ChoiceSelect
                className="flow-input"
                aria-label="Map shade answer"
                value={activeMapFocus || mapFocusLabels[0] || ''}
                onValueChange={setMapFocus}
                options={mapFocusLabels.map(label => ({ value: label, label }))}
                placeholder="Answer"
              />
            </label>
          ) : null}
          {kind === 'map' && chart?.kind === 'map' && chart.regions.length > 1 ? (
            <div className="table-chart-highlight" role="group" aria-label="Group regions">
              {chart.regions.map(region => (
                <label key={region.label}>
                  <Checkbox
                    aria-label={region.label}
                    checked={pickedRegions.includes(region.label)}
                    onCheckedChange={() =>
                      setPickedRegions(current =>
                        current.includes(region.label)
                          ? current.filter(label => label !== region.label)
                          : [...current, region.label]
                      )
                    }
                  />
                  {region.label}
                </label>
              ))}
              <Button
                className="flow-btn"
                type="button"
                onClick={() => {
                  if (pickedRegions.length < 2) return;
                  setGroupedLabels(pickedRegions);
                  setPickedRegions([]);
                }}
              >
                Group regions
              </Button>
              {groupedLabels.length >= 2 ? (
                <Button
                  className="flow-btn"
                  type="button"
                  onClick={() => {
                    setGroupedLabels([]);
                    setPickedRegions([]);
                  }}
                >
                  Ungroup regions
                </Button>
              ) : null}
            </div>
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
              <Button
                className="flow-btn"
                type="button"
                data-active={palette === 'custom'}
                aria-pressed={palette === 'custom'}
                onClick={() => setPalette('custom')}
              >
                Custom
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
        <label className="table-chart-highlight">
          <span>Hide</span>
          <ChoiceSelect
            className="flow-input"
            aria-label="Hide a chart row"
            value=""
            onValueChange={value => {
              if (!value || hidden.includes(value)) return;
              setHidden([...hidden, value]);
            }}
            options={hideChoices
              .filter(name => !hidden.includes(name))
              .map(name => ({ value: name, label: name }))}
            placeholder="Hide a row"
          />
        </label>
        {hidden.length ? (
          <Button className="flow-btn" type="button" onClick={() => setHidden([])}>
            Show hidden
          </Button>
        ) : null}
        <Button
          className="flow-btn"
          type="button"
          onClick={() =>
            saveDefaultChartStyle({
              chartKind: kind,
              dataLabels,
              labelPosition,
              labelDecimals,
              annotation,
              legend,
              sort,
              errorBars,
              trendLine,
              secondaryY,
              endPointLabels,
              conditionalColour,
            })
          }
        >
          Save default
        </Button>
        <Button
          className="flow-btn"
          type="button"
          data-active={labelsOn}
          aria-pressed={labelsOn}
          onClick={() => setDataLabels(!labelsOn)}
        >
          Data labels
        </Button>
        {labelsOn ? (
          <>
            <label className="table-chart-highlight">
              <span>Position</span>
              <ChoiceSelect
                className="flow-input"
                aria-label="Data label position"
                value={labelPosition}
                onValueChange={value => setLabelPosition(value as ChartDataLabelPosition)}
                options={CHART_LABEL_POSITIONS.map(option => ({
                  value: option.value,
                  label: option.label,
                }))}
                placeholder="Position"
              />
            </label>
            <label className="table-chart-highlight">
              <span>Decimals</span>
              <ChoiceSelect
                className="flow-input"
                aria-label="Data label decimals"
                value={String(labelDecimals)}
                onValueChange={value => setLabelDecimals(Number(value) as ChartDataLabelDecimals)}
                options={CHART_LABEL_DECIMALS.map(option => ({
                  value: String(option.value),
                  label: option.label,
                }))}
                placeholder="Decimals"
              />
            </label>
          </>
        ) : null}
        <Button
          className="flow-btn"
          type="button"
          data-active={legend}
          aria-pressed={legend}
          onClick={() => setLegend(!legend)}
        >
          Legend
        </Button>
        {showErrorBarsControl ? (
          <label className="table-chart-highlight">
            <span>Error bars</span>
            <ChoiceSelect
              className="flow-input"
              aria-label="Error bars"
              value={errorBars}
              onValueChange={value => setErrorBars(value as BannerChartErrorBars)}
              options={BANNER_CHART_ERROR_BARS.map(option => ({
                value: option.value,
                label: option.label,
              }))}
              placeholder="Error bars"
            />
          </label>
        ) : null}
        {showTrendControl ? (
          <label className="table-chart-highlight">
            <span>Trend test</span>
            <ChoiceSelect
              className="flow-input"
              aria-label="Trend test"
              value={trendLine}
              onValueChange={value => setTrendLine(value as BannerChartTrend)}
              options={BANNER_CHART_TRENDS.map(option => ({
                value: option.value,
                label: option.label,
              }))}
              placeholder="Trend test"
            />
          </label>
        ) : null}
        {kind === 'pictograph' ? (
          <label className="table-chart-highlight">
            <span>Icon style</span>
            <ChoiceSelect
              className="flow-input"
              aria-label="Pictograph style"
              value={pictographStyle}
              onValueChange={value => setPictographStyle(value as 'single' | 'repeated' | 'bar')}
              options={[
                { value: 'single', label: 'Single icon' },
                { value: 'repeated', label: 'Repeated' },
                { value: 'bar', label: 'Pictograph bar' },
              ]}
              placeholder="Pictograph style"
            />
          </label>
        ) : null}
        {kind === 'pictograph' ? (
          <Button
            className="flow-btn"
            type="button"
            data-active={conditionalIcons}
            aria-pressed={conditionalIcons}
            onClick={() => setConditionalIcons(!conditionalIcons)}
          >
            Icons follow the value
          </Button>
        ) : null}
        {showSecondaryYControl ? (
          <Button
            className="flow-btn"
            type="button"
            data-active={secondaryY}
            aria-pressed={secondaryY}
            onClick={() => setSecondaryY(!secondaryY)}
          >
            Secondary Y
          </Button>
        ) : null}
        {showEndPointControl ? (
          <Button
            className="flow-btn"
            type="button"
            data-active={endPointLabels}
            aria-pressed={endPointLabels}
            onClick={() => setEndPointLabels(!endPointLabels)}
          >
            End labels
          </Button>
        ) : null}
        {showConditionalControl ? (
          <label className="table-chart-highlight">
            <span>Conditional</span>
            <ChoiceSelect
              className="flow-input"
              aria-label="Conditional colour"
              value={conditionalColour}
              onValueChange={value => setConditionalColour(value as BannerChartConditional)}
              options={BANNER_CHART_CONDITIONAL.map(option => ({
                value: option.value,
                label: option.label,
              }))}
              placeholder="Conditional"
            />
          </label>
        ) : null}
        <Button
          className="flow-btn"
          type="button"
          data-active={splitting}
          aria-pressed={splitting}
          disabled={!canSplit}
          title={
            canSplit ? 'One chart per group' : 'Needs two or more groups (banner columns) to split'
          }
          onClick={() => setMultiples(!multiples)}
        >
          Small multiples
        </Button>
      </div>
      <div className="table-chart-tools table-chart-text" role="group" aria-label="Chart text">
        <label className="table-chart-field">
          <span>Title</span>
          <Input
            className="flow-input"
            aria-label="Chart title"
            value={titleText ?? title}
            placeholder="No title"
            onChange={event => setTitleText(event.target.value)}
          />
        </label>
        {defaultTitles ? (
          <>
            <label className="table-chart-field">
              <span>Answers axis title</span>
              <Input
                className="flow-input"
                aria-label="Answers axis title"
                value={answersTitle ?? defaultTitles.answers}
                placeholder="None"
                onChange={event => setAnswersTitle(event.target.value)}
              />
            </label>
            <label className="table-chart-field">
              <span>Values axis title</span>
              <Input
                className="flow-input"
                aria-label="Values axis title"
                value={valuesTitle ?? defaultTitles.values}
                placeholder="None"
                onChange={event => setValuesTitle(event.target.value)}
              />
            </label>
          </>
        ) : null}
        <div className="table-chart-palette" role="group" aria-label="Text size">
          {TEXT_SIZES.map(option => (
            <Button
              key={option.value}
              className="flow-btn"
              type="button"
              data-active={textSize === option.value}
              aria-pressed={textSize === option.value}
              onClick={() => setTextSize(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
        {palette === 'custom' && kind !== 'ranked' ? (
          <div className="table-chart-swatches" role="group" aria-label="Custom colours">
            {customColours.map((colour, index) => (
              <label key={index} className="table-chart-swatch">
                <span style={{ background: colour }} />
                <Input
                  type="color"
                  value={colour}
                  aria-label={`Colour ${index + 1}`}
                  onChange={event =>
                    setCustomColours(list =>
                      list.map((item, at) => (at === index ? event.target.value : item))
                    )
                  }
                />
              </label>
            ))}
            {customColours.length < MAX_CUSTOM_COLOURS ? (
              <Button
                className="flow-btn"
                type="button"
                aria-label="Add colour"
                onClick={() =>
                  setCustomColours(list => [
                    ...list,
                    CHART_COLOURBLIND_SAFE[list.length % CHART_COLOURBLIND_SAFE.length]!,
                  ])
                }
              >
                +
              </Button>
            ) : null}
            {customColours.length > 1 ? (
              <Button
                className="flow-btn"
                type="button"
                aria-label="Remove last colour"
                onClick={() => setCustomColours(list => list.slice(0, -1))}
              >
                −
              </Button>
            ) : null}
          </div>
        ) : null}
        <label className="table-chart-annotation">
          <span>Annotation</span>
          <Textarea
            className="flow-input"
            aria-label="Chart annotation"
            value={annotation}
            placeholder="Add a text note"
            rows={2}
            onChange={event => setAnnotation(event.target.value)}
          />
        </label>
        <div className="table-chart-annotation" role="group" aria-label="Pin a note">
          <ChoiceSelect
            className="flow-input"
            aria-label="Bar to pin a note to"
            value={pinLabel}
            onValueChange={setPinLabel}
            options={(chart && 'categories' in chart && chart.categories.length
              ? chart.categories
              : series.map(row => row.label)
            )
              .filter(Boolean)
              .map(label => ({ value: label, label }))}
            placeholder="Bar"
          />
          <Input
            className="flow-input"
            aria-label="Note to pin"
            value={pinText}
            placeholder="Note"
            onChange={event => setPinText(event.target.value)}
          />
          <Button
            className="flow-btn"
            type="button"
            onClick={() => {
              const label = pinLabel.trim();
              const text = pinText.trim();
              if (!label || !text) return;
              setPinnedNotes(current => [
                ...current.filter(note => note.label !== label),
                { label, text },
              ]);
            }}
          >
            Pin note
          </Button>
        </div>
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
                textScale={textScale}
              />
            ) : null
          )}
        </div>
      ) : chart ? (
        <ReportChart
          chart={chart}
          density="comfortable"
          seriesColors={seriesColors}
          textScale={textScale}
        />
      ) : null}
    </div>
  );
}
