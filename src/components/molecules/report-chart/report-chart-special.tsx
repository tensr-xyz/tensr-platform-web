/** Radar and clustered-pie marks for Tables Chart (TEN-146 C9). */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { chartFootnoteLines } from '@/lib/chart-error-bars';
import { formatChartPercent } from '@/lib/chart-data-labels';
import { fitLabel } from '@/lib/text-fit';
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
  n?: number
): string {
  const base = `${label}: ${formatChartPercent(value, 1)}`;
  return typeof n === 'number' && Number.isFinite(n) ? `${base} · n ${Math.round(n)}` : base;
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
  const cx = layout.padL + layout.plotW / 2;
  const cy = layout.padT + layout.plotH / 2;
  const radius = Math.max(12, Math.min(layout.plotW, layout.plotH) / 2 - 18);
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
  const showLegend = chart.show_legend !== false && series.length > 1;
  const legendMax = layout.density === 'comfortable' ? 22 : 14;
  const footnoteLines = chartFootnoteLines(chart);
  const footnoteLineH = layout.fontSize + 4;
  const footnoteH = footnoteLines.length ? footnoteLines.length * footnoteLineH + 6 : 0;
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
        const labelR = radius + 14;
        const angle = angleAt(index);
        const lx = cx + labelR * Math.cos(angle);
        const ly = cy + labelR * Math.sin(angle);
        return (
          <g key={label}>
            <line x1={cx} y1={cy} x2={tip.x} y2={tip.y} stroke="#e4e4e7" strokeWidth={1} />
            <text
              data-radar-axis
              x={lx}
              y={ly}
              textAnchor="middle"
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
                  {pointTip(axes[index] || item.name, item.name, item.values[index] ?? 0, true)}
                </title>
              </circle>
            ))}
          </g>
        );
      })}
      {showLegend ? (
        <g
          transform={`translate(${layout.padL} ${layout.padT + layout.plotH + 4})`}
          data-chart-legend="series"
        >
          {series.map((item, index) => (
            <g key={item.name} transform={`translate(${index * 88} 0)`}>
              <rect width={8} height={8} fill={seriesFill[index % seriesFill.length]} rx={1} />
              <text x={12} y={7} fill="#52525b" style={{ fontSize: layout.fontSize }}>
                {(() => {
                  const fit = clipped(item.name, 12);
                  return (
                    <>
                      {fit.truncated ? <title>{fit.full}</title> : null}
                      {fit.shown}
                    </>
                  );
                })()}
              </text>
            </g>
          ))}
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
  const cols = Math.max(1, Math.min(pies.length, layout.density === 'comfortable' ? 4 : 3));
  const rows = Math.max(1, Math.ceil(pies.length / cols));
  const cellW = layout.plotW / cols;
  const cellH = layout.plotH / rows;
  const r = Math.max(10, Math.min(cellW, cellH) / 2 - 18);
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
        const cy = layout.padT + row * cellH + cellH / 2 - 6;
        const total = pie.values.reduce((sum, value) => sum + Math.max(0, value), 0);
        let angle = -Math.PI / 2;
        const slices = pie.categories.map((label, i) => {
          const value = Math.max(0, pie.values[i] ?? 0);
          const sweep = total > 0 ? (value / total) * Math.PI * 2 : 0;
          const start = angle;
          angle += sweep;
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
          return { d, label, value, fill: seriesFill[i % seriesFill.length]! };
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
