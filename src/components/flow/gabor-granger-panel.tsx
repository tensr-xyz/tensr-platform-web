'use client';

import type { RunTable } from '@/components/flow/run-document';
import './gabor-granger-panel.css';

export type GaborGrangerCurveSeries = {
  key: string;
  label: string;
  color: string;
  values: number[];
};

export type GaborGrangerPanelData = {
  bestPriceText: string;
  willingText: string;
  prices: number[];
  series: GaborGrangerCurveSeries[];
  bestPrice: number | null;
};

/** Tables the panel already shows; they stay in Excel and Add to Report. */
export const GABOR_GRANGER_PANEL_TABLES = ['Purchase curve', 'Revenue-maximising price'];

/** Chart title the panel replaces with the labelled curves. */
export const GABOR_GRANGER_PANEL_CHART = 'Purchase and revenue';

const SERIES_META: Array<{ key: string; label: string; color: string }> = [
  { key: 'willing to buy', label: 'Willing to buy', color: '#1E6B58' },
  { key: 'revenue', label: 'Revenue', color: '#A15C12' },
];

function find(tables: RunTable[], title: string): RunTable | undefined {
  return tables.find(
    table =>
      String(table.title || '')
        .trim()
        .toLowerCase() === title.toLowerCase()
  );
}

