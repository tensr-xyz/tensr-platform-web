/** Report canvas table: the presented grid with the colour/format of every cell. */

import { lettersFor, type SigLetter } from '@/lib/flow-survey';
import { joinHeaderLetter, splitHeaderLetter, valueWithLetters } from '@/lib/report-table-fit';
import {
  applyTablePresentation,
  styledCellText,
  type BannerBookLike,
  type PresentationCellStyle,
  type TableEdits,
  type TableRule,
  type TableStyle,
} from '@/lib/table-presentation';

export type CanvasCell = {
  text: string;
  columnId: string;
  fill?: string;
  color?: string;
  bold?: boolean;
  borderColor?: string;
  borderWidthPt?: number;
};

export type CanvasRow = {
  id: string;
  kind: string;
  header: boolean;
  cells: CanvasCell[];
};

export type CanvasGrid = {
  rows: CanvasRow[];
  /** Body rows left off the page preview to keep it readable. */
  hiddenBodyRows: number;
};

/** Format one cell for the page preview. Rank/difference are not percents. */
export function formatPreviewCell(value: unknown, columnKind: string | null | undefined): string {
  if (value == null || value === '') return '—';
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return '—';
  const kind = String(columnKind || '')
    .trim()
    .toLowerCase();
  if (kind === 'rank') return String(Math.round(n));
  if (kind === 'base') {
    const rounded = Math.round(n * 10) / 10;
    return Number.isInteger(rounded) ? String(Math.round(n)) : String(rounded);
  }
  if (kind === 'difference') {
    const rounded = Math.round(n * 10) / 10;
    if (rounded > 0) return `+${rounded}`;
    return String(rounded);
  }
  return `${Math.round(n * 10) / 10}%`;
}

const YES_NO_POSITIVE = /^(yes|y|true|agree|aware|selected)$/i;
const YES_NO_NEGATIVE = /^(no|n|false|disagree|not aware|unaware|not selected)$/i;

function affirmativeFirst<T extends { label?: string; kind?: string }>(rows: T[]): T[] {
  const values = rows.filter(row => {
    const kind = String(row.kind || 'value');
    return kind === 'value' || kind === '';
  });
  if (values.length !== 2) return rows;
  const [first, second] = values;
  if (
    !YES_NO_NEGATIVE.test(String(first?.label || '').trim()) ||
    !YES_NO_POSITIVE.test(String(second?.label || '').trim())
  ) {
    return rows;
  }
  const next = [...rows];
  const firstAt = rows.indexOf(first!);
  const secondAt = rows.indexOf(second!);
  next[firstAt] = second!;
  next[secondAt] = first!;
  return next;
}

type Presented = ReturnType<typeof applyTablePresentation>;

/**
 * Grid from an already presented book. `keepOrder` stops the Yes/No tidy-up so an
 * order the user chose (moved rows, a sort rule) is shown as set.
 */
