'use client';

import type { RunTable } from '@/components/flow/run-document';
import './van-westendorp-panel.css';

export type VanWestendorpCurveSeries = {
  key: string;
  label: string;
  color: string;
  values: number[];
};

export type VanWestendorpPanelData = {
  optimalText: string;
  rangeText: string;
  intersectionText: string;
  nText: string;
  prices: number[];
  series: VanWestendorpCurveSeries[];
  rangeLo: number | null;
  rangeHi: number | null;
  optimal: number | null;
};

/** Tables the panel already shows; they stay in Excel and Add to Report. */
export const VAN_WESTENDORP_PANEL_TABLES = ['Price points', 'Price curves'];

/** Chart title the panel replaces with the labelled curves. */
export const VAN_WESTENDORP_PANEL_CHART = 'Van Westendorp curves';

const CURVE_META: Array<{ key: string; label: string; color: string }> = [
  { key: 'too cheap', label: 'Too cheap', color: '#1E6B58' },
  { key: 'cheap', label: 'Cheap', color: '#3A8F78' },
  { key: 'expensive', label: 'Expensive', color: '#A15C12' },
  { key: 'too expensive', label: 'Too expensive', color: '#C47A2E' },
];

function find(tables: RunTable[], title: string): RunTable | undefined {
  return tables.find(
    table =>
      String(table.title || '')
        .trim()
        .toLowerCase() === title.toLowerCase()
  );
}

function readPoint(table: RunTable | undefined, name: string): string {
  if (!table) return '';
  const row = table.rows.find(
    item =>
      String(item[0] ?? '')
        .trim()
        .toLowerCase() === name.toLowerCase()
  );
  return String(row?.[1] ?? '').trim();
}

