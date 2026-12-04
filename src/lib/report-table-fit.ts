/**
 * Tables on a slide: how wide each column is, how tall the table will be, and how far
 * to shrink it so every row sits inside its frame. Pure maths, so it can be tested
 * without a browser; the editor applies the result as a scale.
 */

/** Smallest a table is shrunk to before rows are left to clip. */
export const MIN_TABLE_FIT = 0.5;

const AVERAGE_CHAR_EM = 0.56;
const BOLD_CHAR_EM = 0.6;
const LINE_HEIGHT = 1.3;
const CELL_PAD_X = 10;
const CELL_PAD_Y = 6;
const CELL_BORDER = 1;
const TITLE_HEIGHT = 16;
const GAP = 6;
const CAPTION_LINE = 12;
const CAPTION_CHAR_PX = 5.6;
/** Padding and border of the frame the table sits in (see .report-editor-object). */
export const FRAME_CHROME_PX = 11;

/**
 * Share of the table width for each column. The label column gets the most room;
 * number columns share the rest, so a long answer label wraps instead of being cut off.
 */
export function tableColumnShares(columnCount: number): number[] {
  const n = Math.max(0, Math.floor(columnCount));
  if (n <= 0) return [];
  if (n === 1) return [1];
  const first = Math.min(0.55, Math.max(0.3, 1 - 0.12 * (n - 1)));
  const rest = (1 - first) / (n - 1);
  return [first, ...Array.from({ length: n - 1 }, () => rest)];
}

/** Lines a label takes when wrapped at a word boundary into `widthPx`. */
export function estimateWrappedLines(
  text: string,
  widthPx: number,
  fontPx: number,
  bold = false
): number {
  const clean = String(text || '').trim();
  if (!clean) return 1;
  const charPx = Math.max(1, fontPx * (bold ? BOLD_CHAR_EM : AVERAGE_CHAR_EM));
  const perLine = Math.max(1, Math.floor(Math.max(0, widthPx) / charPx));
  let lines = 0;
  for (const paragraph of clean.split(/\r?\n/)) {
    let used = 0;
    let paragraphLines = 1;
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (word.length > perLine) {
        // A word longer than a line is broken across lines.
        if (used > 0) paragraphLines += 1;
        paragraphLines += Math.ceil(word.length / perLine) - 1;
        used = word.length % perLine || perLine;
      } else if (used === 0) {
        used = word.length;
      } else if (used + 1 + word.length <= perLine) {
        used += 1 + word.length;
      } else {
        paragraphLines += 1;
        used = word.length;
      }
    }
    lines += paragraphLines;
  }
  return Math.max(1, lines);
}

/** Height of the grid, in px, when laid out `widthPx` wide at `fontPx`. */
export function estimateTableHeight(
  rows: string[][],
  widthPx: number,
  fontPx: number,
  options?: { columnWidths?: Array<number | null | undefined> }
): number {
  const columnCount = rows.reduce((most, row) => Math.max(most, row.length), 0);
  if (!columnCount) return 0;
  const shares = tableColumnShares(columnCount);
  const fixed = options?.columnWidths || [];
  const widths = shares.map((share, index) => {
    const own = Number(fixed[index]);
    return Number.isFinite(own) && own > 0 ? own : share * widthPx;
  });
  let total = 0;
  rows.forEach((row, rowIndex) => {
    let lines = 1;
    for (let col = 0; col < columnCount; col += 1) {
      const room = (widths[col] || 0) - CELL_PAD_X - CELL_BORDER;
      lines = Math.max(lines, estimateWrappedLines(row[col] || '', room, fontPx, rowIndex === 0));
    }
    total += lines * fontPx * LINE_HEIGHT + CELL_PAD_Y + CELL_BORDER;
  });
  return total;
}

export type TableFitInput = {
  /** Header row first, then body rows, as the page shows them. */
  rows: string[][];
  /** The table frame as shares of the page. */
  frame: { w: number; h: number };
  /** Width of the page the frame shares are measured against. */
  pagePx: number;
  /** Height of that page. */
  pageHeightPx: number;
  fontPx: number;
  /** Question title shown above the grid. */
  title?: string;
  /** Footnote text shown under the grid. */
  caption?: string;
  /** A "more rows not shown" line under the grid. */
  hasMoreNote?: boolean;
  columnWidths?: Array<number | null | undefined>;
};

/**
 * The largest scale (1 down to MIN_TABLE_FIT) at which the table, its title and its
 * footnote fit the frame. Content is laid out `1/scale` larger and drawn at `scale`,
 * so shrinking also gives long labels more room to stay on fewer lines.
 */
export function fitTableScale(input: TableFitInput): number {
  const frameW = Math.max(1, input.frame.w * input.pagePx - FRAME_CHROME_PX);
  const frameH = Math.max(1, input.frame.h * input.pageHeightPx - FRAME_CHROME_PX);
  if (!input.rows.length) return 1;
  const needs = (scale: number): number => {
    const widthPx = frameW / scale;
    let height = estimateTableHeight(input.rows, widthPx, input.fontPx, {
      columnWidths: input.columnWidths,
    });
    const title = String(input.title || '').trim();
    if (title) height += estimateWrappedLines(title, widthPx, 12, true) * TITLE_HEIGHT + GAP;
    const caption = String(input.caption || '').trim();
    if (caption) {
      const perLine = Math.max(1, Math.floor(widthPx / CAPTION_CHAR_PX));
      height += Math.ceil(caption.length / perLine) * CAPTION_LINE + GAP;
    }
    if (input.hasMoreNote) height += CAPTION_LINE + GAP;
    return height * scale;
  };
  for (let scale = 1; scale > MIN_TABLE_FIT; scale = Math.round((scale - 0.05) * 100) / 100) {
    if (needs(scale) <= frameH) return scale;
  }
  return MIN_TABLE_FIT;
}

type BaseLineObject = {
  id: string;
  kind: string;
  hidden?: boolean;
  text?: string;
  runs?: Array<{ text?: string }>;
  binding?: { kind?: string; sourceObjectId?: string | null } | null;
};

const BASE_TEXT = /^\s*base\b\s*[:(]|^\s*base\s+\d/i;

/**
 * True when the page already carries its own base line for this table: a sample-size
 * line that follows the table (or any table), or a text box that starts with "Base:".
 * The table then leaves its own base out of its footnote so the line shows once.
 */
export function pageHasBaseLineFor(objects: BaseLineObject[], tableId: string): boolean {
  return objects.some(item => {
    if (item.id === tableId || item.kind !== 'text' || item.hidden) return false;
    const binding = item.binding;
    if (binding?.kind === 'sample_size') {
      return !binding.sourceObjectId || binding.sourceObjectId === tableId;
    }
    if (binding) return false;
    const text = item.runs?.length ? item.runs.map(run => run.text || '').join('') : item.text;
    return BASE_TEXT.test(String(text || ''));
  });
}

/** A table footnote ("Base: … · Weighted · Letters: …") with the base part left out. */
export function footnoteWithoutBase(footnote: string): string {
  return String(footnote || '')
    .split(' · ')
    .filter(part => !/^\s*base\b\s*[:(]/i.test(part))
    .join(' · ')
    .trim();
}
