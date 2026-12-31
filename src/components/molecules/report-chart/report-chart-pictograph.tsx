/**
 * Pictograph / dot / snake renderers for Tables → Chart (TEN-146 C14).
 */

import type { ReactElement } from 'react';
import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { formatChartPercent, formatChartValue } from '@/lib/chart-data-labels';
import { chartFootnoteLines } from '@/lib/chart-error-bars';
import type { ChartLayout } from '@/utils/chart-axis';
import { scaleLinear, ticksInDomain } from '@/utils/chart-axis';

function personIcon(x: number, y: number, filled: boolean, key: string) {
  return (
    <g key={key} transform={`translate(${x} ${y})`} data-pictograph-icon={filled ? 'on' : 'off'}>
      <circle cx={6} cy={3.5} r={2.4} fill={filled ? '#1E6B58' : '#D4D4D0'} />
      <path
        d="M1.5 14c0-3.2 2-5.2 4.5-5.2S10.5 10.8 10.5 14"
        fill={filled ? '#1E6B58' : '#D4D4D0'}
      />
    </g>
  );
}

function cupIcon(x: number, y: number, filled: boolean, key: string) {
  const fill = filled ? '#1E6B58' : '#D4D4D0';
  return (
    <g
      key={key}
      transform={`translate(${x} ${y})`}
      data-pictograph-icon={filled ? 'on' : 'off'}
      data-pictograph-shape="cup"
    >
      <path d="M2 3h7v6.5c0 2-1.4 3.5-3.5 3.5S2 11.5 2 9.5V3z" fill={fill} />
      <path d="M9 5h1.6c1 0 1.6.7 1.6 1.6S11.6 8.2 10.6 8.2H9" fill="none" stroke={fill} />
    </g>
  );
}

function rowIcon(
  icon: 'person' | 'cup' | 'store' | undefined,
  x: number,
  y: number,
  filled: boolean,
  key: string
) {
  return icon === 'cup' ? cupIcon(x, y, filled, key) : personIcon(x, y, filled, key);
}

export function renderPictographChart(
  chart: Extract<AnalysisReportChart, { kind: 'pictograph' }>,
  layout: ChartLayout
): ReactElement {
  const rowH = Math.max(
    28,
    Math.min(44, (layout.height - layout.padT - 40) / Math.max(1, chart.rows.length))
  );
  const iconGap = 14;
  const labelW = Math.max(
    72,
    Math.min(
      160,
      Math.round(Math.max(...chart.rows.map(row => row.label.length), 8) * layout.fontSize * 0.55)
    )
  );
  const bodyH = layout.padT + chart.rows.length * rowH + 36;
  const footnote = chartFootnoteLines(chart);
  const height = bodyH + (footnote.length ? footnote.length * (layout.fontSize + 4) + 8 : 0);
  const iconValue = chart.icon_value && chart.icon_value > 0 ? chart.icon_value : 10;

  return (
    <svg
      data-chart-kind="pictograph"
      viewBox={`0 0 ${layout.width} ${height}`}
      width="100%"
      role="img"
      aria-label={chart.title || 'Pictograph'}
    >
      {chart.title ? (
        <text
          x={layout.padL}
          y={layout.fontSize + 2}
          fill="#18181b"
          style={{ fontSize: layout.titleSize, fontWeight: 600 }}
        >
          {chart.title}
        </text>
      ) : null}
      {chart.rows.map((row, ri) => {
        const y = layout.padT + ri * rowH;
        const valueText =
          chart.value_format === 'plain'
            ? String(Math.round(row.value * 10) / 10)
            : formatChartPercent(row.value);
        const style = chart.pictograph_style || 'bar';
        const maxAbs = Math.max(...chart.rows.map(item => Math.abs(item.value)), 1);
        const scale =
          style === 'single'
            ? Math.max(0.55, Math.min(1.6, Math.abs(row.value) / maxAbs + 0.4))
            : 1;
        return (
          <g key={row.label} data-pictograph-row={row.label} data-pictograph-style={style}>
            <title>{`${row.label}: ${valueText}${
              typeof row.n === 'number' ? ` · n ${Math.round(row.n)}` : ''
            }`}</title>
            <text
              x={layout.padL}
              y={y + rowH * 0.55}
              fill="#3F3F46"
              style={{ fontSize: layout.fontSize }}
            >
              {row.label}
            </text>
            {style === 'single' ? (
              <g transform={`translate(${layout.padL + labelW} ${y + 2}) scale(${scale})`}>
                {rowIcon(row.icon || chart.icon, 0, 0, row.filled > 0, `${row.label}-single`)}
              </g>
            ) : (
              Array.from({ length: row.total }, (_, i) =>
                rowIcon(
                  row.icon || chart.icon,
                  layout.padL + labelW + i * iconGap,
                  y + 4,
                  i < row.filled,
                  `${row.label}-${i}`
                )
              )
            )}
            <text
              x={layout.padL + labelW + (style === 'single' ? 28 : row.total * iconGap) + 8}
              y={y + rowH * 0.55}
              fill="#1E6B58"
              style={{ fontSize: layout.fontSize, fontWeight: 600 }}
            >
              {valueText}
              {row.letter ? ` ${row.letter}` : ''}
            </text>
          </g>
        );
      })}
      <text
        x={layout.padL}
        y={bodyH - 8}
        fill="#71717A"
        style={{ fontSize: Math.max(10, layout.fontSize - 1) }}
        data-pictograph-legend
      >
        {chart.pictograph_style === 'single'
          ? 'Icon size follows the value · arrows / letters from the table’s test'
          : `1 icon = ${iconValue % 1 === 0 ? Math.round(iconValue) : iconValue.toFixed(1)}${chart.value_format === 'plain' ? '' : '%'}`}
      </text>
    </svg>
  );
}

