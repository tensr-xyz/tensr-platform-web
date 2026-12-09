'use client';

import type { RunTable } from '@/components/flow/run-document';
import './turf-panel.css';

export type TurfStep = {
  label: string;
  /** Reach after this item is added, 0 to 100. */
  reach: number;
  /** Points added by this item, 0 to 100. */
  added: number;
  reachText: string;
  addedText: string;
};

export type TurfUpsetRow = {
  rank: string;
  reachText: string;
  membership: { label: string; present: boolean }[];
};

export type TurfPanelData = {
  items: string[];
  reachText: string;
  frequencyText: string;
  /** Plain mean-frequency sentence from the API (labels drive the noun/verb). */
  frequencySentence: string;
  /** Singular noun from the question's labels: brand / title / product / item. */
  itemNoun: string;
  size: number;
  steps: TurfStep[];
  /** Waterfall chart steps (same figures as Incremental / Waterfall tables). */
  waterfall: TurfStep[];
  /** Upset-style portfolio membership matrix. */
  upset: TurfUpsetRow[];
  upsetLabels: string[];
};

/** Tables the panel already shows; they stay in Excel and Add to Report. */
export const TURF_PANEL_TABLES = [
  'Reach and frequency',
  'Selected items',
  'Incremental reach',
  'Waterfall',
  'Upset',
];

const ITEM_NOUNS = new Set(['brand', 'title', 'product', 'item']);

