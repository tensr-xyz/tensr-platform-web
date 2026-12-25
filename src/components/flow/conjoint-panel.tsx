'use client';

import { useEffect, useMemo, useState } from 'react';
import type { RunTable } from '@/components/flow/run-document';
import { withConjointAttributeLabels } from '@/lib/conjoint-labels';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/ui/select';
import { flowJson } from '@/lib/flow-api';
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

function productName(index: number): string {
  return String.fromCharCode(65 + index);
}

function marketShares(
  products: Record<string, string>[],
  grouped: Record<string, ConjointLevelRow[]>,
  available: boolean[],
  calibration: number[],
  extras: number[]
): number[] {
  const scores = products.map(
    (product, index) => productScore(product, grouped) + (extras[index] || 0)
  );
  const raw = softmax(scores).map((share, index) => (available[index] === false ? 0 : share));
  const scaled = raw.map((share, index) => share * (calibration[index] ?? 1));
  const total = scaled.reduce((sum, value) => sum + value, 0) || 1;
  return scaled.map(value => value / total);
}

function utilitiesFromLevels(levels: ConjointLevelRow[]): Record<string, number> {
  const utilities: Record<string, number> = {};
  for (const row of levels) utilities[`${row.attribute}=${row.level}`] = row.utility;
  return utilities;
}

function optimizerLine(
  products: Record<string, string>[],
  grouped: Record<string, ConjointLevelRow[]>,
  available: boolean[],
  calibration: number[],
  extras: number[]
): string {
  const attributes = Object.keys(grouped);
  let bestShare = -1;
  let best = products[0] || {};
  let seen = 0;
  const walk = (index: number, current: Record<string, string>) => {
    if (seen > 2000) return;
    if (index === attributes.length) {
      seen += 1;
      const next = products.map((product, productIndex) =>
        productIndex === 0 ? { ...current } : product
      );
      const share = marketShares(next, grouped, available, calibration, extras)[0] || 0;
      if (share > bestShare) {
        bestShare = share;
        best = { ...current };
      }
      return;
    }
    const attribute = attributes[index];
    for (const option of grouped[attribute] || []) {
      walk(index + 1, { ...current, [attribute]: option.level });
    }
  };
  if (attributes.length) walk(0, {});
  const levels = attributes.map(attribute => `${attribute} ${best[attribute]}`).join(', ');
  return `Best Product A: ${levels} (${(bestShare * 100).toFixed(1)}%).`;
}

