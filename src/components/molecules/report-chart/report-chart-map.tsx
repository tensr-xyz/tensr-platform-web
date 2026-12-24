/** Geographic map marks for Tables Chart (TEN-146 C11). */

import type { AnalysisReportChart } from '@/lib/analysis-report-types';
import { formatMapValue, mapLabelDecimals } from '@/lib/chart-banner-map';
import { chartAnnotationText, chartFootnoteLines } from '@/lib/chart-error-bars';
import type { ChartLayout } from '@/utils/chart-axis';

type MapChart = Extract<AnalysisReportChart, { kind: 'map' }>;

const MAP_VIEW = { w: 200, h: 250 };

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

function placeTip(
  label: string,
  value: number | undefined,
  format: MapChart['format'],
  n?: number
): string {
  if (value === undefined || !Number.isFinite(value)) return label;
  const body = formatMapValue(value, format || 'plain', 1);
  const base = `${label}: ${body}`;
  return typeof n === 'number' && Number.isFinite(n) ? `${base} · n ${Math.round(n)}` : base;
}

function hexLuminance(fill: string): number {
  const raw = fill.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return 1;
  const channel = (start: number) => {
    const value = parseInt(raw.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

/** Light ink on a dark choropleth fill, dark ink on a pale one. */
function mapLabelInk(fill: string): string {
  const ground = hexLuminance(fill);
  const dark = hexLuminance('#18181b');
  const light = hexLuminance('#FFFFFF');
  const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return contrast(light, ground) >= contrast(dark, ground) ? '#FFFFFF' : '#18181b';
}

type MapPoint = [number, number];

function pathPoints(d: string): MapPoint[] {
  const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) || [];
  const points: MapPoint[] = [];
  for (let index = 0; index + 1 < nums.length; index += 2) {
    points.push([nums[index]!, nums[index + 1]!]);
  }
  return points;
}

function pointInPolygon(x: number, y: number, points: MapPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i]!;
    const [xj, yj] = points[j]!;
    const crosses = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function labelBoxInside(
  cx: number,
  cy: number,
  text: string,
  font: number,
  polygons: MapPoint[][]
): boolean {
  const width = Math.max(font, text.length * font * 0.62);
  const samples: MapPoint[] = [
    [cx - width / 2, cy - font / 2],
    [cx + width / 2, cy - font / 2],
    [cx - width / 2, cy + font / 2],
    [cx + width / 2, cy + font / 2],
    [cx - width / 2, cy],
    [cx + width / 2, cy],
    [cx, cy],
  ];
  return samples.every(([x, y]) => polygons.some(points => pointInPolygon(x, y, points)));
}

function stackedBoxInside(
  cx: number,
  cy: number,
  name: string,
  value: string,
  font: number,
  polygons: MapPoint[][]
): boolean {
  const width = Math.max(font, name.length * font * 0.62, value.length * font * 0.62);
  const half = font * 1.05;
  const samples: MapPoint[] = [
    [cx - width / 2, cy - half],
    [cx + width / 2, cy - half],
    [cx - width / 2, cy + half],
    [cx + width / 2, cy + half],
    [cx, cy],
  ];
  return samples.every(([x, y]) => polygons.some(points => pointInPolygon(x, y, points)));
}

/** Keep the value label inside the shaded place, including coarse North / Midlands cuts. */
function placeLabelInside(
  cx: number,
  cy: number,
  text: string,
  font: number,
  polygons: MapPoint[][]
): { cx: number; cy: number; fitted: boolean } {
  if (!polygons.length || labelBoxInside(cx, cy, text, font, polygons)) {
    return { cx, cy, fitted: true };
  }
  const flat = polygons.flat();
  if (!flat.length) return { cx, cy, fitted: false };
  const minX = Math.min(...flat.map(point => point[0]));
  const maxX = Math.max(...flat.map(point => point[0]));
  const minY = Math.min(...flat.map(point => point[1]));
  const maxY = Math.max(...flat.map(point => point[1]));
  let best: { cx: number; cy: number; dist: number } | null = null;
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (!labelBoxInside(x, y, text, font, polygons)) continue;
      const dist = (x - cx) ** 2 + (y - cy) ** 2;
      if (!best || dist < best.dist) best = { cx: x, cy: y, dist };
    }
  }
  return best ? { cx: best.cx, cy: best.cy, fitted: true } : { cx, cy, fitted: false };
}