function percentOf(text: string | undefined): number | null {
  const match = String(text ?? '')
    .replace(/,/g, '')
    .match(/-?\d+(?:\.\d+)?/);
  if (!match || !String(text).includes('%')) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

function find(tables: RunTable[], title: string): RunTable | undefined {
  return tables.find(
    table =>
      String(table.title || '')
        .trim()
        .toLowerCase() === title.toLowerCase()
  );
}

function column(table: RunTable, name: string): number {
  return table.columns.findIndex(item => item.trim().toLowerCase() === name.toLowerCase());
}

function readStat(summary: RunTable, name: string): string {
  return String(
    summary.rows.find(
      row =>
        String(row[0] ?? '')
          .trim()
          .toLowerCase() === name.toLowerCase()
    )?.[1] ?? ''
  ).trim();
}

/**
 * The TURF output (Paper TEN-96 artboard) from the labelled tables the API already
 * sends, so chat, the output page, Add to Report and Excel all show the same figures.
 */
export function turfPanelFromTables(tables: RunTable[]): TurfPanelData | null {
  const summary = find(tables, 'Reach and frequency');
  if (!summary) return null;
  const reachText = readStat(summary, 'Reach');
  if (percentOf(reachText) === null) return null;
  const frequencyText = readStat(summary, 'Mean frequency');
  const frequencySentence = readStat(summary, 'Frequency sentence');
  const nounRaw = readStat(summary, 'Item noun').toLowerCase();
  const itemNoun = ITEM_NOUNS.has(nounRaw) ? nounRaw : 'item';
  const selected = find(tables, 'Selected items');
  const items = selected
    ? selected.rows.map(row => String(row[0] ?? '').trim()).filter(Boolean)
    : [];
  const sizeText = Number(String(readStat(summary, 'Portfolio size') ?? '').replace(/,/g, ''));
  const size = Number.isFinite(sizeText) && sizeText > 0 ? sizeText : items.length;

  const steps: TurfStep[] = [];
  const waterfallSource = find(tables, 'Waterfall') || find(tables, 'Incremental reach');
  if (waterfallSource) {
    const item = column(waterfallSource, 'Item added');
    const reach = column(waterfallSource, 'Reach');
    const added = column(waterfallSource, 'Incremental');
    if (item >= 0 && reach >= 0 && added >= 0) {
      for (const row of waterfallSource.rows) {
        const reachValue = percentOf(row[reach]);
        const addedValue = percentOf(row[added]);
        if (reachValue === null || addedValue === null) continue;
        steps.push({
          label: String(row[item] ?? '').trim(),
          reach: reachValue,
          added: addedValue,
          reachText: String(row[reach]).trim(),
          addedText: String(row[added]).trim(),
        });
      }
    }
  }
  const upset: TurfUpsetRow[] = [];
  const upsetLabels: string[] = [];
  const upsetTable = find(tables, 'Upset');
  if (upsetTable) {
    const rankIdx = column(upsetTable, 'Rank');
    const reachIdx = column(upsetTable, 'Reach');
    const skip = new Set(
      ['rank', 'reach', 'mean frequency', 'frequency', 'items'].map(s => s.toLowerCase())
    );
    const memberIdx = upsetTable.columns
      .map((name, index) => ({ name, index }))
      .filter(col => !skip.has(col.name.trim().toLowerCase()));
    for (const col of memberIdx) upsetLabels.push(col.name);
    for (const row of upsetTable.rows) {
      upset.push({
        rank: rankIdx >= 0 ? String(row[rankIdx] ?? '').trim() : '',
        reachText: reachIdx >= 0 ? String(row[reachIdx] ?? '').trim() : '',
        membership: memberIdx.map(col => ({
          label: col.name,
          present: String(row[col.index] ?? '').trim().length > 0,
        })),
      });
    }
  }
  return {
    items,
    reachText,
    frequencyText,
    frequencySentence,
    itemNoun,
    size,
    steps,
    waterfall: steps,
    upset,
    upsetLabels,
  };
}

const clamp = (value: number) => Math.max(0, Math.min(100, value));

/** Paper TEN-96 · Output · TURF: best portfolio, reach and frequency, reach added per item noun. */
export function TurfPanel({ panel }: { panel: TurfPanelData }) {
  const noun = panel.itemNoun;
  return (
    <div className="turf-panel" data-testid="turf-panel">
      <section className="turf-card">
        <h3 className="turf-card-title">
          Best {panel.size}-{noun} portfolio
        </h3>
        {panel.items.length ? (
          <ul className="turf-chips">
            {panel.items.map(item => (
              <li key={item} className="turf-chip">
                {item}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="turf-figure">
          <span className="turf-figure-value">{panel.reachText}</span>
          <span className="turf-figure-label">reach</span>
        </p>
        {panel.frequencySentence ? (
          <p className="turf-figure turf-figure-small turf-frequency-sentence">
            <span className="turf-figure-label">{panel.frequencySentence}</span>
          </p>
        ) : panel.frequencyText ? (
          <p className="turf-figure turf-figure-small">
            <span className="turf-figure-value">{panel.frequencyText}</span>
            <span className="turf-figure-label">mean frequency</span>
          </p>
        ) : null}
      </section>
      {panel.waterfall.length || panel.steps.length ? (
        <section className="turf-card turf-card-wide" data-testid="turf-waterfall">
          <h3 className="turf-card-title">Waterfall · reach added by each {noun}</h3>
          <ol className="turf-steps">
            {(panel.waterfall.length ? panel.waterfall : panel.steps).map((step, index) => (
              <li key={`${step.label}-${index}`} className="turf-step">
                <span className="turf-step-label">
                  {index + 1} · {step.label}
                </span>
                <span className="turf-bar" aria-hidden="true">
                  <span
                    className="turf-bar-before"
                    style={{ width: `${clamp(step.reach - step.added)}%` }}
                  />
                  <span className="turf-bar-added" style={{ width: `${clamp(step.added)}%` }} />
                </span>
                <span className="turf-step-value">
                  {step.reachText}
                  {index > 0 ? <span className="turf-step-added"> +{step.addedText}</span> : null}
                </span>
              </li>
            ))}
          </ol>
          <p className="turf-note">
            Each bar is the reach after that {noun} is added, in the order the search picked them.
          </p>
        </section>
      ) : null}
      {panel.upset.length ? (
        <section className="turf-card turf-card-wide" data-testid="turf-upset">
          <h3 className="turf-card-title">Upset · portfolios compared</h3>
          <div className="turf-upset-scroll">
            <table className="turf-upset-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Reach</th>
                  {panel.upsetLabels.map(label => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {panel.upset.map(row => (
                  <tr key={`${row.rank}-${row.reachText}`}>
                    <td>{row.rank}</td>
                    <td>{row.reachText}</td>
                    {row.membership.map(cell => (
                      <td key={cell.label}>{cell.present ? '●' : ''}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
