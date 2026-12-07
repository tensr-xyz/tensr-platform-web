/**
 * Tables on a slide: how wide each column is, how tall the table will be, and how far
 * to shrink it so every row sits inside its frame. Pure maths, so it can be tested
 * without a browser; the editor applies the result as a scale.
 *
 * Wide banners (many columns) need more than a plain scale: headers are abbreviated,
 * value + significance letters stay on one line, and a flag is set when even the
 * smallest scale still overflows.
 */

/** Smallest a table is shrunk to before we flag that it still overflows. */
export const MIN_TABLE_FIT = 0.35;

const AVERAGE_CHAR_EM = 0.56;
const BOLD_CHAR_EM = 0.6;
const LINE_HEIGHT = 1.3;
const CELL_PAD_X = 10;
const CELL_PAD_Y = 6;
const CELL_BORDER = 1;
const TITLE_HEIGHT = 16;
const TITLE_MAX_LINES = 2;
const HEADER_MAX_LINES = 2;
const GAP = 6;
const CAPTION_LINE = 12;
const CAPTION_CHAR_PX = 5.6;
/** Padding and border of the frame the table sits in (see .report-editor-object). */
export const FRAME_CHROME_PX = 11;

/** Non-breaking space between a percent and its significance letters. */
export const VALUE_LETTER_JOIN = '\u00a0';

/**
 * Share of the table width for each column. The label column gets the most room;
 * number columns share the rest, so a long answer label wraps instead of being cut off.
 * On wide banners the label share steps down so value columns stay readable.
 */
export function tableColumnShares(columnCount: number): number[] {
  const n = Math.max(0, Math.floor(columnCount));
  if (n <= 0) return [];
  if (n === 1) return [1];
  // Wide banners: leave more of the width for the many value columns.
  const first =
    n >= 10
      ? Math.min(0.28, Math.max(0.16, 1 - 0.065 * (n - 1)))
      : Math.min(0.55, Math.max(0.3, 1 - 0.12 * (n - 1)));
  const rest = (1 - first) / (n - 1);
  return [first, ...Array.from({ length: n - 1 }, () => rest)];
}

/** A percent (with optional significance letters) that must stay on one line. */
export function isValueCellText(text: string): boolean {
  const clean = String(text || '').trim();
  if (!clean) return false;
  // "69.2%", "69.2% BCDEF", "42 BC", "<1% A", ranks/diffs stay multi-line-capable.
  return (
    /^-?\d+(?:\.\d+)?%?(?:\s|\u00a0)+[A-Za-z]+$/.test(clean) || /^-?\d+(?:\.\d+)?%$/.test(clean)
  );
}

/** Join a formatted value and its letters so they never wrap apart. */
export function valueWithLetters(value: string, letters: string): string {
  const shown = String(value || '').trim();
  const marks = String(letters || '')
    .replace(/\s+/g, '')
    .trim();
  if (!shown || shown === '—' || shown === '-') return shown || '—';
  if (!marks) return shown;
  return `${shown}${VALUE_LETTER_JOIN}${marks}`;
}

/**
 * Shorten a column header so it fits in at most HEADER_MAX_LINES without breaking
 * mid-word. Multi-word labels become initials when that still fits; otherwise the
 * longest prefix that fits is kept with an ellipsis.
 */
export function abbreviateHeader(
  text: string,
  widthPx: number,
  fontPx: number,
  bold = true
): string {
  const clean = String(text || '').trim();
  if (!clean) return clean;
  const room = Math.max(0, widthPx - CELL_PAD_X - CELL_BORDER);
  if (estimateWrappedLines(clean, room, fontPx, bold, { breakWords: false }) <= HEADER_MAX_LINES) {
    return clean;
  }
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const initials = words
      .map(word => {
        const letter = word.match(/[A-Za-z0-9]/)?.[0];
        return letter ? letter.toUpperCase() : '';
      })
      .join('');
    if (
      initials.length >= 2 &&
      estimateWrappedLines(initials, room, fontPx, bold, { breakWords: false }) <= 1
    ) {
      return initials;
    }
  }
  const charPx = Math.max(1, fontPx * (bold ? BOLD_CHAR_EM : AVERAGE_CHAR_EM));
  const perLine = Math.max(1, Math.floor(room / charPx));
  if (clean.length <= perLine) return clean;
  const cut = Math.max(1, perLine - 1);
  return `${clean.slice(0, cut).trimEnd()}…`;
}

/**
 * Lines a label takes when wrapped into `widthPx`.
 * By default mid-word breaks are allowed (legacy height estimate). Pass
 * `breakWords: false` to count only word-boundary wraps (and one line for values).
 */
