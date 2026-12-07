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
};

/** Tables the panel already shows; they stay in Excel and Add to Report. */
export const TURF_PANEL_TABLES = ['Reach and frequency', 'Selected items', 'Incremental reach'];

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
  const incremental = find(tables, 'Incremental reach');
  if (incremental) {
    const item = column(incremental, 'Item added');
    const reach = column(incremental, 'Reach');
    const added = column(incremental, 'Incremental');
    if (item >= 0 && reach >= 0 && added >= 0) {
      for (const row of incremental.rows) {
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
  return { items, reachText, frequencyText, frequencySentence, itemNoun, size, steps };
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
      {panel.steps.length ? (
        <section className="turf-card turf-card-wide">
          <h3 className="turf-card-title">Reach added by each {noun}</h3>
          <ol className="turf-steps">
            {panel.steps.map((step, index) => (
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
    </div>
  );
}
