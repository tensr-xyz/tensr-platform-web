/** Sankey + routing-check (asked → answered) for Tables → Chart (TEN-170 C1). */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { fitLabel, fitText, measureTextWidth } from '@/lib/text-fit';
import type { ChartLayout } from '@/utils/chart-axis';
import type { ReactElement } from 'react';

type SankeyChart = Extract<AnalysisReportChart, { kind: 'sankey' }>;

function formatFlow(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatHoverCount(value: number): string {
  if (!Number.isFinite(value)) return '';
  return Number.isInteger(value) ? value.toLocaleString('en-GB') : value.toFixed(1);
}

/** Hover text for a node or a flow: the label, the drawn value, and n. */
export function sankeyHoverText(label: string, value: number, n: number = value): string {
  const count = formatHoverCount(n);
  const tip = `${label}: ${formatFlow(value)}`;
  return count ? `${tip} · n ${count}` : tip;
}

/** Prefer explicit labels; fall back to parsing "A → B" from the title. */
export function sankeyStageLabels(chart: SankeyChart): {
  source: string;
  target: string;
} {
  const source = String(chart.source_label || '').trim();
  const target = String(chart.target_label || '').trim();
  if (source && target) return { source, target };
  const title = String(chart.title || '');
  const cleaned = title
    .replace(/^\s*Weighted\s+/i, '')
    .replace(/\s*\(top\s+\d+\s+of\s+\d+\s+flows\)\s*$/i, '')
    .trim();
  const parts = cleaned.split(/\s*→\s*/);
  if (parts.length >= 2) {
    return {
      source: source || parts[0]!.trim(),
      target: target || parts.slice(1).join(' → ').trim(),
    };
  }
  return { source, target };
}

function FittedNodeLabel({
  text,
  x,
  y,
  anchor,
  widthPt,
  heightPt,
  fontPt,
  hover,
}: {
  text: string;
  x: number;
  y: number;
  anchor: 'start' | 'end';
  widthPt: number;
  heightPt: number;
  fontPt: number;
  hover: string;
}) {
  const fitted = fitText(text, {
    widthPt: Math.max(24, widthPt),
    heightPt: Math.max(fontPt * 1.2, heightPt),
    maxFontPt: fontPt,
    minFontPt: Math.max(8, fontPt * 0.65),
    lineSpacing: 1.15,
  });
  const lineH = fitted.fontSizePt * 1.15;
  const startY = y - ((fitted.lines.length - 1) * lineH) / 2 + fitted.fontSizePt * 0.35;
  return (
    <text
      x={x}
      y={startY}
      textAnchor={anchor}
      fill="#1B1C1A"
      style={{ fontSize: fitted.fontSizePt }}
      data-sankey-label={text}
    >
      <title>{hover}</title>
      {fitted.lines.map((line, index) => (
        <tspan key={`${line}-${index}`} x={x} dy={index === 0 ? 0 : lineH}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

export function renderSankeyChart(
  chart: SankeyChart,
  layout: ChartLayout,
  seriesFill: string[],
  ChartTitle: (props: { layout: ChartLayout; title: string }) => ReactElement | null
): ReactElement {
  const stages = sankeyStageLabels(chart);
  const comfortable = layout.density === 'comfortable';
  const fontPt = layout.fontSize;
  const nodeW = comfortable ? 10 : 8;
  const gap = 8;

  const nodes = chart.nodes || [];
  const links = (chart.links || []).filter(link => link.value > 0);
  const leftIds = nodes.filter(node => node.id.startsWith('s:')).map(node => node.id);
  const rightIds = nodes.filter(node => node.id.startsWith('t:')).map(node => node.id);
  const nameById = new Map(nodes.map(node => [node.id, node.name]));
  const outFlow = new Map<string, number>();
  const inFlow = new Map<string, number>();
  for (const link of links) {
    outFlow.set(link.source, (outFlow.get(link.source) ?? 0) + link.value);
    inFlow.set(link.target, (inFlow.get(link.target) ?? 0) + link.value);
  }

  const leftTexts = leftIds.map(id => {
    const name = nameById.get(id) || id;
    const value = outFlow.get(id) ?? 0;
    return `${name} (${formatFlow(value)})`;
  });
  const rightTexts = rightIds.map(id => {
    const name = nameById.get(id) || id;
    const value = inFlow.get(id) ?? 0;
    return `${name} (${formatFlow(value)})`;
  });

  const longestSide = (texts: string[]) =>
    texts.reduce((most, text) => Math.max(most, measureTextWidth(text, fontPt)), 0);

  // Make room so full labels (with counts) fit; wrap inside that gutter via fitText.
  const minGutter = comfortable ? 120 : 96;
  const leftNeed = Math.min(220, Math.max(minGutter, longestSide(leftTexts) + 12));
  const rightNeed = Math.min(220, Math.max(minGutter, longestSide(rightTexts) + 12));

  const stageHeaderH = 28;
  const SK_PL = leftNeed;
  const SK_PR = rightNeed;
  const SK_PT = layout.titleSize + (comfortable ? 28 : 20) + stageHeaderH;
  const SK_PB = 20;
  const plotH = Math.max(
    80,
    Math.max(leftIds.length, rightIds.length, 1) * (comfortable ? 36 : 28)
  );
  const ribbonW = Math.max(160, layout.width - SK_PL - SK_PR - nodeW);
  const SK_W = SK_PL + ribbonW + nodeW + SK_PR;
  const SK_H = SK_PT + plotH + SK_PB;

  const leftX = SK_PL;
  const rightX = SK_W - SK_PR - nodeW;
  const leftTotal = leftIds.reduce((sum, id) => sum + (outFlow.get(id) ?? 0), 0) || 1;
  const rightTotal = rightIds.reduce((sum, id) => sum + (inFlow.get(id) ?? 0), 0) || 1;
  const leftGaps = Math.max(0, leftIds.length - 1) * gap;
  const rightGaps = Math.max(0, rightIds.length - 1) * gap;
  const leftScale = (plotH - leftGaps) / leftTotal;
  const rightScale = (plotH - rightGaps) / rightTotal;

  type Band = { y0: number; y1: number };
  const leftBand = new Map<string, Band>();
  const rightBand = new Map<string, Band>();
  let leftCursor = SK_PT;
  for (const id of leftIds) {
    const height = (outFlow.get(id) ?? 0) * leftScale;
    leftBand.set(id, { y0: leftCursor, y1: leftCursor + height });
    leftCursor += height + gap;
  }
  let rightCursor = SK_PT;
  for (const id of rightIds) {
    const height = (inFlow.get(id) ?? 0) * rightScale;
    rightBand.set(id, { y0: rightCursor, y1: rightCursor + height });
    rightCursor += height + gap;
  }

  const leftOffset = new Map<string, number>();
  const rightOffset = new Map<string, number>();
  const linkPaths = links.flatMap((link, index) => {
    const source = leftBand.get(link.source);
    const target = rightBand.get(link.target);
    if (!source || !target) return [];
    const sourceH = Math.max(1, link.value * leftScale);
    const targetH = Math.max(1, link.value * rightScale);
    const sy0 = source.y0 + (leftOffset.get(link.source) ?? 0);
    const ty0 = target.y0 + (rightOffset.get(link.target) ?? 0);
    leftOffset.set(link.source, (leftOffset.get(link.source) ?? 0) + sourceH);
    rightOffset.set(link.target, (rightOffset.get(link.target) ?? 0) + targetH);
    const x0 = leftX + nodeW;
    const x1 = rightX;
    const mid = (x0 + x1) / 2;
    const d = [
      `M ${x0} ${sy0}`,
      `C ${mid} ${sy0}, ${mid} ${ty0}, ${x1} ${ty0}`,
      `L ${x1} ${ty0 + targetH}`,
      `C ${mid} ${ty0 + targetH}, ${mid} ${sy0 + sourceH}, ${x0} ${sy0 + sourceH}`,
      'Z',
    ].join(' ');
    const sourceName = nameById.get(link.source) || link.source;
    const targetName = nameById.get(link.target) || link.target;
    return [
      {
        d,
        color: seriesFill[index % seriesFill.length],
        key: `${link.source}-${link.target}-${index}`,
        hover: sankeyHoverText(`${sourceName} → ${targetName}`, link.value),
      },
    ];
  });

  const stageY = layout.titleSize + (comfortable ? 22 : 16);
  const stageFont = Math.max(10, fontPt - 1);
  const asked = stages.source ? `Asked · ${stages.source}` : 'Asked';
  const answered = stages.target ? `Answered · ${stages.target}` : 'Answered';
  // Headings sit on the outer edges. Fit each one into its own half so a long
  // question label cannot run off either side of the drawing.
  const askedFit = fitLabel(asked, {
    widthPt: Math.max(24, SK_W / 2 - 8),
    fontPt: stageFont,
    minFontPt: 8,
    bold: true,
  });
  const answeredFit = fitLabel(answered, {
    widthPt: Math.max(24, SK_W / 2 - 8),
    fontPt: stageFont,
    minFontPt: 8,
    bold: true,
  });

  return (
    <svg
      data-chart-kind="sankey"
      data-routing-check="asked-answered"
      viewBox={`0 0 ${SK_W} ${SK_H}`}
      className="h-auto w-full max-w-full"
      aria-hidden
    >
      <ChartTitle layout={{ ...layout, width: SK_W, height: SK_H }} title={chart.title} />
      <text
        data-sankey-stage="asked"
        x={leftX}
        y={stageY}
        textAnchor="end"
        fill="#6A6B66"
        style={{ fontSize: askedFit.fontSizePt, fontWeight: 600 }}
      >
        {askedFit.truncated ? <title>{asked}</title> : null}
        {askedFit.text}
      </text>
      <text
        data-sankey-stage="answered"
        x={rightX + nodeW}
        y={stageY}
        textAnchor="start"
        fill="#6A6B66"
        style={{ fontSize: answeredFit.fontSizePt, fontWeight: 600 }}
      >
        {answeredFit.truncated ? <title>{answered}</title> : null}
        {answeredFit.text}
      </text>
      {linkPaths.map(link => (
        <path key={link.key} d={link.d} fill={link.color} fillOpacity={0.45} stroke="none">
          <title>{link.hover}</title>
        </path>
      ))}
      {leftIds.map((id, index) => {
        const band = leftBand.get(id);
        if (!band) return null;
        const label = leftTexts[index] || nameById.get(id) || id;
        const name = nameById.get(id) || id;
        const value = outFlow.get(id) ?? 0;
        const hover = sankeyHoverText(name, value);
        const bandH = Math.max(fontPt * 1.2, band.y1 - band.y0);
        return (
          <g key={id}>
            <rect
              x={leftX}
              y={band.y0}
              width={nodeW}
              height={Math.max(1, band.y1 - band.y0)}
              fill={seriesFill[index % seriesFill.length]}
              rx={1}
            >
              <title>{hover}</title>
            </rect>
            <FittedNodeLabel
              text={label}
              x={leftX - 6}
              y={(band.y0 + band.y1) / 2}
              anchor="end"
              widthPt={SK_PL - 10}
              heightPt={bandH}
              fontPt={fontPt}
              hover={hover}
            />
          </g>
        );
      })}
      {rightIds.map((id, index) => {
        const band = rightBand.get(id);
        if (!band) return null;
        const label = rightTexts[index] || nameById.get(id) || id;
        const name = nameById.get(id) || id;
        const value = inFlow.get(id) ?? 0;
        const hover = sankeyHoverText(name, value);
        const bandH = Math.max(fontPt * 1.2, band.y1 - band.y0);
        return (
          <g key={id}>
            <rect
              x={rightX}
              y={band.y0}
              width={nodeW}
              height={Math.max(1, band.y1 - band.y0)}
              fill={seriesFill[index % seriesFill.length]}
              rx={1}
            >
              <title>{hover}</title>
            </rect>
            <FittedNodeLabel
              text={label}
              x={rightX + nodeW + 6}
              y={(band.y0 + band.y1) / 2}
              anchor="start"
              widthPt={SK_PR - 10}
              heightPt={bandH}
              fontPt={fontPt}
              hover={hover}
            />
          </g>
        );
      })}
    </svg>
  );
}
