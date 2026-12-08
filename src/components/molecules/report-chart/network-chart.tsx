'use client';

import type { ReactElement } from 'react';
import type { ChartDensity } from '@/utils/chart-axis';
import { computeLayout } from '@/utils/chart-axis';

export type NetworkChartData = {
  kind: 'network';
  title: string;
  nodes: {
    id: string;
    x: number;
    y: number;
    label: string;
    full_label?: string;
    isolated?: boolean;
  }[];
  edges: { from: string; to: string; weight?: number; label?: string }[];
  note?: string;
};

type Props = {
  chart: NetworkChartData;
  density?: ChartDensity;
  className?: string;
};

function wrapLabel(text: string, maxChars: number, maxLines: number): string[] {
  const value = String(text || '').trim();
  if (!value) return [];
  if (value.length <= maxChars) return [value];
  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length >= maxLines - 1) break;
  }
  if (lines.length < maxLines && current) lines.push(current);
  // Never mid-word ellipsis: drop a leftover word rather than crop it.
  return lines.slice(0, maxLines);
}

/** Undirected network: labelled nodes and weighted links (rating-battery / edge list). */
export function NetworkChart({ chart, density = 'inline', className }: Props): ReactElement {
  const layout = computeLayout(density, density === 'comfortable' ? 880 : 420);
  const width = layout.width;
  const hasNote = Boolean(String(chart.note || '').trim());
  const height = Math.max(
    layout.height,
    density === 'comfortable' ? (hasNote ? 380 : 340) : hasNote ? 300 : 260
  );
  const padL = density === 'comfortable' ? 56 : 44;
  const padR = padL;
  const padT = density === 'comfortable' ? 44 : 34;
  const padB = density === 'comfortable' ? (hasNote ? 52 : 36) : hasNote ? 44 : 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const nodeR = density === 'comfortable' ? 7 : 6;
  const labelChars = density === 'comfortable' ? 18 : 14;
  const maxLines = 2;

  const pos = new Map<string, { cx: number; cy: number }>();
  for (const node of chart.nodes) {
    const x = Number.isFinite(node.x) ? node.x : 0.5;
    const y = Number.isFinite(node.y) ? node.y : 0.5;
    pos.set(node.id, {
      cx: padL + Math.min(1, Math.max(0, x)) * plotW,
      cy: padT + Math.min(1, Math.max(0, y)) * plotH,
    });
  }

  const weights = chart.edges
    .map(edge =>
      typeof edge.weight === 'number' && Number.isFinite(edge.weight) ? edge.weight : 1
    )
    .filter(value => value > 0);
  const maxWeight = weights.length ? Math.max(...weights) : 1;

  return (
    <svg
      data-chart-kind="network"
      viewBox={`0 0 ${width} ${height}`}
      className={className || 'h-auto w-full max-w-full'}
      aria-hidden
    >
      <text
        x={padL}
        y={layout.titleSize + 2}
        fill="#3f3f46"
        style={{ fontSize: layout.titleSize, fontWeight: 500 }}
      >
        {chart.title}
      </text>
      {chart.edges.map((edge, index) => {
        const from = pos.get(edge.from);
        const to = pos.get(edge.to);
        if (!from || !to) return null;
        const weight =
          typeof edge.weight === 'number' && Number.isFinite(edge.weight) && edge.weight > 0
            ? edge.weight
            : 1;
        const stroke = 1.2 + (weight / maxWeight) * 3.2;
        const mx = (from.cx + to.cx) / 2;
        const my = (from.cy + to.cy) / 2 - 6;
        return (
          <g key={`${edge.from}-${edge.to}-${index}`}>
            <line
              x1={from.cx}
              y1={from.cy}
              x2={to.cx}
              y2={to.cy}
              stroke="#1E6B58"
              strokeOpacity={0.35 + (weight / maxWeight) * 0.4}
              strokeWidth={stroke}
            />
            {edge.label ? (
              <text
                x={mx}
                y={my}
                textAnchor="middle"
                fill="#6A6B66"
                style={{ fontSize: Math.max(10, layout.fontSize - 1) }}
              >
                {edge.label}
              </text>
            ) : null}
          </g>
        );
      })}
      {chart.nodes.map(node => {
        const point = pos.get(node.id);
        if (!point) return null;
        const lines = wrapLabel(node.label || node.id, labelChars, maxLines);
        const tip = String(node.full_label || '').trim();
        const tipDiffers =
          Boolean(tip) &&
          tip.toLowerCase() !==
            String(node.label || '')
              .trim()
              .toLowerCase();
        return (
          <g key={node.id} data-full-label={tipDiffers ? tip : undefined}>
            <circle
              cx={point.cx}
              cy={point.cy}
              r={nodeR}
              fill="#1E6B58"
              fillOpacity={node.isolated ? 0.55 : 1}
            >
              {tipDiffers ? <title>{tip}</title> : null}
            </circle>
            {lines.map((line, index) => (
              <text
                key={`${node.id}-${index}`}
                x={point.cx}
                y={point.cy - nodeR - 6 - (lines.length - 1 - index) * (layout.fontSize + 2)}
                textAnchor="middle"
                fill="#1B1C1A"
                style={{ fontSize: layout.fontSize, fontWeight: 500 }}
              >
                {line}
              </text>
            ))}
          </g>
        );
      })}
      {hasNote ? (
        <text
          data-network-note
          x={padL}
          y={height - 14}
          fill="#6A6B66"
          style={{ fontSize: Math.max(11, layout.fontSize) }}
        >
          {chart.note}
        </text>
      ) : null}
    </svg>
  );
}
