/**
 * A table read from an analysis result (Add to report) is a grid of text. This turns it
 * into the same book shape a saved table has, so the in-table edits (rename, hide, move,
 * NET, sort) and the rules work on it the same way. Each cell keeps its own text, so what
 * the page shows is exactly what the result said until an edit or rule changes it.
 */

import { isBaseChartLabel } from '@/components/flow/run-document';
import type { BannerBookLike } from '@/lib/table-presentation';

/** Percent with optional trailing significance letters ("69.2% BCDEF", "45.7%\u00a0b"). */
const PERCENT_TEXT = /^[-+]?\d[\d,]*(?:\.\d+)?\s*%(?:[\s\u00a0]+[A-Za-z]+)?$/;
const NUMBER_TEXT = /^[-+]?\d[\d,]*(?:\.\d+)?$/;

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function uniqueId(base: string, taken: Set<string>): string {
  let id = base;
  let n = 2;
  while (taken.has(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  taken.add(id);
  return id;
}

function parseNumber(text: string): number | null {
  // Drop trailing significance letters before reading the figure.
  const cleaned = text
    .trim()
    .replace(/(?:[\s\u00a0]+)[A-Za-z]+$/, '')
    .trim();
  const value = Number(cleaned.replace(/[,%\s]/g, ''));
  return Number.isFinite(value) ? value : null;
}

function rowKind(label: string): string {
  const trimmed = label.trim();
  if (/^net\b/i.test(trimmed)) return 'net';
  if (/^total$/i.test(trimmed)) return 'total';
  if (isBaseChartLabel(trimmed)) return 'base';
  return 'value';
}

/** Book for a header row plus body rows. Rows and columns get stable ids from their labels. */
export function bookFromRunTable(grid: string[][] | null | undefined): BannerBookLike | null {
  if (!Array.isArray(grid) || grid.length < 2) return null;
  const [header, ...body] = grid;
  const width = Math.max(header?.length || 0, ...body.map(row => row.length));
  if (width < 2) return null;

  const columnTaken = new Set<string>();
  const columns = Array.from({ length: width - 1 }, (_, index) => {
    const label = String(header?.[index + 1] ?? '').trim();
    const id = uniqueId(slug(label) || `column-${index + 1}`, columnTaken);
    return { id, label: label || `Column ${index + 1}`, kind: 'value' };
  });

  const rowTaken = new Set<string>();
  const rows = body
    .filter(row => Array.isArray(row) && row.length)
    .map((row, index) => {
      const label = String(row[0] ?? '').trim();
      const id = uniqueId(slug(label) || `row-${index + 1}`, rowTaken);
      return {
        id,
        label: label || `Row ${index + 1}`,
        kind: rowKind(label),
        cells: columns.map((column, colIndex) => {
          const text = String(row[colIndex + 1] ?? '');
          const trimmed = text.trim();
          const isPercent = PERCENT_TEXT.test(trimmed);
          const isNumber = NUMBER_TEXT.test(trimmed);
          return {
            stub_row_id: id,
            banner_id: column.id,
            text,
            percent: isPercent ? parseNumber(trimmed) : null,
            ...(isNumber ? { sort_value: parseNumber(trimmed) } : {}),
          };
        }),
      };
    });
  if (!rows.length) return null;
  return { banner_columns: columns, rows, source: 'analysis_run' };
}

/**
 * Book keyed for live-text refresh from a pinned analysis run (TEN-149 C3).
 * Keeps run_id so sourcesFromBooks can match bindings that point at the pin.
 */
export function analysisRunLiveBook(
  runId: string,
  grid: string[][] | null | undefined
): (BannerBookLike & { run_id: string }) | null {
  const book = bookFromRunTable(grid);
  if (!book) return null;
  const id = String(runId || '').trim();
  if (!id) return null;
  return { ...book, run_id: id };
}