function parseNumber(text: string): number | null {
  const match = String(text ?? '')
    .replace(/,/g, '')
    .match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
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
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  return values
    .map((value, index) => {
      const price = prices[index] ?? prices[prices.length - 1];
      const x = padX + ((price - minP) / span) * innerW;
      const y = padY + (1 - Math.max(0, Math.min(1, value))) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

/**
 * Van Westendorp output (Paper TEN-96 · Output · Van Westendorp) from the
 * labelled tables the API already sends, so chat, output, Add to Report and
 * Excel share figures.
 */
export function vanWestendorpPanelFromTables(tables: RunTable[]): VanWestendorpPanelData | null {
  const points = find(tables, 'Price points');
  const curves = find(tables, 'Price curves');
  if (!points || !curves) return null;

  const optimalRaw = readPoint(points, 'Optimal');
  const cheapnessRaw = readPoint(points, 'Marginal cheapness');
  const expensivenessRaw = readPoint(points, 'Marginal expensiveness');
  const intersectionRaw = readPoint(points, 'Intersection');
  const optimal = parseNumber(optimalRaw);
  const cheapness = parseNumber(cheapnessRaw);
  const expensiveness = parseNumber(expensivenessRaw);
  if (optimal === null && (cheapness === null || expensiveness === null)) return null;

  const priceCol = curves.columns.findIndex(item => item.trim().toLowerCase() === 'price');
  if (priceCol < 0) return null;

  const seriesCols = CURVE_META.map(meta => {
    const index = curves.columns.findIndex(item => item.trim().toLowerCase() === meta.key);
    return { ...meta, index };
  });
  if (seriesCols.some(item => item.index < 0)) return null;

  const prices: number[] = [];
  const seriesValues: number[][] = CURVE_META.map(() => []);
  for (const row of curves.rows) {
    const price = parseNumber(String(row[priceCol] ?? ''));
    if (price === null) continue;
    const values = seriesCols.map(col => parseNumber(String(row[col.index] ?? '')));
    if (values.some(value => value === null)) continue;
    prices.push(price);
    values.forEach((value, index) => {
      // Cumulative shares may be stored as 0–1 or 0–100.
      const share = value as number;
      seriesValues[index].push(share > 1 ? share / 100 : share);
    });
  }
  if (prices.length < 2) return null;

  let rangeLo: number | null = null;
  let rangeHi: number | null = null;
  let rangeText = '';
  if (cheapness !== null && expensiveness !== null) {
    rangeLo = Math.min(cheapness, expensiveness);
    rangeHi = Math.max(cheapness, expensiveness);
    rangeText = `${formatPrice(rangeLo, cheapnessRaw)}–${formatPrice(rangeHi, expensivenessRaw)}`;
  }

  return {
    optimalText: formatPrice(optimal, optimalRaw),
    rangeText,
    intersectionText: formatPrice(parseNumber(intersectionRaw), intersectionRaw),
    nText: '',
    prices,
    series: CURVE_META.map((meta, index) => ({
      key: meta.key,
      label: meta.label,
      color: meta.color,
      values: seriesValues[index],
    })),
    rangeLo,
    rangeHi,
    optimal,
  };
}

const CHART_W = 560;
const CHART_H = 200;
const PAD_X = 16;
const PAD_Y = 12;

/** Paper TEN-96 · Output · Van Westendorp: range + optimal, four labelled curves. */
export function VanWestendorpPanel({ panel }: { panel: VanWestendorpPanelData }) {
  const minP = Math.min(...panel.prices);
  const maxP = Math.max(...panel.prices);
  const span = maxP - minP || 1;
  const xFor = (price: number) => PAD_X + ((price - minP) / span) * (CHART_W - PAD_X * 2);
  const ticks = Array.from(
    new Set(
      [minP, panel.rangeLo, panel.optimal, panel.rangeHi, maxP].filter(
        (value): value is number => value !== null && Number.isFinite(value)
      )
    )
  ).sort((a, b) => a - b);

  return (
    <div className="vw-panel" data-testid="van-westendorp-panel">
      <section className="vw-card">
        <h3 className="vw-card-title">Price summary</h3>
        {panel.optimalText ? (
          <p className="vw-figure">
            <span className="vw-figure-value">{panel.optimalText}</span>
            <span className="vw-figure-label">Optimal</span>
          </p>
        ) : null}
        {panel.rangeText ? (
          <p className="vw-figure vw-figure-small">
            <span className="vw-figure-value">{panel.rangeText}</span>
            <span className="vw-figure-label">Acceptable range</span>
          </p>
        ) : null}
        <p className="vw-note">
          {[
            panel.intersectionText ? `Intersection ${panel.intersectionText}` : '',
            'Range is marginal cheapness to marginal expensiveness.',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </section>
      <section className="vw-card vw-card-wide">
        <h3 className="vw-card-title">Price curves</h3>
        <svg
          className="vw-chart"
          viewBox={`0 0 ${CHART_W} ${CHART_H + 24}`}
          role="img"
          aria-label="Van Westendorp price curves for too cheap, cheap, expensive and too expensive"
        >
          <rect
            x={PAD_X}
            y={PAD_Y}
            width={CHART_W - PAD_X * 2}
            height={CHART_H - PAD_Y * 2}
            className="vw-chart-well"
            rx={6}
          />
          {panel.rangeLo !== null ? (
            <line
              x1={xFor(panel.rangeLo)}
              y1={PAD_Y}
              x2={xFor(panel.rangeLo)}
              y2={CHART_H - PAD_Y}
              className="vw-chart-range"
            />
          ) : null}
          {panel.rangeHi !== null ? (
            <line
              x1={xFor(panel.rangeHi)}
              y1={PAD_Y}
              x2={xFor(panel.rangeHi)}
              y2={CHART_H - PAD_Y}
              className="vw-chart-range"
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
          {panel.optimal !== null ? (
            <circle
              cx={xFor(panel.optimal)}
              cy={PAD_Y + (CHART_H - PAD_Y * 2) / 2}
              r={4}
              className="vw-chart-optimal"
            />
          ) : null}
          {ticks.map(tick => (
            <text
              key={tick}
              x={xFor(tick)}
              y={CHART_H + 14}
              textAnchor="middle"
              className="vw-chart-tick"
            >
              {Number.isInteger(tick) ? String(tick) : tick.toFixed(2)}
            </text>
          ))}
        </svg>
        <ul className="vw-legend">
          {panel.series.map(series => (
            <li key={series.key} className="vw-legend-item">
              <span className="vw-legend-swatch" style={{ background: series.color }} />
              <span>{series.label}</span>
            </li>
          ))}
        </ul>
        <p className="vw-note">
          Four curves are labelled Too cheap, Cheap, Expensive and Too expensive — never column
          codes.
        </p>
      </section>
    </div>
  );
}