export function renderDotSnakeChart(
  chart: Extract<AnalysisReportChart, { kind: 'dot' | 'snake' }>,
  layout: ChartLayout,
  seriesFill: string[]
): ReactElement {
  const { categories, series } = chart;
  const values = series.flatMap(ser => ser.values.filter(Number.isFinite));
  const minV = Math.min(0, ...values);
  const maxV = Math.max(1, ...values);
  const rowH = Math.max(22, Math.min(36, layout.plotH / Math.max(1, categories.length)));
  const padL = Math.max(layout.padL, 100);
  const plotW = layout.width - padL - layout.padR - 24;
  const sx = scaleLinear(minV, maxV, padL, padL + plotW);
  const ticks = ticksInDomain(minV, maxV, layout.maxTicksX);
  const showLegend = chart.show_legend !== false && series.length > 1;
  const bodyH = layout.padT + categories.length * rowH + 40;
  const footnote = chartFootnoteLines(chart);
  const height =
    bodyH +
    (footnote.length ? footnote.length * (layout.fontSize + 4) + 8 : 0) +
    (showLegend ? 22 : 0);

  return (
    <svg
      data-chart-kind={chart.kind}
      viewBox={`0 0 ${layout.width} ${height}`}
      width="100%"
      role="img"
      aria-label={chart.title || chart.kind}
    >
      {chart.title ? (
        <text
          x={padL}
          y={layout.fontSize + 2}
          fill="#18181b"
          style={{ fontSize: layout.titleSize, fontWeight: 600 }}
        >
          {chart.title}
        </text>
      ) : null}
      {ticks.map(tick => (
        <g key={tick}>
          <line
            x1={sx(tick)}
            x2={sx(tick)}
            y1={layout.padT}
            y2={layout.padT + categories.length * rowH}
            stroke="#E7E6E1"
          />
          <text
            x={sx(tick)}
            y={layout.padT + categories.length * rowH + 14}
            textAnchor="middle"
            fill="#71717A"
            style={{ fontSize: layout.fontSize - 1 }}
          >
            {chart.value_format === 'plain'
              ? String(Math.round(tick * 10) / 10)
              : `${Math.round(tick)}%`}
          </text>
        </g>
      ))}
      {categories.map((label, ri) => {
        const y = layout.padT + ri * rowH + rowH / 2;
        const xs = series.map(ser => sx(ser.values[ri] ?? 0));
        return (
          <g key={label} data-dot-row={label}>
            <text
              x={padL - 8}
              y={y + 4}
              textAnchor="end"
              fill="#3F3F46"
              style={{ fontSize: layout.fontSize }}
            >
              {label}
            </text>
            {chart.kind === 'snake' && xs.length >= 2 ? (
              <line
                x1={Math.min(...xs)}
                x2={Math.max(...xs)}
                y1={y}
                y2={y}
                stroke="#A1A1AA"
                strokeWidth={1.5}
                data-snake-link
              />
            ) : null}
            {series.map((ser, si) => {
              const x = xs[si]!;
              const letter = String(ser.letters?.[ri] || '').trim();
              const fill = seriesFill[si % seriesFill.length];
              return (
                <g key={`${label}-${ser.name}`}>
                  <circle
                    cx={x}
                    cy={y}
                    r={si === 0 ? 5.5 : 4.5}
                    fill={si === 0 ? fill : '#fff'}
                    stroke={fill}
                    strokeWidth={2}
                    data-dot-mark
                  >
                    <title>{`${label} · ${ser.name}: ${formatChartValue(
                      ser.values[ri] ?? 0,
                      undefined,
                      chart.value_format === 'plain' ? 'plain' : 'percent'
                    )}${
                      typeof ser.counts?.[ri] === 'number'
                        ? ` · n ${Math.round(ser.counts[ri]!)}`
                        : ''
                    }`}</title>
                  </circle>
                  {letter ? (
                    <text
                      x={x + 8}
                      y={y - 6}
                      fill="#1E6B58"
                      style={{ fontSize: layout.fontSize - 1, fontWeight: 700 }}
                      data-chart-letter
                    >
                      {letter}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {showLegend ? (
        <g data-chart-legend="series" transform={`translate(${padL} ${bodyH - 6})`}>
          {series.map((ser, si) => (
            <g key={ser.name} transform={`translate(${si * 90} 0)`}>
              <circle
                cx={6}
                cy={0}
                r={4}
                fill={si === 0 ? seriesFill[si % seriesFill.length] : '#fff'}
                stroke={seriesFill[si % seriesFill.length]}
                strokeWidth={2}
              />
              <text x={14} y={4} fill="#3F3F46" style={{ fontSize: layout.fontSize - 1 }}>
                {ser.name}
              </text>
            </g>
          ))}
        </g>
      ) : null}
    </svg>
  );
}
