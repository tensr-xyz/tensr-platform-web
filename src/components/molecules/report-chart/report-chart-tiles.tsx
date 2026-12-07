/** Number tile and gauge marks for Tables Chart (TEN-146 C10). */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { chartAnnotationText, chartFootnoteLines } from '@/lib/chart-error-bars';
import { formatBannerFigure } from '@/lib/chart-banner-tiles';
import type { ChartLayout } from '@/utils/chart-axis';

type TileChart = Extract<AnalysisReportChart, { kind: 'number_tile' | 'gauge' }>;
type Tile = TileChart['tiles'][number];

function ChartTitle({ layout, title }: { layout: ChartLayout; title: string }) {
  if (!title) return null;
  return (
    <text
      x={layout.width / 2}
      y={Math.max(14, layout.padT * 0.55)}
      textAnchor="middle"
      fill="#18181b"
      style={{ fontSize: layout.fontSize + 1, fontWeight: 600 }}
    >
      {title}
    </text>
  );
}

function tileTip(tile: Tile, format: TileChart['format']): string {
  const value = formatBannerFigure(tile.value, format || 'plain', 1);
  const base = `${tile.label}: ${value}`;
  return typeof tile.n === 'number' && Number.isFinite(tile.n)
    ? `${base} · n ${Math.round(tile.n)}`
    : base;
}

function footnoteBlock(
  chart: TileChart,
  layout: ChartLayout,
  width: number,
  height: number,
  y0: number
) {
  const lines = [...chartFootnoteLines(chart), chartAnnotationText(chart)].filter(Boolean);
  if (!lines.length) return null;
  const lineH = layout.fontSize + 4;
  return lines.map((line, index) => (
    <text
      key={`fn-${index}`}
      x={layout.padL}
      y={Math.min(height - 4, y0 + (index + 1) * lineH)}
      fill="#71717a"
      style={{ fontSize: layout.fontSize - 1 }}
    >
      {line}
    </text>
  ));
}

/**
 * Semicircle gauge on SVG (y grows downward): angles from π (left) to 0 (right)
 * through the TOP, so mid values point up — never below the hub.
 */
export function gaugeGeometry(
  value: number,
  min: number,
  max: number,
  cx: number,
  cy: number,
  r: number
) {
  const span = Math.max(1e-9, max - min);
  const t = Math.max(0, Math.min(1, (value - min) / span));
  const start = Math.PI;
  const end = 0;
  const angle = start + t * (end - start);
  const polar = (a: number, radius: number) => ({
    x: cx + radius * Math.cos(a),
    // SVG y is down; negate sin so the arc stays above the hub.
    y: cy - radius * Math.sin(a),
  });
  const arc = (from: number, to: number) => {
    const a0 = polar(from, r);
    const a1 = polar(to, r);
    const large = Math.abs(to - from) > Math.PI ? 1 : 0;
    // sweep-flag 0 = counterclockwise in SVG = through the top with -sin.
    return `M ${a0.x} ${a0.y} A ${r} ${r} 0 ${large} 0 ${a1.x} ${a1.y}`;
  };
  const tip = polar(angle, r - 2);
  return {
    track: arc(start, end),
    fill: t > 0 ? arc(start, angle) : '',
    tip,
    hub: { x: cx, y: cy },
  };
}