function parseNumber(text: string): number | null {
  const match = String(text ?? '')
    .replace(/,/g, '')
    .match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

function parseShare(text: string): number | null {
  const raw = String(text ?? '').trim();
  const value = parseNumber(raw);
  if (value === null) return null;
  // Shares may arrive as 0–1 or 0–100 (with or without %).
  if (raw.includes('%') || value > 1) return value > 1 ? value / 100 : value;
  return value;
}

function formatPrice(value: number | null, raw: string): string {
  if (value === null) return '';
  const trimmed = raw.trim();
  if (trimmed && trimmed !== '—') {
    const places = trimmed.includes('.') ? Math.min(2, (trimmed.split('.')[1] || '').length) : 0;
    return value.toFixed(places);
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function formatShare(value: number | null, raw: string): string {
  if (value === null) return '';
  const trimmed = raw.trim();
  if (trimmed.includes('%')) return trimmed;
  const pct = value <= 1 ? value * 100 : value;
  return `${pct.toFixed(pct >= 10 || Number.isInteger(pct) ? 0 : 1)}%`;
}

function readSummary(table: RunTable | undefined, name: string): string {
  if (!table) return '';
  const row = table.rows.find(
    item =>
      String(item[0] ?? '')
        .trim()
        .toLowerCase() === name.toLowerCase()
  );
  return String(row?.[1] ?? '').trim();
}

function polylinePoints(
  values: number[],
  prices: number[],
  width: number,
  height: number,
  padX: number,
  padY: number
): string {
  if (!values.length || !prices.length) return '';
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const span = maxP - minP || 1;
  const maxV = Math.max(...values, 1e-9);
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  return values
    .map((value, index) => {
      const price = prices[index] ?? prices[prices.length - 1];
      const x = padX + ((price - minP) / span) * innerW;
      const y = padY + (1 - Math.max(0, Math.min(1, value / maxV))) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

/**
 * Gabor-Granger output (Paper TEN-96 · Output · Gabor-Granger) from the
 * labelled tables the API already sends, so chat, output, Add to Report and
 * Excel share figures.
 */
export function gaborGrangerPanelFromTables(tables: RunTable[]): GaborGrangerPanelData | null {
  const curve = find(tables, 'Purchase curve');
  const summary = find(tables, 'Revenue-maximising price');
  if (!curve) return null;

  const priceCol = curve.columns.findIndex(item => item.trim().toLowerCase() === 'price');
  const willingCol = curve.columns.findIndex(
    item => item.trim().toLowerCase() === 'willing to buy'
  );
  const revenueCol = curve.columns.findIndex(item => item.trim().toLowerCase() === 'revenue');
  if (priceCol < 0 || willingCol < 0 || revenueCol < 0) return null;

  const prices: number[] = [];
  const willingValues: number[] = [];
  const revenueValues: number[] = [];
  for (const row of curve.rows) {
    const price = parseNumber(String(row[priceCol] ?? ''));
    const willing = parseShare(String(row[willingCol] ?? ''));
    const revenue = parseNumber(String(row[revenueCol] ?? ''));
    if (price === null || willing === null || revenue === null) continue;
    prices.push(price);
    willingValues.push(willing);
    revenueValues.push(revenue);
  }
  if (prices.length < 2) return null;

  const bestRaw = readSummary(summary, 'Price');
  let bestPrice = parseNumber(bestRaw);
  if (bestPrice === null) {
    // Peak revenue from the curve when the summary table is missing.
    let peak = -1;
    revenueValues.forEach((value, index) => {
      if (value > peak) {
        peak = value;
        bestPrice = prices[index];
      }
    });
  }
  const willingRaw = readSummary(summary, 'Willing to buy');
  let willingAtBest: number | null = parseShare(willingRaw);
  if (willingAtBest === null && bestPrice !== null) {
    const index = prices.findIndex(price => Math.abs(price - bestPrice!) < 1e-9);
    if (index >= 0) willingAtBest = willingValues[index];
  }

  return {
    bestPriceText: formatPrice(bestPrice, bestRaw || String(bestPrice ?? '')),
    willingText: formatShare(willingAtBest, willingRaw),
    prices,
    series: [
      {
        key: SERIES_META[0].key,
        label: SERIES_META[0].label,
        color: SERIES_META[0].color,
        values: willingValues,
      },
      {
        key: SERIES_META[1].key,
        label: SERIES_META[1].label,
        color: SERIES_META[1].color,
        values: revenueValues,
      },
    ],
    bestPrice,
  };
}

const CHART_W = 560;
const CHART_H = 200;
const PAD_X = 16;
const PAD_Y = 12;

/** Paper TEN-96 · Output · Gabor-Granger: revenue-max + willing %, two labelled curves. */
export function GaborGrangerPanel({ panel }: { panel: GaborGrangerPanelData }) {
  const minP = Math.min(...panel.prices);
  const maxP = Math.max(...panel.prices);
  const span = maxP - minP || 1;
  const xFor = (price: number) => PAD_X + ((price - minP) / span) * (CHART_W - PAD_X * 2);
  const ticks = Array.from(
    new Set(
      [minP, panel.bestPrice, maxP].filter(
        (value): value is number => value !== null && Number.isFinite(value)
      )
    )
  ).sort((a, b) => a - b);

  const revenueSeries = panel.series.find(item => item.key === 'revenue');
  const markerY = (() => {
    if (panel.bestPrice === null || !revenueSeries) return PAD_Y + (CHART_H - PAD_Y * 2) / 2;
    const index = panel.prices.findIndex(price => Math.abs(price - panel.bestPrice!) < 1e-9);
    if (index < 0) return PAD_Y + (CHART_H - PAD_Y * 2) / 2;
    const maxV = Math.max(...revenueSeries.values, 1e-9);
    const share = revenueSeries.values[index] / maxV;
    return PAD_Y + (1 - Math.max(0, Math.min(1, share))) * (CHART_H - PAD_Y * 2);
  })();

  return (
    <div className="gg-panel" data-testid="gabor-granger-panel">
      <section className="gg-card">
        <h3 className="gg-card-title">Revenue summary</h3>
        {panel.bestPriceText ? (
          <p className="gg-figure">
            <span className="gg-figure-value">{panel.bestPriceText}</span>
            <span className="gg-figure-label">Revenue-max price</span>
          </p>
        ) : null}
        {panel.willingText ? (
          <p className="gg-figure gg-figure-small">
            <span className="gg-figure-value">{panel.willingText}</span>
            <span className="gg-figure-label">Willing to buy at that price</span>
          </p>
        ) : null}
        <p className="gg-note">Willing to buy is the share who said yes at each offered price.</p>
      </section>
      <section className="gg-card gg-card-wide">
        <h3 className="gg-card-title">Purchase and revenue</h3>
        <svg
          className="gg-chart"
          viewBox={`0 0 ${CHART_W} ${CHART_H + 24}`}
          role="img"
          aria-label="Gabor-Granger willing to buy and revenue curves"
        >
          <rect
            x={PAD_X}
            y={PAD_Y}
            width={CHART_W - PAD_X * 2}
            height={CHART_H - PAD_Y * 2}
            className="gg-chart-well"
            rx={6}
          />
          {panel.bestPrice !== null ? (
            <line
              x1={xFor(panel.bestPrice)}
              y1={PAD_Y}
              x2={xFor(panel.bestPrice)}
              y2={CHART_H - PAD_Y}
              className="gg-chart-best"
            />
          ) : null}
          {panel.series.map(series => (
            <polyline
              key={series.key}
              fill="none"
              stroke={series.color}
              strokeWidth={2.5}
              points={polylinePoints(series.values, panel.prices, CHART_W, CHART_H, PAD_X, PAD_Y)}
            />
          ))}
          {panel.bestPrice !== null ? (
            <circle cx={xFor(panel.bestPrice)} cy={markerY} r={4} className="gg-chart-marker" />
          ) : null}
          {ticks.map(tick => (
            <text
              key={tick}
              x={xFor(tick)}
              y={CHART_H + 14}
              textAnchor="middle"
              className="gg-chart-tick"
            >
              {Number.isInteger(tick) ? String(tick) : tick.toFixed(2)}
            </text>
          ))}
        </svg>
        <ul className="gg-legend">
          {panel.series.map(series => (
            <li key={series.key} className="gg-legend-item">
              <span className="gg-legend-swatch" style={{ background: series.color }} />
              <span>{series.label}</span>
            </li>
          ))}
        </ul>
        <p className="gg-note">
          Curves are labelled Willing to buy and Revenue — never column codes. The filled point
          marks the revenue-maximising price.
        </p>
      </section>
    </div>
  );
}
