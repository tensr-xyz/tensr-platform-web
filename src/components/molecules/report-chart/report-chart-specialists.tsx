'use client';

import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { Button } from '@/components/ui/button';
import { fitLabel } from '@/lib/text-fit';

const INK = '#1B1C1A';
const MUTED = '#6A6B66';
const ACCENT = '#1E6B58';
const WELL = '#F6F6F3';
const LINE = '#E7E6E1';
const PALETTE = ['#1E6B58', '#3A6EA5', '#A15C12', '#6B4E71', '#2F5D50', '#8B4513'];

function titleEl(title: string, width: number): ReactElement {
  const fitted = fitLabel(title, { widthPt: width - 24, fontPt: 13 });
  return (
    <text x={12} y={18} fill={INK} fontSize={13} fontFamily="Inter, sans-serif">
      {fitted.truncated ? <title>{fitted.fullText}</title> : null}
      {fitted.text}
    </text>
  );
}

/** Scale a specialist chart to its panel. A fixed pixel width clips inside a small multiple. */
function chartFrame(
  width: number,
  height: number
): {
  viewBox: string;
  width: string;
  height: string;
  preserveAspectRatio: string;
} {
  return {
    viewBox: `0 0 ${width} ${height}`,
    width: '100%',
    height: 'auto',
    preserveAspectRatio: 'xMidYMid meet',
  };
}

export function renderSpecialistChart(chart: AnalysisReportChart): ReactElement | null {
  if (chart.kind === 'sparkline') return <SparklineChart chart={chart} />;
  if (chart.kind === 'time_window') return <TimeWindowChart chart={chart} />;
  if (chart.kind === 'pyramid') return <PyramidChart chart={chart} />;
  if (chart.kind === 'mekko') return <MekkoChart chart={chart} />;
  if (chart.kind === 'diverging_bar') return <DivergingBarChart chart={chart} />;
  if (chart.kind === 'bar_skews') return <BarSkewsChart chart={chart} />;
  if (chart.kind === 'bean') return <BeanChart chart={chart} />;
  if (chart.kind === 'histogram_2d') return <Histogram2dChart chart={chart} />;
  if (chart.kind === 'categorised_histogram') return <CategorisedHistogramChart chart={chart} />;
  if (chart.kind === 'bar_crosstab') return <BarCrosstabChart chart={chart} />;
  if (chart.kind === 'bar_race') return <BarRaceChart chart={chart} />;
  return null;
}

function SparklineChart({
  chart,
}: {
  chart: Extract<AnalysisReportChart, { kind: 'sparkline' }>;
}): ReactElement {
  const periods = chart.periods || [];
  const series = chart.series || [];
  const width = 520;
  const rowH = 28;
  const height = 36 + series.length * rowH;
  const plotW = 280;
  const max = Math.max(1, ...series.flatMap(s => s.values));
  return (
    <svg
      {...chartFrame(width, height)}
      data-chart-kind="sparkline"
      role="img"
      aria-label={chart.title}
    >
      {titleEl(chart.title, width)}
      {series.map((item, index) => {
        const y0 = 32 + index * rowH;
        const pts = item.values
          .map((value, i) => {
            const x =
              periods.length <= 1 ? plotW / 2 : (i / Math.max(1, periods.length - 1)) * plotW;
            const y = y0 + 16 - (value / max) * 16;
            return `${x + 160},${y}`;
          })
          .join(' ');
        return (
          <g key={item.name} data-sparkline-series={item.name}>
            <text x={12} y={y0 + 14} fill={MUTED} fontSize={11}>
              {fitLabel(item.name, { widthPt: 140, fontPt: 11 }).text}
            </text>
            <polyline
              fill="none"
              stroke={PALETTE[index % PALETTE.length]}
              strokeWidth={1.5}
              points={pts}
            />
          </g>
        );
      })}
    </svg>
  );
}

