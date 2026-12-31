/** Radar and clustered-pie marks for Tables Chart (TEN-146 C9). */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { chartFootnoteLines } from '@/lib/chart-error-bars';
import { formatChartPercent, formatChartValue } from '@/lib/chart-data-labels';
import { fitLabel, measureTextWidth, wrapTextLines } from '@/lib/text-fit';
import type { ChartLayout } from '@/utils/chart-axis';

function clipped(
  label: string,
  maxChars: number
): { shown: string; full: string; truncated: boolean } {
  const text = String(label || '');
  const fitted = fitLabel(text, {
    widthPt: Math.max(2, maxChars) * 12 * 0.58,
    fontPt: 12,
    minFontPt: 12,
  });
  return { shown: fitted.text, full: text, truncated: fitted.truncated };
}

function ChartTitle({ layout, title }: { layout: ChartLayout; title: string }) {
  if (!title) return null;
  const fitted = fitLabel(title, {
    widthPt: Math.max(24, layout.width - layout.padL - layout.padR),
    fontPt: layout.fontSize + 1,
    minFontPt: Math.max(8, layout.fontSize * 0.7),
    bold: true,
  });
  return (
    <text
      x={layout.width / 2}
      y={Math.max(14, layout.padT * 0.55)}
      textAnchor="middle"
      fill="#18181b"
      style={{ fontSize: fitted.fontSizePt, fontWeight: 600 }}
    >
      {fitted.truncated ? <title>{title}</title> : null}
      {fitted.text}
    </text>
  );
}

function pointTip(
  label: string,
  _group: string | undefined,
  value: number,
  _isPercent: boolean,
  n?: number,
  format: 'percent' | 'plain' = 'percent'
): string {
  const base = `${label}: ${formatChartValue(value, 1, format)}`;
  return typeof n === 'number' && Number.isFinite(n) ? `${base} · n ${Math.round(n)}` : base;
}

function valueFormatOf(chart: AnalysisReportChart): 'percent' | 'plain' {
  return 'value_format' in chart && chart.value_format === 'plain' ? 'plain' : 'percent';
}