export function canvasGridFromPresented(
  presented: Presented,
  options?: { keepOrder?: boolean; maxBodyRows?: number }
): CanvasGrid {
  const banners = (presented.banner_columns || []).filter(
    col => col && typeof col === 'object'
  ) as Array<{ id?: string; label?: string; kind?: string; letter_slot?: string }>;
  const bodySource = (presented.rows || []).filter(
    row => row && typeof row === 'object' && String(row.kind || '') !== 'header'
  ) as Array<{
    id?: string;
    label?: string;
    kind?: string;
    cells?: Array<{ banner_id?: string; percent?: number | null; kind?: string; text?: string }>;
  }>;
  if (!banners.length || !bodySource.length) return { rows: [], hiddenBodyRows: 0 };

  const styles = new Map<string, PresentationCellStyle>();
  for (const item of presented.presentation.cellStyles) {
    styles.set(`${item.rowId}::${item.columnId}`, item);
  }
  const styled = (rowId: string, columnId: string, text: string): CanvasCell => {
    const style = styles.get(`${rowId}::${columnId}`);
    return {
      text: styledCellText(style, text),
      columnId,
      ...(style?.fill ? { fill: style.fill } : {}),
      ...(style?.color ? { color: style.color } : {}),
      ...(style?.bold != null ? { bold: style.bold } : {}),
      ...(style?.borderColor ? { borderColor: style.borderColor } : {}),
      ...(style?.borderWidthPt != null ? { borderWidthPt: style.borderWidthPt } : {}),
    };
  };

  const kindById = new Map(
    banners.map(col => [String(col.id || ''), String(col.kind || '').toLowerCase()] as const)
  );
  const ordered = options?.keepOrder ? bodySource : affirmativeFirst(bodySource);
  const cap = options?.maxBodyRows ?? 12;
  const shown = ordered.slice(0, cap);
  const letters = (Array.isArray(presented.letters) ? presented.letters : []) as SigLetter[];
  const showLetters =
    String(presented.significance_display || '') !== 'none' &&
    letters.some(item => String(item.letter || '').trim());

  const rows: CanvasRow[] = [
    {
      id: '__header__',
      kind: 'header',
      header: true,
      cells: [
        { text: '', columnId: '' },
        ...banners.map(col => {
          const raw = String(col.label || col.id || '').trim() || 'Column';
          const slot = String(col.letter_slot || '')
            .trim()
            .toUpperCase();
          // Keep the column letter apart from the name so fit can show "UK (A)",
          // never glued initials like "UKA". Skip when the label already has it.
          const text = slot && !splitHeaderLetter(raw).letter ? joinHeaderLetter(raw, slot) : raw;
          return { text, columnId: String(col.id || '') };
        }),
      ],
    },
  ];
  for (const row of shown) {
    const rowId = String(row.id || '');
    const byBanner = new Map(
      (Array.isArray(row.cells) ? row.cells : []).map(cell => {
        const bannerId = String(cell.banner_id || '');
        const kind = String(cell.kind || kindById.get(bannerId) || '');
        // Tables read from an analysis result keep the text the result gave for each cell.
        // Letters are applied after presentation styles so hide-decimals (and friends)
        // truncate the value without wiping significance marks.
        const shownText =
          typeof cell.text === 'string' ? cell.text : formatPreviewCell(cell.percent, kind);
        const stats = Array.isArray(presented.statistics)
          ? presented.statistics.map(item => String(item))
          : Array.isArray((presented.spec as { statistics?: unknown } | undefined)?.statistics)
            ? ((presented.spec as { statistics: unknown[] }).statistics || []).map(item =>
                String(item)
              )
            : [];
        const index = (cell as { index?: unknown }).index;
        const withIndex =
          stats.includes('index') && typeof index === 'number' && Number.isFinite(index)
            ? `${shownText} · idx ${Math.round(index).toLocaleString('en-GB')}`
            : shownText;
        return [bannerId, { text: withIndex, kind }] as const;
      })
    );
    rows.push({
      id: rowId,
      kind: String(row.kind || 'value'),
      header: false,
      cells: [
        styled(rowId, '', String(row.label || row.id || '').trim() || 'Row'),
        ...banners.map(col => {
          const columnId = String(col.id || '');
          const source = byBanner.get(columnId);
          const cell = styled(rowId, columnId, source?.text || '—');
          const kind = source?.kind || '';
          const alreadyHasLetters = /[A-Za-z]/.test(cell.text);
          if (showLetters && !alreadyHasLetters && kind !== 'rank' && kind !== 'difference') {
            const marks = lettersFor(letters, rowId, columnId);
            if (marks) return { ...cell, text: valueWithLetters(cell.text, marks) };
          }
          return cell;
        }),
      ],
    });
  }
  return { rows, hiddenBodyRows: Math.max(0, ordered.length - shown.length) };
}

/** True when the user (or a rule) has chosen the row order. */
export function rowOrderIsChosen(obj: {
  tableRules: TableRule[];
  tableEdits: TableEdits;
}): boolean {
  return (
    obj.tableEdits.rowOrder.length > 0 ||
    obj.tableRules.some(
      rule => rule.enabled && (rule.type === 'sort' || rule.type === 'show_top_k')
    )
  );
}

/** Apply a table object's rules, edits and style to a live book, ready to draw. */
export function canvasGridForTableObject(
  book: BannerBookLike | null | undefined,
  obj: { tableStyle: TableStyle; tableRules: TableRule[]; tableEdits: TableEdits },
  labels?: { defaultLabels?: { net?: string; total?: string }; outputLanguage?: string }
): CanvasGrid {
  if (!book || typeof book !== 'object') return { rows: [], hiddenBodyRows: 0 };
  const presented = applyTablePresentation(book, {
    style: obj.tableStyle,
    rules: obj.tableRules,
    edits: obj.tableEdits,
    defaultLabels: labels?.defaultLabels,
    outputLanguage: labels?.outputLanguage,
  });
  return canvasGridFromPresented(presented, { keepOrder: rowOrderIsChosen(obj) });
}
