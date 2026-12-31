'use client';

import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { AnalysisReportChart, ChartAxisScale } from '@/lib/analysis-report-types';
import {
  chartAnnotationText,
  chartFootnoteLines,
  errorBarFootnoteLines,
} from '@/lib/chart-error-bars';
import { percentErrorEnds } from '@/lib/chart-banner-overlays';
import {
  formatChartPercent,
  formatChartValue,
  horizontalBarLabelX,
  verticalBarLabelY,
  type ChartDataLabelDecimals,
  type ChartDataLabelPosition,
} from '@/lib/chart-data-labels';
import { stackEndLabelYs } from '@/lib/chart-end-label-layout';
import { layoutWordCloud } from '@/lib/word-cloud-layout';
import { fitLabel, wrapTextLines } from '@/lib/text-fit';
import { trafficCuts } from '@/lib/chart-banner-axis-settings';
import {
  type ChartDensity,
  type ChartLayout,
  computeLayout,
  formatDateTick,
  formatNumberTick,
  inferDateResolution,
  ticksInDomain,
  parseAxisDate,
  planCategoryLabels,
  scaleLinear,
  truncateLabel,
  valuesLookLikeDatetime,
  withExtraPadB,
} from '@/utils/chart-axis';
import { placeLabels } from '@/utils/chart-labels';
import {
  CHART_HIGHLIGHT_ACCENT,
  resolveSeriesColors,
  type ChartStylePreset,
} from '@/lib/chart-theme';
import { renderMapChart } from './report-chart-map';
import { renderPalmChart, renderParallelChart } from './report-chart-palm';
import { renderSankeyChart } from './report-chart-sankey';
import { renderSpecialistChart } from './report-chart-specialists';
import { renderDotSnakeChart, renderPictographChart } from './report-chart-pictograph';
import { renderClusteredPieChart, renderRadarChart } from './report-chart-special';
import { renderGaugeChart, renderNumberTileChart } from './report-chart-tiles';
import { NetworkChart } from './network-chart';
import './report-chart.css';

export type ReportChartProps = {
  chart: AnalysisReportChart;
  /** inline = chat/card; comfortable = fullscreen (and preferred export source). */
  density?: ChartDensity;
  className?: string;
  /** `default` keeps the current palette. `apa` is greyscale, sans-serif, with a figure caption. */
  preset?: ChartStylePreset;
  /** Team / template chart palette. Ignored when `preset` is `apa`. */
  seriesColors?: string[];
  /** Scales axis, label and title text (chart styling panel). 1 keeps the default. */
  textScale?: number;
  figureNumber?: number;
  note?: string;
};

function resolveNumericScale(
  hint: ChartAxisScale | undefined,
  values: unknown[]
): 'linear' | 'datetime' {
  if (hint === 'datetime') return 'datetime';
  if (hint === 'linear' || hint === 'category') return 'linear';
  return valuesLookLikeDatetime(values) ? 'datetime' : 'linear';
}

function stepAfterPath(
  pts: { x: number; y: number }[],
  sx: (v: number) => number,
  sy: (v: number) => number
): string {
  if (!pts.length) return '';
  const first = pts[0]!;
  const parts = [`M ${sx(first.x)} ${sy(first.y)}`];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i]!;
    parts.push(`H ${sx(p.x)}`, `V ${sy(p.y)}`);
  }
  return parts.join(' ');
}

function formatAxisValue(
  value: number,
  scale: 'linear' | 'datetime',
  sampleValues: number[],
  dates: Date[]
): string {
  if (scale === 'datetime') {
    const d = parseAxisDate(value) ?? new Date(value);
    if (Number.isNaN(d.getTime())) return formatNumberTick(value, sampleValues);
    return formatDateTick(d, inferDateResolution(dates.length ? dates : [d]));
  }
  return formatNumberTick(value, sampleValues);
}

/** Proportion charts plot % on 0–100; clamp CI whiskers so they never leave that range. */
function whiskerEnds(
  value: number,
  halfWidth: number,
  percentAxis: boolean
): { low: number; high: number } {
  if (!percentAxis) return { low: value - halfWidth, high: value + halfWidth };
  return percentErrorEnds(value, halfWidth);
}

function isPercentAxisLabel(label: string | undefined): boolean {
  return /percent|%/i.test(String(label || ''));
}

/** Prefer a stored value label over a bare code. Exact codes only — no rounding. */
function labelledTick(value: number, labels?: Record<string, string>): string | null {
  if (!labels) return null;
  const keys = [
    String(value),
    Number.isInteger(value) ? String(value) : value.toPrecision(12).replace(/\.?0+$/, ''),
  ];
  if (Math.abs(value - Math.round(value)) < 1e-9) {
    keys.push(String(Math.round(value)));
  }
  for (const key of keys) {
    const found = labels[key];
    if (found) return found;
  }
  for (const [key, label] of Object.entries(labels)) {
    const numeric = Number(key);
    if (Number.isFinite(numeric) && Math.abs(numeric - value) < 1e-6) return label;
  }
  return null;
}

/** One tick per labelled code so histogram axes do not repeat value labels. */
function labelledCodeTicks(
  labels: Record<string, string>,
  xMin: number,
  xMax: number,
  padL: number,
  plotW: number
): { value: number; x: number; label: string }[] {
  const span = xMax - xMin || 1;
  const ticks: { value: number; x: number; label: string }[] = [];
  for (const [key, label] of Object.entries(labels)) {
    const value = Number(key);
    if (!Number.isFinite(value) || value < xMin - 1e-9 || value > xMax + 1e-9) continue;
    if (!String(label || '').trim()) continue;
    ticks.push({
      value,
      x: padL + ((value - xMin) / span) * plotW,
      label: String(label),
    });
  }
  ticks.sort((a, b) => a.value - b.value);
  return ticks;
}

function AxisFrame({
  layout,
  xTicks,
  yTicks,
  y2Ticks,
  xFormatter,
  yFormatter,
  y2Formatter,
  xAxisLabel,
  yAxisLabel,
  y2AxisLabel,
  categoryLabels,
}: {
  layout: ChartLayout;
  xTicks?: { value: number; x: number }[];
  yTicks?: { value: number; y: number }[];
  y2Ticks?: { value: number; y: number }[];
  xFormatter?: (v: number) => string;
  yFormatter?: (v: number) => string;
  y2Formatter?: (v: number) => string;
  xAxisLabel?: string;
  yAxisLabel?: string;
  y2AxisLabel?: string;
  categoryLabels?: {
    labels: string[];
    xs: number[];
    plan: ReturnType<typeof planCategoryLabels>;
  };
}) {
  const { padL, padT, plotW, plotH, fontSize, height } = layout;
  const axisY = padT + plotH;
  const rightX = padL + plotW;
  return (
    <g className="chart-axes">
      <line
        x1={padL}
        y1={axisY}
        x2={padL + plotW}
        y2={axisY}
        className="stroke-zinc-200"
        strokeWidth={1}
      />
      <line x1={padL} y1={padT} x2={padL} y2={axisY} className="stroke-zinc-200" strokeWidth={1} />
      {y2Ticks?.length ? (
        <line
          x1={rightX}
          y1={padT}
          x2={rightX}
          y2={axisY}
          className="stroke-zinc-200"
          strokeWidth={1}
          data-secondary-y-axis
        />
      ) : null}

      {yTicks?.map(t => (
        <g key={`y-${t.value}`}>
          <line
            x1={padL - 4}
            y1={t.y}
            x2={padL}
            y2={t.y}
            className="stroke-zinc-300"
            strokeWidth={1}
          />
          <text
            x={padL - 8}
            y={t.y + fontSize * 0.35}
            textAnchor="end"
            fill="#71717a"
            style={{ fontSize }}
          >
            {yFormatter?.(t.value) ?? String(t.value)}
          </text>
        </g>
      ))}

      {y2Ticks?.map(t => (
        <g key={`y2-${t.value}`} data-secondary-y-tick>
          <line
            x1={rightX}
            y1={t.y}
            x2={rightX + 4}
            y2={t.y}
            className="stroke-zinc-300"
            strokeWidth={1}
          />
          <text
            x={rightX + 8}
            y={t.y + fontSize * 0.35}
            textAnchor="start"
            fill="#71717a"
            style={{ fontSize }}
          >
            {y2Formatter?.(t.value) ?? yFormatter?.(t.value) ?? String(t.value)}
          </text>
        </g>
      ))}

      {xTicks?.map(t => (
        <g key={`x-${t.value}`}>
          <line
            x1={t.x}
            y1={axisY}
            x2={t.x}
            y2={axisY + 4}
            className="stroke-zinc-300"
            strokeWidth={1}
          />
          <text
            x={t.x}
            y={axisY + fontSize + 6}
            textAnchor="middle"
            fill="#71717a"
            style={{ fontSize }}
          >
            {xFormatter?.(t.value) ?? String(t.value)}
          </text>
        </g>
      ))}

      {categoryLabels?.labels.map((label, i) => {
        if (i % categoryLabels.plan.showEvery !== 0) return null;
        const x = categoryLabels.xs[i]!;
        const text = truncateLabel(label, categoryLabels.plan.maxChars);
        if (categoryLabels.plan.rotate) {
          return (
            <text
              key={`c-${i}-${label}`}
              x={x}
              y={axisY + 10}
              textAnchor="end"
              fill="#71717a"
              style={{ fontSize }}
              transform={`rotate(-45 ${x} ${axisY + 10})`}
            >
              {text === label ? null : <title>{label}</title>}
              {text}
            </text>
          );
        }
        return (
          <text
            key={`c-${i}-${label}`}
            x={x}
            y={axisY + fontSize + 6}
            textAnchor="middle"
            fill="#71717a"
            style={{ fontSize }}
          >
            {text === label ? null : <title>{label}</title>}
            {text}
          </text>
        );
      })}

      {xAxisLabel ? (
        <text
          x={padL + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          fill="#a1a1aa"
          style={{ fontSize: fontSize }}
        >
          {clipped(xAxisLabel, layout.density === 'comfortable' ? 48 : 32)}
        </text>
      ) : null}

      {yAxisLabel ? (
        <text
          x={12}
          y={padT + plotH / 2}
          textAnchor="middle"
          fill="#a1a1aa"
          style={{ fontSize }}
          transform={`rotate(-90 12 ${padT + plotH / 2})`}
        >
          {clipped(yAxisLabel, layout.density === 'comfortable' ? 40 : 28)}
        </text>
      ) : null}

      {y2AxisLabel ? (
        <text
          x={layout.width - 12}
          y={padT + plotH / 2}
          textAnchor="middle"
          fill="#a1a1aa"
          style={{ fontSize }}
          transform={`rotate(90 ${layout.width - 12} ${padT + plotH / 2})`}
          data-secondary-y-label
        >
          {(() => {
            const fitted = fitLabel(y2AxisLabel, {
              widthPt: Math.max(24, plotH),
              fontPt: fontSize,
              minFontPt: Math.max(9, fontSize - 2),
            });
            return (
              <>
                {fitted.truncated ? <title>{y2AxisLabel}</title> : null}
                {fitted.text}
              </>
            );
          })()}
        </text>
      ) : null}
    </g>
  );
}

function formatPercentLabel(
  value: number,
  decimals?: ChartDataLabelDecimals | number | null,
  format: 'percent' | 'plain' = 'percent'
): string {
  return formatChartValue(value, decimals, format);
}

function valueFormatOf(chart: AnalysisReportChart): 'percent' | 'plain' {
  return 'value_format' in chart && chart.value_format === 'plain' ? 'plain' : 'percent';
}

function labelDecimalsOf(chart: AnalysisReportChart): ChartDataLabelDecimals | undefined {
  const value =
    'data_label_decimals' in chart
      ? (chart as { data_label_decimals?: unknown }).data_label_decimals
      : undefined;
  return value === 0 || value === 1 || value === 2 ? value : undefined;
}

function labelPositionOf(chart: AnalysisReportChart): ChartDataLabelPosition | undefined {
  const value =
    'data_label_position' in chart
      ? (chart as { data_label_position?: unknown }).data_label_position
      : undefined;
  return value === 'outside' || value === 'inside' || value === 'centre' ? value : undefined;
}

function formatCountLabel(count: number): string {
  if (!Number.isFinite(count)) return '';
  return Math.round(count).toLocaleString('en-GB');
}

/** Hover text for a bar, segment or point: the answer, the column when there are several, and the value. */
function pointTip(
  category: string | undefined,
  seriesName: string | undefined,
  value: number,
  showSeries: boolean,
  count?: number | null,
  format: 'percent' | 'plain' = 'percent'
): string {
  const name = showSeries && seriesName ? `${category ?? ''} · ${seriesName}` : (category ?? '');
  const tip = `${name}: ${formatPercentLabel(value, undefined, format)}`;
  if (typeof count === 'number' && Number.isFinite(count)) {
    return `${tip} · n ${formatCountLabel(count)}`;
  }
  return tip;
}

/**
 * Holds which segment or point a map is focused on. Clicking the same one again clears it.
 * Kept out of ChartBody so the chart kinds that return early never change the hook order.
 */
function MapFocus({
  children,
}: {
  children: (focus: string | null, toggle: (key: string) => void) => React.ReactNode;
}) {
  const [focus, setFocus] = useState<string | null>(null);
  return <>{children(focus, key => setFocus(current => (current === key ? null : key)))}</>;
}

const MAP_FADED_OPACITY = 0.15;

/**
 * A label cut to fit. The full text stays one hover away (an SVG title), so a long answer or
 * column name is never lost to the "…".
 */
/**
 * Stacked bands centred on a middle line (a streamgraph). Each period's stack is centred, so
 * the whole shape is symmetric around zero and a band's thickness is its value.
 */
export function streamLayers(
  values: number[][],
  periodCount: number
): { bands: { top: number; bottom: number }[][]; totals: number[] } {
  const totals = Array.from({ length: periodCount }, (_, index) =>
    values.reduce((sum, row) => sum + Math.max(0, row[index] ?? 0), 0)
  );
  const bands = values.map(() => [] as { top: number; bottom: number }[]);
  for (let index = 0; index < periodCount; index += 1) {
    let cursor = totals[index] / 2;
    values.forEach((row, seriesIndex) => {
      const value = Math.max(0, row[index] ?? 0);
      bands[seriesIndex].push({ top: cursor, bottom: cursor - value });
      cursor -= value;
    });
  }
  return { bands, totals };
}

function smoothEdge(points: { x: number; y: number }[]): string {
  let path = '';
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const next = points[i];
    const mid = (prev.x + next.x) / 2;
    path += ` C${mid},${prev.y} ${mid},${next.y} ${next.x},${next.y}`;
  }
  return path;
}

function streamPath(top: { x: number; y: number }[], bottom: { x: number; y: number }[]): string {
  if (!top.length) return '';
  return `M${top[0].x},${top[0].y}${smoothEdge(top)} L${bottom[0].x},${bottom[0].y}${smoothEdge(
    bottom
  )} Z`;
}

/** Match the segment-name ceiling in the API so a legend never cuts a segment mid-word. */
const SCATTER_LEGEND_CAP = 36;

/** Characters the scatter legend shows: the longest group name, never less than the base. */
export function scatterLegendChars(groups: string[], base: number): number {
  const longest = groups.reduce((most, name) => Math.max(most, name.length), 0);
  return Math.min(SCATTER_LEGEND_CAP, Math.max(base, longest));
}

function clipped(label: string, maxChars: number) {
  const shown = truncateLabel(label, maxChars);
  if (shown === String(label ?? '')) return shown;
  return (
    <>
      <title>{label}</title>
      {shown}
    </>
  );
}

function wrappedFootnoteLines(chart: AnalysisReportChart, layout: ChartLayout): string[] {
  const width = Math.max(24, layout.width - layout.padL - layout.padR);
  return chartFootnoteLines(chart).flatMap(line => wrapTextLines(line, layout.fontSize, width));
}

function ChartTitle({ layout, title }: { layout: ChartLayout; title: string }) {
  // TEN-294: shared fitLabel (measure → shrink → truncate + tooltip).
  const widthPt = Math.max(24, layout.width - layout.padL - layout.padR);
  const fitted = fitLabel(title, {
    widthPt,
    fontPt: layout.titleSize,
    minFontPt: Math.max(8, layout.titleSize * 0.7),
    bold: true,
  });
  return (
    <text
      x={layout.padL}
      y={fitted.fontSizePt + 2}
      fill="#3f3f46"
      style={{ fontSize: fitted.fontSizePt, fontWeight: 500 }}
    >
      {fitted.truncated ? <title>{title}</title> : null}
      {fitted.text}
    </text>
  );
}

