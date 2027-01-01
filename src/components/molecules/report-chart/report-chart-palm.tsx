/** Palm trees and parallel coordinates (TEN-170). */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { fitLabel } from '@/lib/text-fit';
import type { ChartLayout } from '@/utils/chart-axis';

function ChartTitle({ layout, title }: { layout: ChartLayout; title: string }) {
  if (!title) return null;
  const fitted = fitLabel(title, {
    widthPt: Math.max(24, layout.width - 16),
    fontPt: layout.fontSize + 1,
    minFontPt: 8,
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

function frondPath(cx: number, cy: number, angle: number, length: number): string {
  const tipX = cx + Math.sin(angle) * length;
  const tipY = cy - Math.cos(angle) * length;
  const width = Math.max(3, length * 0.18);
  const leftX = cx + Math.sin(angle - 0.35) * width;
  const leftY = cy - Math.cos(angle - 0.35) * width;
  const rightX = cx + Math.sin(angle + 0.35) * width;
  const rightY = cy - Math.cos(angle + 0.35) * width;
  return `M ${cx} ${cy} L ${leftX} ${leftY} L ${tipX} ${tipY} L ${rightX} ${rightY} Z`;
}

export function renderPalmChart(
  chart: Extract<AnalysisReportChart, { kind: 'palm' }>,
  layout: ChartLayout,
  seriesFill: string[]
) {
  const attributes = chart.attributes || [];
  const trees = chart.trees || [];
  const comfortable = layout.density === 'comfortable';
  const W = layout.width;
  if (!trees.length || attributes.length < 2) {
    const H = Math.max(layout.height, comfortable ? 360 : 260);
    return (
      <svg
        data-chart-kind="palm"
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={{ ...layout, height: H }} title={chart.title} />
      </svg>
    );
  }
  const longest = Math.max(...trees.map(tree => tree.name.length), 1);
  const rotateLabels = longest > 12;
  const legendCols = Math.max(1, Math.floor((W - 24) / (comfortable ? 168 : 132)));
  const legendRows = Math.ceil(attributes.length / legendCols);
  const padT = layout.titleSize + (comfortable ? 28 : 18);
  const padB =
    (comfortable ? 28 : 22) +
    (rotateLabels ? Math.min(96, longest * 4.2) : layout.fontSize + 16) +
    legendRows * 18;
  // A rotated name is anchored at the end, so it grows left. Leave that room
  // inside the drawing instead of letting the first label run off the edge.
  const padX = rotateLabels ? (comfortable ? 72 : 56) : comfortable ? 24 : 16;
  const H = Math.max(layout.height, padT + padB + (comfortable ? 220 : 160));
  const slot = Math.max(72, (W - padX * 2) / trees.length);
  const maxStem = Math.max(...trees.map(tree => tree.stem), 1);
  const maxFrond = Math.max(...trees.flatMap(tree => tree.values), 1);
  const stemMax = H - padT - padB - 28;
  const frondMax = Math.min(slot * 0.42, 56);
  const legendTop = H - legendRows * 18 - 4;

  return (
    <svg
      data-chart-kind="palm"
      data-palm-trees={String(trees.length)}
      data-palm-attributes={String(attributes.length)}
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full max-w-full"
      aria-hidden
    >
      <ChartTitle layout={{ ...layout, height: H }} title={chart.title} />
      {trees.map((tree, treeIndex) => {
        const cx = padX + slot * treeIndex + slot / 2;
        const stem = (tree.stem / maxStem) * stemMax;
        const baseY = H - padB;
        const topY = baseY - stem;
        return (
          <g key={tree.name} data-palm-tree={tree.name}>
            <line
              x1={cx}
              y1={baseY}
              x2={cx}
              y2={topY}
              stroke="#3f3f46"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            {tree.values.map((value, attrIndex) => {
              const angle =
                attributes.length === 1
                  ? 0
                  : -Math.PI / 2 + (attrIndex / (attributes.length - 1 || 1)) * Math.PI;
              const length = (value / maxFrond) * frondMax;
              const colour = seriesFill[attrIndex % seriesFill.length];
              return (
                <path
                  key={`${tree.name}-${attributes[attrIndex]}`}
                  data-palm-frond={attributes[attrIndex]}
                  d={frondPath(cx, topY, angle, length)}
                  fill={colour}
                  opacity={0.9}
                />
              );
            })}
            {(() => {
              const fitted = fitLabel(tree.name, {
                widthPt: Math.max(24, rotateLabels ? padX + slot * 0.35 : slot - 8),
                fontPt: layout.fontSize,
                minFontPt: 8,
              });
              return (
                <text
                  x={cx}
                  y={baseY + layout.fontSize + 8}
                  textAnchor={rotateLabels ? 'end' : 'middle'}
                  fill="#52525b"
                  style={{ fontSize: fitted.fontSizePt }}
                  transform={
                    rotateLabels ? `rotate(-40 ${cx} ${baseY + layout.fontSize + 8})` : undefined
                  }
                >
                  {fitted.truncated ? <title>{tree.name}</title> : null}
                  {fitted.text}
                </text>
              );
            })()}
          </g>
        );
      })}
      {attributes.map((attribute, index) => {
        const col = index % legendCols;
        const row = Math.floor(index / legendCols);
        const x = padX + col * ((W - padX * 2) / legendCols);
        const y = legendTop + row * 18;
        return (
          <g
            key={attribute}
            data-palm-legend={attribute}
            data-palm-legend-y={String(y + 8)}
            transform={`translate(${x}, ${y})`}
          >
            <rect width={8} height={8} rx={1} fill={seriesFill[index % seriesFill.length]} />
            {(() => {
              const colW = (W - padX * 2) / legendCols;
              const fitted = fitLabel(attribute, {
                widthPt: Math.max(16, colW - 16),
                fontPt: layout.fontSize - 1,
                minFontPt: 8,
              });
              return (
                <text x={12} y={8} fill="#52525b" style={{ fontSize: fitted.fontSizePt }}>
                  {fitted.truncated ? <title>{attribute}</title> : null}
                  {fitted.text}
                </text>
              );
            })()}
          </g>
        );
      })}
    </svg>
  );
}

export function renderParallelChart(
  chart: Extract<AnalysisReportChart, { kind: 'parallel' }>,
  layout: ChartLayout,
  seriesFill: string[]
) {
  const axes = chart.axes?.length
    ? chart.axes
    : (chart.attributes || []).map(label => ({ label, min: 0, max: 1 }));
  const series = chart.series || [];
  const comfortable = layout.density === 'comfortable';
  const W = layout.width;
  const H = Math.max(layout.height, comfortable ? 340 : 240);
  if (!series.length || axes.length < 2) {
    return (
      <svg
        data-chart-kind="parallel"
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-full"
        aria-hidden
      >
        <ChartTitle layout={{ ...layout, height: H }} title={chart.title} />
      </svg>
    );
  }
  const padT = layout.titleSize + (comfortable ? 24 : 16);
  const padB = comfortable ? 48 : 36;
  const padL = comfortable ? 28 : 18;
  const padR = comfortable ? 120 : 88;
  const plotW = Math.max(40, W - padL - padR);
  const plotH = Math.max(40, H - padT - padB);
  const axisX = (index: number) =>
    axes.length === 1 ? padL + plotW / 2 : padL + (plotW * index) / (axes.length - 1);
  const axisY = (value: number, axis: { min: number; max: number }) => {
    const span = axis.max - axis.min || 1;
    return padT + plotH - ((value - axis.min) / span) * plotH;
  };

  return (
    <svg
      data-chart-kind="parallel"
      data-parallel-series={String(series.length)}
      data-parallel-axes={String(axes.length)}
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full max-w-full"
      aria-hidden
    >
      <ChartTitle layout={{ ...layout, height: H }} title={chart.title} />
      {axes.map((axis, index) => (
        <g key={axis.label} data-parallel-axis={axis.label}>
          <line
            x1={axisX(index)}
            y1={padT}
            x2={axisX(index)}
            y2={padT + plotH}
            stroke="#d4d4d8"
            strokeWidth={1.5}
          />
          <text
            x={axisX(index)}
            y={H - padB + layout.fontSize + 8}
            textAnchor="middle"
            fill="#52525b"
            style={{ fontSize: layout.fontSize }}
          >
            {axis.label}
          </text>
        </g>
      ))}
      {series.map((item, seriesIndex) => {
        const colour = seriesFill[seriesIndex % seriesFill.length];
        const points = item.values
          .map((value, index) => {
            const axis = axes[index];
            if (!axis) return null;
            return `${index === 0 ? 'M' : 'L'} ${axisX(index)} ${axisY(value, axis)}`;
          })
          .filter(Boolean)
          .join(' ');
        const lastAxis = axes[axes.length - 1];
        const lastValue = item.values[item.values.length - 1];
        return (
          <g key={item.name} data-parallel-series={item.name}>
            <path d={points} fill="none" stroke={colour} strokeWidth={2} opacity={0.9} />
            {lastAxis && typeof lastValue === 'number' ? (
              <text
                x={axisX(axes.length - 1) + 8}
                y={axisY(lastValue, lastAxis) + layout.fontSize * 0.35}
                fill="#3f3f46"
                style={{ fontSize: layout.fontSize }}
              >
                {item.name}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