export function renderNumberTileChart(
  chart: Extract<AnalysisReportChart, { kind: 'number_tile' }>,
  layout: ChartLayout
) {
  const tiles = chart.tiles || [];
  const format = chart.format || 'plain';
  const footnoteLines = [...chartFootnoteLines(chart), chartAnnotationText(chart)].filter(Boolean);
  const footnoteH = footnoteLines.length ? footnoteLines.length * (layout.fontSize + 4) + 8 : 0;
  const cols = Math.min(tiles.length || 1, tiles.length <= 3 ? tiles.length : 3);
  const rows = Math.max(1, Math.ceil(tiles.length / cols));
  const gap = 16;
  const plotTop = layout.padT + (chart.title ? 8 : 0);
  const plotH = Math.max(80, layout.height - plotTop - layout.padB - footnoteH);
  const plotW = Math.max(80, layout.width - layout.padL - layout.padR);
  const cellW = (plotW - gap * (cols - 1)) / cols;
  const cellH = (plotH - gap * (rows - 1)) / rows;
  const figureSize = Math.max(28, Math.min(72, Math.round(Math.min(cellW * 0.4, cellH * 0.45))));

  return (
    <svg
      data-chart-kind="number_tile"
      data-tile-count={String(tiles.length)}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      width="100%"
      height="100%"
      role="img"
      aria-label={chart.title || 'Number tile'}
    >
      <ChartTitle layout={layout} title={chart.title} />
      {tiles.map((tile, index) => {
        const col = index % cols;
        const row = Math.floor(index / cols);
        const x = layout.padL + col * (cellW + gap);
        const y = plotTop + row * (cellH + gap);
        const cx = x + cellW / 2;
        const valueY = y + cellH * 0.42;
        const labelY = valueY + figureSize * 0.55 + 6;
        const captionY = labelY + layout.fontSize + 4;
        const letter = String(tile.letter || '').trim();
        return (
          <g
            key={`${tile.label}-${index}`}
            data-number-tile={tile.label}
            data-tile-value={String(tile.value)}
          >
            <title>{tileTip(tile, format)}</title>
            <rect
              x={x}
              y={y}
              width={cellW}
              height={cellH}
              rx={12}
              className="fill-zinc-50 stroke-zinc-200"
              strokeWidth={1}
            />
            <text
              x={cx}
              y={valueY}
              textAnchor="middle"
              fill="#18181b"
              style={{ fontSize: figureSize, fontWeight: 700 }}
            >
              {formatBannerFigure(tile.value, format, chart.data_label_decimals ?? 0)}
              {letter ? (
                <tspan
                  data-tile-letter={letter}
                  dx={figureSize * 0.18}
                  style={{ fontSize: figureSize * 0.45, fontWeight: 600 }}
                >
                  {letter}
                </tspan>
              ) : null}
            </text>
            <text
              x={cx}
              y={labelY}
              textAnchor="middle"
              fill="#18181b"
              style={{ fontSize: layout.fontSize, fontWeight: 500 }}
              data-tile-label={tile.label}
            >
              {tile.label}
            </text>
            {tile.caption ? (
              <text
                x={cx}
                y={captionY}
                textAnchor="middle"
                fill="#71717a"
                style={{ fontSize: layout.fontSize - 1 }}
              >
                {tile.caption}
                {typeof tile.n === 'number' && Number.isFinite(tile.n)
                  ? ` · n ${Math.round(tile.n)}`
                  : ''}
              </text>
            ) : typeof tile.n === 'number' && Number.isFinite(tile.n) ? (
              <text
                x={cx}
                y={captionY}
                textAnchor="middle"
                fill="#71717a"
                style={{ fontSize: layout.fontSize - 1 }}
              >
                {`n ${Math.round(tile.n)}`}
              </text>
            ) : null}
          </g>
        );
      })}
      {footnoteBlock(chart, layout, layout.width, layout.height, layout.height - footnoteH - 2)}
    </svg>
  );
}

