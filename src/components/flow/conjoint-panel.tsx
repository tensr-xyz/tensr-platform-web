'use client';

import { useMemo, useState } from 'react';
import type { RunTable } from '@/components/flow/run-document';
import { withConjointAttributeLabels } from '@/lib/conjoint-labels';
import { ChoiceSelect } from '@/components/ui/select';
import './conjoint-panel.css';

export type ConjointImportanceRow = {
  label: string;
  share: number;
  shareText: string;
};

export type ConjointLevelRow = {
  attribute: string;
  level: string;
  utility: number;
  utilityText: string;
};

export type ConjointPanelData = {
  importance: ConjointImportanceRow[];
  levels: ConjointLevelRow[];
};

/** Tables the panel already shows; they stay in Excel and Add to Report. */
export const CONJOINT_PANEL_TABLES = ['Attribute importance', 'Level utilities'];

/** Chart title the panel replaces with ranked importance bars. */
export const CONJOINT_PANEL_CHART = 'Attribute importance';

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

function formatShare(share: number, raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes('%')) return trimmed;
  return `${share.toFixed(1)}%`;
}

/**
 * Conjoint output from the labelled tables the API already sends, so chat, the
 * output page, Add to Report and Excel share figures.
 */
export function conjointPanelFromTables(tables: RunTable[]): ConjointPanelData | null {
  const labelled = withConjointAttributeLabels('conjoint_mnl', tables);
  const importanceTable = find(labelled, 'Attribute importance');
  const levelTable = find(labelled, 'Level utilities');
  if (!importanceTable || !levelTable) return null;

  const attrCol = importanceTable.columns.findIndex(
    item => item.trim().toLowerCase() === 'attribute'
  );
  const importanceCol = importanceTable.columns.findIndex(
    item => item.trim().toLowerCase() === 'importance'
  );
  if (attrCol < 0 || importanceCol < 0) return null;

  const importance: ConjointImportanceRow[] = [];
  for (const row of importanceTable.rows) {
    const label = String(row[attrCol] ?? '').trim();
    const raw = String(row[importanceCol] ?? '').trim();
    const share = parseNumber(raw);
    if (!label || share === null) continue;
    importance.push({ label, share, shareText: formatShare(share, raw) });
  }

  const levelAttr = levelTable.columns.findIndex(item => item.trim().toLowerCase() === 'attribute');
  const levelName = levelTable.columns.findIndex(item => item.trim().toLowerCase() === 'level');
  const utilityCol = levelTable.columns.findIndex(item => item.trim().toLowerCase() === 'utility');
  if (levelAttr < 0 || levelName < 0 || utilityCol < 0) return null;

  const levels: ConjointLevelRow[] = [];
  for (const row of levelTable.rows) {
    const attribute = String(row[levelAttr] ?? '').trim();
    const level = String(row[levelName] ?? '').trim();
    const raw = String(row[utilityCol] ?? '').trim();
    const utility = parseNumber(raw);
    if (!attribute || !level || utility === null) continue;
    levels.push({ attribute, level, utility, utilityText: raw });
  }
  if (importance.length < 1 || levels.length < 2) return null;
  return { importance, levels };
}

function levelsByAttribute(levels: ConjointLevelRow[]): Record<string, ConjointLevelRow[]> {
  const grouped: Record<string, ConjointLevelRow[]> = {};
  for (const row of levels) {
    grouped[row.attribute] = grouped[row.attribute] || [];
    grouped[row.attribute].push(row);
  }
  return grouped;
}

function softmax(scores: number[]): number[] {
  const peak = Math.max(...scores);
  const exps = scores.map(score => Math.exp(score - peak));
  const total = exps.reduce((sum, value) => sum + value, 0) || 1;
  return exps.map(value => value / total);
}