/** London is narrower than "London · 14.3%". Stack the name and the value when one line cannot fit. */
function placeStackedInside(
  cx: number,
  cy: number,
  name: string,
  value: string,
  font: number,
  polygons: MapPoint[][]
): { cx: number; cy: number; fitted: boolean } {
  if (!polygons.length) return { cx, cy, fitted: false };
  if (stackedBoxInside(cx, cy, name, value, font, polygons)) return { cx, cy, fitted: true };
  const flat = polygons.flat();
  if (!flat.length) return { cx, cy, fitted: false };
  const minX = Math.min(...flat.map(point => point[0]));
  const maxX = Math.max(...flat.map(point => point[0]));
  const minY = Math.min(...flat.map(point => point[1]));
  const maxY = Math.max(...flat.map(point => point[1]));
  let best: { cx: number; cy: number; dist: number } | null = null;
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (!stackedBoxInside(x, y, name, value, font, polygons)) continue;
      const dist = (x - cx) ** 2 + (y - cy) ** 2;
      if (!best || dist < best.dist) best = { cx: x, cy: y, dist };
    }
  }
  return best ? { cx: best.cx, cy: best.cy, fitted: true } : { cx, cy, fitted: false };
}

export function renderMapChart(chart: MapChart, layout: ChartLayout) {
  const format = chart.format || 'plain';
  const footnoteLines = [...chartFootnoteLines(chart), chartAnnotationText(chart)].filter(Boolean);
  const footnoteH = footnoteLines.length ? footnoteLines.length * (layout.fontSize + 4) + 8 : 0;
  const plotTop = layout.padT + (chart.title ? 10 : 0);
  const plotH = Math.max(120, layout.height - plotTop - layout.padB - footnoteH);
  const plotW = Math.max(120, layout.width - layout.padL - layout.padR);
  const custom = chart.regions.filter(region => !region.region_id && !region.region_ids?.length);
  const unmatchedNote = custom.length === chart.regions.length && chart.regions.length > 0;
  // Always list places beside the map so region names and values are readable.
  const legendW = Math.min(220, plotW * 0.4);
  const mapW = Math.max(80, plotW - legendW - 16);
  const scale = Math.min(mapW / MAP_VIEW.w, plotH / MAP_VIEW.h);
  const drawnW = MAP_VIEW.w * scale;
  const drawnH = MAP_VIEW.h * scale;
  const mapX = layout.padL + Math.max(0, (mapW - drawnW) / 2);
  const mapY = plotTop + Math.max(0, (plotH - drawnH) / 2);
  const legendX = layout.padL + mapW + 16;
  const legendPlaces = chart.regions;
  const showLegend = legendPlaces.length > 0 && chart.show_legend !== false;
  const showLabels = chart.data_labels !== false;
  const labelDecimals = mapLabelDecimals(chart.regions.map(region => region.value));
  const rampId = `tensr-map-ramp-${Math.round(chart.min * 100)}-${Math.round(chart.max * 100)}-${chart.regions.length}`;

  const shortName = (label: string) => {
    const text = String(label || '').trim();
    if (text.length <= 12) return text;
    if (/scotland/i.test(text) && /wales/i.test(text)) return 'Scot. & Wales';
    if (/yorkshire/i.test(text)) return 'Yorkshire';
    if (/east of england/i.test(text)) return 'East';
    if (/northern ireland/i.test(text)) return 'N. Ireland';
    if (/south east/i.test(text)) return 'South East';
    if (/south west/i.test(text)) return 'South West';
    if (/north east/i.test(text)) return 'North East';
    if (/north west/i.test(text)) return 'North West';
    if (/east midlands/i.test(text)) return 'E. Midlands';
    if (/west midlands/i.test(text)) return 'W. Midlands';
    return `${text.slice(0, 11)}…`;
  };

  return (
    <svg
      data-chart-kind="map"
      data-map-geography={chart.geography || 'uk'}
      data-map-region-count={String(chart.regions.length)}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      width="100%"
      height="100%"
      role="img"
      aria-label={chart.title || 'Map'}
    >
      <ChartTitle layout={layout} title={chart.title} />
      <g transform={`translate(${mapX} ${mapY}) scale(${scale})`} data-map-outline="uk">
        {chart.outline.map(path => (
          <path
            key={path.id}
            d={path.d}
            fill={path.fill}
            stroke="#FFFFFF"
            strokeWidth={1.5}
            data-map-region={path.label}
            data-map-region-id={path.id}
            data-map-matched={path.matched ? '1' : '0'}
            data-map-value={path.value !== undefined ? String(path.value) : undefined}
          >
            <title>{placeTip(path.label, path.value, format, path.n)}</title>
          </path>
        ))}
        {showLabels
          ? (() => {
              // One label per place (coarse markets shade several tiles). Prefer the
              // largest outline piece so "North" isn't printed thrice, then nudge
              // overlaps so Midlands / South stay readable (TEN-146 C11).
              type Centroid = {
                id: string;
                label: string;
                cx: number;
                cy: number;
                area: number;
                value?: number;
                matched: boolean;
              };
              const centroids: Centroid[] = [];
              for (const path of chart.outline) {
                const nums = path.d.match(/-?\d+(\.\d+)?/g)?.map(Number) || [];
                const xs = nums.filter((_, i) => i % 2 === 0);
                const ys = nums.filter((_, i) => i % 2 === 1);
                if (!xs.length || !ys.length) continue;
                const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
                const cy = ys.reduce((a, b) => a + b, 0) / ys.length;
                const area =
                  (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
                centroids.push({
                  id: path.id,
                  label: path.label,
                  cx,
                  cy,
                  area,
                  value: path.value,
                  matched: path.matched,
                });
              }
              const best = new Map<string, Centroid>();
              for (const item of centroids) {
                if (!item.matched) continue;
                const key = item.label.trim().toLowerCase();
                const prev = best.get(key);
                if (!prev || item.area > prev.area) best.set(key, item);
              }
              const ordered = [...best.values()].sort((a, b) => a.cy - b.cy || a.cx - b.cx);
              const font = 7.5;
              const polygonsByLabel = new Map<string, MapPoint[][]>();
              const fillByLabel = new Map<string, string>();
              for (const path of chart.outline) {
                if (!path.matched) continue;
                const key = path.label.trim().toLowerCase();
                const list = polygonsByLabel.get(key) || [];
                list.push(pathPoints(path.d));
                polygonsByLabel.set(key, list);
                if (!fillByLabel.has(key)) fillByLabel.set(key, path.fill);
              }
              type Placed = { left: number; right: number; top: number; bottom: number };
              const placed: Placed[] = [];
              const boxFor = (cx: number, cy: number, text: string): Placed => {
                const width = Math.max(font, text.length * font * 0.62);
                return {
                  left: cx - width / 2,
                  right: cx + width / 2,
                  top: cy - font / 2,
                  bottom: cy + font / 2,
                };
              };
              const hits = (box: Placed) =>
                placed.some(
                  other =>
                    box.left < other.right &&
                    box.right > other.left &&
                    box.top < other.bottom &&
                    box.bottom > other.top
                );
              return ordered.map(item => {
                const valueText =
                  item.value !== undefined ? formatMapValue(item.value, format, labelDecimals) : '';
                const name = shortName(item.label);
                const text = valueText ? `${name} · ${valueText}` : name;
                let cx = item.cx;
                let cy = item.cy;
                const key = item.label.trim().toLowerCase();
                const polygons = polygonsByLabel.get(key) || [];
                let stacked = false;
                let labelFont = font;
                if (!labelBoxInside(cx, cy, text, font, polygons)) {
                  const fitted = placeLabelInside(cx, cy, text, font, polygons);
                  if (fitted.fitted) {
                    cx = fitted.cx;
                    cy = fitted.cy;
                  } else if (valueText) {
                    for (const nextFont of [font, 6.5, 5.5, 5, 4.5]) {
                      const stackedFit = placeStackedInside(
                        item.cx,
                        item.cy,
                        name,
                        valueText,
                        nextFont,
                        polygons
                      );
                      if (!stackedFit.fitted) continue;
                      stacked = true;
                      labelFont = nextFont;
                      cx = stackedFit.cx;
                      cy = stackedFit.cy;
                      break;
                    }
                  }
                }
                let box = stacked
                  ? {
                      left: cx - Math.max(name.length, valueText.length) * labelFont * 0.31,
                      right: cx + Math.max(name.length, valueText.length) * labelFont * 0.31,
                      top: cy - labelFont * 1.05,
                      bottom: cy + labelFont * 1.05,
                    }
                  : boxFor(cx, cy, text);
                // Nudge only while the label stays on its own place. A London
                // shift of +18 used to park the value on the South East tile.
                for (let step = 0; step < 8 && hits(box); step += 1) {
                  const nextY = cy + labelFont + 2;
                  const nextBox = stacked
                    ? { ...box, top: box.top + labelFont + 2, bottom: box.bottom + labelFont + 2 }
                    : boxFor(cx, nextY, text);
                  const stays = stacked
                    ? stackedBoxInside(cx, nextY, name, valueText, labelFont, polygons)
                    : labelBoxInside(cx, nextY, text, labelFont, polygons);
                  if (!stays) break;
                  cy = nextY;
                  box = nextBox;
                }
                placed.push(box);
                const ink = mapLabelInk(fillByLabel.get(key) || '#E8F1ED');
                const halo = ink === '#FFFFFF' ? '#18181b' : '#FFFFFF';
                const outside = stacked
                  ? !stackedBoxInside(cx, cy, name, valueText, labelFont, polygons)
                  : !labelBoxInside(cx, cy, text, labelFont, polygons);
                return (
                  <text
                    key={`lbl-${item.id}`}
                    x={cx}
                    y={cy}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={ink}
                    stroke={outside ? halo : undefined}
                    strokeWidth={outside ? 2.4 : undefined}
                    paintOrder={outside ? 'stroke' : undefined}
                    style={{ fontSize: labelFont, fontWeight: 600 }}
                    data-map-label={item.label}
                    data-map-label-lines={stacked ? '2' : '1'}
                  >
                    {stacked ? (
                      <>
                        <tspan x={cx} dy="-0.45em">
                          {name}
                        </tspan>
                        <tspan x={cx} dy="1.15em">
                          {valueText}
                        </tspan>
                      </>
                    ) : valueText ? (
                      `${name} · ${valueText}`
                    ) : (
                      name
                    )}
                    <title>
                      {item.value !== undefined
                        ? `${item.label}: ${formatMapValue(item.value, format, 1)}`
                        : item.label}
                    </title>
                  </text>
                );
              });
            })()
          : null}
      </g>
      {showLegend ? (
        <g data-map-legend="1">
          {unmatchedNote ? (
            <text
              x={legendX}
              y={plotTop + 4}
              fill="#A15C12"
              style={{ fontSize: layout.fontSize - 1 }}
              data-map-unmatched-note
            >
              Labels aren’t on the UK outline
            </text>
          ) : null}
          {legendPlaces.map((place, index) => {
            const y = plotTop + (unmatchedNote ? 22 : 8) + index * (layout.fontSize + 10);
            if (y > plotTop + plotH - 8) return null;
            return (
              <g key={`leg-${place.label}-${index}`} data-map-legend-item={place.label}>
                <rect
                  x={legendX}
                  y={y - 8}
                  width={10}
                  height={10}
                  rx={2}
                  fill={place.fill}
                  stroke="#E7E6E1"
                />
                <text
                  x={legendX + 16}
                  y={y}
                  fill="#18181b"
                  style={{ fontSize: layout.fontSize - 1 }}
                >
                  {`${place.label} · ${formatMapValue(place.value, format, labelDecimals)}`}
                </text>
              </g>
            );
          })}
        </g>
      ) : null}
      <g data-map-scale="1">
        <defs>
          <linearGradient id={rampId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#E8F1ED" />
            <stop offset="100%" stopColor="#1E6B58" />
          </linearGradient>
        </defs>
        <rect
          x={layout.padL}
          y={plotTop + plotH - 14}
          width={Math.min(72, mapW * 0.35)}
          height={6}
          rx={3}
          fill={`url(#${rampId})`}
        />
        <text
          x={layout.padL + Math.min(72, mapW * 0.35) + 8}
          y={plotTop + plotH - 9}
          fill="#71717a"
          style={{ fontSize: layout.fontSize - 2 }}
        >
          Low → high
        </text>
      </g>
      {footnoteLines.map((line, index) => (
        <text
          key={`fn-${index}`}
          x={layout.padL}
          y={Math.min(
            layout.height - 4,
            plotTop + plotH + 12 + (index + 1) * (layout.fontSize + 4)
          )}
          fill="#71717a"
          style={{ fontSize: layout.fontSize - 1 }}
        >
          {line}
        </text>
      ))}
    </svg>
  );
}