export function renderRadarChart(
  chart: Extract<AnalysisReportChart, { kind: 'radar' }>,
  layout: ChartLayout,
  seriesFill: string[]
) {
  const axes = chart.axes || [];
  const series = chart.series || [];
  if (axes.length < 3) {
    return (
      <svg
        data-chart-kind="radar"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={layout} title={chart.title} />
      </svg>
    );
  }
  const showLegend = chart.show_legend !== false && series.length > 1;
  const legendMax = layout.density === 'comfortable' ? 22 : 14;
  const footnoteWidth = Math.max(24, layout.width - layout.padL - layout.padR);
  const footnoteLines = chartFootnoteLines(chart).flatMap(line =>
    wrapTextLines(line, layout.fontSize, footnoteWidth)
  );
  const footnoteLineH = layout.fontSize + 4;
  const footnoteH = footnoteLines.length ? footnoteLines.length * footnoteLineH + 6 : 0;
  const legendItems = showLegend
    ? series.map(item => ({
        name: item.name,
        width: 16 + measureTextWidth(item.name, layout.fontSize) + 12,
      }))
    : [];
  const legendRows: { name: string; width: number }[][] = [];
  if (legendItems.length) {
    let row: { name: string; width: number }[] = [];
    let rowW = 0;
    const maxW = Math.max(24, layout.width - layout.padL - layout.padR);
    for (const item of legendItems) {
      if (row.length && rowW + item.width > maxW) {
        legendRows.push(row);
        row = [];
        rowW = 0;
      }
      row.push(item);
      rowW += item.width;
    }
    if (row.length) legendRows.push(row);
  }
  const legendH = legendRows.length ? legendRows.length * (layout.fontSize + 8) + 8 : 0;
  const titleClearance = chart.title ? Math.max(18, layout.padT * 0.7) : 8;
  const cx = layout.padL + layout.plotW / 2;
  // Leave room for the top spoke label and the series legend under the plot.
  const cy = titleClearance + (layout.height - titleClearance - legendH - footnoteH) / 2;
  const labelGap = Math.max(14, layout.fontSize + 2);
  const maxRadius = Math.min(
    layout.plotW / 2 - labelGap - 4,
    cy - titleClearance - labelGap,
    layout.height - legendH - footnoteH - cy - labelGap
  );
  const radius = Math.max(12, maxRadius);
  const maxValue = Math.max(
    1,
    ...series.flatMap(item => item.values.map(value => Math.abs(value)))
  );
  const angleAt = (index: number) => -Math.PI / 2 + (index / axes.length) * Math.PI * 2;
  const pointAt = (index: number, value: number) => {
    const angle = angleAt(index);
    const r = (Math.max(0, value) / maxValue) * radius;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  };
  const rings = [0.33, 0.66, 1];
  return (
    <svg
      data-chart-kind="radar"
      data-radar-axes={String(axes.length)}
      data-radar-series={String(series.length)}
      viewBox={`0 0 ${layout.width} ${layout.height + footnoteH}`}
      className="h-auto w-full max-w-full"
      aria-hidden
    >
      <ChartTitle layout={layout} title={chart.title} />
      {rings.map(share => (
        <polygon
          key={share}
          fill="none"
          stroke="#e4e4e7"
          strokeWidth={1}
          points={axes
            .map((_, index) => {
              const angle = angleAt(index);
              const x = cx + radius * share * Math.cos(angle);
              const y = cy + radius * share * Math.sin(angle);
              return `${x},${y}`;
            })
            .join(' ')}
        />
      ))}
      {axes.map((label, index) => {
        const tip = pointAt(index, maxValue);
        const labelR = radius + labelGap * 0.85;
        const angle = angleAt(index);
        const lx = cx + labelR * Math.cos(angle);
        // Keep every spoke label (especially the top one) inside the viewBox.
        const ly = Math.min(
          layout.height - legendH - 4,
          Math.max(titleClearance + layout.fontSize, cy + labelR * Math.sin(angle))
        );
        const anchor =
          Math.abs(Math.cos(angle)) < 0.25 ? 'middle' : Math.cos(angle) > 0 ? 'start' : 'end';
        return (
          <g key={`${label}-${index}`}>
            <line x1={cx} y1={cy} x2={tip.x} y2={tip.y} stroke="#e4e4e7" strokeWidth={1} />
            <text
              data-radar-axis={label}
              x={lx}
              y={ly}
              textAnchor={anchor}
              dominantBaseline="middle"
              fill="#52525b"
              style={{ fontSize: Math.max(9, layout.fontSize - 1) }}
            >
              {(() => {
                const fit = clipped(label, legendMax);
                return (
                  <>
                    {fit.truncated ? <title>{fit.full}</title> : null}
                    {fit.shown}
                  </>
                );
              })()}
            </text>
          </g>
        );
      })}
      {series.map((item, seriesIndex) => {
        const points = axes.map((_, index) => pointAt(index, item.values[index] ?? 0));
        const fill = seriesFill[seriesIndex % seriesFill.length]!;
        return (
          <g key={item.name} data-radar-series={item.name}>
            <polygon
              points={points.map(point => `${point.x},${point.y}`).join(' ')}
              fill={fill}
              fillOpacity={0.18}
              stroke={fill}
              strokeWidth={2}
            >
              <title>{item.name}</title>
            </polygon>
            {points.map((point, index) => (
              <circle
                key={`${item.name}-${axes[index]}`}
                data-radar-point
                cx={point.x}
                cy={point.y}
                r={3}
                fill={fill}
              >
                <title>
                  {pointTip(
                    axes[index] || item.name,
                    item.name,
                    item.values[index] ?? 0,
                    true,
                    item.counts?.[index],
                    valueFormatOf(chart)
                  )}
                </title>
              </circle>
            ))}
          </g>
        );
      })}
      {showLegend ? (
        <g
          transform={`translate(${layout.padL} ${layout.height - legendH + 2})`}
          data-chart-legend="series"
        >
          {legendRows.map((row, rowIndex) => {
            let x = 0;
            return (
              <g
                key={`legend-row-${rowIndex}`}
                transform={`translate(0 ${rowIndex * (layout.fontSize + 8)})`}
              >
                {row.map(item => {
                  const index = series.findIndex(ser => ser.name === item.name);
                  const node = (
                    <g key={item.name} transform={`translate(${x} 0)`}>
                      <rect
                        width={8}
                        height={8}
                        fill={seriesFill[Math.max(0, index) % seriesFill.length]}
                        rx={1}
                      />
                      <text x={12} y={7} fill="#52525b" style={{ fontSize: layout.fontSize }}>
                        {item.name}
                      </text>
                    </g>
                  );
                  x += item.width;
                  return node;
                })}
              </g>
            );
          })}
        </g>
      ) : null}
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

export function renderClusteredPieChart(
  chart: Extract<AnalysisReportChart, { kind: 'pie_clustered' }>,
  layout: ChartLayout,
  seriesFill: string[]
) {
  const pies = chart.pies || [];
  const categories = pies[0]?.categories || [];
  const showLegend = chart.show_legend !== false && categories.length > 0;
  const showSliceLabels = chart.data_labels !== false;
  const legendMax = layout.density === 'comfortable' ? 18 : 12;
  const legendRows = showLegend ? Math.ceil(categories.length / 3) : 0;
  const legendH = showLegend ? legendRows * (layout.fontSize + 6) + 8 : 0;
  const cols = Math.max(1, Math.min(pies.length, layout.density === 'comfortable' ? 4 : 3));
  const rows = Math.max(1, Math.ceil(pies.length / cols));
  const cellW = layout.plotW / cols;
  const cellH = Math.max(48, (layout.plotH - legendH) / rows);
  const r = Math.max(10, Math.min(cellW, cellH) / 2 - 20);
  const footnoteLines = chartFootnoteLines(chart);
  const footnoteLineH = layout.fontSize + 4;
  const footnoteH = footnoteLines.length ? footnoteLines.length * footnoteLineH + 6 : 0;
  return (
    <svg
      data-chart-kind="pie_clustered"
      data-clustered-pies={String(pies.length)}
      viewBox={`0 0 ${layout.width} ${layout.height + footnoteH}`}
      className="h-auto w-full max-w-full"
      aria-hidden
    >
      <ChartTitle layout={layout} title={chart.title} />
      {pies.map((pie, pieIndex) => {
        const col = pieIndex % cols;
        const row = Math.floor(pieIndex / cols);
        const cx = layout.padL + col * cellW + cellW / 2;
        const cy = layout.padT + row * cellH + cellH / 2 - 8;
        const total = pie.values.reduce((sum, value) => sum + Math.max(0, value), 0);
        let angle = -Math.PI / 2;
        const slices = pie.categories.map((label, i) => {
          const value = Math.max(0, pie.values[i] ?? 0);
          const sweep = total > 0 ? (value / total) * Math.PI * 2 : 0;
          const start = angle;
          angle += sweep;
          const mid = start + sweep / 2;
          const large = sweep > Math.PI ? 1 : 0;
          const x1 = cx + r * Math.cos(start);
          const y1 = cy + r * Math.sin(start);
          const x2 = cx + r * Math.cos(start + sweep);
          const y2 = cy + r * Math.sin(start + sweep);
          const d =
            sweep <= 0
              ? ''
              : sweep >= Math.PI * 2 - 0.0001
                ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
                : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
          const share = total > 0 ? value / total : 0;
          return {
            d,
            label,
            value,
            share,
            mid,
            fill: seriesFill[i % seriesFill.length]!,
          };
        });
        return (
          <g key={pie.label} data-clustered-pie={pie.label}>
            {slices.map((slice, i) =>
              slice.d ? (
                <path key={`${pie.label}-${slice.label}-${i}`} d={slice.d} fill={slice.fill}>
                  <title>
                    {pointTip(slice.label, pie.label, slice.value, true, pie.counts?.[i])}
                  </title>
                </path>
              ) : null
            )}
            {showSliceLabels
              ? slices
                  .filter(slice => slice.d && slice.share >= 0.08)
                  .map(slice => {
                    const lx = cx + r * 0.62 * Math.cos(slice.mid);
                    const ly = cy + r * 0.62 * Math.sin(slice.mid);
                    return (
                      <text
                        key={`lbl-${pie.label}-${slice.label}`}
                        data-clustered-slice-label={slice.label}
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill="#18181b"
                        style={{ fontSize: Math.max(8, layout.fontSize - 2), fontWeight: 600 }}
                      >
                        {formatChartPercent(slice.value, 0)}
                        <title>{`${slice.label}: ${formatChartPercent(slice.value, 1)}`}</title>
                      </text>
                    );
                  })
              : null}
            <text
              x={cx}
              y={cy + r + 14}
              textAnchor="middle"
              fill="#27272a"
              style={{ fontSize: layout.fontSize, fontWeight: 500 }}
            >
              {(() => {
                const fit = clipped(pie.label, 16);
                return (
                  <>
                    {fit.truncated ? <title>{fit.full}</title> : null}
                    {fit.shown}
                  </>
                );
              })()}
            </text>
          </g>
        );
      })}
      {showLegend ? (
        <g
          transform={`translate(${layout.padL} ${layout.padT + rows * cellH + 2})`}
          data-chart-legend="categories"
        >
          {categories.map((label, index) => {
            const col = index % 3;
            const row = Math.floor(index / 3);
            return (
              <g
                key={label}
                transform={`translate(${col * Math.min(140, layout.plotW / 3)} ${row * (layout.fontSize + 6)})`}
                data-clustered-legend-item={label}
              >
                <rect width={8} height={8} fill={seriesFill[index % seriesFill.length]} rx={1} />
                <text x={12} y={7} fill="#52525b" style={{ fontSize: layout.fontSize }}>
                  {(() => {
                    const fit = clipped(label, legendMax);
                    return (
                      <>
                        {fit.truncated ? <title>{fit.full}</title> : null}
                        {fit.shown}
                      </>
                    );
                  })()}
                </text>
              </g>
            );
          })}
        </g>
      ) : null}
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