function productScore(
  product: Record<string, string>,
  grouped: Record<string, ConjointLevelRow[]>
): number {
  let score = 0;
  for (const [attribute, level] of Object.entries(product)) {
    const match = (grouped[attribute] || []).find(row => row.level === level);
    score += match?.utility ?? 0;
  }
  return score;
}

function starterProducts(grouped: Record<string, ConjointLevelRow[]>): Record<string, string>[] {
  const attributes = Object.keys(grouped);
  const pick = (index: number) => {
    const product: Record<string, string> = {};
    for (const attribute of attributes) {
      const options = grouped[attribute];
      product[attribute] = options[Math.min(index, options.length - 1)].level;
    }
    return product;
  };
  const mixed = pick(0);
  if (attributes[0] && grouped[attributes[0]].length > 1) {
    mixed[attributes[0]] = grouped[attributes[0]][1].level;
  }
  return [pick(0), pick(99), mixed];
}

const clamp = (value: number) => Math.max(0, Math.min(100, value));

/** Paper TEN-96 · Output · Conjoint: importance, labelled levels, share simulator. */
export function ConjointPanel({ panel }: { panel: ConjointPanelData }) {
  const grouped = useMemo(() => levelsByAttribute(panel.levels), [panel.levels]);
  const attributes = Object.keys(grouped);
  const [products, setProducts] = useState(() => starterProducts(grouped));
  const shares = softmax(products.map(product => productScore(product, grouped)));

  const setLevel = (productIndex: number, attribute: string, level: string) => {
    setProducts(current =>
      current.map((product, index) =>
        index === productIndex ? { ...product, [attribute]: level } : product
      )
    );
  };

  return (
    <div className="conjoint-panel" data-testid="conjoint-panel">
      <section className="conjoint-card conjoint-card-wide">
        <h3 className="conjoint-card-title">Attribute importance</h3>
        <ol className="conjoint-rows">
          {panel.importance.map((row, index) => (
            <li key={`${row.label}-${index}`} className="conjoint-row">
              <span className="conjoint-row-label">{row.label}</span>
              <span className="conjoint-bar" aria-hidden="true">
                <span className="conjoint-bar-fill" style={{ width: `${clamp(row.share)}%` }} />
              </span>
              <span className="conjoint-row-value">{row.shareText}</span>
            </li>
          ))}
        </ol>
        <p className="conjoint-note">Importance sums to 100%. Attributes are shown by label.</p>
      </section>
      <section className="conjoint-card">
        <h3 className="conjoint-card-title">Level utilities</h3>
        <ul className="conjoint-levels">
          {panel.levels.map((row, index) => (
            <li key={`${row.attribute}-${row.level}-${index}`} className="conjoint-level-row">
              <span className="conjoint-level-attr">{row.attribute}</span>
              <span className="conjoint-level-name">{row.level}</span>
              <span className="conjoint-level-value">{row.utilityText}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="conjoint-card conjoint-card-wide">
        <h3 className="conjoint-card-title">Share of preference</h3>
        <div className="conjoint-products">
          {products.map((product, productIndex) => {
            const name = String.fromCharCode(65 + productIndex);
            return (
              <div key={name} className="conjoint-product">
                <p className="conjoint-product-name">Product {name}</p>
                {attributes.map(attribute => (
                  <label key={`${name}-${attribute}`} className="conjoint-product-field">
                    <span>{attribute}</span>
                    <ChoiceSelect
                      aria-label={`Product ${name} ${attribute}`}
                      value={product[attribute]}
                      searchable={false}
                      noun="level"
                      onValueChange={level => setLevel(productIndex, attribute, level)}
                      options={grouped[attribute].map(option => ({
                        value: option.level,
                        label: option.level,
                      }))}
                    />
                  </label>
                ))}
                <p className="conjoint-product-share" data-testid={`conjoint-share-${name}`}>
                  {(shares[productIndex] * 100).toFixed(1)}%
                </p>
              </div>
            );
          })}
        </div>
        <p className="conjoint-note">Change a level and the shares update.</p>
      </section>
    </div>
  );
}