function priceNumber(level: string): number | null {
  const match = String(level)
    .replace(/,/g, '')
    .match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

function valueLine(
  products: Record<string, string>[],
  grouped: Record<string, ConjointLevelRow[]>,
  available: boolean[],
  calibration: number[],
  extras: number[]
): string {
  const attributes = Object.keys(grouped);
  const attribute =
    attributes.find(name => /price/i.test(name)) || attributes[attributes.length - 1] || '';
  const levels = grouped[attribute] || [];
  if (!attribute || levels.length < 2 || products.length < 2) return '';
  const points = levels.map(option => {
    const next = products.map((product, index) =>
      index === 0 ? { ...product, [attribute]: option.level } : product
    );
    const shares = marketShares(next, grouped, available, calibration, extras);
    return { level: option.level, left: shares[0] || 0, right: shares[1] || 0 };
  });
  for (let index = 0; index < points.length - 1; index += 1) {
    const left = points[index];
    const right = points[index + 1];
    const gapLeft = left.left - left.right;
    const gapRight = right.left - right.right;
    const leftPrice = priceNumber(left.level);
    const rightPrice = priceNumber(right.level);
    if (leftPrice != null && rightPrice != null && (gapLeft === 0 || gapLeft * gapRight < 0)) {
      const span = rightPrice - leftPrice;
      const crossed =
        gapLeft === gapRight ? leftPrice : leftPrice + span * (gapLeft / (gapLeft - gapRight));
      return `Product A matches Product B when ${attribute} is ${crossed.toFixed(2)}.`;
    }
  }
  const closest = points.reduce((best, point) =>
    Math.abs(point.left - point.right) < Math.abs(best.left - best.right) ? point : best
  );
  return `Product A is closest to Product B when ${attribute} is ${closest.level}.`;
}

type ColumnOption = { name: string; label: string };

/** Paper TEN-96 · Output · Conjoint: importance, labelled levels, share simulator. */
export function ConjointPanel({
  panel,
  datasetId,
}: {
  panel: ConjointPanelData;
  datasetId?: string;
}) {
  const grouped = useMemo(() => levelsByAttribute(panel.levels), [panel.levels]);
  const attributes = Object.keys(grouped);
  const [products, setProducts] = useState(() => starterProducts(grouped));
  const [available, setAvailable] = useState(() => [true, true, true]);
  const [calibration, setCalibration] = useState(() => [1, 1, 1]);
  const [extras, setExtras] = useState(() => [0, 0, 0]);
  const [weightMode, setWeightMode] = useState<'file' | 'unweighted'>('file');
  const [columns, setColumns] = useState<ColumnOption[]>([]);
  const [filterColumn, setFilterColumn] = useState('');
  const [filterValue, setFilterValue] = useState('');
  const [filterValues, setFilterValues] = useState<string[]>([]);
  const [remoteShares, setRemoteShares] = useState<number[] | null>(null);
  const [simNote, setSimNote] = useState('');
  const localShares = marketShares(products, grouped, available, calibration, extras);
  const shares =
    remoteShares && remoteShares.length === products.length ? remoteShares : localShares;

  const setLevel = (productIndex: number, attribute: string, level: string) => {
    setRemoteShares(null);
    setProducts(current =>
      current.map((product, index) =>
        index === productIndex ? { ...product, [attribute]: level } : product
      )
    );
  };

  useEffect(() => {
    if (!datasetId) return;
    let cancelled = false;
    void flowJson<{
      column_metadata?: Record<string, { label?: string }>;
      columns?: Array<{ name?: string; label?: string }>;
    }>(`/datasets/${datasetId}/metadata`)
      .then(payload => {
        if (cancelled) return;
        const meta = payload.column_metadata || {};
        const fromMeta = Object.keys(meta).map(name => ({
          name,
          label: String(meta[name]?.label || name),
        }));
        const fromList = (payload.columns || []).map(row => ({
          name: String(row.name || ''),
          label: String(row.label || row.name || ''),
        }));
        setColumns((fromMeta.length ? fromMeta : fromList).filter(row => row.name));
      })
      .catch(() => {
        if (!cancelled) setColumns([]);
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId]);

  useEffect(() => {
    if (!datasetId || !filterColumn) {
      setFilterValues([]);
      return;
    }
    let cancelled = false;
    void flowJson<{ values?: Array<string | { value?: string; label?: string }> }>(
      `/datasets/${datasetId}/columns/${encodeURIComponent(filterColumn)}/values`
    )
      .then(payload => {
        if (cancelled) return;
        const values = (payload.values || []).map(item =>
          typeof item === 'string' ? item : String(item.label || item.value || '')
        );
        setFilterValues(values.filter(Boolean));
      })
      .catch(() => {
        if (!cancelled) setFilterValues([]);
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId, filterColumn]);

  useEffect(() => {
    if (!datasetId) return;
    if (!filterColumn && weightMode === 'file') {
      setRemoteShares(null);
      return;
    }
    let cancelled = false;
    const body: Record<string, unknown> = {
      utilities: utilitiesFromLevels(panel.levels),
      profiles: products.map((product, index) => ({ name: productName(index), ...product })),
      calibration: Object.fromEntries(
        products.map((_, index) => [productName(index), calibration[index] ?? 1])
      ),
      availability: products
        .map((_, index) => productName(index))
        .filter((_, index) => available[index] !== false),
      alternative_specific: Object.fromEntries(
        products.map((_, index) => [productName(index), extras[index] || 0])
      ),
      weight_column: weightMode === 'unweighted' ? 'unweighted' : undefined,
    };
    if (filterColumn && filterValue) {
      body.row_filters = [{ column: filterColumn, op: '=', value: filterValue }];
    }
    setSimNote('Updating shares.');
    void flowJson<{ result?: { shares?: number[] }; shares?: number[] }>(
      `/datasets/${datasetId}/analyze/choice_simulator`,
      { method: 'POST', body: JSON.stringify(body) }
    )
      .then(payload => {
        if (cancelled) return;
        const next = payload.result?.shares || payload.shares;
        if (Array.isArray(next) && next.length === products.length) setRemoteShares(next);
        setSimNote('');
      })
      .catch(err => {
        if (cancelled) return;
        setRemoteShares(null);
        setSimNote(err instanceof Error ? err.message : 'The simulator did not update.');
      });
    return () => {
      cancelled = true;
    };
  }, [
    datasetId,
    filterColumn,
    filterValue,
    weightMode,
    products,
    calibration,
    available,
    extras,
    panel.levels,
  ]);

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
                <label className="conjoint-product-field">
                  <span>Available</span>
                  <Checkbox
                    aria-label={`Product ${name} available`}
                    checked={available[productIndex] !== false}
                    onCheckedChange={checked => {
                      setRemoteShares(null);
                      setAvailable(current =>
                        current.map((flag, index) =>
                          index === productIndex ? checked === true : flag
                        )
                      );
                    }}
                  />
                </label>
                <label className="conjoint-product-field">
                  <span>Calibration</span>
                  <Input
                    aria-label={`Product ${name} calibration`}
                    type="number"
                    min={0}
                    step={0.1}
                    value={calibration[productIndex] ?? 1}
                    onChange={event => {
                      const value = Number(event.target.value);
                      setRemoteShares(null);
                      setCalibration(current =>
                        current.map((flag, index) =>
                          index === productIndex ? (Number.isFinite(value) ? value : 1) : flag
                        )
                      );
                    }}
                  />
                </label>
                <label className="conjoint-product-field">
                  <span>Alternative-specific utility</span>
                  <Input
                    aria-label={`Product ${name} alternative-specific utility`}
                    type="number"
                    step={0.1}
                    value={extras[productIndex] ?? 0}
                    onChange={event => {
                      const value = Number(event.target.value);
                      setRemoteShares(null);
                      setExtras(current =>
                        current.map((flag, index) =>
                          index === productIndex ? (Number.isFinite(value) ? value : 0) : flag
                        )
                      );
                    }}
                  />
                </label>
                <p className="conjoint-product-share" data-testid={`conjoint-share-${name}`}>
                  {(shares[productIndex] * 100).toFixed(1)}%
                </p>
              </div>
            );
          })}
        </div>
        <div className="conjoint-sim-tools">
          <label className="conjoint-product-field">
            <span>Weight</span>
            <ChoiceSelect
              aria-label="Simulator weight"
              value={weightMode}
              searchable={false}
              noun="weight"
              onValueChange={value => setWeightMode(value === 'unweighted' ? 'unweighted' : 'file')}
              options={[
                { value: 'file', label: 'File weight' },
                { value: 'unweighted', label: 'Unweighted' },
              ]}
            />
          </label>
          <label className="conjoint-product-field">
            <span>Filter</span>
            <ChoiceSelect
              aria-label="Simulator filter"
              value={filterColumn}
              searchable={false}
              noun="question"
              onValueChange={value => {
                setFilterColumn(value);
                setFilterValue('');
              }}
              options={[
                { value: '', label: 'Everyone' },
                ...columns.map(column => ({ value: column.name, label: column.label })),
              ]}
            />
          </label>
          {filterColumn ? (
            <label className="conjoint-product-field">
              <span>Answer</span>
              <ChoiceSelect
                aria-label="Simulator filter answer"
                value={filterValue}
                searchable={false}
                noun="answer"
                onValueChange={setFilterValue}
                options={filterValues.map(value => ({ value, label: value }))}
              />
            </label>
          ) : null}
        </div>
        <p className="conjoint-note">Change a level and the shares update.</p>
        <p className="conjoint-note" data-testid="conjoint-optimizer">
          {optimizerLine(products, grouped, available, calibration, extras)}
        </p>
        <p className="conjoint-note" data-testid="conjoint-value-line">
          {valueLine(products, grouped, available, calibration, extras)}
        </p>
        {simNote ? <p className="conjoint-note">{simNote}</p> : null}
      </section>
    </div>
  );
}
