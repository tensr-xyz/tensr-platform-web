'use client';

import type { RunTable } from '@/components/flow/run-document';
import './drivers-panel.css';

export type DriversRow = {
  label: string;
  share: number;
  shareText: string;
  direction: string;
};

export type DriversPanelData = {
  r2Text: string;
  nText: string;
  fitNote: string;
  rows: DriversRow[];
  weakFit: boolean;
};

/** Tables the panel already shows; they stay in Excel and Add to Report. */
export const DRIVERS_PANEL_TABLES = ['Driver importance', 'Model fit'];

/** Chart title the panel replaces with ranked bars. */
export const DRIVERS_PANEL_CHART = 'Driver importance';

function find(tables: RunTable[], title: string): RunTable | undefined {
  return tables.find(
    table =>
      String(table.title || '')
        .trim()
        .toLowerCase() === title.toLowerCase()
  );
}

function readStat(table: RunTable | undefined, name: string): string {
  if (!table) return '';
  const row = table.rows.find(
    item =>
      String(item[0] ?? '')
        .trim()
        .toLowerCase() === name.toLowerCase()
  );
  return String(row?.[1] ?? '').trim();
}

function parseShare(text: string): number | null {
  const match = String(text ?? '')
    .replace(/,/g, '')
    .match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  if (!Number.isFinite(value)) return null;
  // Tables store % of explained variance already scaled 0–100.
  if (value < 0) return null;
  if (value <= 1 && !String(text).includes('%')) return value * 100;
  return value;
}

function parseR2(text: string): number | null {
  const match = String(text ?? '')
    .replace(/,/g, '')
    .match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

function formatShare(share: number, raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes('%')) return trimmed;
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const places = trimmed.includes('.') ? Math.min(1, (trimmed.split('.')[1] || '').length) : 1;
    return `${share.toFixed(places)}%`;
  }
  return `${share.toFixed(1)}%`;
}

/**
 * Drivers output (Paper TEN-96 · Output · Drivers) from the labelled tables the
 * API already sends, so chat, the output page, Add to Report and Excel share figures.
 */
export function driversPanelFromTables(tables: RunTable[]): DriversPanelData | null {
  const importance = find(tables, 'Driver importance');
  const fit = find(tables, 'Model fit');
  if (!importance || !fit) return null;

  const r2Text = readStat(fit, 'R²') || readStat(fit, 'R2') || readStat(fit, 'r^2');
  const r2 = parseR2(r2Text);
  if (r2 === null) return null;
  const nText = readStat(fit, 'n');
  const fP = readStat(fit, 'F-test p');

  const driverCol = importance.columns.findIndex(item => item.trim().toLowerCase() === 'driver');
  const shareCol = importance.columns.findIndex(item =>
    item.trim().toLowerCase().includes('% of explained')
  );
  const directionCol = importance.columns.findIndex(
    item => item.trim().toLowerCase() === 'direction'
  );
  if (driverCol < 0 || shareCol < 0) return null;

  const rows: DriversRow[] = [];
  for (const row of importance.rows) {
    const label = String(row[driverCol] ?? '').trim();
    if (!label) continue;
    const share = parseShare(String(row[shareCol] ?? ''));
    if (share === null) continue;
    const directionRaw = directionCol >= 0 ? String(row[directionCol] ?? '').trim() : '';
    const direction =
      directionRaw && directionRaw !== '—'
        ? directionRaw.charAt(0).toUpperCase() + directionRaw.slice(1).toLowerCase()
        : '';
    rows.push({
      label,
      share,
      shareText: formatShare(share, String(row[shareCol] ?? '')),
      direction,
    });
  }
  if (!rows.length) return null;

  rows.sort((a, b) => b.share - a.share);
  const weakFit = Math.abs(r2) < 0.05;
  const explainedPct = Math.round(Math.abs(r2) * 100);
  const shareNote = `Shares below are of the explained ${explainedPct}%, not of all outcome variance.`;
  let fitNote = '';
  if (weakFit) {
    fitNote =
      'The model explains almost nothing of the outcome, so the importance shares are not meaningful drivers.';
  } else if (fP) {
    const numericP = Number(fP.replace(/^</, ''));
    const significant = fP.startsWith('<') || (Number.isFinite(numericP) && numericP < 0.05);
    fitNote = significant
      ? `F-test significant. ${shareNote}`
      : `F-test not significant (p = ${fP}). ${shareNote}`;
  } else {
    fitNote = shareNote;
  }

  return {
    r2Text,
    nText,
    fitNote,
    rows,
    weakFit,
  };
}

const clamp = (value: number) => Math.max(0, Math.min(100, value));

/** Paper TEN-96 · Output · Drivers: R² and n, ranked importance by label. */
export function DriversPanel({ panel }: { panel: DriversPanelData }) {
  return (
    <div className="drivers-panel" data-testid="drivers-panel">
      <section className="drivers-card">
        <h3 className="drivers-card-title">Model fit</h3>
        <p className="drivers-figure">
          <span className="drivers-figure-value">{panel.r2Text}</span>
          <span className="drivers-figure-label">R²</span>
        </p>
        {panel.nText ? (
          <p className="drivers-figure drivers-figure-small">
            <span className="drivers-figure-value">{panel.nText}</span>
            <span className="drivers-figure-label">n</span>
          </p>
        ) : null}
        {panel.fitNote ? <p className="drivers-note">{panel.fitNote}</p> : null}
      </section>
      <section className="drivers-card drivers-card-wide">
        <h3 className="drivers-card-title">Importance by driver</h3>
        <ol className="drivers-rows">
          {panel.rows.map((row, index) => (
            <li key={`${row.label}-${index}`} className="drivers-row">
              <span className="drivers-row-label">{row.label}</span>
              <span className="drivers-bar" aria-hidden="true">
                <span
                  className={
                    panel.weakFit ? 'drivers-bar-fill drivers-bar-fill-weak' : 'drivers-bar-fill'
                  }
                  style={{ width: `${clamp(row.share)}%` }}
                />
              </span>
              <span className="drivers-row-value">{row.shareText}</span>
              <span className="drivers-row-direction">{row.direction || '—'}</span>
            </li>
          ))}
        </ol>
        {panel.weakFit ? (
          <p className="drivers-note">
            Importance still ranks noise when fit is this low — treat the order as illustrative
            only.
          </p>
        ) : (
          <p className="drivers-note">
            Each bar is that driver&apos;s share of explained variance, labelled from the question —
            never a column code.
          </p>
        )}
      </section>
    </div>
  );
}
