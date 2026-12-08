'use client';

import type { RunTable } from '@/components/flow/run-document';
import './maxdiff-panel.css';

export type MaxDiffShareRow = {
  label: string;
  share: number;
  shareText: string;
};

export type MaxDiffCountRow = {
  label: string;
  bestText: string;
  worstText: string;
};

export type MaxDiffPanelData = {
  shares: MaxDiffShareRow[];
  counts: MaxDiffCountRow[];
  countsWeighted: boolean;
};

/** Tables the panel already shows; they stay in Excel and Add to Report. */
export const MAXDIFF_PANEL_TABLES = [
  'Preference share',
  'Best and worst counts',
  'Best and worst counts (weighted)',
];

/** Chart title the panel replaces with ranked share bars. */
export const MAXDIFF_PANEL_CHART = 'Preference share';

function find(tables: RunTable[], title: string): RunTable | undefined {
  return tables.find(
    table =>
      String(table.title || '')
        .trim()
        .toLowerCase() === title.toLowerCase()
  );
}

function findCounts(tables: RunTable[]): RunTable | undefined {
  return find(tables, 'Best and worst counts (weighted)') || find(tables, 'Best and worst counts');
}

function parseShare(text: string): number | null {
  const match = String(text ?? '')
    .replace(/,/g, '')
    .match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  if (!Number.isFinite(value) || value < 0) return null;
  if (value <= 1 && !String(text).includes('%')) return value * 100;
  return value;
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
 * MaxDiff output (Paper TEN-279 · Chat · MaxDiff) from the labelled tables the
 * API already sends, so chat, the output page, Add to Report and Excel share figures.
 */
export function maxdiffPanelFromTables(tables: RunTable[]): MaxDiffPanelData | null {
  const shareTable = find(tables, 'Preference share');
  if (!shareTable) return null;

  const itemCol = shareTable.columns.findIndex(item => item.trim().toLowerCase() === 'item');
  const shareCol = shareTable.columns.findIndex(item => item.trim().toLowerCase() === 'share');
  if (itemCol < 0 || shareCol < 0) return null;

  const shares: MaxDiffShareRow[] = [];
  for (const row of shareTable.rows) {
    const label = String(row[itemCol] ?? '').trim();
    const raw = String(row[shareCol] ?? '').trim();
    const share = parseShare(raw);
    if (!label || share === null) continue;
    shares.push({ label, share, shareText: formatShare(share, raw) });
  }
  if (!shares.length) return null;
  shares.sort((a, b) => b.share - a.share);

  const counts: MaxDiffCountRow[] = [];
  const countTable = findCounts(tables);
  const countsWeighted = Boolean(countTable && /weighted/i.test(String(countTable.title || '')));
  if (countTable) {
    const labelCol = countTable.columns.findIndex(item => item.trim().toLowerCase() === 'item');
    const bestCol = countTable.columns.findIndex(item => item.trim().toLowerCase() === 'best');
    const worstCol = countTable.columns.findIndex(item => item.trim().toLowerCase() === 'worst');
    if (labelCol >= 0 && bestCol >= 0 && worstCol >= 0) {
      const byLabel = new Map<string, MaxDiffCountRow>();
      for (const row of countTable.rows) {
        const label = String(row[labelCol] ?? '').trim();
        if (!label) continue;
        byLabel.set(label, {
          label,
          bestText: String(row[bestCol] ?? '').trim() || '—',
          worstText: String(row[worstCol] ?? '').trim() || '—',
        });
      }
      for (const share of shares) {
        const match = byLabel.get(share.label);
        if (match) counts.push(match);
      }
      for (const row of byLabel.values()) {
        if (!counts.some(item => item.label === row.label)) counts.push(row);
      }
    }
  }

  return { shares, counts, countsWeighted };
}

const clamp = (value: number) => Math.max(0, Math.min(100, value));

/** Paper TEN-279 · Chat · MaxDiff: preference shares + best/worst counts. */
export function MaxDiffPanel({ panel }: { panel: MaxDiffPanelData }) {
  return (
    <div className="maxdiff-panel" data-testid="maxdiff-panel">
      <section className="maxdiff-card maxdiff-card-wide">
        <h3 className="maxdiff-card-title">Preference share</h3>
        <ol className="maxdiff-rows">
          {panel.shares.map((row, index) => (
            <li key={`${row.label}-${index}`} className="maxdiff-row">
              <span className="maxdiff-row-label">{row.label}</span>
              <span className="maxdiff-bar" aria-hidden="true">
                <span className="maxdiff-bar-fill" style={{ width: `${clamp(row.share)}%` }} />
              </span>
              <span className="maxdiff-row-value">{row.shareText}</span>
            </li>
          ))}
        </ol>
        <p className="maxdiff-note">Shares sum to 100%. Items are shown by label, never by code.</p>
      </section>
      {panel.counts.length ? (
        <section className="maxdiff-card">
          <h3 className="maxdiff-card-title">
            {panel.countsWeighted ? 'Best and worst counts (weighted)' : 'Best and worst counts'}
          </h3>
          <ul className="maxdiff-counts">
            <li className="maxdiff-count-header" aria-hidden="true">
              <span className="maxdiff-count-item">Item</span>
              <span className="maxdiff-count-best">Best</span>
              <span className="maxdiff-count-worst">Worst</span>
            </li>
            {panel.counts.map((row, index) => (
              <li key={`${row.label}-${index}`} className="maxdiff-count-row">
                <span className="maxdiff-count-item">{row.label}</span>
                <span className="maxdiff-count-best">{row.bestText}</span>
                <span className="maxdiff-count-worst">{row.worstText}</span>
              </li>
            ))}
          </ul>
          {panel.countsWeighted ? (
            <p className="maxdiff-note">Counts are weighted respondent totals.</p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
