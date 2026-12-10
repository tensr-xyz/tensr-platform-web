/**
 * Per-line list style and indent for report text boxes (TEN-143 C10).
 * Mirrors `normalize_text_paragraphs` / `text_paragraphs_from_object` in the API.
 */

import {
  DEFAULT_TEXT_STYLE,
  type ListStyle,
  type TextBoxStyle,
  normalizeTextStyle,
} from '@/lib/report-document';

export type TextParagraph = {
  text: string;
  listStyle: ListStyle;
  listIndent: number;
};

const LIST_STYLES = new Set<ListStyle>(['none', 'bullet', 'number']);
const MAX_LIST_INDENT = 8;
const LIST_MARKER_PREFIX = /^(?:[•\-\*\u2013\u2014]|\d+[.)])\s+/;

function coerceListStyle(raw: unknown, fallback: ListStyle): ListStyle {
  let value = String(raw || '')
    .trim()
    .toLowerCase();
  if (value === 'bullets' || value === 'ul' || value === 'unordered') value = 'bullet';
  if (value === 'numbers' || value === 'ol' || value === 'ordered' || value === 'numbered') {
    value = 'number';
  }
  return LIST_STYLES.has(value as ListStyle) ? (value as ListStyle) : fallback;
}

export function normalizeTextParagraphs(
  raw: unknown,
  options?: { text?: string; boxStyle?: Partial<TextBoxStyle> | Record<string, unknown> | null }
): TextParagraph[] {
  const style = normalizeTextStyle(options?.boxStyle || {});
  const defaultList = style.listStyle;
  const defaultIndent = style.listIndent;
  let items: unknown[];
  if (Array.isArray(raw) && raw.length > 0) {
    items = raw;
  } else {
    const source = options?.text ?? '';
    const lines =
      String(source).includes('\n') || String(source) ? String(source).split('\n') : [''];
    items = lines.map(line => ({ text: line }));
  }
  const out: TextParagraph[] = [];
  for (const item of items) {
    if (typeof item === 'string') {
      const cleaned = LIST_MARKER_PREFIX.test(item) ? item.replace(LIST_MARKER_PREFIX, '') : item;
      out.push({
        text: cleaned,
        listStyle: LIST_MARKER_PREFIX.test(item) && defaultList === 'none' ? 'bullet' : defaultList,
        listIndent: defaultIndent,
      });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const source = String(record.text ?? '');
    const cleaned = LIST_MARKER_PREFIX.test(source)
      ? source.replace(LIST_MARKER_PREFIX, '')
      : source;
    let listStyle = coerceListStyle(
      record.list_style ?? record.listStyle ?? record.list,
      defaultList
    );
    if (LIST_MARKER_PREFIX.test(source) && listStyle === 'none') listStyle = 'bullet';
    const indentRaw = record.list_indent ?? record.listIndent ?? defaultIndent;
    const listIndent = Math.max(
      0,
      Math.min(MAX_LIST_INDENT, Number.isFinite(Number(indentRaw)) ? Number(indentRaw) : 0)
    );
    out.push({ text: cleaned, listStyle, listIndent });
  }
  return out.length ? out : [{ text: '', listStyle: defaultList, listIndent: defaultIndent }];
}

export function paragraphsToPlainText(paragraphs: TextParagraph[]): string {
  return paragraphs.map(p => p.text).join('\n');
}

export function textParagraphsFromObject(
  obj: {
    text?: string;
    textStyle?: TextBoxStyle;
    paragraphs?: unknown;
    text_style?: unknown;
    runs?: { text?: string }[];
  } | null
): TextParagraph[] {
  if (!obj) return normalizeTextParagraphs(null, { text: '' });
  const style = obj.textStyle || normalizeTextStyle(obj.text_style || {});
  let text = String(obj.text ?? '');
  if (!text.trim() && Array.isArray(obj.runs)) {
    text = obj.runs.map(run => String(run?.text || '')).join('');
  }
  return normalizeTextParagraphs(obj.paragraphs, { text, boxStyle: style });
}

/** Patch list style / indent on one line (cursor line), keeping other lines. */
export function patchParagraphAt(
  paragraphs: TextParagraph[],
  lineIndex: number,
  patch: Partial<Pick<TextParagraph, 'listStyle' | 'listIndent' | 'text'>>
): TextParagraph[] {
  const next = paragraphs.map(p => ({ ...p }));
  const index = Math.max(0, Math.min(next.length - 1, lineIndex));
  const current = next[index] || {
    text: '',
    listStyle: DEFAULT_TEXT_STYLE.listStyle,
    listIndent: DEFAULT_TEXT_STYLE.listIndent,
  };
  next[index] = {
    ...current,
    ...patch,
    listIndent:
      patch.listIndent !== undefined
        ? Math.max(0, Math.min(MAX_LIST_INDENT, patch.listIndent))
        : current.listIndent,
  };
  return next;
}

export function lineIndexAtCaret(text: string, caret: number): number {
  const before = String(text || '').slice(0, Math.max(0, caret));
  return before.split('\n').length - 1;
}

/**
 * Every paragraph index covered by a selection (Cmd-A → all lines).
 * A collapsed caret returns that one line.
 */
export function lineIndexesInRange(text: string, start: number, end: number): number[] {
  const a = lineIndexAtCaret(text, Math.min(start, end));
  const b = lineIndexAtCaret(text, Math.max(start, end));
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const out: number[] = [];
  for (let i = lo; i <= hi; i++) out.push(i);
  return out.length ? out : [0];
}

/** Apply list style / indent (absolute or delta) to every selected line. */
export function patchParagraphsInRange(
  paragraphs: TextParagraph[],
  lineIndexes: number[],
  patch: {
    listStyle?: ListStyle;
    listIndent?: number;
    listIndentDelta?: number;
  }
): TextParagraph[] {
  const targets = new Set(
    lineIndexes.map(i => Math.max(0, Math.min(Math.max(paragraphs.length - 1, 0), i)))
  );
  return paragraphs.map((para, index) => {
    if (!targets.has(index)) return para;
    let listIndent = para.listIndent;
    if (patch.listIndentDelta !== undefined) {
      listIndent = Math.max(0, Math.min(MAX_LIST_INDENT, para.listIndent + patch.listIndentDelta));
    } else if (patch.listIndent !== undefined) {
      listIndent = Math.max(0, Math.min(MAX_LIST_INDENT, patch.listIndent));
    }
    return {
      ...para,
      listStyle: patch.listStyle ?? para.listStyle,
      listIndent,
    };
  });
}