export function renderGaugeChart(
  chart: Extract<AnalysisReportChart, { kind: 'gauge' }>,
  layout: ChartLayout
) {
  const tiles = chart.tiles || [];
  const format = chart.format || 'plain';
  const footnoteLines = [...chartFootnoteLines(chart), chartAnnotationText(chart)].filter(Boolean);
  const footnoteH = footnoteLines.length ? footnoteLines.length * (layout.fontSize + 4) + 8 : 0;
  const cols = Math.min(tiles.length || 1, tiles.length <= 3 ? tiles.length : 3);
  const rows = Math.max(1, Math.ceil(tiles.length / cols));
  const gap = 20;
  const plotTop = layout.padT + (chart.title ? 8 : 0);
  const plotH = Math.max(100, layout.height - plotTop - layout.padB - footnoteH);
  const plotW = Math.max(100, layout.width - layout.padL - layout.padR);
  const cellW = (plotW - gap * (cols - 1)) / cols;
  const cellH = (plotH - gap * (rows - 1)) / rows;
  const accent = '#1E6B58';

  return (
    <svg
      data-chart-kind="gauge"
      data-gauge-count={String(tiles.length)}
      data-gauge-min={String(chart.min)}
      data-gauge-max={String(chart.max)}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      width="100%"
      height="100%"
      role="img"
      aria-label={chart.title || 'Gauge'}
    >
      <ChartTitle layout={layout} title={chart.title} />
      {tiles.map((tile, index) => {
        const col = index % cols;
        const row = Math.floor(index / cols);
        const x = layout.padL + col * (cellW + gap);
        const y = plotTop + row * (cellH + gap);
        const cx = x + cellW / 2;
        const cy = y + cellH * 0.62;
        const r = Math.max(28, Math.min(cellW * 0.42, cellH * 0.48));
        const geo = gaugeGeometry(tile.value, chart.min, chart.max, cx, cy, r);
        const valueText = formatBannerFigure(tile.value, format, chart.data_label_decimals ?? 0);
        const letter = String(tile.letter || '').trim();
        return (
          <g
            key={`${tile.label}-${index}`}
            data-gauge={tile.label}
            data-gauge-value={String(tile.value)}
          >
            <title>{tileTip(tile, format)}</title>
            <path
              d={geo.track}
              fill="none"
              stroke="#e4e4e7"
              strokeWidth={Math.max(8, r * 0.16)}
              strokeLinecap="round"
            />
            {geo.fill ? (
              <path
                d={geo.fill}
                fill="none"
                stroke={accent}
                strokeWidth={Math.max(8, r * 0.16)}
                strokeLinecap="round"
                data-gauge-arc
              />
            ) : null}
            <line
              x1={geo.hub.x}
              y1={geo.hub.y}
              x2={geo.tip.x}
              y2={geo.tip.y}
              stroke="#18181b"
              strokeWidth={2}
              strokeLinecap="round"
              data-gauge-needle
              data-gauge-needle-y={String(geo.tip.y)}
              data-gauge-hub-y={String(geo.hub.y)}
            />
            <circle cx={geo.hub.x} cy={geo.hub.y} r={4} fill="#18181b" />
            <text
              x={cx - r}
              y={cy + 16}
              textAnchor="start"
              fill="#71717a"
              style={{ fontSize: layout.fontSize - 1 }}
            >
              {formatBannerFigure(chart.min, format === 'percent' ? 'plain' : format, 0)}
            </text>
            <text
              x={cx + r}
              y={cy + 16}
              textAnchor="end"
              fill="#71717a"
              style={{ fontSize: layout.fontSize - 1 }}
            >
              {formatBannerFigure(chart.max, format === 'percent' ? 'plain' : format, 0)}
            </text>
            <text
              x={cx}
              y={cy - r * 0.15}
              textAnchor="middle"
              fill="#18181b"
              style={{ fontSize: Math.max(18, Math.min(36, r * 0.45)), fontWeight: 700 }}
            >
              {valueText}
              {letter ? (
                <tspan
                  data-gauge-letter={letter}
                  dx={Math.max(6, r * 0.12)}
                  style={{ fontSize: Math.max(12, r * 0.22), fontWeight: 600 }}
                >
                  {letter}
                </tspan>
              ) : null}
            </text>
            <text
              x={cx}
              y={cy + 34}
              textAnchor="middle"
              fill="#18181b"
              style={{ fontSize: layout.fontSize, fontWeight: 500 }}
              data-gauge-label={tile.label}
            >
              {tile.label}
            </text>
          </g>
        );
      })}
      {footnoteBlock(chart, layout, layout.width, layout.height, layout.height - footnoteH - 2)}
    </svg>
  );
}