function TimeWindowChart({
  chart,
}: {
  chart: Extract<AnalysisReportChart, { kind: 'time_window' }>;
}): ReactElement {
  const periods = chart.periods || [];
  const series = chart.series || [];
  const [start, setStart] = useState(Math.max(0, Number(chart.window_start) || 0));
  const [end, setEnd] = useState(
    Math.min(
      Math.max(0, periods.length - 1),
      Number.isFinite(Number(chart.window_end)) ? Number(chart.window_end) : periods.length - 1
    )
  );
  const dragEdge = useRef<'start' | 'end' | null>(null);
  const width = 560;
  const height = 280;
  const plot = { left: 48, top: 40, right: 16, bottom: 56 };
  const plotW = width - plot.left - plot.right;
  const plotH = height - plot.top - plot.bottom;
  const lo = Math.min(start, end);
  const hi = Math.max(start, end);
  const max = Math.max(1, ...series.flatMap(s => s.values.slice(lo, hi + 1)));
  const last = Math.max(0, periods.length - 1);
  const periodAt = (clientX: number, svg: SVGSVGElement) => {
    const box = svg.getBoundingClientRect();
    const x = ((clientX - box.left) / Math.max(1, box.width)) * width;
    const t = (x - plot.left) / Math.max(1, plotW);
    return Math.max(0, Math.min(last, Math.round(t * last)));
  };
  const moveEdge = (clientX: number, svg: SVGSVGElement) => {
    const edge = dragEdge.current;
    if (!edge) return;
    const index = periodAt(clientX, svg);
    if (edge === 'start') setStart(Math.min(index, end));
    else setEnd(Math.max(index, start));
  };
  const xAt = (index: number) =>
    last <= 0 ? plot.left + plotW / 2 : plot.left + (index / last) * plotW;
  return (
    <div data-chart-kind="time_window" data-time-window={`${lo}-${hi}`}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={chart.title}
        onPointerMove={event => moveEdge(event.clientX, event.currentTarget)}
        onPointerUp={() => {
          dragEdge.current = null;
        }}
        onPointerLeave={() => {
          dragEdge.current = null;
        }}
      >
        {titleEl(chart.title, width)}
        <rect x={plot.left} y={plot.top} width={plotW} height={plotH} fill={WELL} stroke={LINE} />
        <rect
          data-time-window-handle="start"
          x={xAt(lo) - 6}
          y={plot.top}
          width={12}
          height={plotH}
          fill={ACCENT}
          opacity={0.35}
          style={{ cursor: 'ew-resize' }}
          onPointerDown={event => {
            dragEdge.current = 'start';
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }}
        />
        <rect
          data-time-window-handle="end"
          x={xAt(hi) - 6}
          y={plot.top}
          width={12}
          height={plotH}
          fill={ACCENT}
          opacity={0.35}
          style={{ cursor: 'ew-resize' }}
          onPointerDown={event => {
            dragEdge.current = 'end';
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }}
        />
        {series.map((item, si) => {
          const pts = item.values
            .map((value, i) => {
              if (i < lo || i > hi) return null;
              const x =
                lo === hi
                  ? plot.left + plotW / 2
                  : plot.left + ((i - lo) / Math.max(1, hi - lo)) * plotW;
              const y = plot.top + plotH - (value / max) * plotH;
              return `${x},${y}`;
            })
            .filter(Boolean)
            .join(' ');
          return (
            <polyline
              key={item.name}
              data-time-window-series={item.name}
              fill="none"
              stroke={PALETTE[si % PALETTE.length]}
              strokeWidth={2}
              points={pts}
            />
          );
        })}
        {periods[lo] ? (
          <text x={plot.left} y={height - 28} fill={MUTED} fontSize={10}>
            {periods[lo]}
          </text>
        ) : null}
        {periods[hi] ? (
          <text x={width - plot.right - 80} y={height - 28} fill={MUTED} fontSize={10}>
            {periods[hi]}
          </text>
        ) : null}
      </svg>
      <div
        className="report-chart-time-window-controls"
        style={{ display: 'flex', gap: 8, padding: '0 12px 8px', alignItems: 'center' }}
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Move window earlier"
          disabled={start <= 0 && end <= 0}
          onClick={() => {
            setStart(s => Math.max(0, s - 1));
            setEnd(e => Math.max(0, e - 1));
          }}
        >
          Earlier
        </Button>
        <span style={{ fontSize: 12, color: MUTED }}>
          {periods[lo] || ''} – {periods[hi] || ''}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Move window later"
          disabled={end >= periods.length - 1}
          onClick={() => {
            setStart(s => Math.min(periods.length - 1, s + 1));
            setEnd(e => Math.min(periods.length - 1, e + 1));
          }}
        >
          Later
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Widen window"
          disabled={start <= 0 && end >= periods.length - 1}
          onClick={() => {
            setStart(s => Math.max(0, s - 1));
            setEnd(e => Math.min(periods.length - 1, e + 1));
          }}
        >
          Widen
        </Button>
      </div>
    </div>
  );
}