function pinnedNoteFor(chart: AnalysisReportChart, label: string | undefined): string {
  if (!label || !('pinned_notes' in chart) || !chart.pinned_notes?.length) return '';
  return chart.pinned_notes.find(note => note.label === label)?.text.trim() || '';
}

function ChartBody({
  chart,
  layout: baseLayout,
  seriesFill,
}: {
  chart: AnalysisReportChart;
  layout: ChartLayout;
  seriesFill: string[];
}) {
  if (chart.kind === 'histogram') {
    const maxC = Math.max(1, ...chart.bins.map(b => b.count));
    const xMin = chart.bins.length ? Math.min(...chart.bins.map(b => b.start)) : 0;
    const xMax = chart.bins.length ? Math.max(...chart.bins.map(b => b.end)) : 1;
    const xScale = resolveNumericScale(
      chart.x_scale,
      chart.bins.flatMap(b => [b.start, b.end])
    );
    const xDates = chart.bins.flatMap(b => {
      const a = parseAxisDate(b.start);
      const c = parseAxisDate(b.end);
      return [a, c].filter((d): d is Date => d != null);
    });
    const layout = baseLayout;
    const { padL, padT, plotW, plotH } = layout;
    const n = chart.bins.length || 1;
    const gap = Math.max(1, plotW / n > 20 ? 2 : 1);
    const barW = Math.max(1, (plotW - gap * (n - 1)) / n);
    const yS = scaleLinear(0, maxC, padT + plotH, padT);
    const labelled =
      chart.x_tick_labels && Object.keys(chart.x_tick_labels).length > 0
        ? labelledCodeTicks(chart.x_tick_labels, xMin, xMax, padL, plotW)
        : null;
    const xTicks =
      labelled && labelled.length > 0
        ? labelled.map(t => ({ value: t.value, x: t.x }))
        : ticksInDomain(xMin, xMax, layout.maxTicksX).map(v => ({
            value: v,
            x: padL + ((v - xMin) / (xMax - xMin || 1)) * plotW,
          }));
    const labelByValue =
      labelled && labelled.length > 0 ? new Map(labelled.map(t => [t.value, t.label])) : null;
    const yTicks = ticksInDomain(0, maxC, layout.maxTicksY).map(v => ({
      value: v,
      y: yS(v),
    }));
    const xSamples = chart.bins.flatMap(b => [b.start, b.end]);
    const ySamples = chart.bins.map(b => b.count);

    return (
      <svg
        data-chart-kind={chart.kind}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="h-auto w-full max-w-full text-zinc-500"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        {chart.bins.map((b, i) => {
          const x = padL + i * (barW + gap);
          return (
            <rect
              key={i}
              x={x}
              y={yS(b.count)}
              width={barW}
              height={Math.max(0, padT + plotH - yS(b.count))}
              className="fill-zinc-300"
              rx={1}
            >
              <title>{`${b.start}–${b.end}: ${b.count}`}</title>
            </rect>
          );
        })}
        <AxisFrame
          layout={layout}
          xTicks={xTicks}
          yTicks={yTicks}
          xFormatter={v =>
            labelByValue?.get(v) ??
            labelledTick(v, chart.x_tick_labels) ??
            formatAxisValue(v, xScale, xSamples, xDates)
          }
          yFormatter={v => formatNumberTick(v, ySamples)}
          xAxisLabel={chart.x_label}
          yAxisLabel="Count"
        />
      </svg>
    );
  }

  if (chart.kind === 'step_line') {
    const pts = chart.points;
    const xs = pts.map(p => p.x);
    const ys = pts.map(p => p.y);
    let x0 = Math.min(...xs, 0);
    let x1 = Math.max(...xs);
    let y0 = Math.min(...ys, 0);
    let y1 = Math.max(...ys, 1);
    const padX = (x1 - x0) * 0.04 || 0.5;
    const padY = (y1 - y0) * 0.08 || 0.05;
    x0 -= padX;
    x1 += padX;
    y0 = Math.min(y0 - padY, 0);
    y1 += padY;
    const xScale = resolveNumericScale(chart.x_scale, xs);
    const yScale = resolveNumericScale(chart.y_scale, ys);
    const xDates = xs.map(parseAxisDate).filter((d): d is Date => d != null);
    const layout = baseLayout;
    const { padL, padT, plotW, plotH } = layout;
    const sx = scaleLinear(x0, x1, padL, padL + plotW);
    const sy = scaleLinear(y0, y1, padT + plotH, padT);
    const xTicks = ticksInDomain(x0, x1, layout.maxTicksX).map(v => ({ value: v, x: sx(v) }));
    const yTicks = ticksInDomain(y0, y1, layout.maxTicksY).map(v => ({ value: v, y: sy(v) }));
    const tickH = layout.density === 'comfortable' ? 8 : 6;
    const censored = chart.censored ?? [];

    return (
      <svg
        data-chart-kind={chart.kind}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        <path
          d={stepAfterPath(pts, sx, sy)}
          className="stroke-violet-600"
          fill="none"
          strokeWidth={2}
          strokeLinejoin="miter"
        />
        {censored.map((p, i) => (
          <line
            key={`censor-${i}`}
            x1={sx(p.x)}
            y1={sy(p.y) - tickH}
            x2={sx(p.x)}
            y2={sy(p.y) + tickH}
            className="stroke-zinc-500"
            strokeWidth={1.5}
          />
        ))}
        <AxisFrame
          layout={layout}
          xTicks={xTicks}
          yTicks={yTicks}
          xFormatter={v => formatAxisValue(v, xScale, xs, xDates)}
          yFormatter={v => formatNumberTick(v, ys)}
          xAxisLabel={chart.x_label}
          yAxisLabel={chart.y_label}
        />
      </svg>
    );
  }

  if (chart.kind === 'moonplot') {
    const brandPts = chart.points || [];
    const moonPts = chart.moons || [];
    const all = [...brandPts, ...moonPts];
    if (!all.length) {
      return (
        <svg
          data-chart-kind="moonplot"
          viewBox={`0 0 ${baseLayout.width} ${baseLayout.height}`}
          className="h-auto w-full max-w-full"
          aria-hidden
        >
          <ChartTitle layout={baseLayout} title={chart.title} />
        </svg>
      );
    }
    const xs = all.map(p => p.x);
    const ys = all.map(p => p.y);
    let x0 = Math.min(...xs);
    let x1 = Math.max(...xs);
    let y0 = Math.min(...ys);
    let y1 = Math.max(...ys);
    const padX = (x1 - x0) * 0.08 || 0.5;
    const padY = (y1 - y0) * 0.08 || 0.5;
    x0 -= padX;
    x1 += padX;
    y0 -= padY;
    y1 += padY;
    const layout = baseLayout;
    const { padL, padT, plotW, plotH } = layout;
    const sx = scaleLinear(x0, x1, padL, padL + plotW);
    const sy = scaleLinear(y0, y1, padT + plotH, padT);
    const xTicks = ticksInDomain(x0, x1, layout.maxTicksX).map(v => ({ value: v, x: sx(v) }));
    const yTicks = ticksInDomain(y0, y1, layout.maxTicksY).map(v => ({ value: v, y: sy(v) }));
    const r = layout.density === 'comfortable' ? 9 : 7;
    const labelSize = layout.density === 'comfortable' ? 11 : 10;
    const labelled = [
      ...brandPts.map(p => ({
        x: sx(p.x),
        y: sy(p.y),
        r,
        text: p.label || '',
        must: p.always_label === true,
      })),
      ...moonPts.map(p => ({
        x: sx(p.x),
        y: sy(p.y),
        r,
        text: p.label || '',
        must: p.always_label === true,
      })),
    ];
    const placed = placeLabels(
      labelled,
      {
        left: padL,
        top: padT,
        right: padL + plotW,
        bottom: padT + plotH,
      },
      labelSize
    );
    return (
      <svg
        data-chart-kind="moonplot"
        data-moon-count={String(moonPts.length)}
        data-point-count={String(brandPts.length)}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="h-auto w-full max-w-full"
        role="img"
        aria-label={chart.title}
      >
        <ChartTitle layout={layout} title={chart.title} />
        {moonPts.map((p, i) => {
          const cx = sx(p.x);
          const cy = sy(p.y);
          const fill = Math.max(0, Math.min(1, typeof p.fill === 'number' ? p.fill : 0.5));
          // Crescent: full disc + offset cutout; fill fraction shrinks the cutout.
          const cut = r * (1.15 - 0.7 * fill);
          const ox = cx + r * 0.45;
          return (
            <g key={`moon-${i}`} data-moon-label={p.label || undefined}>
              <circle cx={cx} cy={cy} r={r} className="fill-emerald-700/85" />
              <circle cx={ox} cy={cy} r={cut} className="fill-[var(--color-canvas,#fff)]" />
              {p.label && placed[brandPts.length + i] ? (
                <text
                  data-point-label={p.label}
                  x={placed[brandPts.length + i]!.x}
                  y={placed[brandPts.length + i]!.y}
                  textAnchor={placed[brandPts.length + i]!.anchor}
                  fill="#3f3f46"
                  style={{ fontSize: labelSize }}
                >
                  {p.label}
                </text>
              ) : null}
            </g>
          );
        })}
        {brandPts.map((p, i) => (
          <g key={`brand-${i}`}>
            <circle cx={sx(p.x)} cy={sy(p.y)} r={r * 0.55} className="fill-zinc-800" />
            {p.label && placed[i] ? (
              <text
                data-point-label={p.label}
                x={placed[i]!.x}
                y={placed[i]!.y}
                textAnchor={placed[i]!.anchor}
                fill="#3f3f46"
                style={{ fontSize: labelSize }}
              >
                {p.label}
              </text>
            ) : null}
          </g>
        ))}
        <AxisFrame
          layout={layout}
          xTicks={xTicks}
          yTicks={yTicks}
          xFormatter={v => formatNumberTick(v, xs)}
          yFormatter={v => formatNumberTick(v, ys)}
          xAxisLabel={chart.x_label}
          yAxisLabel={chart.y_label}
        />
      </svg>
    );
  }

  if (
    chart.kind === 'scatter' ||
    chart.kind === 'scatter_line' ||
    chart.kind === 'roc' ||
    chart.kind === 'qq' ||
    chart.kind === 'pp'
  ) {
    const pts = chart.points;
    if (!pts.length) {
      return (
        <svg
          data-chart-kind={chart.kind}
          viewBox={`0 0 ${baseLayout.width} ${baseLayout.height}`}
          className="h-auto w-full max-w-full"
          aria-hidden
        >
          <ChartTitle layout={baseLayout} title={chart.title} />
        </svg>
      );
    }
    const xs = pts.map(p => p.x);
    const ys = pts.map(p => p.y);
    const wantsPointLabels =
      chart.kind === 'scatter' &&
      (chart.label_points === true ||
        pts.some(p => 'always_label' in p && p.always_label === true));
    // Extra top pad so always-on bubble/scatter names stay inside the SVG (not under the title).
    const labelHeadroom = wantsPointLabels ? (baseLayout.density === 'comfortable' ? 20 : 14) : 0;
    const layout = labelHeadroom
      ? {
          ...baseLayout,
          padT: baseLayout.padT + labelHeadroom,
          plotH: Math.max(40, baseLayout.plotH - labelHeadroom),
        }
      : baseLayout;
    let x0 = Math.min(...xs);
    let x1 = Math.max(...xs);
    let y0 = Math.min(...ys);
    let y1 = Math.max(...ys);
    if (chart.kind === 'roc' || chart.kind === 'pp') {
      x0 = 0;
      x1 = 1;
      y0 = 0;
      y1 = 1;
    } else {
      const padX = (x1 - x0) * 0.06 || 0.5;
      // More vertical room when every point is named so top labels are not clipped.
      const padY = (y1 - y0) * (wantsPointLabels ? 0.16 : 0.06) || 0.5;
      x0 -= padX;
      x1 += padX;
      y0 -= padY;
      y1 += padY;
    }
    const xScale = resolveNumericScale(chart.x_scale, xs);
    const yScale = resolveNumericScale(chart.y_scale, ys);
    const xDates = xs.map(parseAxisDate).filter((d): d is Date => d != null);
    const yDates = ys.map(parseAxisDate).filter((d): d is Date => d != null);
    const { padL, padT, plotW, plotH } = layout;
    const sx = scaleLinear(x0, x1, padL, padL + plotW);
    const sy = scaleLinear(y0, y1, padT + plotH, padT);
    const line = chart.kind === 'scatter' ? null : chart.line;
    const xTicks = ticksInDomain(x0, x1, layout.maxTicksX).map(v => ({ value: v, x: sx(v) }));
    const yTicks = ticksInDomain(y0, y1, layout.maxTicksY).map(v => ({ value: v, y: sy(v) }));
    const baseRadius = layout.density === 'comfortable' ? 3 : 2.2;
    const sizedByWeight = chart.kind === 'scatter' && chart.point_size === 'weight';
    const maxWeight = sizedByWeight
      ? Math.max(0, ...pts.map(p => ('weight' in p && typeof p.weight === 'number' ? p.weight : 0)))
      : 0;
    const maxRadius = layout.density === 'comfortable' ? 9 : 7;
    const pointRadius = (weight: number | undefined) =>
      sizedByWeight && maxWeight > 0 && typeof weight === 'number'
        ? Math.max(1.5, maxRadius * Math.sqrt(weight / maxWeight))
        : baseRadius;
    const groups = Array.from(
      new Set(
        pts
          .map(p => ('group' in p && typeof p.group === 'string' ? p.group.trim() : ''))
          .filter(Boolean)
      )
    );
    const colourByGroup = chart.kind === 'scatter' && groups.length > 0;
    // A segment name is shown whole: the legend is as wide as the longest name, up to a cap.
    const legendMax = scatterLegendChars(groups, layout.density === 'comfortable' ? 28 : 16);
    // Room for the longest name in px (comfortable 12px ≈ 0.6em); never clip the legend text.
    const legendGutter = colourByGroup
      ? Math.min(
          Math.max(120, Math.floor(layout.width * 0.42)),
          Math.max(72, Math.round(legendMax * layout.fontSize * 0.62 + 24))
        )
      : 0;
    const scatterLayout = colourByGroup
      ? {
          ...layout,
          padR: Math.max(layout.padR, legendGutter),
          plotW: layout.width - layout.padL - Math.max(layout.padR, legendGutter),
        }
      : layout;
    const scatterSx = colourByGroup
      ? scaleLinear(x0, x1, scatterLayout.padL, scatterLayout.padL + scatterLayout.plotW)
      : sx;
    const scatterXTicks = colourByGroup
      ? ticksInDomain(x0, x1, scatterLayout.maxTicksX).map(v => ({ value: v, x: scatterSx(v) }))
      : xTicks;
    // Cluster scatters colour by group + legend. Sparse maps keep point labels, and a
    // perceptual map (label_points) names every point even when the legend says which side it is.
    const drawPointLabels =
      !colourByGroup || (chart.kind === 'scatter' && chart.label_points === true);
    const pointLabelSize = scatterLayout.density === 'comfortable' ? 11 : 10;
    const placedLabels = drawPointLabels
      ? placeLabels(
          pts.map(p => ({
            x: scatterSx(p.x),
            y: sy(p.y),
            r: pointRadius('weight' in p ? p.weight : undefined),
            text: 'label' in p && p.label ? p.label : '',
            must: 'always_label' in p && p.always_label === true,
          })),
          {
            left: scatterLayout.padL,
            top: scatterLayout.padT,
            right: scatterLayout.padL + scatterLayout.plotW,
            bottom: scatterLayout.padT + scatterLayout.plotH,
          },
          pointLabelSize
        )
      : [];
    const labelledCount = pts.filter(p => 'label' in p && p.label).length;
    const hiddenLabels = placedLabels.filter(
      (placed, index) => placed === null && 'label' in pts[index]! && pts[index]!.label
    ).length;

    const interactive = chart.kind === 'scatter';
    return (
      <MapFocus>
        {(focus, toggleFocus) => (
          <svg
            data-chart-kind={chart.kind}
            data-point-size={sizedByWeight ? 'weight' : undefined}
            data-scatter-groups={colourByGroup ? String(groups.length) : undefined}
            data-map-focus={focus ?? undefined}
            data-labels-shown={labelledCount ? String(labelledCount - hiddenLabels) : undefined}
            data-labels-hidden={hiddenLabels ? String(hiddenLabels) : undefined}
            viewBox={`0 0 ${scatterLayout.width} ${scatterLayout.height}`}
            className="h-auto w-full max-w-full"
            aria-hidden={interactive ? undefined : true}
            role={interactive ? 'group' : undefined}
            aria-label={interactive ? chart.title : undefined}
          >
            <ChartTitle layout={scatterLayout} title={chart.title} />
            {line && (
              <line
                x1={scatterSx(line.x0)}
                y1={sy(line.y0)}
                x2={scatterSx(line.x1)}
                y2={sy(line.y1)}
                className="stroke-violet-600"
                strokeWidth={2}
                strokeLinecap="round"
              />
            )}
            {chart.kind === 'scatter' &&
              Array.isArray(chart.arrows) &&
              chart.arrows.map((arrow, ai) => {
                const ax0 = scatterSx(arrow.x0);
                const ay0 = sy(arrow.y0);
                const ax1 = scatterSx(arrow.x1);
                const ay1 = sy(arrow.y1);
                const angle = Math.atan2(ay1 - ay0, ax1 - ax0);
                const head = 7;
                return (
                  <g key={`arrow-${ai}`} data-trend-arrow={arrow.label || String(ai)}>
                    <line
                      x1={ax0}
                      y1={ay0}
                      x2={ax1}
                      y2={ay1}
                      className="stroke-emerald-700"
                      strokeWidth={1.6}
                      strokeLinecap="round"
                    />
                    <polygon
                      points={[
                        `${ax1},${ay1}`,
                        `${ax1 - head * Math.cos(angle - 0.4)},${ay1 - head * Math.sin(angle - 0.4)}`,
                        `${ax1 - head * Math.cos(angle + 0.4)},${ay1 - head * Math.sin(angle + 0.4)}`,
                      ].join(' ')}
                      className="fill-emerald-700"
                    />
                    {arrow.label ? <title>{arrow.label}</title> : null}
                  </g>
                );
              })}
            {pts.map((p, i) => {
              const group =
                colourByGroup && 'group' in p && typeof p.group === 'string' ? p.group.trim() : '';
              const colourIndex = group ? groups.indexOf(group) : -1;
              const fill =
                colourIndex >= 0
                  ? seriesFill[colourIndex % seriesFill.length]
                  : sizedByWeight
                    ? undefined
                    : undefined;
              const pointKey = `point:${i}`;
              const pointName = 'label' in p && p.label ? p.label : '';
              const dimmed =
                focus != null && focus !== pointKey && (group ? focus !== `group:${group}` : true);
              const pickable = interactive && !colourByGroup && Boolean(pointName);
              const tip =
                chart.kind === 'scatter' && (chart.point_size === 'weight' || 'n' in p)
                  ? pointTip(
                      pointName || group,
                      group && pointName ? group : undefined,
                      p.y,
                      Boolean(group && pointName),
                      'n' in p ? p.n : undefined,
                      valueFormatOf(chart)
                    )
                  : [pointName || group, group && pointName ? group : '']
                      .filter(Boolean)
                      .join(' · ');
              return (
                <g
                  key={i}
                  data-point-dimmed={dimmed ? 'true' : undefined}
                  opacity={dimmed ? MAP_FADED_OPACITY : 1}
                  role={pickable ? 'button' : undefined}
                  tabIndex={pickable ? 0 : undefined}
                  aria-pressed={pickable ? focus === pointKey : undefined}
                  aria-label={pickable ? `Focus ${pointName}` : undefined}
                  style={pickable ? { cursor: 'pointer' } : undefined}
                  onClick={pickable ? () => toggleFocus(pointKey) : undefined}
                  onKeyDown={
                    pickable
                      ? event => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            toggleFocus(pointKey);
                          }
                        }
                      : undefined
                  }
                >
                  {interactive && tip ? <title>{tip}</title> : null}
                  <circle
                    cx={scatterSx(p.x)}
                    cy={sy(p.y)}
                    r={pointRadius('weight' in p ? p.weight : undefined)}
                    fill={fill}
                    className={
                      fill
                        ? undefined
                        : sizedByWeight
                          ? 'fill-zinc-600/45 stroke-zinc-700/60'
                          : 'fill-zinc-600/80'
                    }
                    strokeWidth={sizedByWeight ? 0.5 : undefined}
                    opacity={fill ? 0.85 : undefined}
                  />
                  {drawPointLabels && 'label' in p && p.label && placedLabels[i] ? (
                    <text
                      data-point-label={p.label}
                      x={placedLabels[i]!.x}
                      y={placedLabels[i]!.y}
                      textAnchor={placedLabels[i]!.anchor}
                      fill="#3f3f46"
                      style={{ fontSize: pointLabelSize }}
                    >
                      {p.label}
                    </text>
                  ) : null}
                </g>
              );
            })}
            <AxisFrame
              layout={scatterLayout}
              xTicks={scatterXTicks}
              yTicks={yTicks}
              xFormatter={v =>
                (chart.kind === 'scatter' ? labelledTick(v, chart.x_tick_labels) : null) ??
                formatAxisValue(v, xScale, xs, xDates)
              }
              yFormatter={v =>
                (chart.kind === 'scatter' ? labelledTick(v, chart.y_tick_labels) : null) ??
                formatAxisValue(v, yScale, ys, yDates)
              }
              xAxisLabel={chart.x_label}
              yAxisLabel={chart.y_label}
            />
            {hiddenLabels > 0 ? (
              <text
                data-chart-footnote="labels-left-off"
                x={scatterLayout.padL + scatterLayout.plotW}
                y={scatterLayout.padT - 4}
                textAnchor="end"
                fill="#71717a"
                style={{ fontSize: scatterLayout.fontSize }}
              >
                {`${hiddenLabels} ${hiddenLabels === 1 ? 'label' : 'labels'} left off to avoid overlap`}
              </text>
            ) : null}
            {colourByGroup ? (
              <g
                transform={`translate(${scatterLayout.padL + scatterLayout.plotW + 10} ${scatterLayout.padT + 4})`}
                data-chart-legend="groups"
              >
                {groups.map((name, index) => {
                  const key = `group:${name}`;
                  const faded = focus != null && focus !== key;
                  return (
                    <g
                      key={name}
                      transform={`translate(0 ${index * (scatterLayout.fontSize + 4)})`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={focus === key}
                      aria-label={`Focus ${name}`}
                      data-legend-group={name}
                      opacity={faded ? 0.45 : 1}
                      style={{ cursor: 'pointer' }}
                      onClick={() => toggleFocus(key)}
                      onKeyDown={event => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          toggleFocus(key);
                        }
                      }}
                    >
                      <circle
                        cx={4}
                        cy={4}
                        r={4}
                        fill={seriesFill[index % seriesFill.length]}
                        opacity={0.85}
                      />
                      <text
                        x={12}
                        y={7}
                        fill="#52525b"
                        style={{
                          fontSize: scatterLayout.fontSize,
                          fontWeight: focus === key ? 500 : 400,
                        }}
                      >
                        {name}
                      </text>
                    </g>
                  );
                })}
              </g>
            ) : null}
          </svg>
        )}
      </MapFocus>
    );
  }

  if (chart.kind === 'boxplot') {
    const gs = chart.groups;
    if (!gs.length) {
      return (
        <svg
          data-chart-kind={chart.kind}
          viewBox={`0 0 ${baseLayout.width} ${baseLayout.height}`}
          className="h-auto w-full max-w-full"
          aria-hidden
        >
          <ChartTitle layout={baseLayout} title={chart.title} />
        </svg>
      );
    }
    const yMin = Math.min(...gs.map(g => g.min));
    const yMax = Math.max(...gs.map(g => g.max));
    const pad = (yMax - yMin) * 0.08 || 0.5;
    const d0 = yMin - pad;
    const d1 = yMax + pad;
    const labels = gs.map(g => g.label);
    const slot = baseLayout.plotW / Math.max(1, gs.length);
    const plan = planCategoryLabels(
      labels,
      slot,
      baseLayout.fontSize,
      baseLayout.density,
      baseLayout.padB
    );
    const layout = withExtraPadB(baseLayout, plan.padB);
    const { padL, padT, plotW, plotH } = layout;
    const sy = scaleLinear(d0, d1, padT + plotH, padT);
    const n = gs.length;
    const boxW = Math.min(
      layout.density === 'comfortable' ? 36 : 28,
      (plotW / Math.max(1, n)) * 0.55
    );
    const yTicks = ticksInDomain(d0, d1, layout.maxTicksY).map(v => ({ value: v, y: sy(v) }));
    const xs = gs.map((_, i) => padL + i * (plotW / n) + plotW / n / 2);
    const ySamples = gs.flatMap(g => [g.min, g.q1, g.median, g.q3, g.max]);

    return (
      <svg
        data-chart-kind={chart.kind}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        {gs.map((g, i) => {
          const cx = xs[i]!;
          const xL = cx - boxW / 2;
          return (
            <g key={g.label}>
              <line
                x1={cx}
                y1={sy(g.min)}
                x2={cx}
                y2={sy(g.max)}
                className="stroke-zinc-400"
                strokeWidth={1.5}
              />
              <line
                x1={cx - boxW / 4}
                y1={sy(g.min)}
                x2={cx + boxW / 4}
                y2={sy(g.min)}
                className="stroke-zinc-500"
                strokeWidth={1.5}
              />
              <line
                x1={cx - boxW / 4}
                y1={sy(g.max)}
                x2={cx + boxW / 4}
                y2={sy(g.max)}
                className="stroke-zinc-500"
                strokeWidth={1.5}
              />
              <rect
                x={xL}
                y={sy(g.q3)}
                width={boxW}
                height={Math.max(1, sy(g.q1) - sy(g.q3))}
                className="fill-zinc-200 stroke-zinc-400"
                strokeWidth={1}
              >
                <title>{`${g.label} · median ${g.median}${
                  typeof g.n === 'number' ? ` · n ${formatCountLabel(g.n)}` : ''
                }`}</title>
              </rect>
              <line
                x1={xL}
                y1={sy(g.median)}
                x2={xL + boxW}
                y2={sy(g.median)}
                className="stroke-zinc-800"
                strokeWidth={1.5}
              />
            </g>
          );
        })}
        <AxisFrame
          layout={layout}
          yTicks={yTicks}
          yFormatter={v => formatNumberTick(v, ySamples)}
          yAxisLabel={chart.y_label}
          categoryLabels={{ labels, xs, plan }}
        />
      </svg>
    );
  }

  if (chart.kind === 'bar_diverging') {
    const { categories, series } = chart;
    const showDataLabels = Boolean(chart.data_labels);
    const hasLetters = series.some(s => s.letters?.some(letter => String(letter || '').trim()));
    const hideLegend = chart.show_legend === false || series.length < 2;
    // Per category: negatives stack left of 0 (mild nearest centre), positives right.
    // Neutral (diverging_split) contributes half to each side so the row spans 100%.
    const leftExtents = categories.map((_, gi) =>
      series.reduce((sum, ser) => {
        const v = ser.values[gi] ?? 0;
        if (ser.diverging_split) return sum - Math.abs(v) / 2;
        return sum + Math.min(0, v);
      }, 0)
    );
    const rightExtents = categories.map((_, gi) =>
      series.reduce((sum, ser) => {
        const v = ser.values[gi] ?? 0;
        if (ser.diverging_split) return sum + Math.abs(v) / 2;
        return sum + Math.max(0, v);
      }, 0)
    );
    const dataMin = leftExtents.length ? Math.min(0, ...leftExtents) : 0;
    const dataMax = rightExtents.length ? Math.max(0, ...rightExtents) : 1;
    const span = Math.max(Math.abs(dataMin), Math.abs(dataMax), 1);
    const endPad = hasLetters || showDataLabels ? span * 0.08 : 0;
    const minV = -span - endPad;
    const maxV = span + endPad;
    const legendMax = baseLayout.density === 'comfortable' ? 28 : 16;
    const labelChars = baseLayout.density === 'comfortable' ? 52 : 36;
    const labelPad = Math.min(
      320,
      Math.max(
        72,
        Math.round(
          Math.max(...categories.map(c => Math.min(c.length, labelChars))) *
            baseLayout.fontSize *
            0.55 +
            16
        )
      )
    );
    const legendGutter = hideLegend
      ? Math.max(baseLayout.padR, showDataLabels ? 48 : 24)
      : Math.min(160, Math.max(72, Math.round(legendMax * baseLayout.fontSize * 0.6 + 20)));
    const layout = {
      ...baseLayout,
      padL: Math.max(baseLayout.padL, labelPad),
      padR: Math.max(baseLayout.padR, legendGutter),
      padB: Math.max(baseLayout.padB, chart.x_label ? 36 : 28),
      plotW:
        baseLayout.width -
        Math.max(baseLayout.padL, labelPad) -
        Math.max(baseLayout.padR, legendGutter),
      plotH:
        baseLayout.height - baseLayout.padT - Math.max(baseLayout.padB, chart.x_label ? 36 : 28),
    };
    const { padL, padT, plotW, plotH } = layout;
    const sx = scaleLinear(minV, maxV, padL, padL + plotW);
    const xZero = sx(0);
    const ng = categories.length;
    const groupH = plotH / Math.max(1, ng);
    const barH = groupH * 0.62;
    const gap = groupH * 0.19;
    const xTicks = ticksInDomain(minV, maxV, layout.maxTicksX).map(v => ({
      value: v,
      x: sx(v),
    }));
    const footnoteLines = wrappedFootnoteLines(chart, layout);
    const footnoteLineH = layout.fontSize + 4;
    const footnoteH = footnoteLines.length ? footnoteLines.length * footnoteLineH + 6 : 0;
    const letterSize = Math.max(9, layout.fontSize - 1);
    // Series with any negative cell sit on the left; the rest with positives on the right.
    // diverging_split (neutral) is drawn on both sides at half magnitude.
    const negSeries = series
      .map((ser, si) => ({ ser, si }))
      .filter(({ ser }) => ser.diverging_split || ser.values.some(v => v < 0));
    const negIndexes = new Set(
      negSeries.filter(({ ser }) => !ser.diverging_split).map(row => row.si)
    );
    const rightDraw = series
      .map((ser, si) => ({ ser, si }))
      .filter(
        ({ si, ser }) => ser.diverging_split || (!negIndexes.has(si) && ser.values.some(v => v > 0))
      );

    return (
      <svg
        data-chart-kind="bar_diverging"
        data-significance={hasLetters ? 'on' : undefined}
        data-data-labels={showDataLabels ? 'on' : undefined}
        viewBox={`0 0 ${layout.width} ${layout.height + footnoteH}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        {categories.flatMap((cat, gi) => {
          const y = padT + gi * groupH + gap;
          const yMid = y + barH / 2;
          const marks: ReactElement[] = [];
          let leftCursor = 0;
          for (const { ser, si } of [...negSeries].reverse()) {
            const raw = ser.values[gi] ?? 0;
            const v = ser.diverging_split ? -Math.abs(raw) / 2 : raw;
            if (!(v < 0)) continue;
            const x1 = sx(leftCursor);
            leftCursor += v;
            const x0 = sx(leftCursor);
            const letter = String(ser.letters?.[gi] || '').trim();
            const segW = Math.abs(x1 - x0);
            marks.push(
              <g key={`L-${gi}-${si}`}>
                <rect
                  x={Math.min(x0, x1)}
                  y={y}
                  width={Math.max(0, segW)}
                  height={Math.max(1, barH - 1)}
                  fill={seriesFill[si % seriesFill.length]}
                  rx={1}
                >
                  <title>
                    {pointTip(
                      cat,
                      ser.name,
                      Math.abs(v),
                      true,
                      ser.counts?.[gi],
                      valueFormatOf(chart)
                    )}
                  </title>
                </rect>
                {showDataLabels && segW >= letterSize * 2 ? (
                  <text
                    data-chart-data-label
                    x={(x0 + x1) / 2}
                    y={yMid + letterSize * 0.35}
                    textAnchor="middle"
                    fill="#18181b"
                    style={{ fontSize: letterSize, fontWeight: 450 }}
                  >
                    {formatPercentLabel(Math.abs(v))}
                  </text>
                ) : null}
                {letter && segW >= letterSize ? (
                  <text
                    data-chart-letter
                    x={(x0 + x1) / 2}
                    y={yMid + letterSize * 0.35 - (showDataLabels ? letterSize : 0)}
                    textAnchor="middle"
                    fill="#27272a"
                    style={{ fontSize: letterSize, fontWeight: 600 }}
                  >
                    {letter}
                  </text>
                ) : null}
              </g>
            );
          }
          let rightCursor = 0;
          for (const { ser, si } of rightDraw) {
            const raw = ser.values[gi] ?? 0;
            const v = ser.diverging_split ? Math.abs(raw) / 2 : raw;
            if (!(v > 0)) continue;
            const x0 = sx(rightCursor);
            rightCursor += v;
            const x1 = sx(rightCursor);
            const letter = String(ser.letters?.[gi] || '').trim();
            const segW = Math.abs(x1 - x0);
            marks.push(
              <g key={`R-${gi}-${si}`}>
                <rect
                  x={Math.min(x0, x1)}
                  y={y}
                  width={Math.max(0, segW)}
                  height={Math.max(1, barH - 1)}
                  fill={seriesFill[si % seriesFill.length]}
                  rx={1}
                >
                  <title>
                    {pointTip(
                      cat,
                      ser.name,
                      Math.abs(v),
                      true,
                      ser.counts?.[gi],
                      valueFormatOf(chart)
                    )}
                  </title>
                </rect>
                {showDataLabels && segW >= letterSize * 2 ? (
                  <text
                    data-chart-data-label
                    x={(x0 + x1) / 2}
                    y={yMid + letterSize * 0.35}
                    textAnchor="middle"
                    fill="#18181b"
                    style={{ fontSize: letterSize, fontWeight: 450 }}
                  >
                    {formatPercentLabel(Math.abs(v))}
                  </text>
                ) : null}
                {letter && segW >= letterSize ? (
                  <text
                    data-chart-letter
                    x={(x0 + x1) / 2}
                    y={yMid + letterSize * 0.35 - (showDataLabels ? letterSize : 0)}
                    textAnchor="middle"
                    fill="#27272a"
                    style={{ fontSize: letterSize, fontWeight: 600 }}
                  >
                    {letter}
                  </text>
                ) : null}
              </g>
            );
          }
          marks.push(
            <text
              key={`lab-${gi}`}
              x={padL - 8}
              y={padT + gi * groupH + groupH / 2 + layout.fontSize * 0.35}
              textAnchor="end"
              fill="#52525b"
              style={{ fontSize: layout.fontSize, fontWeight: 450 }}
            >
              {clipped(cat, labelChars)}
            </text>
          );
          return marks;
        })}
        <line
          x1={xZero}
          x2={xZero}
          y1={padT}
          y2={padT + plotH}
          stroke="#A1A1AA"
          strokeWidth={1.2}
          data-chart-zero
        />
        <AxisFrame
          layout={layout}
          xTicks={xTicks}
          xFormatter={v => formatNumberTick(Math.abs(v), [span])}
          xAxisLabel={chart.x_label}
          yAxisLabel={chart.y_label}
        />
        {hideLegend ? null : (
          <g transform={`translate(${padL + plotW + 10} ${padT + 4})`} data-chart-legend="series">
            {series.map((ser, si) => (
              <g key={ser.name} transform={`translate(0 ${si * (layout.fontSize + 4)})`}>
                <rect width={8} height={8} fill={seriesFill[si % seriesFill.length]} rx={1} />
                <text x={12} y={7} fill="#52525b" style={{ fontSize: layout.fontSize }}>
                  {clipped(ser.name, legendMax)}
                </text>
              </g>
            ))}
          </g>
        )}
        {footnoteLines.map((line, index) => (
          <text
            key={line}
            data-chart-footnote
            x={layout.padL}
            y={layout.height + 2 + (index + 1) * footnoteLineH}
            fill="#71717a"
            style={{ fontSize: layout.fontSize }}
          >
            {line}
          </text>
        ))}
      </svg>
    );
  }

  if (chart.kind === 'bar_horizontal') {
    const { categories, series } = chart;
    const categoryFills = chart.category_fills;
    const showDataLabels = Boolean(chart.data_labels);
    const labelPosition = labelPositionOf(chart);
    const labelDecimals = labelDecimalsOf(chart);
    const highlightCategory = String(chart.highlight_category || '').trim();
    const hasLetters = series.some(s => s.letters?.some(letter => String(letter || '').trim()));
    // One series: the legend would only repeat the axis labels.
    const hideLegend = chart.show_legend === false || series.length === 1;
    // Grouped horizontal: each series is a parallel bar; use max absolute for scale.
    const percentAxis = isPercentAxisLabel(chart.x_label);
    const ySamples = series.flatMap(s =>
      s.values.flatMap((value, index) => {
        const error = s.errors?.[index];
        if (!(error && error > 0)) return [value];
        const ends = whiskerEnds(value, error, percentAxis);
        return [ends.low, value, ends.high];
      })
    );
    const dataMin = ySamples.length ? Math.min(...ySamples) : 0;
    const dataMax = ySamples.length ? Math.max(...ySamples) : 1;
    const minV = Math.min(0, dataMin);
    const maxRaw = Math.max(dataMax, minV === 0 ? 1 : 0);
    const endPad = hasLetters || showDataLabels ? Math.max(0.5, (maxRaw - minV) * 0.12) : 0;
    const maxV = maxRaw + endPad;
    const legendMax = baseLayout.density === 'comfortable' ? 28 : 16;
    const labelChars = baseLayout.density === 'comfortable' ? 52 : 36;
    const labelPad = Math.min(
      320,
      Math.max(
        72,
        Math.round(
          Math.max(...categories.map(c => Math.min(c.length, labelChars))) *
            baseLayout.fontSize *
            0.55 +
            16
        )
      )
    );
    const legendGutter = hideLegend
      ? Math.max(baseLayout.padR, showDataLabels ? 48 : 24)
      : Math.min(160, Math.max(72, Math.round(legendMax * baseLayout.fontSize * 0.6 + 20)));
    const layout = {
      ...baseLayout,
      padL: Math.max(baseLayout.padL, labelPad),
      padR: Math.max(baseLayout.padR, legendGutter),
      padB: Math.max(baseLayout.padB, chart.x_label ? 36 : 28),
      plotW:
        baseLayout.width -
        Math.max(baseLayout.padL, labelPad) -
        Math.max(baseLayout.padR, legendGutter),
      plotH:
        baseLayout.height - baseLayout.padT - Math.max(baseLayout.padB, chart.x_label ? 36 : 28),
    };
    const { padL, padT, plotW, plotH } = layout;
    const sx = scaleLinear(minV, maxV, padL, padL + plotW);
    const xZero = sx(0);
    const ng = categories.length;
    const ns = series.length;
    const groupH = plotH / Math.max(1, ng);
    const inner = groupH * 0.82;
    const barH = inner / Math.max(1, ns);
    const gap = groupH * 0.09;
    const xTicks = ticksInDomain(minV, maxV, layout.maxTicksX).map(v => ({
      value: v,
      x: sx(v),
    }));
    const footnoteLines = chartFootnoteLines(chart);
    const footnoteLineH = layout.fontSize + 4;
    const footnoteH = footnoteLines.length ? footnoteLines.length * footnoteLineH + 6 : 0;
    const letterSize = Math.max(9, layout.fontSize - 1);
    const valueFormat = valueFormatOf(chart);
    const formatDataLabel = (value: number) =>
      formatPercentLabel(value, labelDecimals, valueFormat);

    return (
      <svg
        data-chart-kind="bar_horizontal"
        data-label-position={showDataLabels ? labelPosition || 'outside' : undefined}
        data-label-decimals={
          showDataLabels && labelDecimals != null ? String(labelDecimals) : undefined
        }
        data-chart-highlight={highlightCategory || undefined}
        data-error-bars={errorBarFootnoteLines(chart).length ? 'on' : undefined}
        data-conditional-colour={
          chart.conditional_colour && chart.conditional_colour !== 'none'
            ? chart.conditional_colour
            : undefined
        }
        data-significance={hasLetters ? 'on' : undefined}
        data-data-labels={showDataLabels ? 'on' : undefined}
        viewBox={`0 0 ${layout.width} ${layout.height + footnoteH}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        {categories.flatMap((cat, gi) =>
          series.map((ser, si) => {
            const v = ser.values[gi] ?? 0;
            const y = padT + gi * groupH + gap + si * barH;
            const xVal = sx(v);
            const x = Math.min(xZero, xVal);
            const letter = String(ser.letters?.[gi] || '').trim();
            const error = ser.errors?.[gi];
            const ends =
              error && error > 0 ? whiskerEnds(v, error, isPercentAxisLabel(chart.x_label)) : null;
            const yMid = y + barH / 2;
            const isHighlight = Boolean(highlightCategory) && cat === highlightCategory;
            const fill =
              ser.point_fills?.[gi] ||
              categoryFills?.[gi] ||
              seriesFill[si % seriesFill.length] ||
              seriesFill[0] ||
              '#4F81BD';
            const labelFill = isHighlight ? fill : '#71717a';
            const labelPlace = horizontalBarLabelX(labelPosition, xVal, xZero, layout.fontSize);
            const letterX =
              Math.max(xVal, xZero) +
              6 +
              (showDataLabels && (labelPosition ?? 'outside') === 'outside'
                ? Math.max(28, letterSize * 2.4)
                : 4);
            const capHalf = Math.max(2, Math.min(5, barH * 0.35));
            return (
              <g key={`${gi}-${si}`}>
                <rect
                  x={x}
                  y={y}
                  width={Math.max(0, Math.abs(xVal - xZero))}
                  height={Math.max(1, barH - 1)}
                  fill={fill}
                  rx={1}
                >
                  <title>
                    {pointTip(
                      cat,
                      ser.name,
                      v,
                      series.length > 1,
                      ser.counts?.[gi],
                      valueFormatOf(chart)
                    )}
                  </title>
                </rect>
                {ends ? (
                  <g stroke="#27272a" strokeWidth={1.2} data-chart-error-bar>
                    <line x1={sx(ends.low)} x2={sx(ends.high)} y1={yMid} y2={yMid} />
                    <line
                      x1={sx(ends.low)}
                      x2={sx(ends.low)}
                      y1={yMid - capHalf}
                      y2={yMid + capHalf}
                    />
                    <line
                      x1={sx(ends.high)}
                      x2={sx(ends.high)}
                      y1={yMid - capHalf}
                      y2={yMid + capHalf}
                    />
                  </g>
                ) : null}
                {showDataLabels ? (
                  <text
                    data-chart-data-label
                    data-label-position={labelPosition || 'outside'}
                    x={labelPlace.x}
                    y={yMid + layout.fontSize * 0.35}
                    textAnchor={labelPlace.anchor}
                    fill={isHighlight ? fill : '#52525b'}
                    style={{ fontSize: layout.fontSize, fontWeight: isHighlight ? 600 : 450 }}
                  >
                    {formatDataLabel(v)}
                  </text>
                ) : null}
                {letter ? (
                  <text
                    data-chart-letter
                    x={letterX}
                    y={yMid + letterSize * 0.35}
                    textAnchor="start"
                    fill="#27272a"
                    style={{ fontSize: letterSize, fontWeight: 600 }}
                  >
                    {letter}
                  </text>
                ) : null}
                {si === 0 ? (
                  <text
                    x={padL - 8}
                    y={padT + gi * groupH + groupH / 2 + layout.fontSize * 0.35}
                    textAnchor="end"
                    fill={labelFill}
                    style={{ fontSize: layout.fontSize, fontWeight: isHighlight ? 600 : 450 }}
                  >
                    {clipped(cat, labelChars)}
                  </text>
                ) : null}
                {si === 0 && pinnedNoteFor(chart, cat) ? (
                  <g data-chart-pin={cat}>
                    <line
                      x1={Math.max(xVal, xZero)}
                      y1={yMid}
                      x2={Math.max(xVal, xZero) + 14}
                      y2={yMid - 10}
                      stroke="#18181b"
                    />
                    <text
                      x={Math.max(xVal, xZero) + 16}
                      y={yMid - 10}
                      fill="#18181b"
                      style={{ fontSize: layout.fontSize }}
                    >
                      {pinnedNoteFor(chart, cat)}
                    </text>
                  </g>
                ) : null}
              </g>
            );
          })
        )}
        <AxisFrame
          layout={layout}
          xTicks={xTicks}
          xFormatter={v => formatNumberTick(v, ySamples)}
          xAxisLabel={chart.x_label}
          yAxisLabel={chart.y_label}
        />
        {hideLegend ? null : (
          <g transform={`translate(${padL + plotW + 10} ${padT + 4})`} data-chart-legend="series">
            {series.map((ser, si) => (
              <g key={ser.name} transform={`translate(0 ${si * (layout.fontSize + 4)})`}>
                <rect width={8} height={8} fill={seriesFill[si % seriesFill.length]} rx={1} />
                <text x={12} y={7} fill="#52525b" style={{ fontSize: layout.fontSize }}>
                  {clipped(ser.name, legendMax)}
                </text>
              </g>
            ))}
          </g>
        )}
        {footnoteLines.map((line, index) => (
          <text
            key={line}
            data-chart-footnote
            x={layout.padL}
            y={layout.height + 2 + (index + 1) * footnoteLineH}
            fill="#71717a"
            style={{ fontSize: layout.fontSize }}
          >
            {line}
          </text>
        ))}
      </svg>
    );
  }

  if (
    chart.kind === 'bar_grouped' ||
    chart.kind === 'bar_stacked' ||
    chart.kind === 'bar_stacked_100' ||
    chart.kind === 'line' ||
    chart.kind === 'bar' ||
    chart.kind === 'area' ||
    chart.kind === 'area_stacked' ||
    chart.kind === 'area_stacked_100'
  ) {
    const { categories, series } = chart;
    const isStackedArea = chart.kind === 'area_stacked' || chart.kind === 'area_stacked_100';
    const isStacked =
      chart.kind === 'bar_stacked' || chart.kind === 'bar_stacked_100' || isStackedArea;
    const isPercentStack = chart.kind === 'bar_stacked_100' || chart.kind === 'area_stacked_100';
    const showLabels = Boolean(chart.data_labels);
    const labelPosition = labelPositionOf(chart);
    const labelDecimals = labelDecimalsOf(chart);
    const valueFormat = valueFormatOf(chart);
    // One series: the legend would only repeat the axis labels.
    const showLegend = chart.show_legend !== false && series.length > 1;
    const stackTotals = categories.map((_, gi) =>
      series.reduce((sum, ser) => sum + Math.max(0, ser.values[gi] ?? 0), 0)
    );
    const stackedValues = series.map(ser =>
      ser.values.map((value, gi) => {
        const raw = Math.max(0, value ?? 0);
        if (!isPercentStack) return raw;
        const total = stackTotals[gi] || 0;
        return total > 0 ? (raw / total) * 100 : 0;
      })
    );
    // Running top edge of each series when areas stack on each other.
    const stackedTops = stackedValues.map((_, si) =>
      categories.map((__, gi) =>
        stackedValues.slice(0, si + 1).reduce((sum, row) => sum + (row[gi] ?? 0), 0)
      )
    );
    const percentY = isPercentAxisLabel(chart.y_label);
    const sampleSeriesValues = (s: (typeof series)[number]) =>
      s.values.flatMap((value, index) => {
        const error = s.errors?.[index];
        const trend = s.trend?.[index];
        const points =
          error && error > 0
            ? (() => {
                const ends = whiskerEnds(value, error, percentY);
                return [ends.low, value, ends.high];
              })()
            : [value];
        return typeof trend === 'number' && Number.isFinite(trend) ? [...points, trend] : points;
      });
    const useSecondaryY =
      Boolean(chart.secondary_y) &&
      chart.kind === 'line' &&
      series.some(ser => ser.y_axis === 'secondary');
    const primarySeries = useSecondaryY ? series.filter(ser => ser.y_axis !== 'secondary') : series;
    const secondarySeries = useSecondaryY ? series.filter(ser => ser.y_axis === 'secondary') : [];
    const ySamples = isStacked
      ? isPercentStack
        ? [0, 100]
        : stackTotals
      : (useSecondaryY ? primarySeries : series).flatMap(sampleSeriesValues);
    const y2Samples = useSecondaryY ? secondarySeries.flatMap(sampleSeriesValues) : [];
    const hasLetters = series.some(s => s.letters?.some(letter => String(letter || '').trim()));
    const showEndPointLabels = Boolean(chart.end_point_labels) && !isStackedArea;
    const dataMin = ySamples.length ? Math.min(...ySamples) : 0;
    const dataMax = ySamples.length ? Math.max(...ySamples) : 1;
    const minV = Math.min(0, dataMin);
    const maxRaw = isPercentStack ? 100 : Math.max(dataMax, minV === 0 ? 1 : 0);
    // Leave room above the tallest bar/point for column letters.
    const maxV = hasLetters || showLabels ? maxRaw + Math.max(0.5, (maxRaw - minV) * 0.1) : maxRaw;
    const dataMin2 = y2Samples.length ? Math.min(...y2Samples) : 0;
    const dataMax2 = y2Samples.length ? Math.max(...y2Samples) : 1;
    const minV2 = Math.min(0, dataMin2);
    const maxRaw2 = Math.max(dataMax2, minV2 === 0 ? 1 : 0);
    const maxV2 =
      hasLetters || showLabels || showEndPointLabels
        ? maxRaw2 + Math.max(0.5, (maxRaw2 - minV2) * 0.1)
        : maxRaw2;
    const catsAreDates =
      chart.x_scale === 'datetime' ||
      (chart.x_scale !== 'category' && valuesLookLikeDatetime(categories));
    const catDates = categories.map(parseAxisDate).filter((d): d is Date => d != null);
    const dateRes = inferDateResolution(catDates);
    const legendMax = baseLayout.density === 'comfortable' ? 28 : 16;
    // Reserve right gutter so legend text / secondary ticks / end labels aren't clipped.
    const endLabelGutter = showEndPointLabels
      ? Math.min(
          140,
          Math.max(
            56,
            Math.round(
              Math.max(...series.map(ser => ser.name.length), 8) * baseLayout.fontSize * 0.55 + 16
            )
          )
        ) + (useSecondaryY ? 24 : 0)
      : 0;
    // Room for secondary ticks + axis title; legend moves below when dual-axis so
    // it never covers the right-hand ticks (TEN-146 C12).
    const secondaryGutter = useSecondaryY ? 88 : 0;
    const legendBeside = showLegend && !useSecondaryY;
    const legendGutter = legendBeside
      ? Math.min(160, Math.max(72, Math.round(legendMax * baseLayout.fontSize * 0.6 + 20)))
      : 0;
    const rightGutter = Math.max(baseLayout.padR, legendGutter, endLabelGutter, secondaryGutter);
    const layoutForCats = {
      ...baseLayout,
      padR: rightGutter,
      plotW: baseLayout.width - baseLayout.padL - rightGutter,
    };

    const slot = layoutForCats.plotW / Math.max(1, categories.length);
    const displayLabels = categories.map(c => {
      if (!catsAreDates) return c;
      const d = parseAxisDate(c);
      return d ? formatDateTick(d, dateRes) : c;
    });
    const plan = planCategoryLabels(
      displayLabels,
      slot,
      layoutForCats.fontSize,
      layoutForCats.density,
      layoutForCats.padB
    );
    const layout = withExtraPadB(layoutForCats, plan.padB + (chart.x_label ? 12 : 0));
    const { padL, padT, plotW, plotH } = layout;
    const sy = scaleLinear(minV, maxV, padT + plotH, padT);
    const sy2 = useSecondaryY ? scaleLinear(minV2, maxV2, padT + plotH, padT) : sy;
    const yOf = (ser: (typeof series)[number], value: number) =>
      ser.y_axis === 'secondary' && useSecondaryY ? sy2(value) : sy(value);
    const yZero = sy(0);
    const ng = categories.length;
    const ns = series.length;
    const groupW = plotW / Math.max(1, ng);
    const inner = groupW * 0.88;
    const barW = isStacked ? inner : inner / Math.max(1, ns);
    const gap = groupW * 0.06;
    const isArea = chart.kind === 'area' || isStackedArea;
    const isLine = chart.kind === 'line' || isArea;
    const yTicks = ticksInDomain(minV, maxV, layout.maxTicksY).map(v => ({ value: v, y: sy(v) }));
    const y2Ticks = useSecondaryY
      ? ticksInDomain(minV2, maxV2, layout.maxTicksY).map(v => ({ value: v, y: sy2(v) }))
      : undefined;
    const xs = categories.map((_, i) => padL + i * groupW + groupW / 2);
    const footnoteLines = wrappedFootnoteLines(chart, layout);
    const footnoteLineH = layout.fontSize + 4;
    const footnoteH = footnoteLines.length ? footnoteLines.length * footnoteLineH + 6 : 0;
    const capHalf = Math.max(2, Math.min(6, barW * 0.2));
    const letterSize = Math.max(9, layout.fontSize - 1);
    const lastGi = categories.length - 1;
    const endLabelPlacements = showEndPointLabels
      ? stackEndLabelYs(
          series.map((ser, index) => {
            const lastValue = ser.values[lastGi] ?? 0;
            return {
              index,
              y: yOf(ser, lastValue) + letterSize * 0.35,
              label: `${ser.name} ${formatPercentLabel(lastValue, labelDecimals, valueFormat)}`,
            };
          }),
          letterSize + 2
        )
      : [];
    const showConditionalKey =
      isLine &&
      chart.conditional_colour &&
      chart.conditional_colour !== 'none' &&
      series.some(ser => ser.point_fills?.length);
    const trafficBand =
      showConditionalKey && chart.conditional_colour === 'traffic'
        ? trafficCuts(series.flatMap(ser => ser.values.filter(Number.isFinite)))
        : null;
    const bandText = (value: number) =>
      percentY ? formatChartPercent(value, 1) : formatChartValue(value, 1, valueFormat);
    const dataLabelY = new Map<string, number>();
    if (showLabels && isLine) {
      categories.forEach((_, gi) => {
        const items = series.map((ser, index) => {
          const v = isStackedArea ? (stackedTops[index]?.[gi] ?? 0) : (ser.values[gi] ?? 0);
          const markY = yOf(ser, v);
          const letter = String(ser.letters?.[gi] || '').trim();
          return {
            index,
            y:
              verticalBarLabelY(labelPosition, markY, yZero, letterSize) -
              (letter && (labelPosition ?? 'outside') === 'outside' ? letterSize + 2 : 0),
            label: ser.name,
          };
        });
        // Live boxes are about 19px tall. letterSize+3 left 21.7% on 21.9%.
        // A letter sits under its own percent, clear of that box, so the stack
        // gap covers the percent, the letter, and the next percent.
        const anyLetter = series.some(ser => String(ser.letters?.[gi] || '').trim());
        const labelGap = anyLetter ? letterSize * 3 + 6 : letterSize * 2 + 8;
        const placed = stackEndLabelYs(items, labelGap);
        // Stacking only moves labels down. A 0% stack then lands on the region name.
        const lowest = placed.reduce((most, item) => {
          const letter = String(series[item.index]?.letters?.[gi] || '').trim();
          return Math.max(most, item.y + (letter ? letterSize + 5 : 0));
        }, 0);
        const shift = lowest > yZero - 2 ? lowest - (yZero - 2) : 0;
        for (const item of placed) {
          dataLabelY.set(`${item.index}-${gi}`, item.y - shift);
        }
      });
    }
    const bottomLegendH = (showLegend && useSecondaryY ? 22 : 0) + (showConditionalKey ? 18 : 0);

    return (
      <svg
        data-chart-kind={chart.kind}
        data-error-bars={errorBarFootnoteLines(chart).length ? 'on' : undefined}
        data-trend-line={
          series.some(ser => Array.isArray(ser.trend) && ser.trend.length > 1) ? 'on' : undefined
        }
        data-secondary-y={useSecondaryY ? 'on' : undefined}
        data-end-point-labels={showEndPointLabels ? 'on' : undefined}
        data-conditional-colour={
          chart.conditional_colour && chart.conditional_colour !== 'none'
            ? chart.conditional_colour
            : undefined
        }
        data-significance={hasLetters ? 'on' : undefined}
        data-data-labels={showLabels ? 'on' : undefined}
        data-label-position={showLabels ? labelPosition || 'outside' : undefined}
        data-label-decimals={
          showLabels && labelDecimals != null ? String(labelDecimals) : undefined
        }
        viewBox={`0 0 ${layout.width} ${layout.height + footnoteH + bottomLegendH}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        {isLine
          ? (isStackedArea ? [...series.keys()].reverse() : [...series.keys()]).map(si => {
              const ser = series[si]!;
              // Stacked areas plot each series on top of the ones before it.
              const topOf = (gi: number) =>
                isStackedArea ? (stackedTops[si]?.[gi] ?? 0) : (ser.values[gi] ?? 0);
              const baseOf = (gi: number) =>
                isStackedArea && si > 0 ? (stackedTops[si - 1]?.[gi] ?? 0) : 0;
              const pts = categories.map((_, gi) => `${xs[gi]},${yOf(ser, topOf(gi))}`).join(' ');
              const floor = categories
                .map((_, gi) => `${xs[gi]},${yOf(ser, baseOf(gi))}`)
                .reverse()
                .join(' ');
              // Series stroke keeps the palette colour; conditional colour only tints markers.
              const color = seriesFill[si % seriesFill.length];
              const trendPts =
                !isStackedArea && ser.trend?.length
                  ? ser.trend
                      .map((value, gi) => {
                        const last = Math.max(1, ser.trend!.length - 1);
                        const x =
                          ser.trend!.length === xs.length
                            ? xs[gi]!
                            : xs[0]! + (gi / last) * (xs[xs.length - 1]! - xs[0]!);
                        return `${x},${yOf(ser, value)}`;
                      })
                      .join(' ')
                  : '';
              const lastValue = isStackedArea ? topOf(lastGi) : (ser.values[lastGi] ?? 0);
              const endPlacement = endLabelPlacements.find(item => item.index === si);
              const endLabel = endPlacement?.label || '';
              return (
                <g key={ser.name} data-y-axis={ser.y_axis || 'primary'}>
                  {isArea && categories.length ? (
                    <polygon
                      points={
                        isStackedArea
                          ? `${pts} ${floor}`
                          : `${xs[0]},${yZero} ${pts} ${xs[xs.length - 1]},${yZero}`
                      }
                      fill={color}
                      fillOpacity={isStackedArea ? 0.85 : 0.28}
                    />
                  ) : null}
                  <polyline points={pts} fill="none" stroke={color} strokeWidth={2} />
                  {trendPts ? (
                    <polyline
                      data-trend-line={ser.trend_kind || 'linear'}
                      points={trendPts}
                      fill="none"
                      stroke={color}
                      strokeWidth={1.6}
                      strokeDasharray="5 4"
                      strokeOpacity={0.85}
                    />
                  ) : null}
                  {categories.map((_, gi) => {
                    const v = isStackedArea ? topOf(gi) : (ser.values[gi] ?? 0);
                    const error = isStackedArea ? undefined : ser.errors?.[gi];
                    const ends =
                      error && error > 0
                        ? whiskerEnds(v, error, isPercentAxisLabel(chart.y_label))
                        : null;
                    const letter = String(ser.letters?.[gi] || '').trim();
                    const labelValue = isPercentStack
                      ? (stackedValues[si]?.[gi] ?? 0)
                      : (ser.values[gi] ?? 0);
                    const markY = yOf(ser, v);
                    const markFill = ser.point_fills?.[gi] || seriesFill[si % seriesFill.length];
                    return (
                      <g key={`${ser.name}-${gi}`}>
                        {ends ? (
                          <g stroke={color} strokeWidth={1.2} data-chart-error-bar>
                            <line
                              x1={xs[gi]}
                              x2={xs[gi]}
                              y1={yOf(ser, ends.low)}
                              y2={yOf(ser, ends.high)}
                            />
                            <line
                              x1={xs[gi] - 4}
                              x2={xs[gi] + 4}
                              y1={yOf(ser, ends.low)}
                              y2={yOf(ser, ends.low)}
                            />
                            <line
                              x1={xs[gi] - 4}
                              x2={xs[gi] + 4}
                              y1={yOf(ser, ends.high)}
                              y2={yOf(ser, ends.high)}
                            />
                          </g>
                        ) : null}
                        <circle
                          cx={xs[gi]}
                          cy={markY}
                          r={layout.density === 'comfortable' ? 3.2 : 2.5}
                          fill={markFill}
                          stroke={color}
                          strokeWidth={ser.point_fills?.[gi] ? 1.2 : 0}
                          data-chart-marker
                        >
                          <title>
                            {pointTip(
                              categories[gi],
                              ser.name,
                              labelValue,
                              series.length > 1,
                              ser.counts?.[gi],
                              valueFormatOf(chart)
                            )}
                          </title>
                        </circle>
                        {showLabels ? (
                          <text
                            data-chart-data-label
                            data-label-position={labelPosition || 'outside'}
                            x={xs[gi]}
                            y={
                              dataLabelY.get(`${si}-${gi}`) ??
                              verticalBarLabelY(labelPosition, markY, yZero, letterSize) -
                                (letter && (labelPosition ?? 'outside') === 'outside'
                                  ? letterSize + 2
                                  : 0)
                            }
                            textAnchor="middle"
                            fill="#52525b"
                            style={{ fontSize: letterSize, fontWeight: 450 }}
                          >
                            {formatPercentLabel(labelValue, labelDecimals, valueFormat)}
                          </text>
                        ) : null}
                        {letter ? (
                          <text
                            data-chart-letter
                            x={xs[gi]}
                            y={
                              showLabels && dataLabelY.has(`${si}-${gi}`)
                                ? (dataLabelY.get(`${si}-${gi}`) ?? markY) + letterSize + 5
                                : markY - 6
                            }
                            textAnchor="middle"
                            fill="#27272a"
                            style={{ fontSize: letterSize, fontWeight: 600 }}
                          >
                            {letter}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}
                  {showEndPointLabels && categories.length && endPlacement ? (
                    <text
                      data-chart-end-label
                      x={useSecondaryY ? (xs[lastGi] ?? padL) - 6 : (xs[lastGi] ?? padL) + 8}
                      y={endPlacement.y}
                      textAnchor={useSecondaryY ? 'end' : 'start'}
                      fill={color}
                      style={{ fontSize: letterSize, fontWeight: 550 }}
                    >
                      {clipped(endLabel, layout.density === 'comfortable' ? 28 : 18)}
                    </text>
                  ) : null}
                </g>
              );
            })
          : isStacked
            ? categories.flatMap((_, gi) => {
                let cursor = 0;
                const x = padL + gi * groupW + gap;
                const xMid = x + barW / 2;
                return series.map((ser, si) => {
                  const v = stackedValues[si]?.[gi] ?? 0;
                  const yBottom = sy(cursor);
                  cursor += v;
                  const yTop = sy(cursor);
                  const letter = String(ser.letters?.[gi] || '').trim();
                  const segH = Math.abs(yBottom - yTop);
                  return (
                    <g key={`${gi}-${si}`}>
                      <rect
                        x={x}
                        y={Math.min(yTop, yBottom)}
                        width={Math.max(1, barW - 1)}
                        height={Math.max(0, segH)}
                        fill={seriesFill[si % seriesFill.length]}
                        rx={si === ns - 1 || si === 0 ? 1 : 0}
                      >
                        <title>
                          {pointTip(
                            categories[gi],
                            ser.name,
                            v,
                            true,
                            ser.counts?.[gi],
                            valueFormatOf(chart)
                          )}
                        </title>
                      </rect>
                      {showLabels && v > 0 && segH >= letterSize + 2 ? (
                        <text
                          data-chart-data-label
                          data-label-position={labelPosition || 'centre'}
                          x={xMid}
                          y={(yTop + yBottom) / 2 + letterSize * 0.35 - (letter ? letterSize : 0)}
                          textAnchor="middle"
                          fill="#18181b"
                          style={{ fontSize: letterSize, fontWeight: 450 }}
                        >
                          {formatPercentLabel(
                            isPercentStack ? v : (ser.values[gi] ?? 0),
                            labelDecimals,
                            valueFormat
                          )}
                        </text>
                      ) : null}
                      {letter && segH >= letterSize + 2 ? (
                        <text
                          data-chart-letter
                          x={xMid}
                          y={(yTop + yBottom) / 2 + letterSize * 0.35}
                          textAnchor="middle"
                          fill="#27272a"
                          style={{ fontSize: letterSize, fontWeight: 600 }}
                        >
                          {letter}
                        </text>
                      ) : letter ? (
                        <text
                          data-chart-letter
                          x={xMid}
                          y={Math.min(yTop, yBottom) - 4}
                          textAnchor="middle"
                          fill="#27272a"
                          style={{ fontSize: letterSize, fontWeight: 600 }}
                        >
                          {letter}
                        </text>
                      ) : null}
                    </g>
                  );
                });
              })
            : categories.flatMap((_, gi) =>
                series.map((ser, si) => {
                  const v = ser.values[gi] ?? 0;
                  const x = padL + gi * groupW + gap + si * barW;
                  const yVal = sy(v);
                  const y = Math.min(yZero, yVal);
                  const error = ser.errors?.[gi];
                  const ends =
                    error && error > 0
                      ? whiskerEnds(v, error, isPercentAxisLabel(chart.y_label))
                      : null;
                  const xMid = x + barW / 2;
                  const letter = String(ser.letters?.[gi] || '').trim();
                  const letterY = Math.min(yVal, yZero) - 4;
                  const labelY = verticalBarLabelY(labelPosition, yVal, yZero, letterSize);
                  const barFill = ser.point_fills?.[gi] || seriesFill[si % seriesFill.length];
                  return (
                    <g key={`${gi}-${si}`}>
                      <rect
                        x={x}
                        y={y}
                        width={Math.max(1, barW - 1)}
                        height={Math.max(0, Math.abs(yZero - yVal))}
                        fill={barFill}
                        rx={1}
                      >
                        <title>
                          {pointTip(
                            categories[gi],
                            ser.name,
                            v,
                            series.length > 1,
                            ser.counts?.[gi],
                            valueFormatOf(chart)
                          )}
                        </title>
                      </rect>
                      {ends ? (
                        <g stroke="#27272a" strokeWidth={1.2} data-chart-error-bar>
                          <line x1={xMid} x2={xMid} y1={sy(ends.low)} y2={sy(ends.high)} />
                          <line
                            x1={xMid - capHalf}
                            x2={xMid + capHalf}
                            y1={sy(ends.low)}
                            y2={sy(ends.low)}
                          />
                          <line
                            x1={xMid - capHalf}
                            x2={xMid + capHalf}
                            y1={sy(ends.high)}
                            y2={sy(ends.high)}
                          />
                        </g>
                      ) : null}
                      {si === 0 && pinnedNoteFor(chart, categories[gi]) ? (
                        <g data-chart-pin={categories[gi]}>
                          <line
                            x1={xMid}
                            y1={Math.min(yVal, yZero)}
                            x2={xMid}
                            y2={Math.min(yVal, yZero) - 12}
                            stroke="#18181b"
                          />
                          <text
                            x={xMid}
                            y={Math.min(yVal, yZero) - 14}
                            textAnchor="middle"
                            fill="#18181b"
                            style={{ fontSize: layout.fontSize }}
                          >
                            {pinnedNoteFor(chart, categories[gi])}
                          </text>
                        </g>
                      ) : null}
                      {showLabels ? (
                        <text
                          data-chart-data-label
                          data-label-position={labelPosition || 'outside'}
                          x={xMid}
                          y={
                            labelY -
                            (letter && (labelPosition ?? 'outside') === 'outside'
                              ? letterSize + 2
                              : 0)
                          }
                          textAnchor="middle"
                          fill="#52525b"
                          style={{ fontSize: letterSize, fontWeight: 450 }}
                        >
                          {formatPercentLabel(v, labelDecimals, valueFormat)}
                        </text>
                      ) : null}
                      {letter ? (
                        <text
                          data-chart-letter
                          x={xMid}
                          y={letterY}
                          textAnchor="middle"
                          fill="#27272a"
                          style={{ fontSize: letterSize, fontWeight: 600 }}
                        >
                          {letter}
                        </text>
                      ) : null}
                    </g>
                  );
                })
              )}
        {minV < 0 ? (
          <line
            x1={padL}
            x2={padL + plotW}
            y1={yZero}
            y2={yZero}
            stroke="#a1a1aa"
            strokeWidth={1}
          />
        ) : null}
        <AxisFrame
          layout={layout}
          yTicks={yTicks}
          y2Ticks={y2Ticks}
          yFormatter={v => formatNumberTick(v, ySamples)}
          y2Formatter={v => formatNumberTick(v, y2Samples.length ? y2Samples : ySamples)}
          xAxisLabel={chart.x_label}
          yAxisLabel={chart.y_label}
          y2AxisLabel={useSecondaryY ? chart.y2_label || chart.y_label : undefined}
          categoryLabels={{ labels: displayLabels, xs, plan }}
        />
        {showLegend ? (
          <g
            transform={
              useSecondaryY
                ? `translate(${padL} ${layout.height + 4})`
                : `translate(${padL + plotW + 10} ${padT + 4})`
            }
            data-chart-legend="series"
          >
            {series.map((ser, si) => (
              <g
                key={ser.name}
                transform={
                  useSecondaryY
                    ? `translate(${si * Math.min(120, legendMax * layout.fontSize * 0.55 + 28)} 0)`
                    : `translate(0 ${si * (layout.fontSize + 4)})`
                }
              >
                <rect width={8} height={8} fill={seriesFill[si % seriesFill.length]} rx={1} />
                <text x={12} y={7} fill="#52525b" style={{ fontSize: layout.fontSize }}>
                  {clipped(ser.name, legendMax)}
                </text>
              </g>
            ))}
          </g>
        ) : null}
        {showConditionalKey ? (
          <g
            data-conditional-key={chart.conditional_colour}
            transform={`translate(${padL} ${layout.height + (showLegend && useSecondaryY ? 20 : 4)})`}
          >
            <text
              x={0}
              y={7}
              fill="#71717a"
              style={{ fontSize: Math.max(10, layout.fontSize - 1) }}
            >
              Markers:
            </text>
            {(chart.conditional_colour === 'traffic'
              ? [
                  {
                    fill: '#A1A1AA',
                    label: trafficBand ? `Low ≤ ${bandText(trafficBand.lo)}` : 'Low',
                  },
                  {
                    fill: '#A15C12',
                    label: trafficBand
                      ? `Mid ${bandText(trafficBand.lo)}–${bandText(trafficBand.hi)}`
                      : 'Mid',
                  },
                  {
                    fill: '#1E6B58',
                    label: trafficBand ? `High ≥ ${bandText(trafficBand.hi)}` : 'High',
                  },
                ]
              : [
                  { fill: '#A1A1AA', label: 'Below mean' },
                  { fill: '#1E6B58', label: 'Above mean' },
                ]
            ).map((item, index) => (
              <g
                key={item.label}
                transform={`translate(${56 + index * (chart.conditional_colour === 'traffic' ? 118 : 72)} 0)`}
              >
                <circle cx={5} cy={3} r={4} fill={item.fill} />
                <text
                  x={14}
                  y={7}
                  fill="#52525b"
                  style={{ fontSize: Math.max(10, layout.fontSize - 1) }}
                >
                  {item.label}
                </text>
              </g>
            ))}
          </g>
        ) : null}
        {footnoteLines.map((line, index) => (
          <text
            key={line}
            data-chart-footnote
            x={padL}
            y={layout.height + bottomLegendH + 2 + (index + 1) * footnoteLineH}
            fill="#71717a"
            style={{ fontSize: layout.fontSize }}
          >
            {line}
          </text>
        ))}
      </svg>
    );
  }

  if (chart.kind === 'funnel') {
    const layout = baseLayout;
    const stages = chart.stages;
    const labelChars = layout.density === 'comfortable' ? 28 : 18;
    const labelPad = Math.min(
      320,
      Math.max(
        72,
        Math.round(
          Math.max(0, ...stages.map(c => Math.min(c.length, labelChars))) * layout.fontSize * 0.55 +
            16
        )
      )
    );
    const hasLetters = (chart.letters || []).some(letter => String(letter || '').trim());
    const labelDecimals = labelDecimalsOf(chart);
    const valueFormat = valueFormatOf(chart);
    const padL = Math.max(layout.padL, labelPad);
    const plotW = layout.width - padL - layout.padR;
    const maxV = Math.max(0, ...chart.values.map(v => Math.max(0, v)));
    const rowH = Math.max(
      layout.fontSize + 12,
      Math.min(56, (layout.height - layout.padT - 16) / Math.max(1, stages.length))
    );
    const barH = rowH * 0.82;
    const bodyH = layout.padT + stages.length * rowH + 8;
    const footnoteLines = chartFootnoteLines(chart);
    const footnoteLineH = layout.fontSize + 4;
    const footnoteH = footnoteLines.length ? footnoteLines.length * footnoteLineH + 6 : 0;
    const letterSize = Math.max(9, layout.fontSize - 1);
    const cx = padL + plotW / 2;
    return (
      <svg
        data-chart-kind="funnel"
        data-significance={hasLetters ? 'on' : undefined}
        data-data-labels={chart.data_labels !== false ? 'on' : undefined}
        data-label-decimals={
          chart.data_labels !== false && labelDecimals != null ? String(labelDecimals) : undefined
        }
        viewBox={`0 0 ${layout.width} ${bodyH + footnoteH}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        {stages.map((stage, i) => {
          const v = Math.max(0, chart.values[i] ?? 0);
          const w = maxV > 0 ? Math.max(2, (v / maxV) * plotW * 0.78) : 2;
          const y = layout.padT + i * rowH + (rowH - barH) / 2;
          const letter = String(chart.letters?.[i] || '').trim();
          const prev = i > 0 ? Math.max(0, chart.values[i - 1] ?? 0) : 0;
          const step = i > 0 && prev > 0 ? (v / prev) * 100 : null;
          const count = chart.counts?.[i];
          const baseTip = pointTip(stage, undefined, v, false, count);
          return (
            <g key={`${stage}-${i}`}>
              <rect
                data-funnel-stage
                x={cx - w / 2}
                y={y}
                width={w}
                height={barH}
                fill={seriesFill[0]}
                fillOpacity={Math.max(0.35, 1 - i * (0.55 / Math.max(1, stages.length - 1)))}
                rx={2}
              >
                <title>
                  {step === null
                    ? baseTip
                    : `${baseTip} · ${formatPercentLabel(step)} of the step before`}
                </title>
              </rect>
              <text
                x={padL - 8}
                y={y + barH / 2 + layout.fontSize * 0.35}
                textAnchor="end"
                fill="#52525b"
                style={{ fontSize: layout.fontSize }}
              >
                {clipped(stage, labelChars)}
              </text>
              {chart.data_labels !== false ? (
                <text
                  data-chart-data-label
                  x={cx}
                  y={y + barH / 2 + layout.fontSize * 0.35}
                  textAnchor="middle"
                  fill={w > 56 ? '#ffffff' : '#18181b'}
                  style={{ fontSize: layout.fontSize, fontWeight: 500 }}
                >
                  {formatPercentLabel(v, labelDecimals, valueFormat)}
                </text>
              ) : null}
              {step != null ? (
                <text
                  data-funnel-step
                  x={cx + w / 2 + 8}
                  y={y + barH / 2 + layout.fontSize * 0.35}
                  textAnchor="start"
                  fill="#71717a"
                  style={{ fontSize: letterSize }}
                >
                  {`${Math.round(step)}% of previous`}
                </text>
              ) : null}
              {letter ? (
                <text
                  data-chart-letter
                  x={cx - w / 2 - 6}
                  y={y + barH / 2 + letterSize * 0.35}
                  textAnchor="end"
                  fill="#27272a"
                  style={{ fontSize: letterSize, fontWeight: 600 }}
                >
                  {letter}
                </text>
              ) : null}
            </g>
          );
        })}
        {footnoteLines.map((line, index) => (
          <text
            key={line}
            data-chart-footnote
            x={padL}
            y={bodyH + 2 + (index + 1) * footnoteLineH}
            fill="#71717a"
            style={{ fontSize: layout.fontSize }}
          >
            {line}
          </text>
        ))}
      </svg>
    );
  }

  if (chart.kind === 'heatmap') {
    const layout = baseLayout;
    const labelChars = layout.density === 'comfortable' ? 28 : 18;
    const labelPad = Math.min(
      320,
      Math.max(
        72,
        Math.round(
          Math.max(0, ...chart.rows.map(c => Math.min(c.length, labelChars))) *
            layout.fontSize *
            0.55 +
            16
        )
      )
    );
    const padL = Math.max(layout.padL, labelPad);
    const plotW = layout.width - padL - layout.padR;
    const nCols = Math.max(1, chart.columns.length);
    const cellW = plotW / nCols;
    const headerH = layout.fontSize + 14;
    const cellH = Math.max(
      layout.fontSize + 10,
      Math.min(44, (layout.height - layout.padT - headerH) / Math.max(1, chart.rows.length))
    );
    const gridTop = layout.padT + headerH;
    const bodyH = gridTop + chart.rows.length * cellH + 8;
    const flat = chart.values.flat().filter(v => Number.isFinite(v));
    const lo = flat.length ? Math.min(...flat) : 0;
    const hi = flat.length ? Math.max(...flat) : 1;
    const span = hi - lo || 1;
    const hasLetters = (chart.letters || []).some(row => row.some(l => String(l || '').trim()));
    const showLabels = chart.data_labels !== false;
    const labelDecimals = labelDecimalsOf(chart);
    const valueFormat = valueFormatOf(chart);
    const colChars = Math.max(4, Math.floor(cellW / (layout.fontSize * 0.55)));
    const footnoteLines = chartFootnoteLines(chart);
    const footnoteLineH = layout.fontSize + 4;
    const footnoteH = footnoteLines.length ? footnoteLines.length * footnoteLineH + 6 : 0;
    return (
      <svg
        data-chart-kind="heatmap"
        data-significance={hasLetters ? 'on' : undefined}
        data-data-labels={showLabels ? 'on' : undefined}
        data-label-decimals={
          showLabels && labelDecimals != null ? String(labelDecimals) : undefined
        }
        viewBox={`0 0 ${layout.width} ${bodyH + footnoteH}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        {chart.columns.map((name, ci) => (
          <text
            key={`col-${name}-${ci}`}
            x={padL + ci * cellW + cellW / 2}
            y={layout.padT + headerH - 6}
            textAnchor="middle"
            fill="#52525b"
            style={{ fontSize: layout.fontSize }}
          >
            {clipped(name, colChars)}
          </text>
        ))}
        {chart.rows.map((rowLabel, ri) => (
          <g key={`row-${rowLabel}-${ri}`}>
            <text
              x={padL - 8}
              y={gridTop + ri * cellH + cellH / 2 + layout.fontSize * 0.35}
              textAnchor="end"
              fill="#52525b"
              style={{ fontSize: layout.fontSize }}
            >
              {clipped(rowLabel, labelChars)}
            </text>
            {chart.columns.map((name, ci) => {
              const v = chart.values[ri]?.[ci] ?? 0;
              const t = (v - lo) / span;
              const letter = String(chart.letters?.[ri]?.[ci] || '').trim();
              // Same letter test as the table: accent stroke marks significant cells.
              const significant = Boolean(letter);
              const ink = t > 0.55 ? '#ffffff' : significant ? CHART_HIGHLIGHT_ACCENT : '#18181b';
              return (
                <g key={`cell-${ri}-${ci}`}>
                  <rect
                    data-heatmap-cell
                    data-heatmap-sig={significant ? 'on' : undefined}
                    x={padL + ci * cellW + 1}
                    y={gridTop + ri * cellH + 1}
                    width={Math.max(1, cellW - 2)}
                    height={Math.max(1, cellH - 2)}
                    fill={seriesFill[0]}
                    fillOpacity={0.08 + 0.87 * t}
                    stroke={significant ? CHART_HIGHLIGHT_ACCENT : 'none'}
                    strokeWidth={significant ? 2 : 0}
                    rx={2}
                  >
                    <title>
                      {`${rowLabel} · ${name}: ${formatPercentLabel(v, undefined, valueFormat)}${letter ? ` ${letter}` : ''}${
                        typeof chart.counts?.[ri]?.[ci] === 'number'
                          ? ` · n ${formatCountLabel(chart.counts[ri]![ci]!)}`
                          : ''
                      }`}
                    </title>
                  </rect>
                  {showLabels || letter ? (
                    <text
                      data-chart-data-label={showLabels ? '' : undefined}
                      data-chart-letter={letter ? '' : undefined}
                      x={padL + ci * cellW + cellW / 2}
                      y={gridTop + ri * cellH + cellH / 2 + layout.fontSize * 0.35}
                      textAnchor="middle"
                      fill={ink}
                      style={{ fontSize: layout.fontSize, fontWeight: letter ? 600 : 450 }}
                    >
                      {[showLabels ? formatPercentLabel(v, labelDecimals, valueFormat) : '', letter]
                        .filter(Boolean)
                        .join(' ')}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        ))}
        {footnoteLines.map((line, index) => (
          <text
            key={line}
            data-chart-footnote
            x={padL}
            y={bodyH + 2 + (index + 1) * footnoteLineH}
            fill="#71717a"
            style={{ fontSize: layout.fontSize }}
          >
            {line}
          </text>
        ))}
      </svg>
    );
  }

  if (chart.kind === 'word_cloud') {
    const layout = baseLayout;
    const footnoteLines = chartFootnoteLines(chart);
    const footnoteLineH = layout.fontSize + 4;
    const footnoteH = footnoteLines.length ? footnoteLines.length * footnoteLineH + 6 : 0;
    const cloudTop = layout.padT + 4;
    const cloudH = Math.max(160, layout.height - cloudTop - 8);
    const cloudW = layout.width - layout.padL - layout.padR;
    const placed = layoutWordCloud(chart.words, cloudW, cloudH);
    const hasLetters = chart.words.some(word => String(word.letter || '').trim());
    return (
      <svg
        data-chart-kind="word_cloud"
        data-significance={hasLetters ? 'on' : undefined}
        viewBox={`0 0 ${layout.width} ${cloudTop + cloudH + footnoteH}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        {placed.map(word => {
          const fill = seriesFill[word.colorIndex % Math.max(1, seriesFill.length)] || '#1E6B58';
          const tip = pointTip(word.label, undefined, word.value, false, word.n);
          return (
            <g
              key={`${word.label}-${word.colorIndex}`}
              data-word-cloud-word
              data-word-label={word.label}
              data-word-value={String(word.value)}
            >
              <title>{tip}</title>
              <text
                x={layout.padL + word.x}
                y={cloudTop + word.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={fill}
                style={{
                  fontSize: word.fontSize,
                  fontWeight: word.fontSize >= 28 ? 700 : word.fontSize >= 18 ? 600 : 500,
                }}
              >
                {word.label}
              </text>
            </g>
          );
        })}
        {footnoteLines.map((line, index) => (
          <text
            key={line}
            data-chart-footnote
            x={layout.padL}
            y={cloudTop + cloudH + 2 + (index + 1) * footnoteLineH}
            fill="#71717a"
            style={{ fontSize: layout.fontSize }}
          >
            {line}
          </text>
        ))}
      </svg>
    );
  }

  if (chart.kind === 'sankey') {
    return renderSankeyChart(chart, baseLayout, seriesFill, ChartTitle);
  }

  if (chart.kind === 'stream') {
    const layout = baseLayout;
    const W = layout.width;
    const comfortable = layout.density === 'comfortable';
    const periods = chart.periods;
    const series = chart.series.filter(item => item.values.some(value => value > 0));
    const H = Math.max(layout.height, comfortable ? 340 : 240);
    if (!periods.length || !series.length) {
      return (
        <svg
          data-chart-kind="stream"
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full max-w-full"
          aria-hidden
        >
          <ChartTitle layout={{ ...layout, height: H }} title={chart.title} />
        </svg>
      );
    }
    const gutterR = comfortable ? 130 : 96;
    const padL = comfortable ? 24 : 16;
    const padT = layout.titleSize + (comfortable ? 24 : 16);
    const padB = comfortable ? 44 : 34;
    const plotW = Math.max(40, W - padL - gutterR);
    const plotH = Math.max(40, H - padT - padB);
    const layers = streamLayers(
      series.map(item => item.values),
      periods.length
    );
    const peak = Math.max(...layers.totals, 1);
    const sx = (index: number) =>
      periods.length === 1 ? padL + plotW / 2 : padL + (plotW * index) / (periods.length - 1);
    const sy = (value: number) => padT + plotH / 2 - (value / peak) * (plotH / 2);
    const periodStep = Math.max(
      1,
      Math.ceil(periods.length / Math.max(2, Math.floor(plotW / (layout.fontSize * 6))))
    );
    const labelChars = comfortable ? 18 : 13;

    return (
      <svg
        data-chart-kind="stream"
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={{ ...layout, height: H }} title={chart.title} />
        {series.map((item, seriesIndex) => {
          const colour = seriesFill[seriesIndex % seriesFill.length];
          const layer = layers.bands[seriesIndex];
          const top = layer.map((band, index) => ({ x: sx(index), y: sy(band.top) }));
          const bottom = layer
            .map((band, index) => ({ x: sx(index), y: sy(band.bottom) }))
            .reverse();
          const last = layer.length - 1;
          const labelY = sy((layer[last].top + layer[last].bottom) / 2);
          return (
            <g key={item.name} data-stream-series={item.name}>
              <path
                d={streamPath(top, bottom)}
                fill={colour}
                opacity={0.88}
                stroke="#fff"
                strokeWidth={0.75}
              />
              {layer[last].top - layer[last].bottom > peak * 0.04 ? (
                <text
                  x={sx(last) + 8}
                  y={labelY + layout.fontSize * 0.35}
                  fill="#3f3f46"
                  style={{ fontSize: layout.fontSize }}
                >
                  {clipped(item.name, labelChars)}
                </text>
              ) : null}
            </g>
          );
        })}
        {periods.map((period, index) =>
          index % periodStep === 0 || index === periods.length - 1 ? (
            <text
              key={`period-${index}`}
              x={sx(index)}
              y={H - padB + layout.fontSize + 8}
              textAnchor="middle"
              fill="#52525b"
              style={{ fontSize: layout.fontSize }}
            >
              {clipped(period, 12)}
            </text>
          ) : null
        )}
      </svg>
    );
  }

  if (chart.kind === 'bump') {
    const layout = baseLayout;
    const W = layout.width;
    const comfortable = layout.density === 'comfortable';
    const periods = chart.periods;
    const series = chart.series.filter(item => item.ranks.some(rank => rank !== null));
    const H = Math.max(layout.height, comfortable ? 340 : 240);
    if (!periods.length || !series.length) {
      return (
        <svg
          data-chart-kind="bump"
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full max-w-full"
          aria-hidden
        >
          <ChartTitle layout={{ ...layout, height: H }} title={chart.title} />
        </svg>
      );
    }
    const gutterR = comfortable ? 130 : 96;
    const padL = comfortable ? 40 : 30;
    const padT = layout.titleSize + (comfortable ? 24 : 16);
    const padB = comfortable ? 44 : 34;
    const plotW = Math.max(40, W - padL - gutterR);
    const plotH = Math.max(40, H - padT - padB);
    const maxRank = Math.max(
      series.length,
      ...series.flatMap(item => item.ranks.filter((rank): rank is number => rank !== null))
    );
    const sx = (index: number) =>
      periods.length === 1 ? padL + plotW / 2 : padL + (plotW * index) / (periods.length - 1);
    const sy = (rank: number) =>
      maxRank === 1 ? padT + plotH / 2 : padT + (plotH * (rank - 1)) / (maxRank - 1);
    const dot = comfortable ? 9 : 7;
    const labelChars = comfortable ? 18 : 13;
    const periodStep = Math.max(
      1,
      Math.ceil(periods.length / Math.max(2, Math.floor(plotW / (layout.fontSize * 6))))
    );

    return (
      <svg
        data-chart-kind="bump"
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={{ ...layout, height: H }} title={chart.title} />
        {Array.from({ length: maxRank }, (_, i) => i + 1).map(rank => (
          <g key={`rank-${rank}`}>
            <line
              x1={padL}
              x2={padL + plotW}
              y1={sy(rank)}
              y2={sy(rank)}
              stroke="#e4e4e7"
              strokeDasharray="2 4"
            />
            <text
              x={padL - 12}
              y={sy(rank) + layout.fontSize * 0.35}
              textAnchor="end"
              fill="#71717a"
              style={{ fontSize: layout.fontSize }}
            >
              {rank}
            </text>
          </g>
        ))}
        {periods.map((period, index) =>
          index % periodStep === 0 || index === periods.length - 1 ? (
            <text
              key={`period-${index}`}
              x={sx(index)}
              y={H - padB + layout.fontSize + 8}
              textAnchor="middle"
              fill="#52525b"
              style={{ fontSize: layout.fontSize }}
            >
              {clipped(period, 12)}
            </text>
          ) : null
        )}
        {series.map((item, seriesIndex) => {
          const colour = seriesFill[seriesIndex % seriesFill.length];
          const segments: { x: number; y: number }[][] = [];
          let current: { x: number; y: number }[] = [];
          item.ranks.forEach((rank, index) => {
            if (rank === null) {
              if (current.length) segments.push(current);
              current = [];
              return;
            }
            current.push({ x: sx(index), y: sy(rank) });
          });
          if (current.length) segments.push(current);
          let lastIndex = -1;
          item.ranks.forEach((rank, index) => {
            if (rank !== null) lastIndex = index;
          });
          const lastRank = lastIndex >= 0 ? item.ranks[lastIndex] : null;
          return (
            <g key={item.name} data-bump-series={item.name}>
              {segments.map((points, segmentIndex) =>
                points.length > 1 ? (
                  <polyline
                    key={segmentIndex}
                    fill="none"
                    stroke={colour}
                    strokeWidth={comfortable ? 3.5 : 2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={0.85}
                    points={points.map(point => `${point.x},${point.y}`).join(' ')}
                  />
                ) : null
              )}
              {item.ranks.map((rank, index) =>
                rank === null ? null : (
                  <g key={index}>
                    <circle cx={sx(index)} cy={sy(rank)} r={dot} fill={colour} />
                    <text
                      x={sx(index)}
                      y={sy(rank) + (comfortable ? 3.5 : 3)}
                      textAnchor="middle"
                      fill="#fff"
                      style={{ fontSize: comfortable ? 10 : 8, fontWeight: 600 }}
                    >
                      {rank}
                    </text>
                  </g>
                )
              )}
              {lastRank !== null && lastIndex >= 0 ? (
                <text
                  x={sx(lastIndex) + dot + 6}
                  y={sy(lastRank) + layout.fontSize * 0.35}
                  fill="#3f3f46"
                  style={{ fontSize: layout.fontSize }}
                >
                  {clipped(item.name, labelChars)}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    );
  }

  if (chart.kind === 'venn') {
    const layout = baseLayout;
    const W = layout.width;
    const comfortable = layout.density === 'comfortable';
    const H = Math.max(layout.height, comfortable ? 340 : 250);
    const sets = (chart.sets || []).slice(0, 3);
    const regions = chart.regions;
    const regionTotal =
      (regions.only_a || 0) +
      (regions.both || 0) +
      (regions.only_b || 0) +
      (regions.only_c || 0) +
      (regions.only_ab || 0) +
      (regions.only_ac || 0) +
      (regions.only_bc || 0) +
      (regions.abc || 0);
    if (sets.length < 2 || regionTotal <= 0) {
      return (
        <svg
          data-chart-kind="venn"
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full max-w-full"
          aria-hidden
        >
          <ChartTitle layout={{ ...layout, height: H }} title={chart.title} />
        </svg>
      );
    }
    const padT = layout.titleSize + (comfortable ? 34 : 28);
    const padB = comfortable ? 40 : 32;
    const minX = Math.min(...sets.map(s => s.cx - s.r));
    const maxX = Math.max(...sets.map(s => s.cx + s.r));
    const minY = Math.min(...sets.map(s => s.cy - s.r));
    const maxY = Math.max(...sets.map(s => s.cy + s.r));
    const availW = W - 2 * (comfortable ? 48 : 32);
    const availH = H - padT - padB;
    const scale = Math.min(availW / (maxX - minX || 1), availH / (maxY - minY || 1));
    const originX = W / 2 - ((minX + maxX) / 2) * scale;
    const originY = padT + availH / 2 - ((minY + maxY) / 2) * scale;
    const px = (v: number) => originX + v * scale;
    const py = (v: number) => originY + v * scale;
    const fmt = (value: number) =>
      Number.isInteger(value) ? value.toLocaleString('en-US') : value.toFixed(1);
    const regionText = (x: number, y: number, value: number, key: string, show: boolean) =>
      show && value > 0 ? (
        <text
          key={key}
          data-venn-region={key}
          x={x}
          y={y + layout.fontSize * 0.35}
          textAnchor="middle"
          fill="#27272a"
          style={{ fontSize: layout.fontSize + 1, fontWeight: 600 }}
        >
          {fmt(value)}
        </text>
      ) : null;
    const [a, b, c] = sets;
    return (
      <svg
        data-chart-kind="venn"
        data-venn-sets={sets.length}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={{ ...layout, height: H }} title={chart.title} />
        {sets.map((set, index) => (
          <circle
            key={set.label}
            cx={px(set.cx)}
            cy={py(set.cy)}
            r={set.r * scale}
            fill={seriesFill[index % seriesFill.length]}
            fillOpacity={0.45}
            stroke={seriesFill[index % seriesFill.length]}
          />
        ))}
        {a && b && !c
          ? (() => {
              const lensL = Math.max(a.cx - a.r, b.cx - b.r);
              const lensR = Math.min(a.cx + a.r, b.cx + b.r);
              const onlyAx = ((a.cx - a.r + lensL) / 2) * scale + originX;
              const onlyBx = ((lensR + b.cx + b.r) / 2) * scale + originX;
              const bothX = ((lensL + lensR) / 2) * scale + originX;
              return (
                <>
                  {regionText(onlyAx, originY, regions.only_a, 'only_a', regions.only_a > 0)}
                  {regionText(bothX, originY, regions.both, 'both', regions.both > 0)}
                  {regionText(onlyBx, originY, regions.only_b, 'only_b', regions.only_b > 0)}
                </>
              );
            })()
          : null}
        {a && b && c
          ? [
              regionText(px(a.cx - a.r * 0.45), py(a.cy), regions.only_a, 'only_a', true),
              regionText(px(b.cx + b.r * 0.45), py(b.cy), regions.only_b, 'only_b', true),
              regionText(px(c.cx), py(c.cy + c.r * 0.45), regions.only_c || 0, 'only_c', true),
              regionText(
                px((a.cx + b.cx) / 2),
                py((a.cy + b.cy) / 2 - 0.15),
                regions.only_ab || regions.both,
                'only_ab',
                true
              ),
              regionText(
                px((a.cx + c.cx) / 2),
                py((a.cy + c.cy) / 2),
                regions.only_ac || 0,
                'only_ac',
                true
              ),
              regionText(
                px((b.cx + c.cx) / 2),
                py((b.cy + c.cy) / 2),
                regions.only_bc || 0,
                'only_bc',
                true
              ),
              regionText(px(0), py(0), regions.abc || 0, 'abc', true),
            ]
          : null}
        {sets.map(set => (
          <text
            key={`label-${set.label}`}
            x={px(set.cx)}
            y={py(set.cy - set.r) - 8}
            textAnchor="middle"
            fill="#3f3f46"
            style={{ fontSize: layout.fontSize, fontWeight: 600 }}
          >
            {clipped(set.label, comfortable ? 28 : 20)}
          </text>
        ))}
        <text
          x={W / 2}
          y={H - 8}
          textAnchor="middle"
          fill="#71717a"
          style={{ fontSize: layout.fontSize }}
        >
          {`Neither: ${fmt(regions.neither)}`}
        </text>
      </svg>
    );
  }

  if (chart.kind === 'network') {
    return <NetworkChart chart={chart} density={baseLayout.density} />;
  }

  if (chart.kind === 'path_diagram') {
    const layout = baseLayout;
    const PD_W = layout.width;
    const PD_H = Math.max(layout.height, layout.density === 'comfortable' ? 320 : 240);
    const PD_PL = layout.density === 'comfortable' ? 36 : 24;
    const PD_PR = PD_PL;
    const PD_PT = layout.density === 'comfortable' ? 36 : 28;
    const PD_PB = 16;
    const plotWpd = PD_W - PD_PL - PD_PR;
    const plotHpd = PD_H - PD_PT - PD_PB;
    const nodePos = new Map<string, { cx: number; cy: number }>();
    for (const n of chart.nodes) {
      nodePos.set(n.id, {
        cx: PD_PL + n.x * plotWpd,
        cy: PD_PT + n.y * plotHpd,
      });
    }
    const nodeR = layout.density === 'comfortable' ? 22 : 18;
    const latentR = layout.density === 'comfortable' ? 26 : 22;
    const labelChars = layout.density === 'comfortable' ? 18 : 10;

    return (
      <svg
        data-chart-kind={chart.kind}
        viewBox={`0 0 ${PD_W} ${PD_H}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <defs>
          <marker id="arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" className="fill-zinc-400" />
          </marker>
        </defs>
        <text
          x={PD_PL}
          y={layout.titleSize + 2}
          fill="#3f3f46"
          style={{ fontSize: layout.titleSize, fontWeight: 500 }}
        >
          {chart.title}
        </text>
        {chart.edges.map((e, i) => {
          const from = nodePos.get(e.from);
          const to = nodePos.get(e.to);
          if (!from || !to) return null;
          const mx = (from.cx + to.cx) / 2;
          const my = (from.cy + to.cy) / 2 - 8;
          return (
            <g key={`${e.from}-${e.to}-${i}`}>
              <line
                x1={from.cx}
                y1={from.cy}
                x2={to.cx}
                y2={to.cy}
                className="stroke-zinc-400"
                strokeWidth={1.5}
                markerEnd="url(#arrow)"
              />
              {e.label ? (
                <text
                  x={mx}
                  y={my}
                  textAnchor="middle"
                  fill="#52525b"
                  style={{ fontSize: layout.fontSize }}
                >
                  {e.label}
                </text>
              ) : null}
            </g>
          );
        })}
        {chart.nodes.map(n => {
          const p = nodePos.get(n.id)!;
          const isLatent = n.kind === 'latent';
          const r = isLatent ? latentR : nodeR;
          return (
            <g key={n.id}>
              {isLatent ? (
                <ellipse
                  cx={p.cx}
                  cy={p.cy}
                  rx={r + 4}
                  ry={r - 4}
                  className="fill-violet-50 stroke-violet-400"
                  strokeWidth={1.5}
                />
              ) : (
                <rect
                  x={p.cx - r}
                  y={p.cy - r + 4}
                  width={r * 2}
                  height={r * 1.4}
                  rx={2}
                  className="fill-zinc-100 stroke-zinc-400"
                  strokeWidth={1.5}
                />
              )}
              <text
                x={p.cx}
                y={p.cy + 4}
                textAnchor="middle"
                fill="#3f3f46"
                style={{ fontSize: layout.fontSize }}
              >
                {clipped(n.label, labelChars)}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  if (chart.kind === 'radar') {
    return renderRadarChart(chart, baseLayout, seriesFill);
  }

  if (chart.kind === 'pictograph') {
    return renderPictographChart(chart, baseLayout);
  }

  if (chart.kind === 'dot' || chart.kind === 'snake') {
    return renderDotSnakeChart(chart, baseLayout, seriesFill);
  }

  if (chart.kind === 'palm') {
    return renderPalmChart(chart, baseLayout, seriesFill);
  }

  if (chart.kind === 'parallel') {
    return renderParallelChart(chart, baseLayout, seriesFill);
  }

  {
    const specialist = renderSpecialistChart(chart);
    if (specialist) return specialist;
  }

  if (chart.kind === 'number_tile') {
    return renderNumberTileChart(chart, baseLayout);
  }

  if (chart.kind === 'gauge') {
    return renderGaugeChart(chart, baseLayout);
  }

  if (chart.kind === 'map') {
    return renderMapChart(chart, baseLayout);
  }

  if (chart.kind === 'pie_clustered') {
    return renderClusteredPieChart(chart, baseLayout, seriesFill);
  }

  if (chart.kind === 'pie' || chart.kind === 'donut') {
    const layout = baseLayout;
    const isDonut = chart.kind === 'donut';
    const total = chart.values.reduce((sum, value) => sum + Math.max(0, value), 0);
    const showLegend = chart.show_legend !== false && chart.categories.length > 0;
    const showLabels = Boolean(chart.data_labels);
    const labelDecimals = labelDecimalsOf(chart);
    const valueFormat = valueFormatOf(chart);
    const legendMax = layout.density === 'comfortable' ? 28 : 16;
    const legendGutter = showLegend
      ? Math.min(180, Math.max(88, Math.round(legendMax * layout.fontSize * 0.6 + 20)))
      : 0;
    const pieW = Math.max(60, layout.plotW - legendGutter);
    const cx = layout.padL + pieW / 2;
    const cy = layout.padT + layout.plotH / 2;
    const r = Math.max(8, Math.min(pieW, layout.plotH) / 2 - 8);
    const innerR = isDonut ? r * 0.55 : 0;
    const hasLetters = (chart.letters || []).some(letter => String(letter || '').trim());
    const footnoteLines = chartFootnoteLines(chart);
    const footnoteLineH = layout.fontSize + 4;
    const footnoteH = footnoteLines.length ? footnoteLines.length * footnoteLineH + 6 : 0;
    let angle = -Math.PI / 2;
    const slices = chart.categories.map((label, i) => {
      const value = Math.max(0, chart.values[i] ?? 0);
      const sweep = total > 0 ? (value / total) * Math.PI * 2 : 0;
      const start = angle;
      angle += sweep;
      const large = sweep > Math.PI ? 1 : 0;
      const x1 = cx + r * Math.cos(start);
      const y1 = cy + r * Math.sin(start);
      const x2 = cx + r * Math.cos(start + sweep);
      const y2 = cy + r * Math.sin(start + sweep);
      const ix1 = cx + innerR * Math.cos(start + sweep);
      const iy1 = cy + innerR * Math.sin(start + sweep);
      const ix2 = cx + innerR * Math.cos(start);
      const iy2 = cy + innerR * Math.sin(start);
      const mid = start + sweep / 2;
      const letter = String(chart.letters?.[i] || '').trim();
      const labelR = isDonut ? (r + innerR) / 2 : r + 14;
      const d =
        sweep <= 0
          ? ''
          : isDonut
            ? sweep >= Math.PI * 2 - 0.0001
              ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} ` +
                `L ${cx - 0.01} ${cy - innerR} A ${innerR} ${innerR} 0 1 0 ${cx} ${cy - innerR} Z`
              : `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} ` +
                `L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${large} 0 ${ix2} ${iy2} Z`
            : sweep >= Math.PI * 2 - 0.0001
              ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
              : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
      return {
        d,
        label,
        fill: seriesFill[i % seriesFill.length],
        letter,
        share: total > 0 ? (value / total) * 100 : 0,
        lx: cx + labelR * Math.cos(mid),
        ly: cy + labelR * Math.sin(mid),
        // Share labels sit inside the slice (halfway out on a pie, mid-ring on a donut).
        sx: cx + (isDonut ? (r + innerR) / 2 : r * 0.62) * Math.cos(mid),
        sy: cy + (isDonut ? (r + innerR) / 2 : r * 0.62) * Math.sin(mid),
      };
    });
    return (
      <svg
        data-chart-kind={chart.kind}
        data-significance={hasLetters ? 'on' : undefined}
        data-data-labels={showLabels ? 'on' : undefined}
        viewBox={`0 0 ${layout.width} ${layout.height + footnoteH}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        {slices.map((slice, i) =>
          slice.d ? (
            <path key={`${slice.label}-${i}`} d={slice.d} fill={slice.fill}>
              <title>
                {pointTip(slice.label, undefined, chart.values[i] ?? 0, false, chart.counts?.[i])}
              </title>
            </path>
          ) : null
        )}
        {showLabels
          ? slices.map((slice, i) =>
              slice.d && slice.share >= 4 ? (
                <text
                  key={`share-${slice.label}-${i}`}
                  data-chart-data-label
                  x={slice.sx}
                  y={slice.sy - (slice.letter ? layout.fontSize * 0.6 : 0)}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#ffffff"
                  style={{ fontSize: Math.max(9, layout.fontSize - 1), fontWeight: 500 }}
                >
                  {formatPercentLabel(slice.share, labelDecimals, valueFormat)}
                </text>
              ) : null
            )
          : null}
        {showLegend ? (
          <g
            transform={`translate(${layout.padL + pieW + 10} ${layout.padT + 4})`}
            data-chart-legend="categories"
          >
            {slices.map((slice, i) => (
              <g
                key={`${slice.label}-${i}`}
                transform={`translate(0 ${i * (layout.fontSize + 4)})`}
              >
                <rect width={8} height={8} fill={slice.fill} rx={1} />
                <text x={12} y={7} fill="#52525b" style={{ fontSize: layout.fontSize }}>
                  {clipped(slice.label, legendMax)}
                </text>
              </g>
            ))}
          </g>
        ) : null}
        {slices.map((slice, i) =>
          slice.letter ? (
            <text
              key={`letter-${slice.label}-${i}`}
              data-chart-letter
              x={slice.lx}
              y={slice.ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#27272a"
              style={{ fontSize: Math.max(9, layout.fontSize - 1), fontWeight: 600 }}
            >
              {slice.letter}
            </text>
          ) : null
        )}
        {footnoteLines.map((line, index) => (
          <text
            key={line}
            data-chart-footnote
            x={layout.padL}
            y={layout.height + 2 + (index + 1) * footnoteLineH}
            fill="#71717a"
            style={{ fontSize: layout.fontSize }}
          >
            {line}
          </text>
        ))}
      </svg>
    );
  }

  if (chart.kind === 'density') {
    const series = chart.series || [];
    const xs = series.flatMap(item => item.points.map(point => point.x));
    const ys = series.flatMap(item => item.points.map(point => point.y));
    const x0 = xs.length ? Math.min(...xs) : 0;
    const x1 = xs.length ? Math.max(...xs) : 1;
    const yPeak = ys.length ? Math.max(...ys) : 1;
    // Headroom above the peak so the curve never kisses the title / plot edge.
    const y1 = (yPeak || 1) * 1.12;
    const showLegend = chart.show_legend !== false && series.length > 1;
    const legendMax = baseLayout.density === 'comfortable' ? 22 : 14;
    const legendGutter = showLegend
      ? Math.min(160, Math.max(72, Math.round(legendMax * baseLayout.fontSize * 0.6 + 20)))
      : 0;
    const layout = {
      ...baseLayout,
      padR: Math.max(baseLayout.padR, legendGutter),
      plotW: baseLayout.width - baseLayout.padL - Math.max(baseLayout.padR, legendGutter),
    };
    const sx = scaleLinear(x0, x1 || 1, layout.padL, layout.padL + layout.plotW);
    const sy = scaleLinear(0, y1 || 1, layout.padT + layout.plotH, layout.padT);
    return (
      <svg
        data-chart-kind="density"
        data-density-series={String(series.length)}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        {series.map((item, index) => (
          <polyline
            key={item.name}
            data-density-curve={item.name}
            fill="none"
            stroke={seriesFill[index % seriesFill.length]}
            strokeWidth={2}
            points={item.points.map(point => `${sx(point.x)},${sy(point.y)}`).join(' ')}
          >
            <title>
              {typeof item.n === 'number'
                ? `${item.name} · n ${formatCountLabel(item.n)}`
                : item.name}
            </title>
          </polyline>
        ))}
        <AxisFrame
          layout={layout}
          xTicks={ticksInDomain(x0, x1 || 1, layout.maxTicksX).map(value => ({
            value,
            x: sx(value),
          }))}
          yTicks={ticksInDomain(0, y1 || 1, layout.maxTicksY).map(value => ({
            value,
            y: sy(value),
          }))}
          xFormatter={value => formatNumberTick(value, xs.length ? xs : [0, 1])}
          yFormatter={value => formatNumberTick(value, ys.length ? ys : [0, 1])}
          xAxisLabel={chart.x_label}
          yAxisLabel={chart.y_label}
        />
        {showLegend ? (
          <g
            transform={`translate(${layout.padL + layout.plotW + 10} ${layout.padT + 4})`}
            data-chart-legend="series"
          >
            {series.map((item, index) => (
              <g key={item.name} transform={`translate(0 ${index * (layout.fontSize + 4)})`}>
                <rect width={8} height={8} fill={seriesFill[index % seriesFill.length]} rx={1} />
                <text x={12} y={7} fill="#52525b" style={{ fontSize: layout.fontSize }}>
                  {clipped(item.name, legendMax)}
                  <title>{item.name}</title>
                </text>
              </g>
            ))}
          </g>
        ) : null}
      </svg>
    );
  }

  if (chart.kind === 'violin') {
    const groups = chart.groups || [];
    const ys = groups.flatMap(group => [
      group.min,
      group.max,
      ...group.density.map(point => point.y),
    ]);
    const y0 = ys.length ? Math.min(...ys) : 0;
    const y1 = ys.length ? Math.max(...ys) : 1;
    const labels = groups.map(group => group.label);
    const slot = baseLayout.plotW / Math.max(1, groups.length);
    const xs = groups.map((_, index) => baseLayout.padL + index * slot + slot / 2);
    const plan = planCategoryLabels(
      labels,
      slot,
      baseLayout.fontSize,
      baseLayout.density,
      baseLayout.padB
    );
    const layout = withExtraPadB(baseLayout, plan.padB);
    const sy = scaleLinear(y0, y1 || 1, layout.padT + layout.plotH, layout.padT);
    return (
      <svg
        data-chart-kind="violin"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
        {groups.map((group, index) => {
          const cx = layout.padL + index * slot + slot / 2;
          const maxWidth = group.density.reduce((max, point) => Math.max(max, point.width), 0) || 1;
          const half = slot * 0.35;
          const right = group.density.map(
            point => `${cx + (point.width / maxWidth) * half},${sy(point.y)}`
          );
          const left = [...group.density]
            .reverse()
            .map(point => `${cx - (point.width / maxWidth) * half},${sy(point.y)}`);
          return (
            <g key={group.label}>
              <polygon
                points={[...right, ...left].join(' ')}
                fill={seriesFill[index % seriesFill.length]}
                fillOpacity={0.35}
              >
                <title>
                  {typeof group.n === 'number'
                    ? `${group.label} · median ${formatNumberTick(group.median, [group.median])} · n ${formatCountLabel(group.n)}`
                    : `${group.label} · median ${formatNumberTick(group.median, [group.median])}`}
                </title>
              </polygon>
              <line
                x1={cx - 8}
                x2={cx + 8}
                y1={sy(group.median)}
                y2={sy(group.median)}
                stroke="#18181b"
                strokeWidth={1.5}
              />
            </g>
          );
        })}
        <AxisFrame
          layout={layout}
          yTicks={ticksInDomain(y0, y1 || 1, layout.maxTicksY).map(value => ({
            value,
            y: sy(value),
          }))}
          yFormatter={value => formatNumberTick(value, ys.length ? ys : [0, 1])}
          yAxisLabel={chart.y_label}
          categoryLabels={{ labels, xs, plan }}
        />
      </svg>
    );
  }

  return (
    <svg
      data-chart-kind={chart.kind}
      viewBox={`0 0 ${baseLayout.width} ${baseLayout.height}`}
      className="h-auto w-full max-w-full"
      aria-hidden
    >
      <ChartTitle layout={baseLayout} title={chart.title} />
    </svg>
  );
}

export function ReportChart({
  chart,
  density = 'inline',
  className,
  preset = 'default',
  seriesColors,
  textScale = 1,
  figureNumber = 1,
  note = 'Axes are labelled in the units of the plotted variables.',
}: ReportChartProps) {
  const wrapRef = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      const w = Math.round(entries[0]?.contentRect.width ?? 0);
      if (w > 0) setWidth(prev => (prev === w ? prev : w));
    });
    ro.observe(el);
    const initial = Math.round(el.clientWidth);
    if (initial > 0) setWidth(initial);
    return () => ro.disconnect();
  }, []);

  const layout = computeLayout(density, width, textScale);
  const seriesFill = resolveSeriesColors(preset, null, seriesColors);

  const apa = preset === 'apa';

  return (
    <figure
      ref={wrapRef}
      className={className ?? 'w-full'}
      data-chart-preset={preset}
      style={
        apa ? { fontFamily: 'Arial, Helvetica, sans-serif', filter: 'grayscale(1)' } : undefined
      }
    >
      {apa ? (
        <>
          <p className="text-sm font-bold">Figure {figureNumber}</p>
          {chart.title ? <p className="text-sm italic">{chart.title}</p> : null}
        </>
      ) : null}
      <ChartBody chart={chart} layout={layout} seriesFill={seriesFill} />
      {chartAnnotationText(chart) ? (
        <div className="report-chart-annotation" data-chart-annotation>
          {chartAnnotationText(chart)}
        </div>
      ) : null}
      {apa ? <figcaption className="text-xs">Note. {note}</figcaption> : null}
    </figure>
  );
}