export function estimateWrappedLines(
  text: string,
  widthPx: number,
  fontPx: number,
  bold = false,
  options?: { breakWords?: boolean; singleLine?: boolean }
): number {
  const clean = String(text || '').trim();
  if (!clean) return 1;
  if (options?.singleLine || isValueCellText(clean)) return 1;
  const charPx = Math.max(1, fontPx * (bold ? BOLD_CHAR_EM : AVERAGE_CHAR_EM));
  const perLine = Math.max(1, Math.floor(Math.max(0, widthPx) / charPx));
  const breakWords = options?.breakWords !== false;
  let lines = 0;
  for (const paragraph of clean.split(/\r?\n/)) {
    let used = 0;
    let paragraphLines = 1;
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (word.length > perLine) {
        if (!breakWords) {
          // Word does not fit: still one extra line, but we do not pretend it
          // splinters into letter columns — abbreviation handles that instead.
          if (used > 0) paragraphLines += 1;
          paragraphLines += 1;
          used = 0;
          continue;
        }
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
      const cell = row[col] || '';
      if (col === 0) {
        lines = Math.max(
          lines,
          estimateWrappedLines(cell, room, fontPx, rowIndex === 0, { breakWords: false })
        );
      } else if (rowIndex === 0) {
        // Headers: after abbreviation they fit in HEADER_MAX_LINES.
        lines = Math.max(
          lines,
          Math.min(
            HEADER_MAX_LINES,
            estimateWrappedLines(cell, room, fontPx, true, { breakWords: false })
          )
        );
      } else {
        // Values + sig letters: always one line (nowrap in the editor).
        lines = Math.max(lines, 1);
      }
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

export type TableFitResult = {
  /** Scale to draw at (1 down to MIN_TABLE_FIT). */
  scale: number;
  /** True when even the smallest scale still overflows the frame. */
  overflows: boolean;
  /** Header row with abbreviated labels for the chosen scale. */
  headers: string[];
};

/**
 * Rows ready to measure/draw: header labels abbreviated for the layout width at
 * `scale`, value cells left as single-line strings.
 */
export function rowsForTableFit(
  rows: string[][],
  widthPx: number,
  fontPx: number,
  options?: { columnWidths?: Array<number | null | undefined> }
): string[][] {
  if (!rows.length) return rows;
  const columnCount = rows.reduce((most, row) => Math.max(most, row.length), 0);
  const shares = tableColumnShares(columnCount);
  const fixed = options?.columnWidths || [];
  const widths = shares.map((share, index) => {
    const own = Number(fixed[index]);
    return Number.isFinite(own) && own > 0 ? own : share * widthPx;
  });
  return rows.map((row, rowIndex) => {
    if (rowIndex !== 0) return row.map(cell => String(cell ?? ''));
    return row.map((cell, col) => {
      if (col === 0) return String(cell ?? '');
      return abbreviateHeader(String(cell ?? ''), widths[col] || 0, fontPx, true);
    });
  });
}

function fittedHeight(input: TableFitInput, scale: number, rows: string[][]): number {
  const frameW = Math.max(1, input.frame.w * input.pagePx - FRAME_CHROME_PX);
  const widthPx = frameW / scale;
  let height = estimateTableHeight(rows, widthPx, input.fontPx, {
    columnWidths: input.columnWidths,
  });
  const title = String(input.title || '').trim();
  if (title) {
    height +=
      Math.min(
        TITLE_MAX_LINES,
        estimateWrappedLines(title, widthPx, 12, true, { breakWords: false })
      ) *
        TITLE_HEIGHT +
      GAP;
  }
  const caption = String(input.caption || '').trim();
  if (caption) {
    const perLine = Math.max(1, Math.floor(widthPx / CAPTION_CHAR_PX));
    height += Math.ceil(caption.length / perLine) * CAPTION_LINE + GAP;
  }
  if (input.hasMoreNote) height += CAPTION_LINE + GAP;
  return height * scale;
}

/**
 * The largest scale (1 down to MIN_TABLE_FIT) at which the table, its title and its
 * footnote fit the frame. Headers are abbreviated for that scale. Content is laid
 * out `1/scale` larger and drawn at `scale`. When even the floor overflows, the
 * result still returns MIN_TABLE_FIT with `overflows: true`.
 */
export function fitTableToFrame(input: TableFitInput): TableFitResult {
  const frameW = Math.max(1, input.frame.w * input.pagePx - FRAME_CHROME_PX);
  const frameH = Math.max(1, input.frame.h * input.pageHeightPx - FRAME_CHROME_PX);
  if (!input.rows.length) {
    return { scale: 1, overflows: false, headers: [] };
  }
  const tryScale = (scale: number) => {
    const widthPx = frameW / scale;
    const rows = rowsForTableFit(input.rows, widthPx, input.fontPx, {
      columnWidths: input.columnWidths,
    });
    const height = fittedHeight(input, scale, rows);
    return { rows, height, fits: height <= frameH };
  };
  for (let scale = 1; scale > MIN_TABLE_FIT; scale = Math.round((scale - 0.05) * 100) / 100) {
    const attempt = tryScale(scale);
    if (attempt.fits) {
      return {
        scale,
        overflows: false,
        headers: attempt.rows[0] || [],
      };
    }
  }
  const floor = tryScale(MIN_TABLE_FIT);
  return {
    scale: MIN_TABLE_FIT,
    overflows: !floor.fits,
    headers: floor.rows[0] || [],
  };
}

/**
 * The largest scale (1 down to MIN_TABLE_FIT) at which the table, its title and its
 * footnote fit the frame. Prefer `fitTableToFrame` when you also need headers and
 * the overflow flag.
 */
export function fitTableScale(input: TableFitInput): number {
  return fitTableToFrame(input).scale;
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