function PyramidChart({
  chart,
}: {
  chart: Extract<AnalysisReportChart, { kind: 'pyramid' }>;
}): ReactElement {
  const bands = chart.bands || [];
  const max = Math.max(1, ...bands.map(b => Number(b.value) || 0));
  const width = 480;
  const rowH = 36;
  const height = 40 + bands.length * rowH;
  return (
    <svg
      {...chartFrame(width, height)}
      data-chart-kind="pyramid"
      role="img"
      aria-label={chart.title}
    >
      {titleEl(chart.title, width)}
      {bands.map((band, index) => {
        const barW = ((Number(band.value) || 0) / max) * (width - 160);
        const y = 32 + index * rowH;
        return (
          <g key={band.label} data-pyramid-band={band.label}>
            <text x={12} y={y + 16} fill={MUTED} fontSize={11}>
              {fitLabel(band.label, { widthPt: 140, fontPt: 11 }).text}
            </text>
            <rect x={160} y={y} width={barW} height={22} fill={ACCENT} rx={3} />
            <text x={168 + barW} y={y + 15} fill={INK} fontSize={11}>
              {Math.round(Number(band.value) || 0).toLocaleString()}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function MekkoChart({
  chart,
}: {
  chart: Extract<AnalysisReportChart, { kind: 'mekko' }>;
}): ReactElement {
  const columns = chart.columns || [];
  const total = columns.reduce((sum, col) => sum + Math.max(0, Number(col.width) || 0), 0) || 1;
  const legend = Array.from(
    new Map(
      columns.flatMap(col => (col.segments || []).map(seg => [seg.label, seg.label] as const))
    ).values()
  );
  const legendW = legend.length ? 120 : 0;
  const width = 560;
  const height = 300;
  const plot = { left: 16, top: 36, right: 16 + legendW, bottom: 44 };
  const plotW = width - plot.left - plot.right;
  const plotH = height - plot.top - plot.bottom;
  let x = plot.left;
  return (
    <svg {...chartFrame(width, height)} data-chart-kind="mekko" role="img" aria-label={chart.title}>
      {titleEl(chart.title, width)}
      {columns.map((col, ci) => {
        const colW = (Math.max(0, Number(col.width) || 0) / total) * plotW;
        let y = plot.top + plotH;
        const segments = [...(col.segments || [])].reverse();
        const node = (
          <g key={col.label} data-mekko-column={col.label}>
            {segments.map((seg, si) => {
              const h = (Number(seg.share) || 0) * plotH;
              y -= h;
              const color = PALETTE[si % PALETTE.length];
              return (
                <g key={seg.label}>
                  <rect
                    x={x}
                    y={y}
                    width={Math.max(0, colW - 1)}
                    height={Math.max(0, h)}
                    fill={color}
                  />
                  {h >= 14 && colW >= 28 ? (
                    <text
                      data-mekko-value
                      x={x + colW / 2}
                      y={y + h / 2 + 4}
                      textAnchor="middle"
                      fill="#fff"
                      fontSize={10}
                    >
                      {Math.round((Number(seg.share) || 0) * 100)}
                    </text>
                  ) : null}
                </g>
              );
            })}
            <text x={x + colW / 2} y={height - 16} textAnchor="middle" fill={MUTED} fontSize={10}>
              {fitLabel(col.label, { widthPt: Math.max(24, colW), fontPt: 10 }).text}
            </text>
          </g>
        );
        x += colW;
        return node;
      })}
      {legend.map((label, index) => (
        <g key={label} data-mekko-legend={label}>
          <rect
            x={width - legendW + 8}
            y={40 + index * 18}
            width={10}
            height={10}
            fill={PALETTE[index % PALETTE.length]}
          />
          <text x={width - legendW + 24} y={49 + index * 18} fill={MUTED} fontSize={11}>
            {fitLabel(label, { widthPt: legendW - 32, fontPt: 11 }).text}
          </text>
        </g>
      ))}
    </svg>
  );
}

function DivergingBarChart({
  chart,
}: {
  chart: Extract<AnalysisReportChart, { kind: 'diverging_bar' }>;
}): ReactElement {
  const cats = chart.categories || [];
  const values = chart.values || [];
  const maxAbs = Math.max(1, ...values.map(v => Math.abs(Number(v) || 0)));
  const width = 520;
  const rowH = 28;
  const height = 40 + cats.length * rowH;
  const mid = width / 2;
  return (
    <svg
      {...chartFrame(width, height)}
      data-chart-kind="diverging_bar"
      role="img"
      aria-label={chart.title}
    >
      {titleEl(chart.title, width)}
      <line x1={mid} y1={28} x2={mid} y2={height - 8} stroke={LINE} />
      {cats.map((cat, index) => {
        const value = Number(values[index]) || 0;
        const barW = (Math.abs(value) / maxAbs) * (mid - 80);
        const y = 32 + index * rowH;
        const x = value >= 0 ? mid : mid - barW;
        return (
          <g key={cat} data-diverging-row={cat}>
            <text x={12} y={y + 14} fill={MUTED} fontSize={11}>
              {fitLabel(cat, { widthPt: mid - 90, fontPt: 11 }).text}
            </text>
            <rect
              x={x}
              y={y}
              width={barW}
              height={18}
              fill={value >= 0 ? ACCENT : '#A15C12'}
              rx={2}
            />
          </g>
        );
      })}
    </svg>
  );
}

function BarSkewsChart({
  chart,
}: {
  chart: Extract<AnalysisReportChart, { kind: 'bar_skews' }>;
}): ReactElement {
  const bars = chart.bars || [];
  const max = Math.max(1, ...bars.map(b => Math.abs(Number(b.value) || 0)));
  const width = 520;
  const height = 220;
  const plot = { left: 40, top: 40, right: 16, bottom: 40 };
  const plotW = width - plot.left - plot.right;
  const plotH = height - plot.top - plot.bottom;
  const barW = plotW / Math.max(1, bars.length);
  return (
    <svg
      {...chartFrame(width, height)}
      data-chart-kind="bar_skews"
      role="img"
      aria-label={chart.title}
    >
      {titleEl(chart.title, width)}
      {bars.map((bar, index) => {
        const h = (Math.abs(Number(bar.value) || 0) / max) * plotH;
        const x = plot.left + index * barW + 4;
        const y = plot.top + plotH - h;
        return (
          <g key={bar.label} data-bar-skew={bar.label}>
            <rect x={x} y={y} width={Math.max(4, barW - 8)} height={h} fill={ACCENT} rx={2} />
            <text x={x + barW / 2} y={height - 18} textAnchor="middle" fill={MUTED} fontSize={10}>
              {fitLabel(bar.label, { widthPt: barW, fontPt: 10 }).text}
            </text>
            <text x={x + barW / 2} y={y - 4} textAnchor="middle" fill={INK} fontSize={9}>
              skew {Number(bar.skew).toFixed(1)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function BeanChart({
  chart,
}: {
  chart: Extract<AnalysisReportChart, { kind: 'bean' }>;
}): ReactElement {
  const groups = chart.groups || [];
  const width = 520;
  const height = 240;
  const plot = { left: 40, top: 36, right: 16, bottom: 36 };
  const plotW = width - plot.left - plot.right;
  const plotH = height - plot.top - plot.bottom;
  const allY = groups.flatMap(g => g.points);
  const yMin = Math.min(...allY, 0);
  const yMax = Math.max(...allY, 1);
  const yScale = (v: number) => plot.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;
  const slot = plotW / Math.max(1, groups.length);
  return (
    <svg {...chartFrame(width, height)} data-chart-kind="bean" role="img" aria-label={chart.title}>
      {titleEl(chart.title, width)}
      {groups.map((group, gi) => {
        const cx = plot.left + slot * gi + slot / 2;
        const maxW = slot * 0.35;
        return (
          <g key={group.label} data-bean-group={group.label}>
            {group.density.map((d, di) => {
              const yw = yScale(d.y);
              const half = (d.width || 0) * maxW;
              return (
                <line
                  key={di}
                  x1={cx - half}
                  x2={cx + half}
                  y1={yw}
                  y2={yw}
                  stroke={ACCENT}
                  strokeWidth={2}
                  opacity={0.35}
                />
              );
            })}
            {group.points.slice(0, 40).map((p, pi) => (
              <circle key={pi} cx={cx} cy={yScale(p)} r={1.5} fill={INK} opacity={0.45} />
            ))}
            <text x={cx} y={height - 14} textAnchor="middle" fill={MUTED} fontSize={10}>
              <title>{`${group.label} · median ${group.median}${
                typeof group.n === 'number' ? ` · n ${group.n}` : ''
              }`}</title>
              {fitLabel(group.label, { widthPt: slot, fontPt: 10 }).text}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Histogram2dChart({
  chart,
}: {
  chart: Extract<AnalysisReportChart, { kind: 'histogram_2d' }>;
}): ReactElement {
  const counts = chart.counts || [];
  const rows = counts.length;
  const cols = counts[0]?.length || 0;
  const max = Math.max(1, ...counts.flatMap(row => row));
  const width = 360;
  const height = 320;
  const plot = { left: 40, top: 36, right: 16, bottom: 40 };
  const cellW = (width - plot.left - plot.right) / Math.max(1, cols);
  const cellH = (height - plot.top - plot.bottom) / Math.max(1, rows);
  return (
    <svg
      {...chartFrame(width, height)}
      data-chart-kind="histogram_2d"
      role="img"
      aria-label={chart.title}
    >
      {titleEl(chart.title, width)}
      {counts.map((row, ri) =>
        row.map((count, ci) => {
          const t = count / max;
          return (
            <rect
              key={`${ri}-${ci}`}
              x={plot.left + ci * cellW}
              y={plot.top + (rows - 1 - ri) * cellH}
              width={cellW}
              height={cellH}
              fill={ACCENT}
              opacity={0.12 + t * 0.88}
            />
          );
        })
      )}
    </svg>
  );
}

function CategorisedHistogramChart({
  chart,
}: {
  chart: Extract<AnalysisReportChart, { kind: 'categorised_histogram' }>;
}): ReactElement {
  const panels = chart.panels || [];
  const width = 560;
  const panelH = 100;
  const height = 36 + panels.length * panelH;
  return (
    <svg
      {...chartFrame(width, height)}
      data-chart-kind="categorised_histogram"
      role="img"
      aria-label={chart.title}
    >
      {titleEl(chart.title, width)}
      {panels.map((panel, pi) => {
        const y0 = 32 + pi * panelH;
        const max = Math.max(1, ...panel.bins.map(b => Number(b.count) || 0));
        const barW = (width - 40) / Math.max(1, panel.bins.length);
        return (
          <g key={panel.label} data-cat-hist={panel.label}>
            <text x={12} y={y0 + 12} fill={MUTED} fontSize={11}>
              {fitLabel(panel.label, { widthPt: 200, fontPt: 11 }).text}
            </text>
            {panel.bins.map((bin, bi) => {
              const h = ((Number(bin.count) || 0) / max) * 56;
              return (
                <rect
                  key={bi}
                  x={20 + bi * barW}
                  y={y0 + 72 - h}
                  width={Math.max(2, barW - 2)}
                  height={h}
                  fill={ACCENT}
                />
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

function BarCrosstabChart({
  chart,
}: {
  chart: Extract<AnalysisReportChart, { kind: 'bar_crosstab' }>;
}): ReactElement {
  const cats = chart.categories || [];
  const series = chart.series || [];
  const legendW = series.length ? 110 : 0;
  const width = 560;
  const height = 280;
  const plot = { left: 48, top: 40, right: 16 + legendW, bottom: 48 };
  const plotW = width - plot.left - plot.right;
  const plotH = height - plot.top - plot.bottom;
  const groupW = plotW / Math.max(1, cats.length);
  const barW = groupW / Math.max(1, series.length + 1);
  const max = Math.max(1, ...series.flatMap(s => s.values));
  return (
    <svg
      {...chartFrame(width, height)}
      data-chart-kind="bar_crosstab"
      role="img"
      aria-label={chart.title}
    >
      {titleEl(chart.title, width)}
      <line
        x1={plot.left}
        y1={plot.top}
        x2={plot.left}
        y2={plot.top + plotH}
        stroke={LINE}
        data-crosstab-yaxis
      />
      <line
        x1={plot.left}
        y1={plot.top + plotH}
        x2={plot.left + plotW}
        y2={plot.top + plotH}
        stroke={LINE}
      />
      <text x={12} y={plot.top + 8} fill={MUTED} fontSize={10}>
        {fitLabel(chart.y_label || 'Percent', { widthPt: 40, fontPt: 10 }).text}
      </text>
      {cats.map((cat, ci) => (
        <g key={cat} data-crosstab-cat={cat}>
          {series.map((serie, si) => {
            const value = Number(serie.values[ci]) || 0;
            const h = (value / max) * plotH;
            const x = plot.left + ci * groupW + si * barW + 4;
            return (
              <g key={serie.name}>
                <rect
                  x={x}
                  y={plot.top + plotH - h}
                  width={Math.max(2, barW - 2)}
                  height={h}
                  fill={PALETTE[si % PALETTE.length]}
                />
                {h >= 12 && barW >= 14 ? (
                  <text
                    data-crosstab-value
                    x={x + Math.max(2, barW - 2) / 2}
                    y={plot.top + plotH - h - 4}
                    textAnchor="middle"
                    fill={INK}
                    fontSize={9}
                  >
                    {Math.round(value)}
                  </text>
                ) : null}
              </g>
            );
          })}
          <text
            x={plot.left + ci * groupW + groupW / 2}
            y={height - 18}
            textAnchor="middle"
            fill={MUTED}
            fontSize={10}
          >
            {fitLabel(cat, { widthPt: groupW, fontPt: 10 }).text}
          </text>
        </g>
      ))}
      {series.map((serie, index) => (
        <g key={serie.name} data-crosstab-legend={serie.name}>
          <rect
            x={width - legendW + 8}
            y={44 + index * 18}
            width={10}
            height={10}
            fill={PALETTE[index % PALETTE.length]}
          />
          <text x={width - legendW + 24} y={53 + index * 18} fill={MUTED} fontSize={11}>
            {fitLabel(serie.name, { widthPt: legendW - 32, fontPt: 11 }).text}
          </text>
        </g>
      ))}
    </svg>
  );
}

function BarRaceChart({
  chart,
}: {
  chart: Extract<AnalysisReportChart, { kind: 'bar_race' }>;
}): ReactElement {
  const frames = chart.frames || [];
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const frame = frames[Math.min(index, Math.max(0, frames.length - 1))];
  const bars = useMemo(() => frame?.bars || [], [frame]);
  const max = Math.max(1, ...bars.map(b => Number(b.value) || 0));
  const width = 520;
  const rowH = 26;
  const height = 48 + bars.length * rowH;
  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const timer = window.setInterval(() => {
      setIndex(current => (current + 1) % frames.length);
    }, 700);
    return () => window.clearInterval(timer);
  }, [playing, frames.length]);
  return (
    <div
      data-chart-kind="bar_race"
      data-bar-race-period={frame?.period || ''}
      data-bar-race-playing={playing ? 'true' : 'false'}
    >
      <svg {...chartFrame(width, height)} role="img" aria-label={chart.title}>
        {titleEl(`${chart.title} — ${frame?.period || ''}`, width)}
        {bars.map((bar, bi) => {
          const w = ((Number(bar.value) || 0) / max) * (width - 180);
          const y = 36 + bi * rowH;
          return (
            <g key={bar.name} data-race-bar={bar.name}>
              <text x={12} y={y + 14} fill={MUTED} fontSize={11}>
                {fitLabel(bar.name, { widthPt: 120, fontPt: 11 }).text}
              </text>
              <rect
                x={140}
                y={y}
                width={w}
                height={18}
                fill={PALETTE[bi % PALETTE.length]}
                rx={2}
              />
            </g>
          );
        })}
      </svg>
      <div style={{ display: 'flex', gap: 8, padding: '0 12px 8px', alignItems: 'center' }}>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={playing ? 'Pause race' : 'Play race'}
          onClick={() => setPlaying(value => !value)}
          disabled={frames.length < 2}
        >
          {playing ? 'Pause' : 'Play'}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Previous period"
          onClick={() => {
            setPlaying(false);
            setIndex(i => Math.max(0, i - 1));
          }}
          disabled={index <= 0}
        >
          Prev
        </Button>
        <span style={{ fontSize: 12, color: MUTED, flex: 1, textAlign: 'center' }}>
          {frame?.period || ''}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Next period"
          onClick={() => {
            setPlaying(false);
            setIndex(i => Math.min(frames.length - 1, i + 1));
          }}
          disabled={index >= frames.length - 1}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
