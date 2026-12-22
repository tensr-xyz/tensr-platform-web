/** Report document: pages with positioned live objects (slide editor engine). */

import {
  DEFAULT_OUTPUT_LANGUAGE,
  figuresShownEnglish,
  localiseNote,
  normalizeOutputLanguage,
} from '@/lib/output-labels';
import {
  getPageLayout,
  normalizeReportTheme,
  reportThemeForApi,
  type ReportTheme,
} from '@/lib/report-theme';
import { nextFreeFrame } from '@/lib/report-free-frame';
import {
  dropDuplicateBaseLines,
  placeBaseLineUnderTable,
  snapBaseLinesUnderTables,
} from '@/lib/report-page-layout';
import { normalizePageSize, type PageAspectId } from '@/lib/report-page-size';
import { normalizeSlidesChartPalette, normalizeSlidesChartType } from '@/lib/slides-chart-settings';
import { fitText, frameToPt, wrapTextLines } from '@/lib/text-fit';
import {
  applyTablePresentation,
  normalizeCellFormat,
  normalizeTableEdits,
  normalizeTableRules,
  normalizeTableStyle,
  tableEditsForApi,
  tableRulesForApi,
  tableStyleForApi,
  type PresentedBook,
  type TableCellFormat,
  type TableEdits,
  type TableRule,
  type TableStyle,
} from '@/lib/table-presentation';
import { clientMethodsNotes, tableFooterExtras, tableFooterNoteLines } from '@/lib/table-footer';
import { calcFnLabel, decodeCalcCells, resolveCalcOnBook } from '@/lib/report-calc-objects';
import { cardWantsChartAndTable, type CardReportCurveChart } from '@/lib/card-report-blocks';

export type { TableEdits, TableRule, TableStyle } from '@/lib/table-presentation';
export { applyTablePresentation } from '@/lib/table-presentation';
export {
  normalizePageSize,
  pageAspectRatio,
  pageSizeLabel,
  PAGE_SIZE_OPTIONS,
  type PageAspectId,
} from '@/lib/report-page-size';
export { nextFreeFrame, framesStackExactly } from '@/lib/report-free-frame';

export const PAGE_WIDTH_IN = 13.333;
export const PAGE_HEIGHT_IN = 7.5;
export const PAGE_ASPECT: PageAspectId = '16:9';

export type ReportObjectKind = 'text' | 'table' | 'chart' | 'image' | 'shape';
export type ReportShapeType = 'rectangle' | 'ellipse' | 'line' | 'arrow' | 'callout';
export type AlignEdge = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type DistributeAxis = 'horizontal' | 'vertical';
export type TextAlign = 'left' | 'center' | 'right';
export type VerticalAlign = 'top' | 'middle' | 'bottom';
export type ListStyle = 'none' | 'bullet' | 'number';

export type ReportFrame = { x: number; y: number; w: number; h: number };

export type TextBoxStyle = {
  fontFamily: string;
  fontSizePt: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  align: TextAlign;
  verticalAlign: VerticalAlign;
  lineSpacing: number;
  listStyle: ListStyle;
  listIndent: number;
};

export type TextBindingKind = 'sample_size' | 'page_number' | 'cell' | 'commentary' | 'calc';

/** Why a live text object is flagged, in the words the reader sees. */
export type TextBindingReason = 'numbers_changed' | 'source_missing' | 'value_missing';

/** Live text bound to a table base, page index, or one cell. */
export type TextBinding = {
  kind: TextBindingKind;
  sourceObjectId: string | null;
  runId: string | null;
  pinId: string | null;
  tableSpecId: string | null;
  rowKey: string | null;
  colKey: string | null;
  stat: string | null;
  template: string | null;
  prefix: string | null;
  suffix: string | null;
  stale: boolean;
  reason: TextBindingReason | null;
  /** Commentary follows its table by itself; a base line was added automatically. */
  auto: boolean;
  fingerprint: string | null;
};

export type TextRun = {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  color: string | null;
  fontFamily: string | null;
  fontSizePt: number | null;
  href: string | null;
  binding: TextBinding | null;
};

export type DefaultLabels = {
  net: string;
  total: string;
};

export type TextParagraph = {
  text: string;
  listStyle: ListStyle;
  listIndent: number;
};

export type ReportObject = {
  id: string;
  kind: ReportObjectKind;
  frame: ReportFrame;
  zIndex: number;
  hidden: boolean;
  slotId: string | null;
  text: string;
  textStyle: TextBoxStyle;
  /** Per-line list style/indent (TEN-143 C10). Missing → derived from text + box style. */
  paragraphs?: TextParagraph[];
  runs: TextRun[];
  binding: TextBinding | null;
  shapeType: ReportShapeType | null;
  imageUrl: string | null;
  runId: string | null;
  pinId: string | null;
  tableSpecId: string | null;
  tableStyle: TableStyle;
  tableRules: TableRule[];
  tableEdits: TableEdits;
  /** Custom client note under the table footer (TEN-147 C6 / Q018). */
  tableNote: string;
  /** Table-only language override for built-in labels; blank follows the report. */
  outputLanguage?: string;
  /** Chart-only PPTX kind override; null/blank follows the question shape. */
  chartType?: string | null;
  /** Chart-only series colours; null inherits the report theme palette. */
  chartPalette?: string[] | null;
  keepLive: boolean;
};

export type ReportPage = {
  id: string;
  title: string;
  layoutId: string;
  section: string | null;
  objects: ReportObject[];
  hideFromExport: boolean;
  hideFromPublish: boolean;
};

export type SavedPageTemplate = {
  id: string;
  name: string;
  kind: 'page';
  layoutId: string;
  title: string | null;
  section: string | null;
  objects: Array<Record<string, unknown>>;
};

/** Report-wide footer switches: an auto base line per page, page numbers on export. */
export type PageFooter = {
  baseLine: boolean;
  pageNumbers: boolean;
  pageNumberTemplate: string;
};

export type ReportDocument = {
  pageWidthIn: number;
  pageHeightIn: number;
  aspect: PageAspectId;
  defaultLabels: DefaultLabels;
  /** Language for every built-in label (NET, Total, Base, statistic names). */
  outputLanguage: string;
  pageFooter: PageFooter;
  theme: ReportTheme;
  pageTemplates: SavedPageTemplate[];
  pages: ReportPage[];
};

const OBJECT_KINDS = new Set<ReportObjectKind>(['text', 'table', 'chart', 'image', 'shape']);
const SHAPE_TYPES = new Set<ReportShapeType>(['rectangle', 'ellipse', 'line', 'arrow', 'callout']);
export const DEFAULT_GRID_STEP = 0.02;
const ALIGN_EDGES = new Set<AlignEdge>(['left', 'center', 'right', 'top', 'middle', 'bottom']);
const DISTRIBUTE_AXES = new Set<DistributeAxis>(['horizontal', 'vertical']);
const TEXT_ALIGNS = new Set<TextAlign>(['left', 'center', 'right']);
const VERTICAL_ALIGNS = new Set<VerticalAlign>(['top', 'middle', 'bottom']);
const LIST_STYLES = new Set<ListStyle>(['none', 'bullet', 'number']);
const MAX_LIST_INDENT = 8;
export const PAGE_HREF_PREFIX = 'page:';
const TEXT_BINDING_KINDS = new Set<TextBindingKind>([
  'sample_size',
  'page_number',
  'cell',
  'commentary',
  // Live Sum / Average / … over several cells (TEN-164 C6).
  'calc',
]);
const TEXT_BINDING_REASONS = new Set<TextBindingReason>([
  'numbers_changed',
  'source_missing',
  'value_missing',
]);
export const DEFAULT_PAGE_NUMBER_TEMPLATE = '{n}';

export const DEFAULT_TEXT_STYLE: TextBoxStyle = {
  fontFamily: 'Inter',
  fontSizePt: 18,
  color: '#1B1C1A',
  bold: false,
  italic: false,
  underline: false,
  strikethrough: false,
  align: 'left',
  verticalAlign: 'top',
  lineSpacing: 1.15,
  listStyle: 'none',
  listIndent: 0,
};

export const DEFAULT_LABELS: DefaultLabels = {
  net: 'NET',
  total: 'Total',
};

const HEX6 = /^[0-9A-Fa-f]{6}$/;
const HEX3 = /^[0-9A-Fa-f]{3}$/;

const SLOT_FRAMES: Record<string, Record<string, ReportFrame>> = {
  title_only: {
    title: { x: 0.06, y: 0.06, w: 0.88, h: 0.12 },
    content: { x: 0.06, y: 0.22, w: 0.88, h: 0.68 },
  },
  title_page: {
    title: { x: 0.08, y: 0.28, w: 0.84, h: 0.18 },
    subtitle: { x: 0.08, y: 0.5, w: 0.84, h: 0.12 },
  },
  title_and_content: {
    title: { x: 0.06, y: 0.06, w: 0.88, h: 0.12 },
    content: { x: 0.06, y: 0.22, w: 0.88, h: 0.68 },
  },
  content_and_text: {
    content: { x: 0.06, y: 0.1, w: 0.52, h: 0.78 },
    text: { x: 0.62, y: 0.1, w: 0.32, h: 0.78 },
  },
  two_content: {
    content_left: { x: 0.04, y: 0.1, w: 0.44, h: 0.78 },
    content_right: { x: 0.52, y: 0.1, w: 0.44, h: 0.78 },
  },
};

function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 12)}`;
}

function clamp01(value: unknown, fallback: number): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  if (number < 0) return 0;
  if (number > 1) return 1;
  return number;
}

function fitSpanOnPage(
  start: number,
  size: number,
  options?: { minSize?: number }
): { start: number; size: number } {
  const minSize = options?.minSize && options.minSize > 0 ? options.minSize : 0.02;
  let origin = start;
  let span = Math.max(minSize, size);
  // Prefer pulling the origin left when the remaining strip is narrower than
  // minSize (TEN-294 / TEN-299: Left 96% / Width 4% letter-column).
  if (origin + span > 1 || 1 - origin < minSize) {
    origin = Math.max(0, Math.min(origin, 1 - minSize));
    span = Math.max(minSize, Math.min(span, 1 - origin));
  }
  if (origin + span > 1) span = Math.max(minSize, 1 - origin);
  if (origin + span > 1) origin = Math.max(0, 1 - span);
  const startOut = Math.round(origin * 1e6) / 1e6;
  const sizeOut = Math.round(Math.min(span, 1 - startOut) * 1e6) / 1e6;
  return { start: startOut, size: sizeOut };
}

export function normalizeFrame(raw: unknown): ReportFrame {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const horizontal = fitSpanOnPage(clamp01(source.x, 0.06), clamp01(source.w ?? source.width, 0.4));
  const vertical = fitSpanOnPage(clamp01(source.y, 0.1), clamp01(source.h ?? source.height, 0.3));
  return {
    x: horizontal.start,
    y: vertical.start,
    w: horizontal.size,
    h: vertical.size,
  };
}

/** Text frames keep a usable minimum width so copy is not a vertical letter strip. */
export function normalizeTextFrame(raw: unknown): ReportFrame {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const horizontal = fitSpanOnPage(
    clamp01(source.x, 0.06),
    clamp01(source.w ?? source.width, 0.4),
    {
      minSize: 0.2,
    }
  );
  const vertical = fitSpanOnPage(clamp01(source.y, 0.1), clamp01(source.h ?? source.height, 0.3), {
    minSize: 0.04,
  });
  return {
    x: horizontal.start,
    y: vertical.start,
    w: horizontal.size,
    h: vertical.size,
  };
}

function snapValue(value: number, step: number): number {
  if (step <= 0) return value;
  return Math.round(Math.round(value / step) * step * 1e6) / 1e6;
}

export function snapFrameToGrid(
  frame: unknown,
  options?: { step?: number; enabled?: boolean }
): ReportFrame {
  const box = normalizeFrame(frame);
  if (options?.enabled === false) return box;
  const grid =
    typeof options?.step === 'number' && Number.isFinite(options.step) && options.step > 0
      ? options.step
      : DEFAULT_GRID_STEP;
  return normalizeFrame({
    x: clamp01(snapValue(box.x, grid), box.x),
    y: clamp01(snapValue(box.y, grid), box.y),
    w: Math.max(grid, clamp01(snapValue(box.w, grid), box.w)),
    h: Math.max(grid, clamp01(snapValue(box.h, grid), box.h)),
  });
}

export function normalizeShapeType(raw: unknown): ReportShapeType | null {
  let label = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/-/g, '_')
    .replace(/ /g, '_');
  const aliases: Record<string, ReportShapeType> = {
    rect: 'rectangle',
    box: 'rectangle',
    circle: 'ellipse',
    oval: 'ellipse',
    hline: 'line',
    vline: 'line',
    speech: 'callout',
    speech_bubble: 'callout',
  };
  label = aliases[label] || label;
  return SHAPE_TYPES.has(label as ReportShapeType) ? (label as ReportShapeType) : null;
}

export function frameForSlot(layoutId: string, slotId: string): ReportFrame | null {
  const layout = String(layoutId || '').trim() || 'blank';
  const slot = String(slotId || '').trim();
  if (!slot) return null;
  const found = SLOT_FRAMES[layout]?.[slot];
  return found ? { ...found } : null;
}

/** Object kind for a layout master slot (headline text, empty chart/table, commentary). */
export function kindForLayoutSlot(layoutId: string, slotId: string): ReportObjectKind {
  const layout = String(layoutId || '').trim() || 'blank';
  const slot = String(slotId || '').trim();
  if (slot === 'title' || slot === 'subtitle' || slot === 'text') return 'text';
  if (slot === 'content' && layout === 'title_only') return 'table';
  if (slot === 'content' || slot === 'content_left' || slot === 'content_right') return 'chart';
  return 'text';
}

function placeholderTextForSlot(slotId: string, pageTitle: string): string {
  const slot = String(slotId || '').trim();
  if (slot === 'title') return String(pageTitle || '').trim() || 'Headline';
  if (slot === 'subtitle') return 'Subtitle';
  if (slot === 'text') return 'Add commentary';
  return '';
}

/** Empty slotted objects for a page master so Add page / Change layout show placeholders. */
export function placeholderObjectsForLayout(
  layoutId: string,
  options?: { title?: string; occupiedSlotIds?: Iterable<string> }
): ReportObject[] {
  const layout = getPageLayout(String(layoutId || '').trim() || 'blank');
  if (!layout) return [];
  const occupied = new Set(
    [...(options?.occupiedSlotIds || [])].map(id => String(id || '').trim()).filter(Boolean)
  );
  const pageTitle = String(options?.title || '').trim();
  const objects: ReportObject[] = [];
  let zIndex = 1;
  for (const slot of layout.slots) {
    if (occupied.has(slot.id)) continue;
    const frame = frameForSlot(layout.id, slot.id);
    if (!frame) continue;
    const kind = kindForLayoutSlot(layout.id, slot.id);
    const textStyle =
      slot.id === 'title'
        ? { ...DEFAULT_TEXT_STYLE, fontSizePt: layout.id === 'title_page' ? 32 : 28, bold: true }
        : slot.id === 'subtitle'
          ? { ...DEFAULT_TEXT_STYLE, fontSizePt: 18 }
          : { ...DEFAULT_TEXT_STYLE };
    objects.push({
      id: newId('obj'),
      kind,
      frame,
      zIndex: zIndex++,
      hidden: false,
      slotId: slot.id,
      text: kind === 'text' ? placeholderTextForSlot(slot.id, pageTitle) : '',
      textStyle,
      runs: [],
      binding: null,
      shapeType: null,
      imageUrl: null,
      runId: null,
      pinId: null,
      tableSpecId: null,
      tableStyle: normalizeTableStyle({}),
      tableRules: [],
      tableEdits: normalizeTableEdits({}),
      tableNote: '',
      keepLive: true,
    });
  }
  return objects;
}

export function inchesFrame(frame: ReportFrame): ReportFrame {
  const box = normalizeFrame(frame);
  return {
    x: Math.round(box.x * PAGE_WIDTH_IN * 10000) / 10000,
    y: Math.round(box.y * PAGE_HEIGHT_IN * 10000) / 10000,
    w: Math.round(box.w * PAGE_WIDTH_IN * 10000) / 10000,
    h: Math.round(box.h * PAGE_HEIGHT_IN * 10000) / 10000,
  };
}

function coerceHexColor(value: unknown, fallback: string): string {
  if (value == null) return fallback;
  let text = String(value).trim();
  if (text.startsWith('#')) text = text.slice(1);
  if (HEX3.test(text)) text = text.replace(/(.)/g, '$1$1');
  if (!HEX6.test(text)) return fallback;
  return `#${text.toUpperCase()}`;
}

function coercePositiveNumber(value: unknown, fallback: number, minimum = 0.01): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number) || number < minimum) return fallback;
  return number;
}

export function normalizeTextStyle(raw: unknown): TextBoxStyle {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  let align = String(source.align || source.text_align || source.textAlign || '')
    .trim()
    .toLowerCase() as TextAlign;
  if (!TEXT_ALIGNS.has(align)) align = DEFAULT_TEXT_STYLE.align;
  let verticalAlign = String(source.vertical_align || source.verticalAlign || source.valign || '')
    .trim()
    .toLowerCase() as VerticalAlign;
  if (!VERTICAL_ALIGNS.has(verticalAlign)) verticalAlign = DEFAULT_TEXT_STYLE.verticalAlign;
  let listStyle = String(source.list_style || source.listStyle || source.list || '')
    .trim()
    .toLowerCase();
  if (listStyle === 'bullets' || listStyle === 'ul' || listStyle === 'unordered') {
    listStyle = 'bullet';
  }
  if (
    listStyle === 'numbers' ||
    listStyle === 'ol' ||
    listStyle === 'ordered' ||
    listStyle === 'numbered'
  ) {
    listStyle = 'number';
  }
  if (!LIST_STYLES.has(listStyle as ListStyle)) listStyle = DEFAULT_TEXT_STYLE.listStyle;
  const indentRaw = source.list_indent ?? source.listIndent ?? 0;
  const indent = Math.max(
    0,
    Math.min(MAX_LIST_INDENT, Number.isFinite(Number(indentRaw)) ? Number(indentRaw) : 0)
  );
  let font =
    String(source.font_family ?? source.fontFamily ?? DEFAULT_TEXT_STYLE.fontFamily).trim() ||
    DEFAULT_TEXT_STYLE.fontFamily;
  // Browser generic "serif" (and bare Times) was the accidental default on old
  // decks; house text is Inter. Explicit "Times New Roman" stays a user choice.
  if (/^(serif|times|times roman)$/i.test(font)) {
    font = DEFAULT_TEXT_STYLE.fontFamily;
  }
  return {
    fontFamily: font,
    fontSizePt: coercePositiveNumber(
      source.font_size_pt ?? source.fontSizePt ?? source.font_size ?? source.fontSize,
      DEFAULT_TEXT_STYLE.fontSizePt,
      1
    ),
    color: coerceHexColor(source.color ?? source.colour, DEFAULT_TEXT_STYLE.color),
    bold: Boolean(source.bold),
    italic: Boolean(source.italic),
    underline: Boolean(source.underline),
    strikethrough: Boolean(
      source.strikethrough !== undefined ? source.strikethrough : source.strike
    ),
    align,
    verticalAlign,
    lineSpacing: coercePositiveNumber(
      source.line_spacing ?? source.lineSpacing,
      DEFAULT_TEXT_STYLE.lineSpacing,
      0.5
    ),
    listStyle: listStyle as ListStyle,
    listIndent: indent,
  };
}

const LIST_MARKER_PREFIX_RE = /^(?:[•\-\*\u2013\u2014]|\d+[.)])\s+/;

function normalizeTextParagraphsLocal(
  raw: unknown,
  text: string,
  boxStyle: TextBoxStyle
): TextParagraph[] {
  const defaultList = boxStyle.listStyle;
  const defaultIndent = boxStyle.listIndent;
  const items: unknown[] =
    Array.isArray(raw) && raw.length > 0
      ? raw
      : String(text)
          .split('\n')
          .map(line => ({ text: line }));
  const out: TextParagraph[] = [];
  for (const item of items) {
    if (typeof item === 'string') {
      const cleaned = LIST_MARKER_PREFIX_RE.test(item)
        ? item.replace(LIST_MARKER_PREFIX_RE, '')
        : item;
      out.push({
        text: cleaned,
        listStyle:
          LIST_MARKER_PREFIX_RE.test(item) && defaultList === 'none' ? 'bullet' : defaultList,
        listIndent: defaultIndent,
      });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const source = String(record.text ?? '');
    const cleaned = LIST_MARKER_PREFIX_RE.test(source)
      ? source.replace(LIST_MARKER_PREFIX_RE, '')
      : source;
    let listStyle = String(record.list_style ?? record.listStyle ?? record.list ?? defaultList)
      .trim()
      .toLowerCase();
    if (listStyle === 'bullets' || listStyle === 'ul' || listStyle === 'unordered') {
      listStyle = 'bullet';
    }
    if (
      listStyle === 'numbers' ||
      listStyle === 'ol' ||
      listStyle === 'ordered' ||
      listStyle === 'numbered'
    ) {
      listStyle = 'number';
    }
    if (!LIST_STYLES.has(listStyle as ListStyle)) listStyle = defaultList;
    if (LIST_MARKER_PREFIX_RE.test(source) && listStyle === 'none') listStyle = 'bullet';
    const indentRaw = record.list_indent ?? record.listIndent ?? defaultIndent;
    const listIndent = Math.max(
      0,
      Math.min(MAX_LIST_INDENT, Number.isFinite(Number(indentRaw)) ? Number(indentRaw) : 0)
    );
    out.push({ text: cleaned, listStyle: listStyle as ListStyle, listIndent });
  }
  return out.length ? out : [{ text: '', listStyle: defaultList, listIndent: defaultIndent }];
}

export function pageHref(pageId: string): string {
  return `${PAGE_HREF_PREFIX}${String(pageId || '').trim()}`;
}

/** In-report relative targets (next / previous page, or browser-style back). */
export const PAGE_NAV_HREFS = {
  next: `${PAGE_HREF_PREFIX}next`,
  previous: `${PAGE_HREF_PREFIX}previous`,
  back: `${PAGE_HREF_PREFIX}back`,
} as const;

export type PageNavKind = keyof typeof PAGE_NAV_HREFS;

export function resolveTextHref(
  href: unknown
):
  | { kind: 'page'; pageId: string }
  | { kind: 'url'; url: string }
  | { kind: 'nav'; nav: PageNavKind }
  | null {
  const text = String(href || '').trim();
  if (!text) return null;
  if (text.toLowerCase().startsWith(PAGE_HREF_PREFIX)) {
    const pageId = text.slice(PAGE_HREF_PREFIX.length).trim();
    if (!pageId) return null;
    const nav = pageId.toLowerCase();
    if (nav === 'next' || nav === 'previous' || nav === 'back') {
      return { kind: 'nav', nav: nav as PageNavKind };
    }
    return { kind: 'page', pageId };
  }
  return { kind: 'url', url: text };
}

/** Every in-report page: link on a text object (finding → evidence page). */
export function listPageLinks(
  document: { pages?: Array<Record<string, unknown>> } | null | undefined
): Array<{ fromPageId: string; objectId: string; pageId: string; href: string }> {
  const pages = Array.isArray(document?.pages) ? document.pages : [];
  const links: Array<{ fromPageId: string; objectId: string; pageId: string; href: string }> = [];
  for (const page of pages) {
    if (!page || typeof page !== 'object') continue;
    const fromPageId = String(page.id || '');
    const objects = Array.isArray(page.objects) ? page.objects : [];
    for (const obj of objects) {
      if (!obj || typeof obj !== 'object') continue;
      const record = obj as Record<string, unknown>;
      if (record.kind !== 'text') continue;
      const objectId = String(record.id || '');
      const candidates: unknown[] = [];
      if (record.href) candidates.push(record.href);
      const runs = Array.isArray(record.runs) ? record.runs : [];
      for (const run of runs) {
        if (run && typeof run === 'object' && (run as { href?: unknown }).href) {
          candidates.push((run as { href?: unknown }).href);
        }
      }
      for (const href of candidates) {
        const resolved = resolveTextHref(href);
        if (!resolved || resolved.kind !== 'page') continue;
        links.push({
          fromPageId,
          objectId,
          pageId: resolved.pageId,
          href: pageHref(resolved.pageId),
        });
      }
    }
  }
  return links;
}

export function normalizeTextBinding(raw: unknown): TextBinding | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const kind = String(source.kind || source.type || '')
    .trim()
    .toLowerCase() as TextBindingKind;
  if (!TEXT_BINDING_KINDS.has(kind)) return null;
  // Keep spaces the author is typing (trailing space after a word). Trim only
  // when deciding the field is empty so cell match still uses cleanLabel.
  const rowKeyRaw = String(
    source.row_key || source.rowKey || source.row_label || source.rowLabel || ''
  );
  const colKeyRaw = String(
    source.col_key ||
      source.colKey ||
      source.column_key ||
      source.columnKey ||
      source.col_label ||
      source.colLabel ||
      ''
  );
  const rowKey = rowKeyRaw.trim() ? rowKeyRaw : null;
  const colKey = colKeyRaw.trim() ? colKeyRaw : null;
  if (kind === 'cell' && !rowKey && !colKey) return null;
  const templateRaw = String(source.template || '').trim() || null;
  const reasonRaw = String(source.reason || source.stale_reason || '')
    .trim()
    .toLowerCase() as TextBindingReason;
  const prefix = String(source.prefix ?? '');
  const suffix = String(source.suffix ?? '');
  const calcFn = String(source.stat || source.fn || source.calc_fn || source.calcFn || 'sum')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (kind === 'calc' && !templateRaw) return null;
  return {
    kind,
    sourceObjectId: String(source.source_object_id || source.sourceObjectId || '').trim() || null,
    runId: String(source.run_id || source.runId || '').trim() || null,
    pinId: String(source.pin_id || source.pinId || '').trim() || null,
    tableSpecId: String(source.table_spec_id || source.tableSpecId || '').trim() || null,
    rowKey,
    colKey,
    stat:
      kind === 'cell'
        ? String(source.stat || source.statistic || 'percent')
            .trim()
            .toLowerCase() || 'percent'
        : kind === 'calc'
          ? calcFn || 'sum'
          : null,
    template:
      kind === 'page_number'
        ? templateRaw || DEFAULT_PAGE_NUMBER_TEMPLATE
        : kind === 'calc'
          ? templateRaw
          : null,
    prefix: kind === 'cell' || kind === 'calc' ? prefix : null,
    suffix: kind === 'cell' || kind === 'calc' ? suffix : null,
    stale: Boolean(source.stale),
    reason: source.stale && TEXT_BINDING_REASONS.has(reasonRaw) ? reasonRaw : null,
    auto: kind === 'commentary' || kind === 'sample_size' ? Boolean(source.auto) : false,
    fingerprint: String(source.fingerprint || '').trim() || null,
  };
}

function formatBaseCount(value: unknown): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  return Math.round(number).toLocaleString('en-GB');
}

export function sampleSizeDescriptionText(
  source: unknown,
  options?: { language?: string }
): string {
  if (!source || typeof source !== 'object') return '';
  const book = source as Record<string, unknown>;
  let line = '';
  const label = String(book.base_label || '').trim();
  if (label) {
    if (/^base\s*:/i.test(label)) line = `Base:${label.replace(/^base\s*:/i, '')}`;
    else if (/^base\b/i.test(label)) line = `Base: ${label.replace(/^base\s+/i, '')}`;
    else line = label;
  } else {
    const weight =
      book.weight && typeof book.weight === 'object'
        ? (book.weight as Record<string, unknown>)
        : null;
    if (weight?.weight_aware && weight.weighted_n != null && weight.unweighted_n != null) {
      const shown = formatBaseCount(weight.weighted_n);
      const unweighted = formatBaseCount(weight.unweighted_n);
      const ess = formatBaseCount(weight.kish_effective_base ?? weight.kish_ess);
      line = `Base: ${shown} weighted (unweighted ${unweighted})`;
      if (ess) line = `${line}; Kish effective n = ${ess}`;
    } else if (book.answered_n != null && book.respondent_n != null) {
      line = `Base: answered ${formatBaseCount(book.answered_n)} of ${formatBaseCount(book.respondent_n)}`;
    } else if (book.respondent_n != null) {
      line = `Base: all respondents (${formatBaseCount(book.respondent_n)})`;
    }
  }
  return localiseNote(line, { language: options?.language });
}

/** Question label shown above a live table preview (never a variable code). */
export function tablePreviewTitle(source: unknown, options?: { language?: string }): string {
  if (!source || typeof source !== 'object') return '';
  const book = source as Record<string, unknown>;
  const raw = String(book.title || '').trim();
  if (!raw) return '';
  const stripped = raw.replace(/^Frequency Table:\s*/i, '').trim();
  // Engine titles often embed "Base: answered · … weighted …"; follow the report
  // language the same way footers do (TEN-143 C3).
  return localiseNote(stripped || raw, { language: options?.language });
}

/** Footer under a live table — base, weight, Q018 extras, and letter tests when present. */
export function tablePreviewFootnote(
  source: unknown,
  options: {
    withoutBase?: boolean;
    language?: string;
    customNote?: string | null;
  } = {}
): string {
  if (!source || typeof source !== 'object') return '';
  const book = source as Record<string, unknown>;
  const parts: string[] = [];
  // Build English first, then translate once so figures and data wording stay put.
  // Report table caption includes Figures shown (same clause as how-to-read) so
  // Output language can translate statistic names on the canvas.
  const figures = figuresShownEnglish(book);
  if (figures) parts.push(figures);
  // The page may already carry its own base line; the table does not say it twice.
  const base = options.withoutBase
    ? ''
    : sampleSizeDescriptionText(book, { language: DEFAULT_OUTPUT_LANGUAGE });
  if (base) parts.push(base);
  const weight =
    book.weight && typeof book.weight === 'object'
      ? (book.weight as Record<string, unknown>)
      : null;
  if (weight?.weight_aware) {
    const weightLabel = String(weight.label || weight.column || '').trim();
    parts.push(weightLabel ? `Weight: ${weightLabel}` : 'Weighted');
  }
  const spec =
    book.spec && typeof book.spec === 'object' ? (book.spec as Record<string, unknown>) : null;
  const display = String(book.significance_display ?? spec?.significance_display ?? '')
    .trim()
    .toLowerCase();
  const hasLetters =
    display === 'column_letters' ||
    (display !== 'none' &&
      display !== 'off' &&
      display !== 'cell_comparisons' &&
      Array.isArray(book.letters) &&
      book.letters.length > 0);
  if (hasLetters) {
    const alpha = Number(book.significance_alpha ?? spec?.significance_alpha ?? 0.05);
    const pct = alpha === 0.01 ? '99%' : alpha === 0.1 ? '90%' : '95%';
    parts.push(`Letters: ${pct} vs column`);
  } else if (display === 'cell_comparisons') {
    const alpha = Number(book.significance_alpha ?? spec?.significance_alpha ?? 0.05);
    const pct = alpha === 0.01 ? '99%' : alpha === 0.1 ? '90%' : '95%';
    const mcc = String(book.mcc ?? spec?.multiple_comparison ?? 'fdr')
      .trim()
      .toLowerCase();
    const correction =
      mcc === 'none' ? '' : mcc === 'bonferroni' ? ', Bonferroni-corrected' : ', FDR-corrected';
    parts.push(`Arrows: higher or lower than the total at ${pct}${correction}`);
  }
  const extras = tableFooterExtras(book, { customNote: options.customNote });
  for (const line of tableFooterNoteLines(extras, { stampedNotes: book.footer_notes })) {
    if (line && !parts.includes(line)) parts.push(line);
  }
  const methods = Array.isArray(book.client_methods_notes)
    ? clientMethodsNotes(book.client_methods_notes)
    : clientMethodsNotes(book.methods_notes);
  for (const text of methods) {
    if (text && !parts.includes(text)) parts.push(text);
  }
  return localiseNote(parts.join(' · '), { language: options.language });
}

/** CSS font stack so missing webfonts never fall back to the browser serif default. */
export function cssFontStack(family: string | null | undefined): string {
  const name =
    String(family || DEFAULT_TEXT_STYLE.fontFamily).trim() || DEFAULT_TEXT_STYLE.fontFamily;
  if (/^serif$/i.test(name)) return 'Inter, system-ui, sans-serif';
  if (/^(sans-serif|monospace|system-ui|cursive|fantasy)$/i.test(name)) return name;
  if (/^inter$/i.test(name)) return 'Inter, system-ui, sans-serif';
  if (/system\s*sans/i.test(name)) return 'system-ui, sans-serif';
  if (/times/i.test(name)) return `"${name}", Times, serif`;
  return `"${name}", Inter, system-ui, sans-serif`;
}

/** Gap under a text frame so the next object (table title, commentary) never overlaps. */
const TEXT_STACK_GAP = 0.04;

const TRAILING_BASE_FOOTNOTE_RE =
  /\s+(?:Base\s*:\s*(?:Unweighted,\s*)?n\s*=\s*[\d,]+|Base\s*:\s*[\d,]+(?:\s*\([^)]*\))?|Base\s*:\s*[\d,]+\s+weighted(?:\s*\([^)]*\))?|Unweighted,\s*n\s*=\s*[\d,]+)\s*$/i;

/** Drop a pasted Base / n footer from commentary; live tables already show it. */
export function stripTrailingBaseFootnote(text: string): string {
  let cleaned = String(text || '').trim();
  if (!cleaned) return '';
  let previous = '';
  while (previous !== cleaned) {
    previous = cleaned;
    cleaned = cleaned.replace(TRAILING_BASE_FOOTNOTE_RE, '').trim();
  }
  return cleaned;
}

/** True when Study body is a deck-building ask, not a study brief. */
export function looksLikeDeckRequestBrief(text: string): boolean {
  const brief = String(text || '').trim();
  if (!brief) return false;
  const folded = brief.toLowerCase();
  const markers = [
    'insight slide',
    'insight slides',
    'executive summary',
    'powerpoint',
    '.pptx',
    'client deck',
    'clear narrative',
    'appendix slide',
    'questionnaire appendix',
    'build a report',
    'build a deck',
    'build a presentation',
  ];
  if (markers.some(marker => folded.includes(marker))) return true;
  return /\b(10|fifteen|15)\s+to\s+(15|20)\b/i.test(brief) && /\bslide/i.test(brief);
}

/**
 * Grow a text frame so every paragraph stays inside the painted box (TEN-143 C10 / C11 / L10).
 * Matches canvas chrome: object padding + border (~12pt) and the same wrap as fitText.
 */
export function frameTallEnoughForParagraphs(
  frame: ReportFrame,
  text: string,
  textStyle: TextBoxStyle,
  options?: { minFraction?: number; paragraphs?: TextParagraph[] }
): ReportFrame {
  const sizePt = Math.max(8, Number(textStyle.fontSizePt) || DEFAULT_TEXT_STYLE.fontSizePt);
  const lineSpacing = Math.max(1, Number(textStyle.lineSpacing) || DEFAULT_TEXT_STYLE.lineSpacing);
  // .report-editor-object uses padding 4px + border 1.5px each side.
  const chromePt = 12;
  const widthPt = Math.max(40, frame.w * PAGE_WIDTH_IN * 72 - chromePt);
  const source = String(text || '');
  const wrapped = wrapTextLines(source, sizePt, widthPt, Boolean(textStyle.bold));
  const lineCount = Math.max(1, wrapped.length || source.split(/\n/).length || 1);
  const paras = options?.paragraphs;
  const hasList =
    textStyle.listStyle !== 'none' ||
    textStyle.listIndent > 0 ||
    Boolean(paras?.some(p => p.listStyle !== 'none' || p.listIndent > 0));
  // Spare fraction of a line so the last glyph never sits under the clip edge.
  const heightPt =
    lineCount * sizePt * lineSpacing + chromePt + sizePt * 0.5 + (hasList ? sizePt * 0.35 : 0);
  const needed = Math.min(
    0.85,
    Math.max(options?.minFraction ?? 0, frame.h, heightPt / (PAGE_HEIGHT_IN * 72))
  );
  return needed > frame.h + 0.001 ? { ...frame, h: needed } : frame;
}

function estimateTextHeightFraction(obj: ReportObject): number {
  const text = objectPlainTextForFit(obj);
  if (!text) return obj.frame.h;
  return frameTallEnoughForParagraphs(obj.frame, text, obj.textStyle).h;
}

/**
 * TEN-294: after the frame has grown as far as the page allows, shrink the font
 * (then the caller paints truncated text with a tooltip when still too tall).
 */
function shrinkTextStyleToFrame(obj: ReportObject): void {
  const text = objectPlainTextForFit(obj);
  if (!text) return;
  const { widthPt, heightPt } = frameToPt(obj.frame, {
    pageWidthIn: PAGE_WIDTH_IN,
    pageHeightIn: PAGE_HEIGHT_IN,
  });
  const maxPt = Math.max(8, Number(obj.textStyle.fontSizePt) || DEFAULT_TEXT_STYLE.fontSizePt);
  const fitted = fitText(text, {
    widthPt,
    heightPt,
    maxFontPt: maxPt,
    minFontPt: Math.min(8, maxPt),
    lineSpacing: Number(obj.textStyle.lineSpacing) || DEFAULT_TEXT_STYLE.lineSpacing,
    bold: Boolean(obj.textStyle.bold),
  });
  if (fitted.fontSizePt < maxPt - 0.01) {
    obj.textStyle = { ...obj.textStyle, fontSizePt: fitted.fontSizePt };
  }
}

function objectPlainTextForFit(obj: ReportObject): string {
  if (obj.runs.length) return obj.runs.map(run => run.text).join('');
  return obj.text;
}

function framesOverlapHorizontally(a: ReportFrame, b: ReportFrame): boolean {
  return a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01;
}

function pushObjectsBelow(objects: ReportObject[], source: ReportObject, floorY: number): void {
  for (const other of objects) {
    if (other.id === source.id || other.hidden) continue;
    if (!framesOverlapHorizontally(source.frame, other.frame)) continue;
    if (other.frame.y + other.frame.h <= source.frame.y + 0.005) continue;
    if (other.frame.y >= floorY - 0.001) continue;
    // TEN-299: never Math.min(0.88, floorY) — that crushed every pushed object into
    // one footer strip (top 88%, height 12%). Push to floorY when there is room;
    // otherwise shrink the source so the page stays readable, and leave others put.
    const minH =
      other.kind === 'table' || other.kind === 'chart'
        ? 0.2
        : other.binding?.kind === 'sample_size'
          ? 0.04
          : 0.08;
    const maxY = 0.98 - minH;
    if (floorY > maxY) {
      const maxSourceBottom = maxY - TEXT_STACK_GAP;
      if (maxSourceBottom > source.frame.y + 0.04) {
        source.frame.h = Math.max(0.04, maxSourceBottom - source.frame.y);
      }
      continue;
    }
    const previousY = other.frame.y;
    other.frame.y = floorY;
    if (other.frame.y + other.frame.h > 0.98) {
      other.frame.h = Math.max(minH, 0.98 - other.frame.y);
    }
    // C1: when a table moves, keep its sample-size line under it — never leave the
    // base at the old footer Y while the table sits higher (QA: 92% vs 63%).
    if (other.kind === 'table' || other.kind === 'chart') {
      const delta = other.frame.y - previousY;
      if (Math.abs(delta) > 0.0001) {
        for (const base of objects) {
          if (base.hidden || base.binding?.kind !== 'sample_size') continue;
          if (base.binding.sourceObjectId && base.binding.sourceObjectId !== other.id) continue;
          if (!base.binding.sourceObjectId && base.id === other.id) continue;
          // Unlinked bases follow only when this is the sole table they could cover.
          if (!base.binding.sourceObjectId) {
            const tableCount = objects.filter(
              obj => !obj.hidden && (obj.kind === 'table' || obj.kind === 'chart')
            ).length;
            if (tableCount !== 1) continue;
          }
          base.frame.y += delta;
        }
      }
    }
  }
}

/**
 * Headline + chart must not keep a bare table. Prefer promoting the live grid to a
 * chart (insight decks); otherwise remount the page as Headline + table.
 */
function alignLayoutContentKinds(
  page: ReportDocument['pages'][number],
  objects: ReportObject[]
): string {
  const layout = String(page.layoutId || '').trim();
  if (layout !== 'title_and_content') return layout;
  const liveTables = objects.filter(
    obj => !obj.hidden && obj.kind === 'table' && String(obj.tableSpecId || '').trim()
  );
  const hasChart = objects.some(obj => !obj.hidden && obj.kind === 'chart');
  if (!liveTables.length || hasChart) return layout;
  // Insight section → chart on Headline + chart; everything else → Headline + table.
  const section = String(page.section || '')
    .trim()
    .toLowerCase();
  if (section === 'insights' || section === 'insight') {
    for (const obj of liveTables) {
      obj.kind = 'chart';
    }
    return layout;
  }
  return 'title_only';
}

function fitPageObjects(page: ReportDocument['pages'][number]): ReportDocument['pages'][number] {
  const hasLiveGrid = page.objects.some(
    obj => (obj.kind === 'table' || obj.kind === 'chart') && !obj.hidden
  );
  const section = String(page.section || '')
    .trim()
    .toLowerCase();
  const titleFolded = String(page.title || '')
    .trim()
    .toLowerCase();
  // Opening context page (legacy "Study" or Title section) — never show a deck ask.
  const isOpeningBrief =
    titleFolded === 'study' || section === 'title' || section === 'study' || section === 'context';
  let clearedDeckRequest = false;
  const objects = page.objects.map(obj => {
    const next = {
      ...obj,
      frame: { ...obj.frame },
      runs: obj.runs.map(run => ({ ...run })),
    };
    if (next.kind !== 'text' || next.hidden) return next;
    const plain = objectPlainTextForFit(next);
    // Opening page must never show the chat request that asked for the deck.
    if (isOpeningBrief && looksLikeDeckRequestBrief(plain)) {
      clearedDeckRequest = true;
      next.text = '';
      next.runs = [];
      next.hidden = true;
      return next;
    }
    // Insight / appendix commentary must not repeat the table Base footer.
    if (hasLiveGrid) {
      const cleaned = stripTrailingBaseFootnote(plain);
      if (cleaned !== plain.trim()) {
        next.text = cleaned;
        if (next.runs.length) {
          next.runs = [{ ...next.runs[0]!, text: cleaned }];
        }
      }
    }
    return next;
  });
  if (clearedDeckRequest) {
    // Drop a leftover bare "Study"/"Report" label when the brief was only the ask.
    for (const obj of objects) {
      if (obj.kind !== 'text' || obj.hidden) continue;
      const plain = objectPlainTextForFit(obj).trim().toLowerCase();
      if (!plain || plain === 'study' || plain === 'report') {
        obj.text = '';
        obj.runs = [];
        obj.hidden = true;
      }
    }
  }
  const layoutId = alignLayoutContentKinds(page, objects);
  // Two passes: expanding a title can push commentary, which then needs its own grow.
  for (let pass = 0; pass < 2; pass++) {
    const ordered = [...objects].sort(
      (a, b) => a.frame.y - b.frame.y || a.zIndex - b.zIndex || a.id.localeCompare(b.id)
    );
    for (const obj of ordered) {
      if (obj.kind !== 'text' || obj.hidden) continue;
      const needed = estimateTextHeightFraction(obj);
      // Any shortfall clips the last line under overflow:hidden (TEN-294).
      if (needed > obj.frame.h + 0.0005) {
        obj.frame.h = needed;
      }
      // Always keep a gap under text so wrapped lines never sit on the next frame.
      pushObjectsBelow(objects, obj, obj.frame.y + obj.frame.h + TEXT_STACK_GAP);
    }
  }
  // TEN-294: when the page still cannot hold the copy, shrink (then truncate at paint).
  for (const obj of objects) {
    if (obj.kind !== 'text' || obj.hidden) continue;
    shrinkTextStyleToFrame(obj);
  }
  // C1: text fit may have moved tables; snap every sample-size line back under its table.
  const snapped = snapBaseLinesUnderTables({ ...page, layoutId, objects });
  const fitted = snapped;
  if (!isOpeningBrief) return fitted;
  const hasVisibleText = objects.some(
    obj => obj.kind === 'text' && !obj.hidden && objectPlainTextForFit(obj).trim()
  );
  const hasLiveContent = objects.some(
    obj =>
      !obj.hidden &&
      (obj.kind === 'table' || obj.kind === 'chart') &&
      String(obj.tableSpecId || '').trim()
  );
  // Empty opening brief (chat request cleared, no study brief) — drop from view.
  if (!hasVisibleText && !hasLiveContent) {
    return { ...fitted, hideFromExport: true, hideFromPublish: true };
  }
  return fitted;
}

function isHiddenEmptyOpeningPage(page: ReportPage): boolean {
  const section = String(page.section || '')
    .trim()
    .toLowerCase();
  const titleFolded = String(page.title || '')
    .trim()
    .toLowerCase();
  const isOpening =
    titleFolded === 'study' || section === 'title' || section === 'study' || section === 'context';
  if (!isOpening) return false;
  if (!page.hideFromExport || !page.hideFromPublish) return false;
  const hasVisibleText = page.objects.some(
    obj => obj.kind === 'text' && !obj.hidden && objectPlainTextForFit(obj).trim()
  );
  return !hasVisibleText;
}

/** Expand clipped text frames on one page (first paint); other pages stay as stored. */
export function fitPageTextFrames(
  document: ReportDocument | unknown,
  pageId: string
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages
      .map(page => (page.id === pageId ? fitPageObjects(page) : page))
      .filter(page => !isHiddenEmptyOpeningPage(page)),
  };
}

/** Expand clipped text frames and push overlapping objects down (report editor load). */
export function fitDocumentTextFrames(document: ReportDocument | unknown): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(fitPageObjects).filter(page => !isHiddenEmptyOpeningPage(page)),
  };
}

export function pageNumberText(
  pageIndex: number,
  pageCount: number,
  template?: string | null
): string {
  const pattern = (template || DEFAULT_PAGE_NUMBER_TEMPLATE).trim() || DEFAULT_PAGE_NUMBER_TEMPLATE;
  const n = Math.max(1, Math.floor(pageIndex) + 1);
  const total = Math.max(n, Math.floor(pageCount));
  return pattern
    .replaceAll('{total}', String(total))
    .replaceAll('{n}', String(n))
    .replaceAll('{page}', String(n))
    .replaceAll('{count}', String(total));
}

type BookCellRecord = Record<string, unknown> & {
  _rowLabel: string;
  _rowId: string;
  _colLabel: string;
  _colId: string;
};

function cleanLabel(value: unknown): string {
  return String(value ?? '').trim();
}

function labelLookup(items: unknown, labelKeys: string[]): Map<string, string> {
  const out = new Map<string, string>();
  if (!Array.isArray(items)) return out;
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const id = cleanLabel(item.id);
    const label = labelKeys.map(key => cleanLabel(item[key])).find(Boolean) || '';
    if (id && label) out.set(id, label);
  }
  return out;
}

/**
 * Every table cell with the row and column labels a reader sees. Reads the engine
 * book (flat cells that point at stubs and banner columns by id), the presented
 * book (rows of cells) and the older flat shape that already carries labels.
 */
export function bookCellRecords(source: unknown): BookCellRecord[] {
  if (!source || typeof source !== 'object') return [];
  const book = source as Record<string, unknown>;
  const bannerLabels = labelLookup(book.banner_columns, ['label', 'heading', 'title']);
  const rowLabels = new Map<string, string>();
  if (Array.isArray(book.stubs)) {
    for (const stub of book.stubs) {
      if (stub && typeof stub === 'object') {
        for (const [id, label] of labelLookup((stub as Record<string, unknown>).rows, ['label'])) {
          rowLabels.set(id, label);
        }
      }
    }
  }
  const records: BookCellRecord[] = [];
  const rows = Array.isArray(book.rows) ? book.rows : [];
  for (const rawRow of rows) {
    if (!rawRow || typeof rawRow !== 'object') continue;
    const row = rawRow as Record<string, unknown>;
    if (!Array.isArray(row.cells)) continue;
    for (const rawCell of row.cells) {
      if (!rawCell || typeof rawCell !== 'object') continue;
      const cell = rawCell as Record<string, unknown>;
      const colId = cleanLabel(cell.banner_id || cell.banner_col_id);
      records.push({
        ...cell,
        _rowLabel: cleanLabel(row.label),
        _rowId: cleanLabel(row.id),
        _colLabel: bannerLabels.get(colId) || cleanLabel(cell.banner_label),
        _colId: colId,
      });
    }
  }
  if (records.length) return records;
  const cells = Array.isArray(book.cells) ? book.cells : [];
  for (const raw of cells) {
    if (!raw || typeof raw !== 'object') continue;
    const cell = raw as Record<string, unknown>;
    const rowId = cleanLabel(cell.stub_row_id || cell.stubRowId);
    const colId = cleanLabel(cell.banner_id || cell.banner_col_id || cell.bannerColId);
    records.push({
      ...cell,
      _rowLabel:
        cleanLabel(cell.stub_label || cell.stubLabel || cell.row_label || cell.rowLabel) ||
        rowLabels.get(rowId) ||
        '',
      _rowId: rowId,
      _colLabel:
        cleanLabel(cell.banner_label || cell.bannerLabel || cell.col_label || cell.colLabel) ||
        bannerLabels.get(colId) ||
        '',
      _colId: colId,
    });
  }
  return records;
}

/** Label of the first answer row a reader would quote, from either book shape. Never an id. */
export function firstValueRowLabel(source: unknown): string {
  if (!source || typeof source !== 'object') return '';
  const book = source as Record<string, unknown>;
  const skip = new Set(['header', 'base', 'mean', 'sd', 'net', 'summary']);
  for (const raw of Array.isArray(book.rows) ? book.rows : []) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    if (skip.has(cleanLabel(row.kind).toLowerCase())) continue;
    const label = cleanLabel(row.label);
    if (label) return label;
  }
  for (const stub of Array.isArray(book.stubs) ? book.stubs : []) {
    if (!stub || typeof stub !== 'object') continue;
    for (const raw of Array.isArray((stub as Record<string, unknown>).rows)
      ? ((stub as Record<string, unknown>).rows as unknown[])
      : []) {
      if (!raw || typeof raw !== 'object') continue;
      const row = raw as Record<string, unknown>;
      if (skip.has(cleanLabel(row.kind).toLowerCase())) continue;
      const label = cleanLabel(row.label);
      if (label) return label;
    }
  }
  return '';
}

function isTotalColumn(record: BookCellRecord): boolean {
  return (
    record._colId.toLowerCase() === 'total' ||
    ['total', 'all', 'all respondents'].includes(record._colLabel.toLowerCase())
  );
}

function cellMatches(cell: BookCellRecord, rowKey: string | null, colKey: string | null): boolean {
  const rowCandidates = [
    cell._rowLabel,
    cell._rowId,
    cell.stub_label,
    cell.stubLabel,
    cell.row_label,
    cell.rowLabel,
    cell.stub_row_id,
    cell.stubRowId,
    cell.row,
  ];
  const colCandidates = [
    cell._colLabel,
    cell._colId,
    cell.banner_label,
    cell.bannerLabel,
    cell.col_label,
    cell.colLabel,
    cell.banner_col_id,
    cell.bannerColId,
    cell.column,
    cell.col,
  ];
  const same = (item: unknown, key: string) => cleanLabel(item).toLowerCase() === key.toLowerCase();
  const rowOk = !rowKey || rowCandidates.some(item => same(item, rowKey));
  const colOk = !colKey || colCandidates.some(item => same(item, colKey));
  return Boolean(rowOk && colOk);
}

/** One live cell value by label. With no column named, the Total column answers. */
export function cellValueText(
  source: unknown,
  options: { rowKey?: string | null; colKey?: string | null; stat?: string | null }
): string {
  const records = bookCellRecords(source);
  if (!records.length) return '';
  const wanted =
    String(options.stat || 'percent')
      .trim()
      .toLowerCase() || 'percent';
  const aliases: Record<string, string[]> = {
    percent: ['percent', 'column_percent', 'col_percent', '%'],
    count: ['count', 'n', 'unweighted_n', 'weighted_n'],
    weighted_n: ['weighted_n', 'weighted', 'n_weighted'],
    mean: ['mean', 'average'],
  };
  const keys = aliases[wanted] || [wanted];
  let matched = records.filter(cell =>
    cellMatches(cell, options.rowKey || null, options.colKey || null)
  );
  if (!options.colKey) {
    const totals = matched.filter(isTotalColumn);
    if (totals.length) matched = totals;
  }
  for (const cell of matched) {
    for (const key of keys) {
      if (cell[key] == null) continue;
      const value = cell[key];
      const number = Number(value);
      if (!Number.isFinite(number)) {
        const text = String(value).trim();
        return text;
      }
      if (wanted === 'percent' || wanted === '%') {
        const shown = number.toFixed(1).replace(/\.0$/, '');
        return `${shown}%`;
      }
      if (Math.abs(number - Math.round(number)) < 1e-9) {
        return Math.round(number).toLocaleString('en-GB');
      }
      return number.toFixed(2).replace(/\.?0+$/, '');
    }
  }
  return '';
}

/** Fingerprint of the numbers a commentary or live text was written against; covers every cell. */
export function sourceFingerprint(source: unknown): string {
  if (!source || typeof source !== 'object') return '';
  const book = source as Record<string, unknown>;
  const parts: string[] = [];
  const label = String(book.base_label || '').trim();
  if (label) parts.push(`base:${label}`);
  const weight =
    book.weight && typeof book.weight === 'object'
      ? (book.weight as Record<string, unknown>)
      : null;
  if (weight) {
    for (const key of ['weighted_n', 'unweighted_n', 'kish_effective_base', 'kish_ess'] as const) {
      if (weight[key] != null) parts.push(`${key}:${String(weight[key])}`);
    }
  }
  for (const cell of bookCellRecords(book)) {
    parts.push(
      [
        cell._rowLabel,
        cell._colLabel,
        ...['percent', 'count', 'weighted_n', 'unweighted_n', 'mean'].map(key =>
          cell[key] == null ? '' : String(cell[key])
        ),
      ].join('|')
    );
  }
  return parts.join(';');
}

/** Map every id a binding can point at (spec, run, pin) to its table book. */
export function sourcesFromBooks(
  books: Array<Record<string, unknown> | null | undefined>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const book of books) {
    if (!book || typeof book !== 'object') continue;
    const spec =
      book.spec && typeof book.spec === 'object' ? (book.spec as Record<string, unknown>) : {};
    for (const key of [
      book.spec_id,
      book.table_spec_id,
      spec.id,
      book.run_id,
      book.runId,
      book.pin_id,
      book.pinId,
    ]) {
      const id = cleanLabel(key);
      if (id && !(id in out)) out[id] = book;
    }
  }
  return out;
}

/**
 * One authoritative key for a live-value binding (TEN-149 C3): the saved table
 * id when present. Placement / run / pin ids are secondary and must not win when
 * they disagree with tableSpecId (QA: hover T6 vs From T3 vs Binding T1).
 */
export function canonicalLiveTableSpecId(binding: TextBinding | null | undefined): string {
  return cleanLabel(binding?.tableSpecId);
}

function lookupLiveSource(
  binding: TextBinding,
  pageObjects: ReportObject[],
  sources: Record<string, unknown>
): unknown {
  const specId = canonicalLiveTableSpecId(binding);
  // Saved-table bindings recompute only through that id — never a stale placement
  // runId / sourceObjectId that points at a different table on the page.
  if (specId && Object.prototype.hasOwnProperty.call(sources, specId)) {
    return sources[specId];
  }
  if (specId) {
    // Spec known but book not loaded yet (or gone). Do not fall through to a
    // mismatched placement id and paint the wrong table's number.
    return undefined;
  }
  const keys: string[] = [];
  for (const key of [binding.runId, binding.pinId, binding.sourceObjectId]) {
    if (key) keys.push(key);
  }
  if (binding.sourceObjectId) {
    const linked = pageObjects.find(obj => obj.id === binding.sourceObjectId);
    if (linked) {
      for (const key of [linked.runId, linked.pinId, linked.tableSpecId, linked.id]) {
        if (key) keys.push(key);
      }
    }
  }
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(sources, key)) return sources[key];
  }
  return undefined;
}

/**
 * Heal placement / run / pin ids so they match the binding's tableSpecId.
 * Drops conflicting ids that pointed at another table (TEN-149 C3).
 */
export function healLiveBindingLinks(binding: TextBinding, tables: ReportObject[]): TextBinding {
  const specId = canonicalLiveTableSpecId(binding);
  if (!specId) return binding;
  // Several tables on a page can share one saved-table id. Keep the object this
  // binding already points at when that object still reads the same table.
  const current = binding.sourceObjectId
    ? tables.find(obj => obj.id === binding.sourceObjectId && obj.kind === 'table')
    : undefined;
  const linked =
    current && cleanLabel(current.tableSpecId) === specId
      ? current
      : tables.find(obj => obj.kind === 'table' && cleanLabel(obj.tableSpecId) === specId);
  if (!linked) {
    if (!binding.sourceObjectId && !binding.runId && !binding.pinId) return binding;
    return {
      ...binding,
      sourceObjectId: null,
      runId: null,
      pinId: null,
    };
  }
  const nextSource = linked.id;
  const nextRun = linked.runId || null;
  const nextPin = linked.pinId || null;
  if (
    binding.sourceObjectId === nextSource &&
    (binding.runId || null) === nextRun &&
    (binding.pinId || null) === nextPin
  ) {
    return binding;
  }
  return {
    ...binding,
    sourceObjectId: nextSource,
    runId: nextRun,
    pinId: nextPin,
  };
}

export function resolveBindingText(
  binding: TextBinding | null | undefined,
  options?: {
    source?: unknown;
    pageIndex?: number;
    pageCount?: number;
    language?: string;
  }
): string {
  if (!binding) return '';
  if (binding.kind === 'page_number') {
    return pageNumberText(options?.pageIndex ?? 0, options?.pageCount ?? 1, binding.template);
  }
  if (binding.kind === 'sample_size') {
    return sampleSizeDescriptionText(options?.source, { language: options?.language });
  }
  if (binding.kind === 'cell') {
    const value = cellValueText(options?.source, {
      rowKey: binding.rowKey,
      colKey: binding.colKey,
      stat: binding.stat,
    });
    if (!value) return '';
    return `${binding.prefix || ''}${value}${binding.suffix || ''}`;
  }
  if (binding.kind === 'calc') {
    const value = resolveCalcOnBook(options?.source, {
      fn: binding.stat || 'sum',
      cells: decodeCalcCells(binding.template),
      stat: null,
    });
    if (!value) return '';
    return `${binding.prefix || ''}${value}${binding.suffix || ''}`;
  }
  return '';
}

function textBindingForApi(binding: TextBinding | null): Record<string, unknown> | null {
  if (!binding) return null;
  return {
    kind: binding.kind,
    source_object_id: binding.sourceObjectId,
    run_id: binding.runId,
    pin_id: binding.pinId,
    table_spec_id: binding.tableSpecId,
    row_key: binding.rowKey,
    col_key: binding.colKey,
    stat: binding.stat,
    template: binding.template,
    prefix: binding.prefix,
    suffix: binding.suffix,
    stale: binding.stale,
    reason: binding.reason,
    auto: binding.auto,
    fingerprint: binding.fingerprint,
  };
}

export function normalizeTextRun(raw: unknown): TextRun | null {
  if (raw == null) return null;
  if (typeof raw !== 'object') {
    const text = String(raw);
    return text
      ? {
          text,
          bold: false,
          italic: false,
          underline: false,
          strikethrough: false,
          color: null,
          fontFamily: null,
          fontSizePt: null,
          href: null,
          binding: null,
        }
      : null;
  }
  const source = raw as Record<string, unknown>;
  const text = String(source.text || '');
  if (!text) return null;
  const hrefRaw = source.href ?? source.link ?? source.url;
  const href = hrefRaw ? String(hrefRaw).trim() || null : null;
  const sizeRaw = source.font_size_pt ?? source.fontSizePt ?? source.font_size ?? source.fontSize;
  let fontSizePt: number | null = null;
  if (sizeRaw != null) {
    const size = coercePositiveNumber(sizeRaw, 0, 0);
    fontSizePt = size > 0 ? size : null;
  }
  const fontRaw = source.font_family ?? source.fontFamily;
  const colorRaw = source.color ?? source.colour;
  return {
    text,
    bold: Boolean(source.bold),
    italic: Boolean(source.italic),
    underline: Boolean(source.underline),
    strikethrough: Boolean(
      source.strikethrough !== undefined ? source.strikethrough : source.strike
    ),
    color: colorRaw ? coerceHexColor(colorRaw, '') || null : null,
    fontFamily: fontRaw ? String(fontRaw).trim() || null : null,
    fontSizePt,
    href,
    binding: normalizeTextBinding(source.binding || source.live || source.dynamic),
  };
}

export function normalizeTextRuns(raw: unknown): TextRun[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeTextRun).filter((run): run is TextRun => Boolean(run));
}

export function textFromRuns(runs: TextRun[]): string {
  return runs.map(run => run.text).join('');
}

function sameRunFormat(a: TextRun, b: TextRun): boolean {
  if (a.binding || b.binding) return false;
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.underline === b.underline &&
    a.strikethrough === b.strikethrough &&
    a.color === b.color &&
    a.fontFamily === b.fontFamily &&
    a.fontSizePt === b.fontSizePt &&
    a.href === b.href
  );
}

/** Join neighbouring runs that look the same and drop empty ones. */
export function mergeTextRuns(runs: TextRun[]): TextRun[] {
  const out: TextRun[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const last = out[out.length - 1];
    if (last && sameRunFormat(last, run))
      out[out.length - 1] = { ...last, text: last.text + run.text };
    else out.push(run);
  }
  return out;
}

/**
 * Keep word gaps around mid-sentence live chips (TEN-149 C3):
 * "Top"+"14.2%"+"two" → spaces, without inventing gaps inside symbols.
 */
export function ensureLiveRunWordGaps(runs: TextRun[]): TextRun[] {
  if (!runs.length) return runs;
  const out = runs.map(run => ({ ...run }));
  for (let i = 0; i < out.length; i += 1) {
    if (!out[i].binding) continue;
    const prev = i > 0 ? out[i - 1] : null;
    const next = i < out.length - 1 ? out[i + 1] : null;
    if (
      prev &&
      !prev.binding &&
      /\w$/.test(prev.text) &&
      /^\d/.test(out[i].text) &&
      !/\s$/.test(prev.text)
    ) {
      out[i - 1] = { ...prev, text: `${prev.text} ` };
    }
    if (
      next &&
      !next.binding &&
      /%$/.test(out[i].text) &&
      /^\w/.test(next.text) &&
      !/^\s/.test(next.text)
    ) {
      out[i + 1] = { ...next, text: ` ${next.text}` };
    }
  }
  return out;
}

/** Cut runs into [start, end) pieces, keeping each piece's own marks. */
function sliceRuns(runs: TextRun[], start: number, end: number): TextRun[] {
  const out: TextRun[] = [];
  let at = 0;
  for (const run of runs) {
    const from = Math.max(start, at);
    const to = Math.min(end, at + run.text.length);
    if (to > from) out.push({ ...run, text: run.text.slice(from - at, to - at) });
    at += run.text.length;
  }
  return out;
}

/**
 * The runs of a text box as a plain list. A box with no runs is one run in the box's own
 * style, so a link or mark can be set on part of it.
 */
export function runsForText(text: string, runs: TextRun[], style: TextBoxStyle): TextRun[] {
  if (runs.length) return runs;
  if (!text) return [];
  return [
    {
      text,
      bold: style.bold,
      italic: style.italic,
      underline: style.underline,
      strikethrough: style.strikethrough,
      color: style.color,
      fontFamily: style.fontFamily,
      fontSizePt: style.fontSizePt,
      href: null,
      binding: null,
    },
  ];
}

/**
 * Put a link on the characters [start, end) of the text, or take it off with `null`.
 * Words outside the range keep whatever link they had. A range that is empty or
 * outside the text changes nothing.
 */
export function setRunsHref(
  runs: TextRun[],
  start: number,
  end: number,
  href: string | null
): TextRun[] {
  const total = textFromRuns(runs).length;
  const from = Math.max(0, Math.min(start, end));
  const to = Math.min(total, Math.max(start, end));
  if (to <= from) return runs;
  const next = href ? String(href).trim() || null : null;
  const middle = sliceRuns(runs, from, to).map(run => (run.binding ? run : { ...run, href: next }));
  return mergeTextRuns([...sliceRuns(runs, 0, from), ...middle, ...sliceRuns(runs, to, total)]);
}

/**
 * Put a live binding on [start, end) of the runs, or insert at a caret when start === end.
 * Neighbouring words keep their marks; the live run has no link of its own.
 */
export function setRunsLiveBinding(
  runs: TextRun[],
  start: number,
  end: number,
  binding: TextBinding | null,
  displayText: string,
  style: TextBoxStyle
): TextRun[] {
  const total = textFromRuns(runs).length;
  const from = Math.max(0, Math.min(Math.max(0, start), Math.max(0, end), total));
  const to = Math.max(from, Math.min(Math.max(start, end), total));
  const head = sliceRuns(runs, 0, from);
  const tail = sliceRuns(runs, to, total);
  const model =
    head[head.length - 1] ||
    (to > from ? sliceRuns(runs, from, to)[0] : null) ||
    tail[0] ||
    runsForText(displayText || '—', [], style)[0];
  if (!model) return runs;
  const shown = String(displayText || '').trim() || '—';
  if (!binding) {
    const plain: TextRun = { ...model, text: shown, href: null, binding: null };
    return mergeTextRuns([...head, plain, ...tail]);
  }
  const live: TextRun = {
    ...model,
    text: shown,
    href: null,
    binding,
    color: model.color || '#1E6B58',
    bold: true,
  };
  return mergeTextRuns([...head, live, ...tail]);
}

/** The link shared by every character in [start, end), or '' when they differ or have none. */
export function hrefOfRange(runs: TextRun[], start: number, end: number): string {
  const pieces = sliceRuns(runs, Math.min(start, end), Math.max(start, end));
  if (!pieces.length) return '';
  const first = pieces[0].href || '';
  return pieces.every(piece => (piece.href || '') === first) ? first : '';
}

/**
 * Carry the existing runs over to edited text. Words before and after the edit keep their
 * marks and links; new words take the marks of the word they were typed into, without its link.
 */
export function replaceRunsText(runs: TextRun[], next: string): TextRun[] {
  const before = textFromRuns(runs);
  if (before === next) return runs;
  if (!next) return [];
  if (!runs.length) return runs;
  let prefix = 0;
  const limit = Math.min(before.length, next.length);
  while (prefix < limit && before[prefix] === next[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < limit - prefix &&
    before[before.length - 1 - suffix] === next[next.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const middleText = next.slice(prefix, next.length - suffix);
  const head = sliceRuns(runs, 0, prefix);
  const tail = sliceRuns(runs, before.length - suffix, before.length);
  const model = head[head.length - 1] || sliceRuns(runs, prefix, before.length)[0] || runs[0];
  const middle: TextRun[] = middleText
    ? [{ ...model, text: middleText, href: null, binding: null }]
    : [];
  return mergeTextRuns([...head, ...middle, ...tail]);
}

export function normalizeDefaultLabels(raw: unknown): DefaultLabels {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const net = String(source.net ?? source.NET ?? DEFAULT_LABELS.net).trim() || DEFAULT_LABELS.net;
  const total =
    String(source.total ?? source.Total ?? DEFAULT_LABELS.total).trim() || DEFAULT_LABELS.total;
  return { net, total };
}

export function applyDefaultLabels(label: unknown, defaults: unknown): string {
  const text = String(label || '');
  const labels = normalizeDefaultLabels(defaults);
  const stripped = text.trim();
  if (stripped.toUpperCase() === 'NET') return labels.net;
  if (stripped === 'Total') return labels.total;
  if (stripped.toUpperCase().startsWith('NET ') && labels.net !== 'NET') {
    return `${labels.net} ${stripped.slice(4)}`;
  }
  return text;
}

function normalizeObject(raw: unknown, layoutId: string): ReportObject | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const kind = String(source.kind || source.type || '')
    .trim()
    .toLowerCase() as ReportObjectKind;
  if (!OBJECT_KINDS.has(kind)) return null;
  const slotId = String(source.slot_id || source.slotId || '').trim() || null;
  let frame =
    kind === 'text'
      ? normalizeTextFrame(source.frame || source.box)
      : normalizeFrame(source.frame || source.box);
  if (slotId && !(source.frame || source.box)) {
    const slotted = frameForSlot(layoutId, slotId);
    if (slotted) frame = kind === 'text' ? normalizeTextFrame(slotted) : slotted;
  }
  const nested =
    source.source && typeof source.source === 'object'
      ? (source.source as Record<string, unknown>)
      : {};
  const runId =
    String(source.run_id || source.runId || nested.run_id || nested.runId || '').trim() || null;
  const pinId =
    String(source.pin_id || source.pinId || nested.pin_id || nested.pinId || '').trim() || null;
  const tableSpecId =
    String(
      source.table_spec_id || source.tableSpecId || nested.table_spec_id || nested.tableSpecId || ''
    ).trim() || null;
  const shapeType =
    kind === 'shape'
      ? normalizeShapeType(source.shape_type || source.shapeType || source.shape) || 'rectangle'
      : null;
  const imageUrl =
    kind === 'image' ? String(source.image_url || source.imageUrl || '').trim() || null : null;
  const runs = normalizeTextRuns(source.runs || source.text_runs || source.textRuns);
  // Keep author spaces on every keystroke. Trim only when deciding the field is
  // empty so a trailing space after a word is not eaten before the next letter
  // (inspector Content would otherwise glue words: "Top two" → "Toptwo").
  let text = String(source.text ?? '');
  if (runs.length && !text.trim()) text = textFromRuns(runs);
  const textStyle = normalizeTextStyle(source.text_style || source.textStyle || source.style);
  const explicitParagraphs = Array.isArray(source.paragraphs)
    ? source.paragraphs
    : Array.isArray(source.text_paragraphs)
      ? source.text_paragraphs
      : Array.isArray(source.textParagraphs)
        ? source.textParagraphs
        : null;
  let paragraphs = normalizeTextParagraphsLocal(explicitParagraphs, text, textStyle);
  if (explicitParagraphs != null) {
    const joined = paragraphs.map(p => p.text).join('\n');
    // Prefer live text when it diverged (refresh updates text without paragraphs).
    if (text.trim() && joined.trim() !== text.trim()) {
      paragraphs = normalizeTextParagraphsLocal(null, text, textStyle);
    } else {
      text = joined;
    }
  }
  const tableStyle = normalizeTableStyle(source.table_style || source.tableStyle);
  const tableRules = normalizeTableRules(source.table_rules || source.tableRules || source.rules);
  const tableEdits = normalizeTableEdits(source.table_edits || source.tableEdits || source.edits);
  const binding = normalizeTextBinding(source.binding || source.live || source.dynamic);
  const chartType =
    kind === 'chart'
      ? normalizeSlidesChartType(source.chart_type ?? source.chartType ?? source.pptx_chart)
      : null;
  const chartPalette =
    kind === 'chart'
      ? normalizeSlidesChartPalette(source.chart_palette ?? source.chartPalette)
      : null;
  return {
    id: String(source.id || '').trim() || newId('obj'),
    kind,
    frame,
    zIndex: Number.isFinite(Number(source.z_index ?? source.zIndex))
      ? Number(source.z_index ?? source.zIndex)
      : 0,
    hidden: Boolean(source.hidden),
    slotId,
    text,
    textStyle,
    paragraphs,
    runs,
    binding,
    shapeType,
    imageUrl,
    runId,
    pinId,
    tableSpecId,
    tableStyle: kind === 'table' ? tableStyle : normalizeTableStyle({}),
    tableRules: kind === 'table' ? tableRules : [],
    tableEdits: kind === 'table' ? tableEdits : normalizeTableEdits({}),
    tableNote:
      kind === 'table'
        ? String(source.table_note ?? source.tableNote ?? source.custom_note ?? '').trim()
        : '',
    outputLanguage:
      kind === 'table'
        ? normalizeOutputLanguage(source.output_language ?? source.outputLanguage, true)
        : '',
    chartType,
    chartPalette,
    keepLive: source.keep_live !== false && source.keepLive !== false,
  };
}

function normalizePage(raw: unknown): ReportPage | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  let layoutId = String(source.layout_id || source.layoutId || 'title_and_content').trim();
  if (!getPageLayout(layoutId)) layoutId = 'title_and_content';
  const objects = (
    Array.isArray(source.objects) ? source.objects : Array.isArray(source.items) ? source.items : []
  )
    .map(item => normalizeObject(item, layoutId))
    .filter((item): item is ReportObject => Boolean(item))
    .sort((a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id));
  let title = String(source.title || '').trim();
  if (!title) {
    const text = objects.find(item => item.kind === 'text' && item.text);
    title = text?.text || 'Untitled page';
  }
  return {
    id: String(source.id || '').trim() || newId('page'),
    title,
    layoutId,
    section: String(source.section || '').trim() || null,
    objects,
    hideFromExport: Boolean(source.hide_from_export ?? source.hideFromExport),
    hideFromPublish: Boolean(source.hide_from_publish ?? source.hideFromPublish),
  };
}

function normalizeSavedPageTemplate(raw: unknown): SavedPageTemplate | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const template = pageAsTemplate(source);
  const name =
    String(source.name || source.label || template.title || '').trim() || 'Page template';
  return {
    ...template,
    id: String(source.id || '').trim() || newId('tpl'),
    name,
  };
}

/** Remint colliding page / object ids so React list keys stay unique. */
function ensureUniquePageIds(pages: ReportPage[]): ReportPage[] {
  const seenPages = new Set<string>();
  return pages.map(page => {
    let pageId = String(page.id || '').trim() || newId('page');
    if (seenPages.has(pageId)) pageId = newId('page');
    seenPages.add(pageId);
    const seenObjects = new Set<string>();
    const objects = page.objects.map(obj => {
      let objectId = String(obj.id || '').trim() || newId('obj');
      if (seenObjects.has(objectId)) objectId = newId('obj');
      seenObjects.add(objectId);
      return { ...obj, id: objectId };
    });
    return { ...page, id: pageId, objects };
  });
}

export function normalizeReportDocument(raw: unknown): ReportDocument {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const pages = ensureUniquePageIds(
    (Array.isArray(source.pages) ? source.pages : [])
      .map(normalizePage)
      .filter((page): page is ReportPage => Boolean(page))
  );
  const templatesRaw = source.page_templates ?? source.pageTemplates ?? [];
  const pageTemplates = (Array.isArray(templatesRaw) ? templatesRaw : [])
    .map(normalizeSavedPageTemplate)
    .filter((item): item is SavedPageTemplate => Boolean(item));
  const pageSize = normalizePageSize({
    aspect: source.aspect ?? source.page_aspect ?? source.pageAspect,
    page_width_in: source.page_width_in ?? source.pageWidthIn,
    page_height_in: source.page_height_in ?? source.pageHeightIn,
  });
  return {
    pageWidthIn: pageSize.pageWidthIn,
    pageHeightIn: pageSize.pageHeightIn,
    aspect: pageSize.aspect,
    defaultLabels: normalizeDefaultLabels(source.default_labels || source.defaultLabels),
    outputLanguage: normalizeOutputLanguage(source.output_language ?? source.outputLanguage),
    pageFooter: normalizePageFooter(source.page_footer ?? source.pageFooter),
    theme: normalizeReportTheme(source.theme ?? source.reportTheme ?? source.report_theme),
    pageTemplates,
    pages,
  };
}

/** Switch the whole report between widescreen 16:9 and standard 4:3. */
export function setDocumentPageSize(
  document: ReportDocument | unknown,
  aspect: PageAspectId | string
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const pageSize = normalizePageSize(aspect);
  if (
    doc.aspect === pageSize.aspect &&
    doc.pageWidthIn === pageSize.pageWidthIn &&
    doc.pageHeightIn === pageSize.pageHeightIn
  ) {
    return doc;
  }
  return {
    ...doc,
    aspect: pageSize.aspect,
    pageWidthIn: pageSize.pageWidthIn,
    pageHeightIn: pageSize.pageHeightIn,
  };
}

export function normalizePageFooter(raw: unknown): PageFooter {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    baseLine: Boolean(source.base_line ?? source.baseLine),
    pageNumbers: Boolean(source.page_numbers ?? source.pageNumbers),
    pageNumberTemplate:
      String(source.page_number_template ?? source.pageNumberTemplate ?? '').trim() ||
      DEFAULT_PAGE_NUMBER_TEMPLATE,
  };
}

export function setDocumentTheme(
  document: ReportDocument | unknown,
  theme: ReportTheme | unknown
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return { ...doc, theme: normalizeReportTheme(theme) };
}

export function savePageAsTemplate(
  document: ReportDocument | unknown,
  pageId: string,
  name?: string
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const page = doc.pages.find(item => item.id === String(pageId));
  if (!page) return doc;
  const template = pageAsTemplate(page);
  const label = String(name || page.title || '').trim() || 'Page template';
  const saved: SavedPageTemplate = {
    ...template,
    id: newId('tpl'),
    name: label,
    title: label,
  };
  return { ...doc, pageTemplates: [...doc.pageTemplates, saved] };
}

const BASE_CHART_LABEL =
  /^(weighted\s+base|unweighted\s+base|effective\s+base(?:\s*\(kish\))?|base\s*\(n\)|base\s*:?|deff|kish(?:\s+effective(?:\s+(?:base|n))?)?)$/i;
const DEFF_LABEL = /^deff$/i;
const TABLE_SLIDE_OPS =
  /^(correlation|correlations|partial_correlation|canonical_correlation|spearman|pearson|kendall|ttest|ttest_indep|ttest_paired|mann_whitney|mann_whitney_u|wilcoxon|kruskal|anova|anova_oneway|anova_twoway|chi_square|chi_square_goodness|regression|linear_regression|logistic_regression|reliability|factor|pca|canonical)$/i;
const GENERIC_ANALYSIS_TITLE =
  /^(bivariate\s+correlations?|(pearson|spearman|kendall)\s+correlations?|partial\s+correlation|canonical\s+correlations?|frequencies?|frequency\s+table|descriptives?|custom\s+tables?|crosstab|banner|one-?way\s+anova|two-?way\s+anova|independent-?samples?\s+t\s*test|paired-?samples?\s+t\s*test|mann-?whitney(?:\s+u)?|chi-?square|linear\s+regression|reliability(?:\s+analysis)?|analysis)$/i;

function isBaseChartLabel(label: string): boolean {
  return BASE_CHART_LABEL.test(label.trim());
}

/** Prefer a finding sentence over a generic analysis-type title on the slide. */
export function pinFindingHeadline(pin: PinLike): string {
  const headline = String(pin.headline || pin.title || '').trim();
  const support = String(pin.support || '').trim();
  if (headline && !GENERIC_ANALYSIS_TITLE.test(headline)) return headline;
  if (support) {
    const first = support.split(/(?<=[.!?])\s+/)[0]?.trim() || '';
    if (first && !GENERIC_ANALYSIS_TITLE.test(first)) return first;
  }
  return headline || support;
}

function isDeffLabel(label: string): boolean {
  return DEFF_LABEL.test(label.trim());
}

function pinForcesTableSlide(pin: PinLike): boolean {
  const op = String(pin.op || pin.analysis_type || pin.analysisType || '').trim();
  return TABLE_SLIDE_OPS.test(op);
}

function formatPinPeople(percent: number): string {
  const abs = Math.abs(percent);
  if (abs >= 1_000_000) {
    const millions = percent / 1_000_000;
    const places = abs >= 10_000_000 ? 1 : 2;
    return `${millions.toFixed(places).replace(/\.?0+$/, '')}m`;
  }
  if (abs >= 10_000) return `${Math.round(percent / 1000).toLocaleString('en-GB')}k`;
  return Math.round(percent).toLocaleString('en-GB');
}

function clientFooterFromPinBars(bars: PinLike['bars']): string {
  let weighted: number | null = null;
  let unweighted: number | null = null;
  for (const bar of bars || []) {
    const label = String(bar?.label || '').trim();
    if (!label || !isBaseChartLabel(label) || isDeffLabel(label)) continue;
    const percent = Number(bar?.percent);
    if (!Number.isFinite(percent)) continue;
    const folded = label.toLowerCase();
    if (folded.startsWith('weighted')) weighted = percent;
    else if (folded.startsWith('unweighted') || folded === 'base (n)' || folded === 'base')
      unweighted = percent;
  }
  if (unweighted == null && weighted == null) return '';
  const bits: string[] = [];
  if (unweighted != null) bits.push(`n = ${Math.round(unweighted).toLocaleString('en-GB')}`);
  if (weighted != null) bits.push(`weighted ${formatPinPeople(weighted)}`);
  return bits.length ? `Base: ${bits.join(', ')}` : '';
}

function sanitizePinBars(bars: PinLike['bars']): {
  chartBars: { label: string; percent: number }[];
  baseFooter: string;
} {
  const chartBars: { label: string; percent: number }[] = [];
  for (const bar of bars || []) {
    const label = String(bar?.label || '').trim();
    if (!label) continue;
    const percent = Number(bar?.percent);
    if (!Number.isFinite(percent)) continue;
    if (isBaseChartLabel(label)) continue;
    chartBars.push({ label, percent: Math.round(percent * 10) / 10 });
  }
  return { chartBars, baseFooter: clientFooterFromPinBars(bars) };
}

/** Compact share-bar row as a page fraction (matches API SHARE_BAR_PAGE_FRAC). */
export const SHARE_BAR_PAGE_FRAC = 0.045;
const CHART_TABLE_GAP = 0.04;
const CHART_MIN_H = 0.18;
const TABLE_MIN_H = 0.18;

/**
 * Split the content slot so every share bar stays on the slide (TEN-279 C4).
 * The old fixed 48% chart height clipped after ~4 bars under overflow:hidden.
 */
export function chartAndTableFrames(
  content: { x: number; y: number; w: number; h: number },
  options?: { nBars?: number; hasCurve?: boolean; hasFooter?: boolean }
): {
  chart: { x: number; y: number; w: number; h: number };
  table: { x: number; y: number; w: number; h: number };
} {
  const x = Number(content.x) || 0.06;
  const y = Number(content.y) || 0.22;
  const w = Number(content.w) || 0.88;
  const h = Number(content.h) || 0.68;
  const nBars = Math.max(0, Math.floor(Number(options?.nBars) || 0));
  const footerReserve = options?.hasFooter ? 0.08 : 0;
  const usable = Math.max(CHART_MIN_H + TABLE_MIN_H, h - CHART_TABLE_GAP - footerReserve);
  let chartH: number;
  if (options?.hasCurve || nBars <= 0) {
    chartH = Math.max(CHART_MIN_H, usable * 0.48);
  } else {
    const needed = Math.max(CHART_MIN_H, nBars * SHARE_BAR_PAGE_FRAC + 0.02);
    chartH = Math.max(CHART_MIN_H, Math.min(needed, usable - TABLE_MIN_H));
  }
  let tableH = Math.max(TABLE_MIN_H, usable - chartH);
  const overflow = chartH + CHART_TABLE_GAP + tableH + footerReserve - h;
  if (overflow > 0) tableH = Math.max(TABLE_MIN_H, tableH - overflow);
  return {
    chart: { x, y, w, h: chartH },
    table: { x, y: y + chartH + CHART_TABLE_GAP, w, h: tableH },
  };
}

export type PinLike = {
  id?: string;
  runId?: string;
  run_id?: string;
  headline?: string;
  title?: string;
  support?: string;
  bars?: { label?: string; percent?: number }[];
  curveChart?: CardReportCurveChart | null;
  curve_chart?: CardReportCurveChart | null;
  baseFooter?: string;
  base_footer?: string;
  deck?: boolean;
  keepLive?: boolean;
  keep_live?: boolean;
  afterId?: string;
  after_id?: string;
  op?: string;
  analysis_type?: string;
  analysisType?: string;
};

type PinPageContentKind = ReportObjectKind | 'chart_and_table';

function pinHasCurveChart(pin: PinLike): boolean {
  const chart = pin.curveChart || pin.curve_chart;
  return Boolean(chart && Array.isArray(chart.series) && chart.series.length);
}

/** Chart when the pin has share bars; otherwise a live table for a run; else finding text. */
export function pinPagePlan(pin: PinLike): {
  layoutId: string;
  contentKind: PinPageContentKind;
  contentText: string;
} {
  const support = String(pin.support || '').trim();
  const { chartBars } = sanitizePinBars(pin.bars);
  const hasCurve = pinHasCurveChart(pin);
  const hasChart = (chartBars.length > 0 || hasCurve) && !pinForcesTableSlide(pin);
  const runId = String(pin.run_id || pin.runId || '').trim();
  const op = String(pin.op || pin.analysis_type || pin.analysisType || '').trim();
  if (hasChart && runId && cardWantsChartAndTable(op)) {
    return {
      layoutId: 'title_and_content',
      contentKind: 'chart_and_table',
      contentText: '',
    };
  }
  if (hasChart) {
    return { layoutId: 'title_and_content', contentKind: 'chart', contentText: '' };
  }
  if (runId) {
    // Headline + table — the editor loads this run's table, not another finding's prose.
    return { layoutId: 'title_only', contentKind: 'table', contentText: '' };
  }
  return { layoutId: 'title_and_content', contentKind: 'text', contentText: support };
}

function pinObjectShell(
  pin: PinLike,
  options: {
    kind: ReportObjectKind;
    slotId: string | null;
    layoutId: string;
    text: string;
    zIndex: number;
    frame?: { x: number; y: number; w: number; h: number };
    textStyle?: Partial<typeof DEFAULT_TEXT_STYLE>;
  }
): ReportObject {
  const pinId = String(pin.id || '').trim() || newId('pin');
  const runId = String(pin.run_id || pin.runId || '').trim() || null;
  const keepLive = pin.keep_live !== false && pin.keepLive !== false;
  const frame =
    options.frame ||
    (options.slotId ? frameForSlot(options.layoutId, options.slotId) : null) ||
    normalizeFrame(null);
  return {
    id: newId('obj'),
    kind: options.kind,
    slotId: options.slotId,
    frame,
    zIndex: options.zIndex,
    hidden: false,
    text: options.text,
    textStyle: {
      ...DEFAULT_TEXT_STYLE,
      ...(options.slotId === 'title' ? { fontSizePt: 28, bold: true } : {}),
      ...(options.textStyle || {}),
    },
    runs: [],
    binding: null,
    shapeType: null,
    imageUrl: null,
    runId,
    pinId,
    tableSpecId: null,
    tableStyle: normalizeTableStyle({}),
    tableRules: [],
    tableEdits: normalizeTableEdits({}),
    tableNote: '',
    keepLive,
  };
}

/** One slide for a report pin: finding on the title, chart/table/finding body in content. */
export function pageFromPin(pin: PinLike, options?: { pageId?: string }): ReportPage | null {
  const headline = pinFindingHeadline(pin);
  if (!headline) return null;
  const plan = pinPagePlan(pin);
  const { baseFooter: fromBars } = sanitizePinBars(pin.bars);
  const baseFooter = fromBars || String(pin.baseFooter || pin.base_footer || '').trim();
  const chartType = pinHasCurveChart(pin) ? 'line' : null;

  if (plan.contentKind === 'chart_and_table') {
    // Card families keep the chart above the labelled table (TEN-96 C7 / TEN-279 C4).
    const content =
      frameForSlot(plan.layoutId, 'content') || ({ x: 0.06, y: 0.22, w: 0.88, h: 0.68 } as const);
    const { chartBars } = sanitizePinBars(pin.bars);
    const frames = chartAndTableFrames(
      {
        x: Number(content.x),
        y: Number(content.y),
        w: Number(content.w),
        h: Number(content.h),
      },
      {
        nBars: chartBars.length,
        hasCurve: Boolean(chartType),
        hasFooter: Boolean(baseFooter),
      }
    );
    const chartObj = pinObjectShell(pin, {
      kind: 'chart',
      slotId: null,
      layoutId: plan.layoutId,
      text: '',
      zIndex: 2,
      frame: frames.chart,
    });
    if (chartType) chartObj.chartType = chartType;
    const objects = [
      pinObjectShell(pin, {
        kind: 'text',
        slotId: 'title',
        layoutId: plan.layoutId,
        text: headline,
        zIndex: 1,
      }),
      chartObj,
      pinObjectShell(pin, {
        kind: 'table',
        slotId: null,
        layoutId: plan.layoutId,
        text: '',
        zIndex: 3,
        frame: frames.table,
      }),
    ];
    if (baseFooter) {
      objects.push(
        pinObjectShell(pin, {
          kind: 'text',
          slotId: null,
          layoutId: plan.layoutId,
          text: baseFooter,
          zIndex: 4,
          frame: { x: 0.06, y: 0.88, w: 0.88, h: 0.08 },
          textStyle: { fontSizePt: 12, color: '#6A6B66' },
        })
      );
    }
    return {
      id: options?.pageId || newId('page'),
      title: headline,
      layoutId: plan.layoutId,
      section: null,
      hideFromExport: pin.deck === false,
      hideFromPublish: false,
      objects,
    };
  }

  const content = pinObjectShell(pin, {
    kind: plan.contentKind,
    slotId: 'content',
    layoutId: plan.layoutId,
    text: plan.contentText,
    zIndex: 2,
  });
  if (plan.contentKind === 'chart' && chartType) content.chartType = chartType;
  const objects = [
    pinObjectShell(pin, {
      kind: 'text',
      slotId: 'title',
      layoutId: plan.layoutId,
      text: headline,
      zIndex: 1,
    }),
    content,
  ];
  if ((plan.contentKind === 'chart' || plan.contentKind === 'table') && baseFooter) {
    content.frame = {
      ...content.frame,
      h: Math.max(0.12, content.frame.h - 0.1),
    };
    objects.push(
      pinObjectShell(pin, {
        kind: 'text',
        slotId: null,
        layoutId: plan.layoutId,
        text: baseFooter,
        zIndex: 3,
        frame: { x: 0.06, y: 0.88, w: 0.88, h: 0.08 },
        textStyle: { fontSizePt: 12, color: '#6A6B66' },
      })
    );
  }
  return {
    id: options?.pageId || newId('page'),
    title: headline,
    layoutId: plan.layoutId,
    section: null,
    hideFromExport: pin.deck === false,
    hideFromPublish: false,
    objects,
  };
}

/** Page index whose objects reference this pin's run or pin id. */
export function findPageIndexForPin(document: ReportDocument | unknown, pin: PinLike): number {
  const doc = normalizeReportDocument(document);
  const runId = String(pin.run_id || pin.runId || '').trim();
  const pinId = String(pin.id || '').trim();
  if (!runId && !pinId) return -1;
  return doc.pages.findIndex(page =>
    page.objects.some(obj => (runId && obj.runId === runId) || (pinId && obj.pinId === pinId))
  );
}

/**
 * Insert or refresh the slide for a pin without dropping the rest of the deck.
 * Keeps the existing page id so deep links stay stable.
 */
export function upsertPinPage(
  document: ReportDocument | unknown,
  pin: PinLike
): { document: ReportDocument; pageId: string } {
  const doc = normalizeReportDocument(document);
  const existingIndex = findPageIndexForPin(doc, pin);
  const keptId = existingIndex >= 0 ? doc.pages[existingIndex]?.id : undefined;
  const page = pageFromPin(pin, { pageId: keptId });
  if (!page) {
    return { document: doc, pageId: keptId || '' };
  }
  if (existingIndex >= 0) {
    const pages = doc.pages.map((item, index) => (index === existingIndex ? page : item));
    return { document: { ...doc, pages }, pageId: page.id };
  }
  const afterId = String(pin.after_id || pin.afterId || '').trim();
  const pages = [...doc.pages];
  if (afterId && afterId !== 'end' && afterId !== 'start') {
    const afterIndex = pages.findIndex(
      item =>
        item.id === afterId ||
        item.objects.some(obj => obj.pinId === afterId || obj.runId === afterId)
    );
    if (afterIndex >= 0) {
      pages.splice(afterIndex + 1, 0, page);
      return { document: { ...doc, pages }, pageId: page.id };
    }
  }
  if (afterId === 'start') {
    pages.unshift(page);
    return { document: { ...doc, pages }, pageId: page.id };
  }
  pages.push(page);
  return { document: { ...doc, pages }, pageId: page.id };
}

/** Each report pin becomes one live page (chart, table, or finding text). */
export function documentFromPins(pins: PinLike[]): ReportDocument {
  const pages: ReportPage[] = [];
  for (const pin of pins || []) {
    const page = pageFromPin(pin);
    if (page) pages.push(page);
  }
  return normalizeReportDocument({ pages });
}

export function pagesForExport(document: ReportDocument | unknown): ReportPage[] {
  return normalizeReportDocument(document).pages.filter(page => !page.hideFromExport);
}

export function pagesForPublish(document: ReportDocument | unknown): ReportPage[] {
  return normalizeReportDocument(document).pages.filter(page => !page.hideFromPublish);
}

export function reorderPages(
  document: ReportDocument | unknown,
  pageIds: string[]
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const byId = new Map(doc.pages.map(page => [page.id, page]));
  const ordered: ReportPage[] = [];
  const seen = new Set<string>();
  for (const pageId of pageIds) {
    const page = byId.get(String(pageId));
    if (!page || seen.has(page.id)) continue;
    ordered.push(page);
    seen.add(page.id);
  }
  for (const page of doc.pages) {
    if (!seen.has(page.id)) ordered.push(page);
  }
  return { ...doc, pages: ordered };
}

export function duplicatePage(document: ReportDocument | unknown, pageId: string): ReportDocument {
  const doc = normalizeReportDocument(document);
  const pages = [...doc.pages];
  const index = pages.findIndex(page => page.id === String(pageId));
  if (index < 0) return doc;
  const page = pages[index];
  if (!page) return doc;
  const clone: ReportPage = {
    ...page,
    id: newId('page'),
    title: `${page.title} (copy)`,
    objects: page.objects.map(obj => ({ ...obj, id: newId('obj'), frame: { ...obj.frame } })),
  };
  pages.splice(index + 1, 0, clone);
  return { ...doc, pages };
}

export function setPageHidden(
  document: ReportDocument | unknown,
  pageId: string,
  flags: { hideFromExport?: boolean; hideFromPublish?: boolean }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        hideFromExport:
          flags.hideFromExport === undefined ? page.hideFromExport : Boolean(flags.hideFromExport),
        hideFromPublish:
          flags.hideFromPublish === undefined
            ? page.hideFromPublish
            : Boolean(flags.hideFromPublish),
      };
    }),
  };
}

export function groupPagesIntoSection(
  document: ReportDocument | unknown,
  pageIds: string[],
  section: string
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const wanted = new Set(pageIds.map(String));
  const label = String(section || '').trim() || null;
  return {
    ...doc,
    pages: doc.pages.map(page => (wanted.has(page.id) ? { ...page, section: label } : page)),
  };
}

export function moveObject(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  frame: Partial<ReportFrame>,
  options?: { snap?: boolean; gridStep?: number }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        objects: page.objects.map(obj => {
          if (obj.id !== String(objectId)) return obj;
          let box = normalizeFrame(frame);
          if (options?.snap) {
            box = snapFrameToGrid(box, { step: options.gridStep, enabled: true });
          }
          return { ...obj, frame: box, slotId: null };
        }),
      };
    }),
  };
}

export function resizeObject(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  size: { width?: number; height?: number },
  options?: { snap?: boolean; gridStep?: number }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        objects: page.objects.map(obj => {
          if (obj.id !== String(objectId)) return obj;
          const next = { ...obj.frame };
          if (size.width !== undefined) next.w = size.width;
          if (size.height !== undefined) next.h = size.height;
          let box = normalizeFrame(next);
          if (options?.snap) {
            box = snapFrameToGrid(box, { step: options.gridStep, enabled: true });
          }
          return { ...obj, frame: box, slotId: null };
        }),
      };
    }),
  };
}

function isEmptySlotPlaceholder(obj: ReportObject): boolean {
  if (obj.runId || obj.pinId || obj.tableSpecId) return false;
  if (obj.kind === 'chart' || obj.kind === 'table') return true;
  if (obj.kind !== 'text') return false;
  const text = String(obj.text || '').trim();
  return !text || text === 'Headline' || text === 'Subtitle' || text === 'Add commentary';
}

export function placeObjectInSlot(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  slotId: string
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const wantedSlot = String(slotId).trim();
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      const box = frameForSlot(page.layoutId, wantedSlot);
      if (!box) {
        throw new Error(`Unknown slot ${wantedSlot} for layout ${page.layoutId}.`);
      }
      const objects = page.objects
        .filter(obj => {
          if (obj.id === String(objectId)) return true;
          if (obj.slotId !== wantedSlot) return true;
          // Drop empty placeholders so the slot holds one real object.
          return !isEmptySlotPlaceholder(obj);
        })
        .map(obj => {
          if (obj.id === String(objectId)) {
            return { ...obj, slotId: wantedSlot, frame: box };
          }
          if (obj.slotId === wantedSlot) {
            return { ...obj, slotId: null };
          }
          return obj;
        });
      return { ...page, objects };
    }),
  };
}

export function setPageLayout(
  document: ReportDocument | unknown,
  pageId: string,
  layoutId: string
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const layout = String(layoutId || '').trim() || 'blank';
  if (!getPageLayout(layout)) {
    throw new Error(`Unknown page layout ${layout}.`);
  }
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      const remounted: ReportObject[] = [];
      for (const obj of page.objects) {
        const slot = obj.slotId ? String(obj.slotId).trim() : null;
        if (!slot) {
          remounted.push(obj);
          continue;
        }
        const box = frameForSlot(layout, slot);
        if (box) {
          remounted.push({ ...obj, frame: box });
          continue;
        }
        // Drop empty placeholders that no longer belong on this master.
        if (isEmptySlotPlaceholder(obj)) continue;
        remounted.push({ ...obj, slotId: null });
      }
      const occupied = remounted
        .map(obj => obj.slotId)
        .filter((slot): slot is string => Boolean(slot));
      const fillers = placeholderObjectsForLayout(layout, {
        title: page.title,
        occupiedSlotIds: occupied,
      });
      const topZ = remounted.reduce((max, obj) => Math.max(max, obj.zIndex), 0);
      const seeded = fillers.map((obj, index) => ({ ...obj, zIndex: topZ + index + 1 }));
      return {
        ...page,
        layoutId: layout,
        objects: [...remounted, ...seeded].sort(
          (a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id)
        ),
      };
    }),
  };
}

export type PageTemplate = {
  kind: 'page';
  layoutId: string;
  title: string | null;
  section: string | null;
  objects: Array<Record<string, unknown>>;
};

export type StyleTemplate = {
  kind: 'chart' | 'table';
  tableStyle?: TableStyle;
  tableRules?: TableRule[];
  textStyle?: TextBoxStyle;
  frame?: ReportFrame;
  chartType?: string | null;
  chartPalette?: string[] | null;
};

export function pageAsTemplate(page: ReportPage | unknown): PageTemplate {
  const source = page && typeof page === 'object' ? (page as Record<string, unknown>) : {};
  let layoutId = String(source.layout_id || source.layoutId || 'blank').trim() || 'blank';
  if (!getPageLayout(layoutId)) layoutId = 'title_and_content';
  const rawObjects = Array.isArray(source.objects) ? source.objects : [];
  const objects: Array<Record<string, unknown>> = [];
  for (const item of rawObjects) {
    const obj = normalizeObject(item, layoutId);
    if (!obj) continue;
    objects.push({
      kind: obj.kind,
      frame: { ...obj.frame },
      zIndex: obj.zIndex,
      hidden: obj.hidden,
      slotId: obj.slotId,
      text: obj.text,
      textStyle: { ...obj.textStyle },
      runs: obj.runs.map(run => ({ ...run })),
      shapeType: obj.shapeType,
      imageUrl: obj.imageUrl,
      tableStyle: { ...obj.tableStyle },
      tableRules: obj.tableRules.map(rule => ({ ...rule })),
      tableEdits: {
        ...obj.tableEdits,
        renames: { ...obj.tableEdits.renames },
        hiddenRowIds: [...obj.tableEdits.hiddenRowIds],
        hiddenColumnIds: [...obj.tableEdits.hiddenColumnIds],
        rowOrder: [...obj.tableEdits.rowOrder],
        merges: obj.tableEdits.merges.map(merge => ({ ...merge, rowIds: [...merge.rowIds] })),
      },
      tableNote: obj.tableNote || '',
      keepLive: false,
    });
  }
  return {
    kind: 'page',
    layoutId,
    title: String(source.title || '').trim() || null,
    section: String(source.section || '').trim() || null,
    objects,
  };
}

export function applyPageTemplate(
  document: ReportDocument | unknown,
  template: PageTemplate | Record<string, unknown>,
  options?: { title?: string; afterPageId?: string }
): ReportDocument {
  const before = normalizeReportDocument(document);
  const beforeIds = new Set(before.pages.map(page => page.id));
  const bag = template && typeof template === 'object' ? (template as Record<string, unknown>) : {};
  let layoutId = String(bag.layout_id || bag.layoutId || 'blank').trim() || 'blank';
  if (!getPageLayout(layoutId)) layoutId = 'title_and_content';
  const title =
    options?.title !== undefined
      ? String(options.title).trim() || 'Untitled page'
      : String(bag.title || '').trim() || 'Untitled page';
  const withPage = addPage(before, {
    title,
    layoutId,
    section: bag.section ? String(bag.section).trim() || null : null,
    afterPageId: options?.afterPageId,
  });
  const created =
    withPage.pages.find(page => !beforeIds.has(page.id)) ||
    withPage.pages[withPage.pages.length - 1];
  if (!created) return withPage;
  const objects: ReportObject[] = [];
  const rawObjects = Array.isArray(bag.objects) ? bag.objects : [];
  for (const item of rawObjects) {
    if (!item || typeof item !== 'object') continue;
    const payload = { ...(item as Record<string, unknown>) };
    delete payload.id;
    delete payload.run_id;
    delete payload.runId;
    delete payload.pin_id;
    delete payload.pinId;
    delete payload.table_spec_id;
    delete payload.tableSpecId;
    payload.keepLive = false;
    const obj = normalizeObject(payload, layoutId);
    if (obj) objects.push(obj);
  }
  return {
    ...withPage,
    pages: withPage.pages.map(page => (page.id === created.id ? { ...page, objects } : page)),
  };
}

export function objectAsStyleTemplate(obj: ReportObject | unknown): StyleTemplate {
  const source = obj && typeof obj === 'object' ? (obj as Record<string, unknown>) : {};
  const kind = String(source.kind || source.type || '')
    .trim()
    .toLowerCase();
  if (kind !== 'chart' && kind !== 'table') {
    throw new Error('Only chart or table objects can be saved as a style template.');
  }
  const normalised = normalizeObject(source, 'blank');
  if (!normalised) {
    throw new Error('Object could not be normalised as a style template.');
  }
  if (kind === 'table') {
    return {
      kind: 'table',
      tableStyle: { ...normalised.tableStyle },
      tableRules: normalised.tableRules.map(rule => ({ ...rule })),
    };
  }
  return {
    kind: 'chart',
    textStyle: { ...normalised.textStyle },
    frame: { ...normalised.frame },
    chartType: normalised.chartType || null,
    chartPalette: normalised.chartPalette ? [...normalised.chartPalette] : null,
  };
}

export function bringObjectForward(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string
): ReportDocument {
  return nudgeZ(document, pageId, objectId, 1);
}

export function sendObjectBackward(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string
): ReportDocument {
  return nudgeZ(document, pageId, objectId, -1);
}

export function bringToFront(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      const top = page.objects.reduce((max, obj) => Math.max(max, obj.zIndex), 0);
      const objects = page.objects
        .map(obj => (obj.id === String(objectId) ? { ...obj, zIndex: top + 1 } : obj))
        .sort((a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id));
      return { ...page, objects };
    }),
  };
}

export function sendToBack(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      const bottom = page.objects.reduce((min, obj) => Math.min(min, obj.zIndex), 0);
      const objects = page.objects
        .map(obj => (obj.id === String(objectId) ? { ...obj, zIndex: bottom - 1 } : obj))
        .sort((a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id));
      return { ...page, objects };
    }),
  };
}

function nudgeZ(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  delta: number
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      const objects = page.objects
        .map(obj => (obj.id === String(objectId) ? { ...obj, zIndex: obj.zIndex + delta } : obj))
        .sort((a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id));
      return { ...page, objects };
    }),
  };
}

function pageObjectsById(page: ReportPage, objectIds: string[]): ReportObject[] {
  const byId = new Map(page.objects.map(obj => [obj.id, obj]));
  return objectIds.map(String).flatMap(id => {
    const found = byId.get(id);
    return found ? [found] : [];
  });
}

export function alignObjects(
  document: ReportDocument | unknown,
  pageId: string,
  objectIds: string[],
  edge: AlignEdge
): ReportDocument {
  if (!ALIGN_EDGES.has(edge)) {
    throw new Error(`Unknown align edge ${edge}.`);
  }
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      const selected = pageObjectsById(page, objectIds);
      if (selected.length < 2) return page;
      const frames = selected.map(obj => obj.frame);
      const nextById = new Map<string, ReportFrame>();
      if (edge === 'left') {
        const target = Math.min(...frames.map(frame => frame.x));
        for (const obj of selected) nextById.set(obj.id, { ...obj.frame, x: target });
      } else if (edge === 'right') {
        const target = Math.max(...frames.map(frame => frame.x + frame.w));
        for (const obj of selected) {
          nextById.set(obj.id, { ...obj.frame, x: clamp01(target - obj.frame.w, 0) });
        }
      } else if (edge === 'center') {
        const left = Math.min(...frames.map(frame => frame.x));
        const right = Math.max(...frames.map(frame => frame.x + frame.w));
        const mid = (left + right) / 2;
        for (const obj of selected) {
          nextById.set(obj.id, { ...obj.frame, x: clamp01(mid - obj.frame.w / 2, 0) });
        }
      } else if (edge === 'top') {
        const target = Math.min(...frames.map(frame => frame.y));
        for (const obj of selected) nextById.set(obj.id, { ...obj.frame, y: target });
      } else if (edge === 'bottom') {
        const target = Math.max(...frames.map(frame => frame.y + frame.h));
        for (const obj of selected) {
          nextById.set(obj.id, { ...obj.frame, y: clamp01(target - obj.frame.h, 0) });
        }
      } else {
        const top = Math.min(...frames.map(frame => frame.y));
        const bottom = Math.max(...frames.map(frame => frame.y + frame.h));
        const mid = (top + bottom) / 2;
        for (const obj of selected) {
          nextById.set(obj.id, { ...obj.frame, y: clamp01(mid - obj.frame.h / 2, 0) });
        }
      }
      return {
        ...page,
        objects: page.objects.map(obj => {
          const frame = nextById.get(obj.id);
          return frame ? { ...obj, frame, slotId: null } : obj;
        }),
      };
    }),
  };
}

export function distributeObjects(
  document: ReportDocument | unknown,
  pageId: string,
  objectIds: string[],
  axis: DistributeAxis
): ReportDocument {
  if (!DISTRIBUTE_AXES.has(axis)) {
    throw new Error(`Unknown distribute axis ${axis}.`);
  }
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      const selected = pageObjectsById(page, objectIds);
      if (selected.length < 3) return page;
      const nextById = new Map<string, ReportFrame>();
      if (axis === 'horizontal') {
        const ordered = [...selected].sort((a, b) => a.frame.x - b.frame.x);
        const first = ordered[0]!.frame;
        const last = ordered[ordered.length - 1]!.frame;
        const span = last.x + last.w - first.x;
        const totalW = ordered.reduce((sum, obj) => sum + obj.frame.w, 0);
        const gap = (span - totalW) / (ordered.length - 1);
        let cursor = first.x;
        for (const obj of ordered) {
          nextById.set(obj.id, { ...obj.frame, x: clamp01(cursor, 0) });
          cursor += obj.frame.w + gap;
        }
      } else {
        const ordered = [...selected].sort((a, b) => a.frame.y - b.frame.y);
        const first = ordered[0]!.frame;
        const last = ordered[ordered.length - 1]!.frame;
        const span = last.y + last.h - first.y;
        const totalH = ordered.reduce((sum, obj) => sum + obj.frame.h, 0);
        const gap = (span - totalH) / (ordered.length - 1);
        let cursor = first.y;
        for (const obj of ordered) {
          nextById.set(obj.id, { ...obj.frame, y: clamp01(cursor, 0) });
          cursor += obj.frame.h + gap;
        }
      }
      return {
        ...page,
        objects: page.objects.map(obj => {
          const frame = nextById.get(obj.id);
          return frame ? { ...obj, frame, slotId: null } : obj;
        }),
      };
    }),
  };
}

export function duplicateObject(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  offset = 0.02
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const shift = Number.isFinite(offset) ? offset : 0.02;
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      const index = page.objects.findIndex(obj => obj.id === String(objectId));
      if (index < 0) return page;
      const obj = page.objects[index]!;
      const clone: ReportObject = {
        ...obj,
        id: newId('obj'),
        slotId: null,
        frame: normalizeFrame({
          x: obj.frame.x + shift,
          y: obj.frame.y + shift,
          w: obj.frame.w,
          h: obj.frame.h,
        }),
        zIndex: obj.zIndex + 1,
      };
      const objects = [...page.objects];
      objects.splice(index + 1, 0, clone);
      objects.sort((a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id));
      return { ...page, objects };
    }),
  };
}

export function deleteObject(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        objects: page.objects.filter(obj => obj.id !== String(objectId)),
      };
    }),
  };
}

export function setObjectHidden(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  hidden: boolean
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        objects: page.objects.map(obj =>
          obj.id === String(objectId) ? { ...obj, hidden: Boolean(hidden) } : obj
        ),
      };
    }),
  };
}

export function insertObject(
  document: ReportDocument | unknown,
  pageId: string,
  rawObject: Record<string, unknown>
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      const obj = normalizeObject(rawObject, page.layoutId);
      if (!obj) throw new Error('Unsupported object for insert.');
      const top = page.objects.reduce((max, item) => Math.max(max, item.zIndex), 0);
      if (rawObject.z_index === undefined && rawObject.zIndex === undefined) {
        obj.zIndex = top + 1;
      }
      const objects = [...page.objects, obj].sort(
        (a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id)
      );
      return { ...page, objects };
    }),
  };
}

export function insertShape(
  document: ReportDocument | unknown,
  pageId: string,
  options?: { shapeType?: string; frame?: Partial<ReportFrame>; text?: string }
): ReportDocument {
  const shapeType = normalizeShapeType(options?.shapeType) || 'rectangle';
  return insertObject(document, pageId, {
    kind: 'shape',
    shape_type: shapeType,
    frame: options?.frame || { x: 0.35, y: 0.35, w: 0.3, h: 0.2 },
    text: options?.text || '',
  });
}

export function insertImage(
  document: ReportDocument | unknown,
  pageId: string,
  options: { imageUrl: string; frame?: Partial<ReportFrame> }
): ReportDocument {
  const imageUrl = String(options.imageUrl || '').trim();
  if (!imageUrl) throw new Error('imageUrl is required.');
  return insertObject(document, pageId, {
    kind: 'image',
    image_url: imageUrl,
    frame: options.frame || { x: 0.25, y: 0.25, w: 0.5, h: 0.4 },
  });
}

export function insertTextBox(
  document: ReportDocument | unknown,
  pageId: string,
  options?: {
    text?: string;
    frame?: Partial<ReportFrame>;
    textStyle?: Partial<TextBoxStyle> | Record<string, unknown>;
    runs?: unknown[];
    binding?: Partial<TextBinding> | Record<string, unknown> | null;
  }
): ReportDocument {
  const payload: Record<string, unknown> = {
    kind: 'text',
    text: options?.text || '',
    frame: options?.frame || { x: 0.2, y: 0.2, w: 0.4, h: 0.2 },
    text_style: options?.textStyle || {},
  };
  if (options?.runs !== undefined) payload.runs = options.runs;
  if (options?.binding !== undefined) payload.binding = options.binding;
  return insertObject(document, pageId, payload);
}

export function insertSampleSizeDescription(
  document: ReportDocument | unknown,
  pageId: string,
  options?: {
    sourceObjectId?: string | null;
    runId?: string | null;
    pinId?: string | null;
    tableSpecId?: string | null;
    source?: unknown;
    frame?: Partial<ReportFrame>;
    textStyle?: Partial<TextBoxStyle> | Record<string, unknown>;
  }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const fingerprint = options?.source != null ? sourceFingerprint(options.source) : null;
  const binding = normalizeTextBinding({
    kind: 'sample_size',
    source_object_id: options?.sourceObjectId,
    run_id: options?.runId,
    pin_id: options?.pinId,
    table_spec_id: options?.tableSpecId,
    fingerprint,
  });
  const page = doc.pages.find(item => item.id === String(pageId));
  const linkedTable =
    options?.sourceObjectId &&
    page?.objects.find(obj => obj.id === options.sourceObjectId && obj.kind === 'table');
  const language = linkedTable ? tableOutputLanguage(doc, linkedTable) : doc.outputLanguage;
  const text =
    options?.source != null ? sampleSizeDescriptionText(options.source, { language }) : '';
  // TEN-299: default under the linked table (shrink table if needed), never y=0.88.
  let nextDoc = doc;
  let frame = options?.frame;
  if (!frame && linkedTable) {
    const placed = placeBaseLineUnderTable(linkedTable.frame);
    if (Math.abs(placed.tableFrame.h - linkedTable.frame.h) > 0.001) {
      nextDoc = {
        ...doc,
        pages: doc.pages.map(item => {
          if (item.id !== String(pageId)) return item;
          return {
            ...item,
            objects: item.objects.map(obj =>
              obj.id === linkedTable.id ? { ...obj, frame: placed.tableFrame } : obj
            ),
          };
        }),
      };
    }
    frame = placed.baseFrame;
  }
  return insertTextBox(nextDoc, pageId, {
    text: text || 'Sample size',
    frame: frame || { x: 0.06, y: 0.88, w: 0.88, h: 0.08 },
    textStyle: { fontSizePt: 12, color: '#6A6B66', ...(options?.textStyle || {}) },
    binding,
  });
}

export function insertPageNumber(
  document: ReportDocument | unknown,
  pageId: string,
  options?: {
    template?: string | null;
    frame?: Partial<ReportFrame>;
    textStyle?: Partial<TextBoxStyle> | Record<string, unknown>;
  }
): ReportDocument {
  const binding = normalizeTextBinding({
    kind: 'page_number',
    template: options?.template || DEFAULT_PAGE_NUMBER_TEMPLATE,
  });
  const doc = normalizeReportDocument(document);
  const index = Math.max(
    0,
    doc.pages.findIndex(page => page.id === String(pageId))
  );
  const text = pageNumberText(index, doc.pages.length, binding?.template);
  return insertTextBox(document, pageId, {
    text,
    frame: options?.frame || { x: 0.78, y: 0.92, w: 0.16, h: 0.05 },
    textStyle: {
      fontSizePt: 11,
      color: '#6A6B66',
      align: 'right',
      ...(options?.textStyle || {}),
    },
    binding,
  });
}

export function insertDynamicText(
  document: ReportDocument | unknown,
  pageId: string,
  options: {
    rowKey: string;
    colKey?: string | null;
    stat?: string;
    sourceObjectId?: string | null;
    runId?: string | null;
    pinId?: string | null;
    tableSpecId?: string | null;
    source?: unknown;
    prefix?: string;
    suffix?: string;
    frame?: Partial<ReportFrame>;
    textStyle?: Partial<TextBoxStyle> | Record<string, unknown>;
  }
): ReportDocument {
  const fingerprint = options.source != null ? sourceFingerprint(options.source) : null;
  const prefix = options.prefix || '';
  const suffix = options.suffix || '';
  const binding = normalizeTextBinding({
    kind: 'cell',
    row_key: options.rowKey,
    col_key: options.colKey,
    stat: options.stat || 'percent',
    source_object_id: options.sourceObjectId,
    run_id: options.runId,
    pin_id: options.pinId,
    table_spec_id: options.tableSpecId,
    prefix,
    suffix,
    fingerprint,
  });
  const value =
    options.source != null
      ? cellValueText(options.source, {
          rowKey: options.rowKey,
          colKey: options.colKey,
          stat: options.stat || 'percent',
        })
      : '';
  const text = value ? `${prefix}${value}${suffix}` : `${prefix}—${suffix}`;
  return insertTextBox(document, pageId, {
    text,
    frame: options.frame || { x: 0.2, y: 0.2, w: 0.3, h: 0.1 },
    textStyle: options.textStyle,
    binding,
  });
}

/** Update an object's live-text binding and refresh its display string. */
export function setObjectBinding(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  bindingRaw: Partial<TextBinding> | Record<string, unknown> | null | undefined,
  options?: {
    source?: unknown;
    pageIndex?: number;
    pageCount?: number;
  }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const binding = normalizeTextBinding(bindingRaw);
  const pageIndex =
    options?.pageIndex ??
    Math.max(
      0,
      doc.pages.findIndex(page => page.id === String(pageId))
    );
  const pageCount = options?.pageCount ?? doc.pages.length;
  const resolved = binding
    ? resolveBindingText(binding, {
        source: options?.source,
        pageIndex,
        pageCount,
      })
    : '';
  let fallback = '';
  if (binding?.kind === 'sample_size') fallback = 'Sample size';
  else if (binding?.kind === 'page_number')
    fallback = pageNumberText(pageIndex, pageCount, binding.template);
  else if (binding?.kind === 'cell') {
    fallback = `${binding.prefix || ''}—${binding.suffix || ''}`;
  }
  const text = resolved || fallback;
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        objects: page.objects.map(obj => {
          if (obj.id !== String(objectId) || obj.kind !== 'text') return obj;
          return {
            ...obj,
            binding,
            text: text || obj.text,
            runs: [],
          };
        }),
      };
    }),
  };
}

/**
 * Insert a live number into the words of a text box at [start, end). A caret
 * (start === end) inserts; a selection replaces those characters. The box itself
 * stays unbound so the number sits mid-sentence as a run.
 */
export function insertLiveValueAtRange(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  bindingRaw: Partial<TextBinding> | Record<string, unknown> | null | undefined,
  range: { start: number; end: number },
  options?: {
    source?: unknown;
    pageIndex?: number;
    pageCount?: number;
    /** Draft words while the author is typing; defaults to the saved text. */
    text?: string;
  }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const binding = normalizeTextBinding(bindingRaw);
  if (!binding) return doc;
  const pageIndex =
    options?.pageIndex ??
    Math.max(
      0,
      doc.pages.findIndex(page => page.id === String(pageId))
    );
  const pageCount = options?.pageCount ?? doc.pages.length;
  const resolved =
    resolveBindingText(binding, {
      source: options?.source,
      pageIndex,
      pageCount,
    }) ||
    (binding.kind === 'sample_size'
      ? 'Sample size'
      : binding.kind === 'page_number'
        ? pageNumberText(pageIndex, pageCount, binding.template)
        : `${binding.prefix || ''}—${binding.suffix || ''}`);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        objects: page.objects.map(obj => {
          if (obj.id !== String(objectId) || obj.kind !== 'text') return obj;
          const plain =
            options?.text != null ? String(options.text) : textFromRuns(obj.runs) || obj.text;
          const base = runsForText(plain, obj.runs, obj.textStyle);
          const runs = setRunsLiveBinding(
            base,
            range.start,
            range.end,
            binding,
            resolved,
            obj.textStyle
          );
          const text = textFromRuns(runs).trim() || plain;
          return { ...obj, binding: null, text, runs };
        }),
      };
    }),
  };
}

/**
 * Update the live binding on a text box without wiping mid-sentence prose.
 * Whole-box bindings still replace the box; a run binding updates only that run.
 */
export function setObjectLiveBinding(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  bindingRaw: Partial<TextBinding> | Record<string, unknown> | null | undefined,
  options?: {
    source?: unknown;
    pageIndex?: number;
    pageCount?: number;
    runIndex?: number;
  }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const page = doc.pages.find(item => item.id === String(pageId));
  const obj = page?.objects.find(item => item.id === String(objectId));
  if (!obj || obj.kind !== 'text') return doc;
  const runIndex =
    options?.runIndex ?? (obj.binding ? -1 : obj.runs.findIndex(run => Boolean(run.binding)));
  if (runIndex < 0 || !obj.runs[runIndex]?.binding) {
    return setObjectBinding(document, pageId, objectId, bindingRaw, options);
  }
  const binding = normalizeTextBinding(bindingRaw);
  const pageIndex =
    options?.pageIndex ??
    Math.max(
      0,
      doc.pages.findIndex(item => item.id === String(pageId))
    );
  const pageCount = options?.pageCount ?? doc.pages.length;
  const resolved = binding
    ? resolveBindingText(binding, {
        source: options?.source,
        pageIndex,
        pageCount,
      })
    : '';
  let fallback = obj.runs[runIndex]!.text || '—';
  if (binding?.kind === 'sample_size') fallback = resolved || 'Sample size';
  else if (binding?.kind === 'page_number')
    fallback = resolved || pageNumberText(pageIndex, pageCount, binding.template);
  else if (binding?.kind === 'cell')
    fallback = resolved || `${binding.prefix || ''}—${binding.suffix || ''}`;
  const shown = resolved || fallback;
  return {
    ...doc,
    pages: doc.pages.map(item => {
      if (item.id !== String(pageId)) return item;
      return {
        ...item,
        objects: item.objects.map(entry => {
          if (entry.id !== String(objectId) || entry.kind !== 'text') return entry;
          const runs = entry.runs.map((run, index) =>
            index === runIndex ? { ...run, text: shown, binding, href: null } : run
          );
          return {
            ...entry,
            binding: null,
            runs,
            text: textFromRuns(runs).trim() || entry.text,
          };
        }),
      };
    }),
  };
}

/**
 * The row and column labels a live cell binding actually reads. When the binding
 * left the row open (book not loaded yet), resolve it from the table so the
 * tooltip never falls back to a fake "Category" header.
 */
export function resolvedLiveCellKeys(
  binding: TextBinding | null | undefined,
  source?: unknown
): { rowKey: string; colKey: string } {
  const col = String(binding?.colKey || '').trim() || 'Total';
  const boundRow = String(binding?.rowKey || '').trim();
  if (boundRow) return { rowKey: boundRow, colKey: col };
  if (!source || !binding || binding.kind !== 'cell') {
    return { rowKey: '', colKey: col };
  }
  const records = bookCellRecords(source);
  let matched = records.filter(cell => cellMatches(cell, null, binding.colKey || null));
  if (!binding.colKey) {
    const totals = matched.filter(isTotalColumn);
    if (totals.length) matched = totals;
  }
  const fromCell = String(matched[0]?._rowLabel || '').trim();
  const fromBook = firstValueRowLabel(source);
  return { rowKey: fromCell || fromBook || '', colKey: col };
}

/** Plain-language "Shows" line for the live-value inspector. */
export function liveValueShowsLabel(
  binding: TextBinding | null | undefined,
  options?: { source?: unknown }
): string {
  if (!binding) return '';
  if (binding.kind === 'page_number') return 'Page number';
  if (binding.kind === 'sample_size') return 'Sample size';
  if (binding.kind === 'commentary') return 'Commentary';
  if (binding.kind === 'calc') return calcFnLabel(binding.stat);
  const { rowKey, colKey } = resolvedLiveCellKeys(binding, options?.source);
  if (!rowKey) return colKey;
  return `${rowKey} · ${colKey}`;
}

/** Project-saved table number used in source-cell tips (T6), never page placement. */
export type LiveValueSavedTable = {
  specId?: string | null;
  runId?: string | null;
  number?: number | null;
  label?: string | null;
};

/** Saved T{n} for a binding, keyed by spec (canonical) or run — never placement. */
export function liveValueSavedTableRef(
  binding: TextBinding | null | undefined,
  savedTables?: LiveValueSavedTable[] | null
): string {
  if (!binding || !savedTables?.length) return '';
  const specId = canonicalLiveTableSpecId(binding);
  const match = specId
    ? savedTables.find(entry => entry.specId && String(entry.specId).trim() === specId)
    : savedTables.find(
        entry => binding.runId && entry.runId && String(entry.runId).trim() === binding.runId
      );
  const n = Number(match?.number);
  return Number.isFinite(n) && n > 0 ? `T${n}` : '';
}

/** Controlled value for From / Written from: prefer the canonical saved-table id. */
export function liveValueFromSelectValue(
  binding: TextBinding | null | undefined,
  reportTables: Array<{ table: ReportObject }> = []
): string {
  if (!binding) return '';
  const specId = canonicalLiveTableSpecId(binding);
  if (specId) {
    const placed = reportTables.find(entry => cleanLabel(entry.table.tableSpecId) === specId);
    if (placed) return placed.table.id;
    return `spec:${specId}`;
  }
  if (binding.sourceObjectId) return binding.sourceObjectId;
  return '';
}

/**
 * Hover tip on a live number: T{n} · row · column in labels, never codes, never a
 * fake "Category" stub, and never the page title (TEN-149 C3).
 */
export function liveValueSourceTooltip(
  binding: TextBinding | null | undefined,
  options?: {
    source?: unknown;
    document?: ReportDocument | unknown;
    pageObjects?: ReportObject[];
    pageTitle?: string | null;
    savedTables?: LiveValueSavedTable[] | null;
  }
): string {
  if (!binding) return '';
  if (binding.kind === 'page_number') return 'Page number';
  if (binding.kind === 'sample_size') return 'Sample size (base)';
  if (binding.kind === 'commentary') return '';
  const { rowKey, colKey } = resolvedLiveCellKeys(binding, options?.source);
  const cell = rowKey ? `${rowKey} · ${colKey}` : colKey;
  if (!cell) return '';
  // Prefer the project's saved T{n}. Fall back to the From label's T prefix only —
  // never splice the page-title remainder into the tip (QA: "T1 · Reach overview · Total").
  const savedRef = liveValueSavedTableRef(binding, options?.savedTables);
  const from = liveValueFromLabel(binding, options?.pageObjects || [], {
    pageTitle: options?.pageTitle,
    document: options?.document,
    savedTables: options?.savedTables,
  });
  const placementRef = String(from || '')
    .trim()
    .match(/^T\d+/i)?.[0];
  // Prefer the canonical saved T{n}; fall back to From's T prefix (same binding).
  const tableRef = savedRef || placementRef || '';
  if (tableRef && rowKey) return `Source cell: ${tableRef} · ${rowKey} · ${colKey}`;
  if (tableRef) return `Source cell: ${tableRef} · ${cell}`;
  return `Source cell: ${cell}`;
}

/** Every table object in the report, with the page it sits on (page order). */
export function listReportTables(document: ReportDocument | unknown): Array<{
  table: ReportObject;
  pageId: string;
  pageTitle: string;
  indexOnPage: number;
  /** 0-based index across the whole report — unique T{n} for From / Written from. */
  reportIndex: number;
}> {
  const doc = normalizeReportDocument(document);
  const out: Array<{
    table: ReportObject;
    pageId: string;
    pageTitle: string;
    indexOnPage: number;
    reportIndex: number;
  }> = [];
  let reportIndex = 0;
  for (const page of doc.pages) {
    let indexOnPage = 0;
    for (const obj of page.objects) {
      if (obj.kind !== 'table' || obj.hidden) continue;
      out.push({
        table: obj,
        pageId: page.id,
        pageTitle: String(page.title || '').trim(),
        indexOnPage,
        reportIndex,
      });
      indexOnPage += 1;
      reportIndex += 1;
    }
  }
  return out;
}

/** Label for a From / Written from option: "T1 · Awareness" with the page name. */
export function reportTableOptionLabel(
  entry: { indexOnPage?: number; reportIndex?: number; pageTitle: string },
  fallbackIndex = 0
): string {
  // Prefer the report-wide index so two tables on different pages are never both T1.
  const n =
    (entry.reportIndex != null
      ? entry.reportIndex
      : entry.indexOnPage != null
        ? entry.indexOnPage
        : -1) + 1 || fallbackIndex + 1;
  const title = String(entry.pageTitle || '').trim();
  if (title) return `T${n} · ${title}`;
  return `Table ${n}`;
}

/**
 * Frame for a new text box that does not sit on top of the slide title (or other
 * objects already near the top of the page).
 */
export function nextFreeTextFrame(
  page: ReportPage | null | undefined,
  size: { w: number; h: number } = { w: 0.55, h: 0.16 }
): ReportFrame {
  return nextFreeFrame(page, size, { x: 0.12, y: 0.22 });
}

/** Insert a chart object (optionally already typed as a data pyramid). */
export function insertChart(
  document: ReportDocument | unknown,
  pageId: string,
  options?: {
    tableSpecId?: string | null;
    runId?: string | null;
    pinId?: string | null;
    chartType?: string | null;
    frame?: Partial<ReportFrame>;
  }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const page = doc.pages.find(item => item.id === String(pageId));
  const size = { w: 0.72, h: 0.52 };
  const frame =
    options?.frame || nextFreeFrame(page, size, { x: 0.14, y: 0.24, w: size.w, h: size.h });
  return insertObject(doc, pageId, {
    kind: 'chart',
    table_spec_id: options?.tableSpecId,
    run_id: options?.runId,
    pin_id: options?.pinId,
    chart_type: options?.chartType ?? null,
    frame,
  });
}

/** Plain-language "From" line for the live-value inspector. */
export function liveValueFromLabel(
  binding: TextBinding | null | undefined,
  pageObjects: ReportObject[] = [],
  options?: {
    pageTitle?: string | null;
    document?: ReportDocument | unknown;
    savedTables?: LiveValueSavedTable[] | null;
  }
): string {
  if (!binding) return '';
  if (binding.kind === 'page_number') return 'This report';
  const reportTables = options?.document != null ? listReportTables(options.document) : [];
  const tables =
    reportTables.length > 0
      ? reportTables.map(entry => entry.table)
      : pageObjects.filter(obj => obj.kind === 'table');
  const specId = canonicalLiveTableSpecId(binding);
  // Canonical: tableSpecId alone. Never let a stale sourceObjectId / runId win.
  const linkedEntry = specId
    ? reportTables.find(entry => cleanLabel(entry.table.tableSpecId) === specId) || null
    : reportTables.find(
        entry =>
          (binding.sourceObjectId && entry.table.id === binding.sourceObjectId) ||
          (binding.runId && entry.table.runId === binding.runId) ||
          (binding.pinId && entry.table.pinId === binding.pinId)
      ) || null;
  const linked =
    linkedEntry?.table ||
    (specId
      ? tables.find(obj => cleanLabel(obj.tableSpecId) === specId) || null
      : (binding.sourceObjectId && tables.find(obj => obj.id === binding.sourceObjectId)) ||
        (binding.runId && tables.find(obj => obj.runId === binding.runId)) ||
        (binding.pinId && tables.find(obj => obj.pinId === binding.pinId)) ||
        null);
  const savedRef = liveValueSavedTableRef(binding, options?.savedTables);
  const savedMeta = specId
    ? options?.savedTables?.find(entry => entry.specId && String(entry.specId).trim() === specId)
    : null;
  const savedTitle = String(savedMeta?.label || '').trim();
  if (savedRef && (savedTitle || linkedEntry?.pageTitle)) {
    return `${savedRef} · ${savedTitle || linkedEntry?.pageTitle}`;
  }
  if (savedRef) return savedRef;
  if (linkedEntry) return reportTableOptionLabel(linkedEntry);
  if (linked) {
    const entry = reportTables.find(item => item.table.id === linked.id);
    if (entry) return reportTableOptionLabel(entry);
    const index = tables.findIndex(obj => obj.id === linked.id);
    const pageTitle = String(options?.pageTitle || '').trim();
    if (pageTitle) return `T${index + 1} · ${pageTitle}`;
    return `Table ${index + 1}`;
  }
  if (specId) return savedTitle ? `Saved table · ${savedTitle}` : 'Saved table';
  if (tables.length === 1) {
    if (reportTables[0]) return reportTableOptionLabel(reportTables[0]);
    const pageTitle = String(options?.pageTitle || '').trim();
    return pageTitle ? `T1 · ${pageTitle}` : 'Table 1';
  }
  if (tables.length) return 'Choose a table';
  return 'No table in this report';
}

/** The reason a live text object is flagged, in plain words. */
export function liveValueReasonText(binding: TextBinding | null | undefined): string {
  if (!binding?.stale) return '';
  if (binding.reason === 'numbers_changed') {
    return "The table's numbers changed since this was written.";
  }
  if (binding.reason === 'value_missing') return 'That row or column is no longer in the table.';
  return 'The table this comes from is no longer in the report.';
}

function refreshBinding(
  binding: TextBinding,
  options: {
    source: unknown;
    pageIndex: number;
    pageCount: number;
    sourcesComplete: boolean;
    language?: string;
  }
): { text: string; binding: TextBinding } {
  const { source } = options;
  const finish = (next: Partial<TextBinding>): TextBinding =>
    normalizeTextBinding({ ...binding, ...next }) || { ...binding, ...next };
  if (binding.kind === 'page_number') {
    return {
      text: resolveBindingText(binding, {
        pageIndex: options.pageIndex,
        pageCount: options.pageCount,
      }),
      binding: finish({ stale: false, reason: null }),
    };
  }
  if (source == null) {
    return {
      text: '',
      binding: options.sourcesComplete
        ? finish({ stale: true, reason: 'source_missing' })
        : finish({}),
    };
  }
  const fingerprint = sourceFingerprint(source);
  if (binding.kind === 'commentary') {
    if (!binding.fingerprint) {
      return { text: '', binding: finish({ fingerprint, stale: false, reason: null }) };
    }
    if (binding.fingerprint === fingerprint) {
      return { text: '', binding: finish({ stale: false, reason: null }) };
    }
    // Commentary is written from the table's numbers on the server; here it is only flagged.
    return { text: '', binding: finish({ stale: true, reason: 'numbers_changed' }) };
  }
  // Cell bindings: when the stored keys miss (wave rename / banner rebuild),
  // re-link by the same row and column labels in the loaded book (TEN-149 C3).
  let working = binding;
  if (binding.kind === 'cell') {
    const direct = resolveBindingText(binding, {
      source,
      pageIndex: options.pageIndex,
      pageCount: options.pageCount,
      language: options.language,
    });
    if (!direct) {
      const relinked = relinkCellBindingByLabels(binding, source);
      if (relinked) working = relinked;
    }
  }
  const text = resolveBindingText(working, {
    source,
    pageIndex: options.pageIndex,
    pageCount: options.pageCount,
    language: options.language,
  });
  if (text) {
    // Backfill an open row/col from the cell that answered, so the tooltip names
    // the real stub (never a fake "Category") once the table has loaded.
    const resolved = working.kind === 'cell' ? resolvedLiveCellKeys(working, source) : null;
    return {
      text,
      binding: finish({
        ...working,
        fingerprint,
        stale: false,
        reason: null,
        ...(resolved?.rowKey && !working.rowKey ? { rowKey: resolved.rowKey } : {}),
        ...(resolved?.colKey && !working.colKey ? { colKey: resolved.colKey } : {}),
      }),
    };
  }
  return { text: '', binding: finish({ stale: true, reason: 'value_missing' }) };
}

/**
 * When a cell binding's stored keys no longer hit, find the same labels in the
 * book and rewrite rowKey/colKey so Filters / Segments can recompute (TEN-149).
 */
function relinkCellBindingByLabels(binding: TextBinding, source: unknown): TextBinding | null {
  if (binding.kind !== 'cell') return null;
  const records = bookCellRecords(source);
  if (!records.length) return null;
  const wantRow = cleanLabel(binding.rowKey).toLowerCase();
  const wantCol = cleanLabel(binding.colKey || 'Total').toLowerCase();
  const hit = records.find(cell => {
    const rowOk =
      !wantRow ||
      [cell._rowLabel, cell._rowId].some(item => cleanLabel(item).toLowerCase() === wantRow);
    const colOk =
      !wantCol ||
      [cell._colLabel, cell._colId].some(item => cleanLabel(item).toLowerCase() === wantCol) ||
      (wantCol === 'total' && isTotalColumn(cell));
    return Boolean(rowOk && colOk);
  });
  if (!hit) return null;
  const rowKey = cleanLabel(hit._rowLabel) || cleanLabel(hit._rowId) || binding.rowKey;
  const colKey = cleanLabel(hit._colLabel) || cleanLabel(hit._colId) || binding.colKey || 'Total';
  if (rowKey === binding.rowKey && colKey === binding.colKey) return null;
  return { ...binding, rowKey, colKey };
}

/**
 * Re-resolve every sample-size, page-number, cell and commentary binding.
 * Numbers rewrite themselves; commentary is flagged when its table changes (the
 * server rewrites it in one step). Pass `sourcesComplete: false` while tables are
 * still loading so a table that has not arrived is not reported as removed.
 */
export function refreshLiveText(
  document: ReportDocument | unknown,
  sources?: Record<string, unknown> | null,
  options?: { sourcesComplete?: boolean }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const lookup = sources && typeof sources === 'object' ? sources : {};
  const sourcesComplete = options?.sourcesComplete !== false;
  const pageCount = doc.pages.length;
  const reportTables = listReportTables(doc).map(entry => entry.table);
  return {
    ...doc,
    pages: doc.pages.map((page, pageIndex) => {
      const objects = page.objects.map(obj => {
        let next = obj;
        if (obj.binding) {
          const healed = healLiveBindingLinks(obj.binding, reportTables);
          const linkedTable =
            (healed.tableSpecId &&
              reportTables.find(
                item => cleanLabel(item.tableSpecId) === cleanLabel(healed.tableSpecId)
              )) ||
            (healed.sourceObjectId &&
              page.objects.find(
                item => item.id === healed.sourceObjectId && item.kind === 'table'
              )) ||
            null;
          const result = refreshBinding(healed, {
            source: lookupLiveSource(healed, page.objects, lookup),
            pageIndex,
            pageCount,
            // Only a table we could have loaded can be reported as removed.
            sourcesComplete: sourcesComplete && Boolean(bindingSpecId(healed, page.objects)),
            language: linkedTable ? tableOutputLanguage(doc, linkedTable) : doc.outputLanguage,
          });
          next = {
            ...next,
            text: result.text || next.text,
            binding: result.binding,
            runs: result.text ? [] : next.runs,
          };
        }
        if (!next.runs.some(run => run.binding)) return next;
        const runs = ensureLiveRunWordGaps(
          next.runs.map(run => {
            if (!run.binding) return run;
            const healed = healLiveBindingLinks(run.binding, reportTables);
            const linkedTable =
              (healed.tableSpecId &&
                reportTables.find(
                  item => cleanLabel(item.tableSpecId) === cleanLabel(healed.tableSpecId)
                )) ||
              (healed.sourceObjectId &&
                page.objects.find(
                  item => item.id === healed.sourceObjectId && item.kind === 'table'
                )) ||
              null;
            const result = refreshBinding(healed, {
              source: lookupLiveSource(healed, page.objects, lookup),
              pageIndex,
              pageCount,
              sourcesComplete: sourcesComplete && Boolean(bindingSpecId(healed, page.objects)),
              language: linkedTable ? tableOutputLanguage(doc, linkedTable) : doc.outputLanguage,
            });
            return { ...run, text: result.text || run.text, binding: result.binding };
          })
        );
        // Keep leading/trailing author spaces around mid-sentence chips (QA: Top14.2%two).
        const joined = textFromRuns(runs);
        return {
          ...next,
          runs,
          text: joined || next.text,
        };
      });
      return { ...page, objects };
    }),
  };
}

/** Turn the auto base line and page numbers on or off for the whole report. */
export function setPageFooter(
  document: ReportDocument | unknown,
  patch: Partial<PageFooter>
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const pageFooter: PageFooter = {
    baseLine: patch.baseLine ?? doc.pageFooter.baseLine,
    pageNumbers: patch.pageNumbers ?? doc.pageFooter.pageNumbers,
    pageNumberTemplate:
      String(patch.pageNumberTemplate ?? '').trim() || doc.pageFooter.pageNumberTemplate,
  };
  const next: ReportDocument = { ...doc, pageFooter };
  // Off removes only the lines added automatically; a base line the author inserted stays.
  if (!pageFooter.baseLine) {
    return {
      ...next,
      pages: next.pages.map(page => {
        const objects = page.objects.filter(
          obj => !(obj.binding?.kind === 'sample_size' && obj.binding.auto)
        );
        return objects.length === page.objects.length ? page : { ...page, objects };
      }),
    };
  }
  return ensureAutoBaseLines(next);
}

/**
 * With the report-wide base line on, give every page that holds a table one live base
 * line under it. A table that already has a sample-size line keeps its own — and that
 * line is re-snapped under the table (C1: never leave a covered base at a footer Y).
 *
 * TEN-299: place the line directly under the table; shrink the table when the page has
 * no room. Never clamp the base (or other objects) into a shared footer strip.
 */
function looksLikeBaseLineLabel(obj: ReportObject): boolean {
  if (obj.binding?.kind === 'sample_size') return true;
  if (obj.kind !== 'text') return false;
  const text = String(obj.text || '')
    .trim()
    .toLowerCase();
  return (
    text.startsWith('sample size') ||
    text === 'base' ||
    text.startsWith('base:') ||
    text.startsWith('base ')
  );
}

export function ensureAutoBaseLines(document: ReportDocument | unknown): ReportDocument {
  const doc = normalizeReportDocument(document);
  // Always snap existing sample-size lines under their tables, even when the
  // report-wide auto base line is off (author-placed bases must stay attached).
  // Dedupe first so a corrupted page with hundreds of Base copies cannot grow.
  let next: ReportDocument = {
    ...doc,
    pages: doc.pages.map(page =>
      snapBaseLinesUnderTables({
        ...page,
        objects: dropDuplicateBaseLines(page.objects),
      })
    ),
  };
  if (!next.pageFooter.baseLine) return next;
  for (const page of next.pages) {
    const currentPage = next.pages.find(item => item.id === page.id) || page;
    const tables = currentPage.objects.filter(
      obj => obj.kind === 'table' && (obj.runId || obj.pinId || obj.tableSpecId)
    );
    for (const table of tables) {
      const current = next.pages.find(item => item.id === page.id) || page;
      const tablesOnPage = current.objects.filter(
        obj => obj.kind === 'table' && (obj.runId || obj.pinId || obj.tableSpecId)
      );
      const covered = current.objects.some(obj => {
        if (!looksLikeBaseLineLabel(obj)) return false;
        if (obj.binding?.sourceObjectId === table.id) return true;
        // An unlinked base covers the page only when there is one table it can belong to.
        return !obj.binding?.sourceObjectId && tablesOnPage.length === 1;
      });
      if (covered) continue;
      const liveTable = current.objects.find(obj => obj.id === table.id) || table;
      const placed = placeBaseLineUnderTable(liveTable.frame);
      if (
        Math.abs(placed.tableFrame.h - liveTable.frame.h) > 0.001 ||
        Math.abs(placed.tableFrame.y - liveTable.frame.y) > 0.001
      ) {
        next = {
          ...next,
          pages: next.pages.map(item => {
            if (item.id !== page.id) return item;
            return {
              ...item,
              objects: item.objects.map(obj =>
                obj.id === liveTable.id ? { ...obj, frame: placed.tableFrame } : obj
              ),
            };
          }),
        };
      }
      next = insertObject(next, page.id, {
        kind: 'text',
        text: 'Sample size',
        frame: placed.baseFrame,
        text_style: { font_size_pt: 10, color: '#6A6B66' },
        binding: {
          kind: 'sample_size',
          auto: true,
          source_object_id: table.id,
          run_id: table.runId,
          pin_id: table.pinId,
          table_spec_id: table.tableSpecId,
        },
      });
    }
  }
  return next;
}

/**
 * Tie a text object's commentary to a table anywhere in the report. The numbers it
 * was written against are remembered the first time the table loads, so a later
 * change flags it. With `auto` it rewrites itself when the table changes; otherwise
 * the author rewrites in one step. Pass `sourceObjectId: null` and no `tableSpecId`
 * to unlink. A saved table that is not placed yet links by `tableSpecId` alone
 * (chart + commentary layouts).
 */
export function bindCommentary(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  options: {
    sourceObjectId?: string | null;
    tableSpecId?: string | null;
    auto?: boolean;
    source?: unknown;
  }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const table = options.sourceObjectId
    ? listReportTables(doc).find(item => item.table.id === options.sourceObjectId)?.table || null
    : null;
  const specId = cleanLabel(options.tableSpecId) || cleanLabel(table?.tableSpecId) || null;
  const unlink = !table && !specId;
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        objects: page.objects.map(obj => {
          if (obj.id !== String(objectId) || obj.kind !== 'text') return obj;
          if (unlink) return { ...obj, binding: null };
          return {
            ...obj,
            binding: normalizeTextBinding({
              kind: 'commentary',
              source_object_id: table?.id || null,
              run_id: table?.runId || null,
              pin_id: table?.pinId || null,
              table_spec_id: specId,
              auto: Boolean(options.auto),
              fingerprint: options.source != null ? sourceFingerprint(options.source) : null,
            }),
          };
        }),
      };
    }),
  };
}

/** The commentary boxes the author can rewrite in one step: linked, flagged, numbers changed. */
export function commentaryToRewrite(
  document: ReportDocument | unknown,
  options?: { autoOnly?: boolean }
): Array<{ page_id: string; object_id: string }> {
  const doc = normalizeReportDocument(document);
  const out: Array<{ page_id: string; object_id: string }> = [];
  for (const page of doc.pages) {
    for (const obj of page.objects) {
      const binding = obj.binding;
      if (binding?.kind !== 'commentary' || !binding.stale) continue;
      if (binding.reason !== 'numbers_changed') continue;
      if (options?.autoOnly && !binding.auto) continue;
      out.push({ page_id: page.id, object_id: obj.id });
    }
  }
  return out;
}

/**
 * One plain line for what an export left behind: live text still flagged when the file
 * was built. Empty when nothing was.
 */
export function staleLiveTextWarning(raw: unknown, document: ReportDocument | unknown): string {
  if (!Array.isArray(raw) || !raw.length) return '';
  const doc = normalizeReportDocument(document);
  const items = raw.filter(item => item && typeof item === 'object') as Array<
    Record<string, unknown>
  >;
  if (!items.length) return '';
  const where = items.map(item => {
    const index = doc.pages.findIndex(page => page.id === String(item.page_id || ''));
    return index >= 0 ? `page ${index + 1}` : 'a page that is no longer in the report';
  });
  const unique = [...new Set(where)];
  const count = items.length;
  const noun = count === 1 ? 'text box was' : 'text boxes were';
  const reasons = [
    ...new Set(items.map(item => String(item.message || '').trim()).filter(Boolean)),
  ];
  return (
    `${count} ${noun} exported without up-to-date numbers (${unique.join(', ')}). ` +
    `${reasons.join(' ')} Open Slides to rewrite or re-link.`
  ).trim();
}

/** Every flagged live text object, so the editor can say which and why. */
export function staleLiveText(
  document: ReportDocument | unknown
): Array<{ pageId: string; objectId: string; kind: TextBindingKind; message: string }> {
  const doc = normalizeReportDocument(document);
  const out: Array<{ pageId: string; objectId: string; kind: TextBindingKind; message: string }> =
    [];
  for (const page of doc.pages) {
    for (const obj of page.objects) {
      const binding = [obj.binding, ...obj.runs.map(run => run.binding)].find(item => item?.stale);
      if (binding) {
        out.push({
          pageId: page.id,
          objectId: obj.id,
          kind: binding.kind,
          message: liveValueReasonText(binding),
        });
      }
    }
  }
  return out;
}

/** Cheap signature of what live text currently shows, to tell whether a refresh changed anything. */
export function liveTextSignature(document: ReportDocument | unknown): string {
  const doc = normalizeReportDocument(document);
  const parts: string[] = [];
  for (const page of doc.pages) {
    for (const obj of page.objects) {
      const bindings = [obj.binding, ...obj.runs.map(run => run.binding)];
      if (!bindings.some(Boolean)) continue;
      // Include run texts so mid-sentence chips re-paint when only the number moves.
      parts.push(
        [
          obj.id,
          obj.text,
          ...obj.runs.map(run => run.text),
          ...bindings.map(item =>
            item ? `${item.stale ? 1 : 0}${item.reason || ''}${item.fingerprint || ''}` : ''
          ),
        ].join('|')
      );
    }
  }
  return parts.join(';');
}

function bindingSpecId(binding: TextBinding, pageObjects: ReportObject[]): string {
  const direct = cleanLabel(binding.tableSpecId);
  if (direct) return direct;
  const linked = pageObjects.find(obj => obj.id === binding.sourceObjectId);
  return cleanLabel(linked?.tableSpecId);
}

/** Saved-table ids that any live text, or the table it reads, points at (unique, in page order). */
export function liveTextSpecIds(document: ReportDocument | unknown): string[] {
  const doc = normalizeReportDocument(document);
  const byId = new Map<string, ReportObject>();
  for (const page of doc.pages) {
    for (const obj of page.objects) byId.set(obj.id, obj);
  }
  const out: string[] = [];
  for (const page of doc.pages) {
    for (const obj of page.objects) {
      for (const binding of [obj.binding, ...obj.runs.map(run => run.binding)]) {
        if (!binding || binding.kind === 'page_number') continue;
        const linked = binding.sourceObjectId ? byId.get(binding.sourceObjectId) : undefined;
        for (const candidate of [binding.tableSpecId, linked?.tableSpecId]) {
          const id = cleanLabel(candidate);
          if (id && !out.includes(id)) out.push(id);
        }
      }
    }
  }
  return out;
}

/**
 * Pinned analysis run ids that live text reads (TEN-149 C3). A report filter must
 * re-fetch these the same way it re-fetches saved-table books.
 */
export function liveTextRunIds(document: ReportDocument | unknown): string[] {
  const doc = normalizeReportDocument(document);
  const byId = new Map<string, ReportObject>();
  for (const page of doc.pages) {
    for (const obj of page.objects) byId.set(obj.id, obj);
  }
  const out: string[] = [];
  for (const page of doc.pages) {
    for (const obj of page.objects) {
      for (const binding of [obj.binding, ...obj.runs.map(run => run.binding)]) {
        if (!binding || binding.kind === 'page_number') continue;
        // A saved-table binding does not need a run fetch.
        if (cleanLabel(binding.tableSpecId)) continue;
        const linked = binding.sourceObjectId ? byId.get(binding.sourceObjectId) : undefined;
        if (linked && cleanLabel(linked.tableSpecId)) continue;
        for (const candidate of [binding.runId, linked?.runId]) {
          const id = cleanLabel(candidate);
          if (id && !out.includes(id)) out.push(id);
        }
      }
    }
  }
  return out;
}

export function insertTable(
  document: ReportDocument | unknown,
  pageId: string,
  options?: {
    tableSpecId?: string | null;
    runId?: string | null;
    pinId?: string | null;
    frame?: Partial<ReportFrame>;
    tableStyle?: Partial<TableStyle> | Record<string, unknown>;
    tableRules?: unknown[];
    tableEdits?: Partial<TableEdits> | Record<string, unknown>;
  }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const page = doc.pages.find(item => item.id === String(pageId));
  // A layout's empty content placeholder (table or chart) must become the linked
  // table — never sit above a second object saying "Link a saved table…".
  const emptySlot = page?.objects.find(
    obj =>
      (obj.kind === 'table' || obj.kind === 'chart') &&
      isEmptySlotPlaceholder(obj) &&
      ['content', 'content_left', 'content_right'].includes(String(obj.slotId || '').trim())
  );
  if (emptySlot && page) {
    const specId = String(options?.tableSpecId || '').trim() || null;
    const runId = String(options?.runId || '').trim() || null;
    const pinId = String(options?.pinId || '').trim() || null;
    return {
      ...doc,
      pages: doc.pages.map(item => {
        if (item.id !== page.id) return item;
        return {
          ...item,
          objects: item.objects.map(obj => {
            if (obj.id !== emptySlot.id) return obj;
            // Keep a chart slot as a chart so type/palette export to PPTX; table
            // slots stay tables (styles, rules, cell edits).
            const keepKind = obj.kind === 'chart' ? ('chart' as const) : ('table' as const);
            return {
              ...obj,
              kind: keepKind,
              tableSpecId: specId,
              runId: specId ? null : runId || obj.runId,
              pinId: specId ? null : pinId || obj.pinId,
              tableStyle:
                keepKind === 'table'
                  ? normalizeTableStyle(options?.tableStyle ?? obj.tableStyle)
                  : normalizeTableStyle({}),
              tableRules:
                keepKind === 'table'
                  ? normalizeTableRules(options?.tableRules ?? obj.tableRules)
                  : [],
              tableEdits:
                keepKind === 'table'
                  ? normalizeTableEdits(options?.tableEdits ?? obj.tableEdits)
                  : normalizeTableEdits({}),
            };
          }),
        };
      }),
    };
  }
  return insertObject(document, pageId, {
    kind: 'table',
    table_spec_id: options?.tableSpecId,
    run_id: options?.runId,
    pin_id: options?.pinId,
    frame: options?.frame || { x: 0.06, y: 0.22, w: 0.88, h: 0.68 },
    table_style: options?.tableStyle || {},
    table_rules: options?.tableRules || [],
    table_edits: options?.tableEdits || {},
  });
}

function patchTableObject(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  mutator: (obj: ReportObject) => ReportObject
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        objects: page.objects.map(obj => {
          if (obj.id !== String(objectId) || obj.kind !== 'table') return obj;
          return mutator(obj);
        }),
      };
    }),
  };
}

function patchChartObject(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  mutator: (obj: ReportObject) => ReportObject
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        objects: page.objects.map(obj => {
          if (obj.id !== String(objectId) || obj.kind !== 'chart') return obj;
          return mutator(obj);
        }),
      };
    }),
  };
}

/** Point a chart at a saved table; type and palette stay as they are. */
export function setChartSource(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  tableSpecId: string | null
): ReportDocument {
  const specId = String(tableSpecId || '').trim() || null;
  return patchChartObject(document, pageId, objectId, obj => ({
    ...obj,
    tableSpecId: specId,
    runId: specId ? null : obj.runId,
    pinId: specId ? null : obj.pinId,
  }));
}

/** Chart type for PPTX export; blank/null follows the question shape. */
export function setChartType(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  chartType: string | null | undefined
): ReportDocument {
  return patchChartObject(document, pageId, objectId, obj => ({
    ...obj,
    chartType: normalizeSlidesChartType(chartType),
  }));
}

/** Series colours for this chart; null inherits the report theme palette. */
export function setChartPalette(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  palette: string[] | null | undefined
): ReportDocument {
  return patchChartObject(document, pageId, objectId, obj => ({
    ...obj,
    chartPalette: normalizeSlidesChartPalette(palette),
  }));
}

export function setTableStyle(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  style: Partial<TableStyle> | Record<string, unknown> | null | undefined
): ReportDocument {
  const patch = style && typeof style === 'object' ? style : {};
  return patchTableObject(document, pageId, objectId, obj => ({
    ...obj,
    tableStyle: normalizeTableStyle({ ...obj.tableStyle, ...patch }),
  }));
}

/** Merge fill / bold / border onto one data cell; other cells stay as they are. */
export function setTableCellFormat(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  rowId: string,
  columnId: string,
  patch:
    | Partial<Pick<TableCellFormat, 'fill' | 'color' | 'bold' | 'borderColor' | 'borderWidthPt'>>
    | Record<string, unknown>
    | null
    | undefined
): ReportDocument {
  const row = String(rowId || '').trim();
  const column = String(columnId || '').trim();
  if (!row || !column || row === '__header__') {
    return normalizeReportDocument(document);
  }
  const patchSource = patch && typeof patch === 'object' ? patch : {};
  return patchTableObject(document, pageId, objectId, obj => {
    const existing = obj.tableStyle.cellFormats.find(
      fmt => fmt.rowId === row && fmt.columnId === column
    );
    const merged = normalizeCellFormat({
      ...(existing || {}),
      rowId: row,
      columnId: column,
      ...patchSource,
    });
    if (!merged) return obj;
    const rest = obj.tableStyle.cellFormats.filter(
      fmt => !(fmt.rowId === row && fmt.columnId === column)
    );
    return {
      ...obj,
      tableStyle: normalizeTableStyle({
        ...obj.tableStyle,
        cellFormats: [...rest, merged],
      }),
    };
  });
}

/** Point a table at a saved table; its rules, edits and style stay as they are. */
export function setTableSource(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  tableSpecId: string | null
): ReportDocument {
  const specId = String(tableSpecId || '').trim() || null;
  return patchTableObject(document, pageId, objectId, obj => ({
    ...obj,
    tableSpecId: specId,
    runId: specId ? null : obj.runId,
    pinId: specId ? null : obj.pinId,
  }));
}

export function setTableRules(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  rules: unknown[] | null | undefined
): ReportDocument {
  return patchTableObject(document, pageId, objectId, obj => ({
    ...obj,
    tableRules: normalizeTableRules(rules || []),
  }));
}

export function setTableNote(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  note: string
): ReportDocument {
  return patchTableObject(document, pageId, objectId, obj => ({
    ...obj,
    tableNote: String(note || '').trim(),
  }));
}

export function setTableEdits(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  edits: Partial<TableEdits> | Record<string, unknown> | null | undefined
): ReportDocument {
  return patchTableObject(document, pageId, objectId, obj => ({
    ...obj,
    tableEdits: normalizeTableEdits(edits || {}),
  }));
}

export function renameTableRow(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  rowId: string,
  label: string
): ReportDocument {
  return patchTableObject(document, pageId, objectId, obj => {
    const edits = normalizeTableEdits(obj.tableEdits);
    return {
      ...obj,
      tableEdits: normalizeTableEdits({
        ...edits,
        renames: { ...edits.renames, [String(rowId)]: String(label).trim() },
      }),
    };
  });
}

export function hideTableRow(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  rowId: string,
  hidden = true
): ReportDocument {
  return patchTableObject(document, pageId, objectId, obj => {
    const edits = normalizeTableEdits(obj.tableEdits);
    const target = String(rowId);
    let hiddenRowIds = [...edits.hiddenRowIds];
    if (hidden && !hiddenRowIds.includes(target)) hiddenRowIds.push(target);
    if (!hidden) hiddenRowIds = hiddenRowIds.filter(id => id !== target);
    return {
      ...obj,
      tableEdits: normalizeTableEdits({ ...edits, hiddenRowIds }),
    };
  });
}

export function reorderTableRows(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  rowIds: string[]
): ReportDocument {
  return patchTableObject(document, pageId, objectId, obj => {
    const edits = normalizeTableEdits(obj.tableEdits);
    return {
      ...obj,
      tableEdits: normalizeTableEdits({
        ...edits,
        rowOrder: (rowIds || [])
          .map(String)
          .map(id => id.trim())
          .filter(Boolean),
      }),
    };
  });
}

export function mergeTableRowsIntoNet(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  rowIds: string[],
  label = 'NET'
): ReportDocument {
  return patchTableObject(document, pageId, objectId, obj => {
    const edits = normalizeTableEdits(obj.tableEdits);
    return {
      ...obj,
      tableEdits: normalizeTableEdits({
        ...edits,
        merges: [...edits.merges, { label, rowIds: [...rowIds], hideMembers: true }],
      }),
    };
  });
}

export function presentTableObject(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  book: Record<string, unknown> | null | undefined
): PresentedBook {
  const doc = normalizeReportDocument(document);
  const page = doc.pages.find(item => item.id === String(pageId));
  const obj = page?.objects.find(item => item.id === String(objectId) && item.kind === 'table');
  if (!obj) return applyTablePresentation(book || {});
  return applyTablePresentation(book || {}, {
    style: obj.tableStyle,
    rules: obj.tableRules,
    edits: obj.tableEdits,
    defaultLabels: doc.defaultLabels,
    outputLanguage: tableOutputLanguage(doc, obj),
  });
}

export function setObjectText(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  options: { text?: string; runs?: unknown[] }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      let titleFromSlot: string | null = null;
      const objects = page.objects.map(obj => {
        if (obj.id !== String(objectId)) return obj;
        let runs = options.runs !== undefined ? normalizeTextRuns(options.runs) : [...obj.runs];
        let text = obj.text;
        if (options.text !== undefined) {
          // Do not trim on every keystroke — trailing spaces mid-phrase would be
          // eaten and words would run together in the inspector Content field.
          text = String(options.text);
          if (options.runs === undefined) runs = [];
        } else if (runs.length) {
          text = textFromRuns(runs);
        }
        if (runs.length && !text) text = textFromRuns(runs);
        // The title-slot box is what the author edits as the headline. Keep the
        // page name in the rail (and export fallback) in sync with it.
        if (String(obj.slotId || '').trim() === 'title') {
          const named = String(text || '').trim();
          if (named && named.toLowerCase() !== 'headline') titleFromSlot = named;
        }
        const paragraphs = normalizeTextParagraphsLocal(undefined, text, obj.textStyle).map(
          (para, index) => {
            const prior = (obj.paragraphs || [])[index];
            return prior
              ? { ...para, listStyle: prior.listStyle, listIndent: prior.listIndent }
              : para;
          }
        );
        // Grow with multi-line copy so line 3 is not hidden under the frame (TEN-143 C10).
        const frame = frameTallEnoughForParagraphs(obj.frame, text, obj.textStyle, {
          paragraphs,
        });
        return { ...obj, text, runs, paragraphs, frame };
      });
      return titleFromSlot ? { ...page, title: titleFromSlot, objects } : { ...page, objects };
    }),
  };
}

export function setObjectTextStyle(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  style: Partial<TextBoxStyle> | Record<string, unknown> | null | undefined
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const patch = style && typeof style === 'object' ? style : {};
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        objects: page.objects.map(obj => {
          if (obj.id !== String(objectId)) return obj;
          const textStyle = normalizeTextStyle({ ...obj.textStyle, ...patch });
          let paragraphs = obj.paragraphs;
          // Box-level list controls still seed every line when the author has not
          // set per-line levels yet (TEN-143 C10).
          if (
            'listStyle' in patch ||
            'list_style' in patch ||
            'listIndent' in patch ||
            'list_indent' in patch
          ) {
            const lines = normalizeTextParagraphsLocal(paragraphs, obj.text, textStyle);
            paragraphs = lines.map(para => ({
              ...para,
              listStyle:
                'listStyle' in patch || 'list_style' in patch
                  ? textStyle.listStyle
                  : para.listStyle,
              listIndent:
                'listIndent' in patch || 'list_indent' in patch
                  ? textStyle.listIndent
                  : para.listIndent,
            }));
          }
          let frame = obj.frame;
          if (
            'lineSpacing' in patch ||
            'line_spacing' in patch ||
            'fontSizePt' in patch ||
            'listStyle' in patch ||
            'list_style' in patch
          ) {
            // Grow the box with spacing / list so lines are not clipped (TEN-143 C10/C11).
            frame = frameTallEnoughForParagraphs(frame, obj.text, textStyle, {
              paragraphs,
            });
          }
          return {
            ...obj,
            textStyle,
            paragraphs,
            frame,
          };
        }),
      };
    }),
  };
}

/**
 * Set list style / indent on one or more paragraph lines (selection), not only the
 * caret line. Pass every index covered by Cmd-A / a multi-line selection (TEN-143 C10).
 */
export function setObjectParagraphList(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  lineIndex: number | number[],
  patch: { listStyle?: ListStyle; listIndent?: number; listIndentDelta?: number }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const indexes = Array.isArray(lineIndex) ? lineIndex : [lineIndex];
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      return {
        ...page,
        objects: page.objects.map(obj => {
          if (obj.id !== String(objectId) || obj.kind !== 'text') return obj;
          // Derive lines from text when paragraphs are empty, then patch the selection.
          const base = normalizeTextParagraphsLocal(obj.paragraphs, obj.text, obj.textStyle);
          const targetSet = new Set(
            (indexes.length ? indexes : [0]).map(i => Math.max(0, Math.min(base.length - 1, i)))
          );
          const paragraphs = base.map((para, index) => {
            if (!targetSet.has(index)) return para;
            let listIndent = para.listIndent;
            if (patch.listIndentDelta !== undefined) {
              listIndent = Math.max(
                0,
                Math.min(MAX_LIST_INDENT, para.listIndent + patch.listIndentDelta)
              );
            } else if (patch.listIndent !== undefined) {
              listIndent = Math.max(0, Math.min(MAX_LIST_INDENT, patch.listIndent));
            }
            return {
              ...para,
              listStyle: patch.listStyle ?? para.listStyle,
              listIndent,
            };
          });
          const text = paragraphs.map(p => p.text).join('\n');
          const boxList = paragraphs[0]?.listStyle || 'none';
          const boxIndent = paragraphs[0]?.listIndent || 0;
          const textStyle = normalizeTextStyle({
            ...obj.textStyle,
            listStyle: boxList,
            listIndent: boxIndent,
          });
          return {
            ...obj,
            paragraphs,
            text,
            textStyle,
            frame: frameTallEnoughForParagraphs(obj.frame, text, textStyle, { paragraphs }),
          };
        }),
      };
    }),
  };
}

/** Visual table look for format painter: theme fields only, not per-row sizes or cell ids. */
export function paintTableLook(sourceStyle: TableStyle, targetStyle: TableStyle): TableStyle {
  return normalizeTableStyle({
    ...sourceStyle,
    rowHeights: targetStyle.rowHeights,
    columnWidths: targetStyle.columnWidths,
    cellFormats: targetStyle.cellFormats,
  });
}

export function copyStyles(
  document: ReportDocument | unknown,
  pageId: string,
  sourceObjectId: string,
  targetObjectIds: string[]
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const page = doc.pages.find(item => item.id === String(pageId));
  if (!page) return doc;
  const source = page.objects.find(obj => obj.id === String(sourceObjectId));
  if (!source) return doc;
  const wanted = new Set(targetObjectIds.map(String));
  wanted.delete(String(sourceObjectId));
  return {
    ...doc,
    pages: doc.pages.map(item => {
      if (item.id !== String(pageId)) return item;
      return {
        ...item,
        objects: item.objects.map(obj => {
          if (!wanted.has(obj.id)) return obj;
          // Table → table: house style, fills, fonts, borders, freeze, and rules.
          // Keep the target's own row/column sizes, cell formats, and edits.
          if (source.kind === 'table' && obj.kind === 'table') {
            return {
              ...obj,
              tableStyle: paintTableLook(source.tableStyle, obj.tableStyle),
              tableRules: source.tableRules.map(rule => ({ ...rule })),
            };
          }
          let runs = obj.runs;
          if (source.runs.length && obj.runs.length && source.runs.length === obj.runs.length) {
            runs = normalizeTextRuns(
              source.runs.map((src, index) => ({
                ...src,
                text: obj.runs[index]?.text || '',
                binding: obj.runs[index]?.binding ?? null,
              }))
            );
          }
          return {
            ...obj,
            textStyle: { ...source.textStyle },
            runs,
          };
        }),
      };
    }),
  };
}

export function setDefaultLabels(
  document: ReportDocument | unknown,
  labels: Partial<DefaultLabels> | Record<string, unknown> | null | undefined
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return { ...doc, defaultLabels: normalizeDefaultLabels(labels) };
}

export function setOutputLanguage(
  document: ReportDocument | unknown,
  language: unknown
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return { ...doc, outputLanguage: normalizeOutputLanguage(language) };
}

/** Override the report language for one table. Blank goes back to the report language. */
export function setTableOutputLanguage(
  document: ReportDocument | unknown,
  pageId: string,
  objectId: string,
  language: unknown
): ReportDocument {
  const doc = normalizeReportDocument(document);
  return {
    ...doc,
    pages: doc.pages.map(page =>
      page.id !== String(pageId)
        ? page
        : {
            ...page,
            objects: page.objects.map(obj =>
              obj.id === String(objectId) && obj.kind === 'table'
                ? { ...obj, outputLanguage: normalizeOutputLanguage(language, true) }
                : obj
            ),
          }
    ),
  };
}

/** The language a table shows: its own override, else the report language. */
export function tableOutputLanguage(
  document: Pick<ReportDocument, 'outputLanguage'>,
  obj: Pick<ReportObject, 'outputLanguage'>
): string {
  return obj.outputLanguage || document.outputLanguage || DEFAULT_OUTPUT_LANGUAGE;
}

export function copyObjects(
  document: ReportDocument | unknown,
  pageId: string,
  objectIds: string[]
): ReportObject[] {
  const doc = normalizeReportDocument(document);
  const page = doc.pages.find(item => item.id === String(pageId));
  if (!page) return [];
  return pageObjectsById(page, objectIds).map(obj => ({
    ...obj,
    frame: { ...obj.frame },
  }));
}

export function pasteObjects(
  document: ReportDocument | unknown,
  pageId: string,
  clipboard: ReportObject[],
  offset = 0.02
): ReportDocument {
  const doc = normalizeReportDocument(document);
  const shift = Number.isFinite(offset) ? offset : 0.02;
  return {
    ...doc,
    pages: doc.pages.map(page => {
      if (page.id !== String(pageId)) return page;
      const top = page.objects.reduce((max, item) => Math.max(max, item.zIndex), 0);
      const pasted: ReportObject[] = [];
      clipboard.forEach((raw, index) => {
        const frame = normalizeFrame(raw.frame);
        const { id: _ignoredId, ...rest } = raw;
        const obj = normalizeObject(
          {
            ...rest,
            slotId: null,
            slot_id: null,
            frame: {
              x: clamp01(frame.x + shift, frame.x),
              y: clamp01(frame.y + shift, frame.y),
              w: frame.w,
              h: frame.h,
            },
            zIndex: top + index + 1,
          },
          page.layoutId
        );
        if (obj) pasted.push(obj);
      });
      const objects = [...page.objects, ...pasted].sort(
        (a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id)
      );
      return { ...page, objects };
    }),
  };
}

export function addPage(
  document: ReportDocument | unknown,
  options?: {
    title?: string;
    layoutId?: string;
    section?: string | null;
    afterPageId?: string;
  }
): ReportDocument {
  const doc = normalizeReportDocument(document);
  let layoutId = String(options?.layoutId || 'blank').trim() || 'blank';
  if (!getPageLayout(layoutId)) layoutId = 'title_and_content';
  const title = String(options?.title || '').trim() || 'Untitled page';
  const page: ReportPage = {
    id: newId('page'),
    title,
    layoutId,
    section: options?.section ? String(options.section).trim() || null : null,
    objects: placeholderObjectsForLayout(layoutId, { title }),
    hideFromExport: false,
    hideFromPublish: false,
  };
  const pages = [...doc.pages];
  if (options?.afterPageId) {
    const index = pages.findIndex(item => item.id === String(options.afterPageId));
    if (index >= 0) {
      pages.splice(index + 1, 0, page);
      return { ...doc, pages };
    }
  }
  pages.push(page);
  return { ...doc, pages };
}

export function deletePage(document: ReportDocument | unknown, pageId: string): ReportDocument {
  const doc = normalizeReportDocument(document);
  return { ...doc, pages: doc.pages.filter(page => page.id !== String(pageId)) };
}

export function searchPages(document: ReportDocument | unknown, query: string): ReportPage[] {
  const doc = normalizeReportDocument(document);
  const needle = String(query || '')
    .trim()
    .toLowerCase();
  if (!needle) return [...doc.pages];
  return doc.pages.filter(page => {
    const title = page.title.toLowerCase();
    const section = (page.section || '').toLowerCase();
    return title.includes(needle) || section.includes(needle);
  });
}

export type AlignmentGuide = {
  axis: 'x' | 'y';
  position: number;
  edge: string;
  sourceObjectId: string;
};

export function alignmentGuides(
  document: ReportDocument | unknown,
  pageId: string,
  movingFrame: Partial<ReportFrame>,
  options?: { threshold?: number; excludeObjectIds?: string[] }
): AlignmentGuide[] {
  const doc = normalizeReportDocument(document);
  const tol =
    typeof options?.threshold === 'number' && Number.isFinite(options.threshold)
      ? Math.abs(options.threshold)
      : 0.015;
  const excluded = new Set((options?.excludeObjectIds || []).map(String));
  const moving = normalizeFrame(movingFrame);
  const movingEdges: Record<string, number> = {
    left: moving.x,
    center_x: moving.x + moving.w / 2,
    right: moving.x + moving.w,
    top: moving.y,
    middle_y: moving.y + moving.h / 2,
    bottom: moving.y + moving.h,
  };
  const page = doc.pages.find(item => item.id === String(pageId));
  if (!page) return [];
  const guides: AlignmentGuide[] = [];
  for (const obj of page.objects) {
    if (excluded.has(obj.id) || obj.hidden) continue;
    const other: Record<string, number> = {
      left: obj.frame.x,
      center_x: obj.frame.x + obj.frame.w / 2,
      right: obj.frame.x + obj.frame.w,
      top: obj.frame.y,
      middle_y: obj.frame.y + obj.frame.h / 2,
      bottom: obj.frame.y + obj.frame.h,
    };
    for (const [name, value] of Object.entries(movingEdges)) {
      const axis = name === 'left' || name === 'center_x' || name === 'right' ? 'x' : 'y';
      const peer = other[name];
      if (peer === undefined) continue;
      if (Math.abs(value - peer) <= tol) {
        guides.push({
          axis,
          position: peer,
          edge: name,
          sourceObjectId: obj.id,
        });
      }
    }
  }
  return guides;
}

export function sortPages(
  document: ReportDocument | unknown,
  by: 'title' | 'alphabetically' | 'alpha' | 'significance' | 'sig' | 'score' = 'title',
  scores?: Record<string, number>
): ReportDocument {
  const doc = normalizeReportDocument(document);
  if (by === 'title' || by === 'alphabetically' || by === 'alpha') {
    return {
      ...doc,
      pages: [...doc.pages].sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
      ),
    };
  }
  if (by === 'significance' || by === 'sig' || by === 'score') {
    const scoreMap = scores || {};
    const scoreFor = (page: ReportPage): number => {
      const raw = scoreMap[page.id] ?? scoreMap[page.title];
      return typeof raw === 'number' && Number.isFinite(raw) ? raw : Number.NEGATIVE_INFINITY;
    };
    return {
      ...doc,
      pages: [...doc.pages].sort((a, b) => {
        const delta = scoreFor(b) - scoreFor(a);
        if (delta !== 0) return delta;
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      }),
    };
  }
  return doc;
}

/** Report reshape from chat: board / short / audience. Full report always kept. */

export type ReportReshapeKind = 'board' | 'short' | 'audience';

export type ReportReshapeRequest = {
  kind: ReportReshapeKind;
  maxSlides: number;
  audienceLabel: string;
  includeRecommendations: boolean | null;
  recommendationCount: number;
  placement: 'front' | 'end';
};

export type ReportReshapeResult = {
  ok: true;
  document: ReportDocument;
  variantSection: string;
  variantPageIds: string[];
  keptFull: true;
  kind: ReportReshapeKind;
  note: string;
};

const METHODS_MARKERS = ['how to read this report', 'how to read', 'methods', 'methodology'];
const APPENDIX_MARKERS = [
  'uninteresting tables',
  'weight diagnostics',
  'report context',
  'evidence appendix',
  'reasons and verbatims',
];
const VARIANT_SECTION_PREFIXES = ['board', 'short', 'audience'];
const STRUCTURAL_SECTIONS = new Set([
  'title',
  'executive summary',
  'methods',
  'methodology',
  'evidence',
  'appendix',
]);
const STRUCTURAL_TITLES = new Set([
  'study',
  'report',
  'executive summary',
  'how to read this report',
  'evidence',
]);
const PCT_PAIR_RE = /(\d+(?:\.\d+)?)\s*%\s*vs\.?\s*(\d+(?:\.\d+)?)\s*%/gi;
const INCOMPLETE_PCT_VS_RE = /\(\s*\d+(?:\.\d+)?%\s*vs\.?\s*$/i;
const WEAK_GAP_PP = 3;

function sectionLabel(kind: ReportReshapeKind, audienceLabel = ''): string {
  if (kind === 'board') return 'Board';
  if (kind === 'short') return 'Short';
  const label = String(audienceLabel || '').trim();
  return label ? `Audience · ${label}` : 'Audience';
}

function isVariantSection(section: string | null | undefined): boolean {
  const text = String(section || '')
    .trim()
    .toLowerCase();
  if (!text) return false;
  return VARIANT_SECTION_PREFIXES.some(
    prefix => text === prefix || text.startsWith(`${prefix} ·`) || text.startsWith(`${prefix}·`)
  );
}

/** True for Methods / How to read pages (not evidence appendix). */
export function isHowToReadReportPage(
  page: Pick<ReportPage, 'title' | 'section'> | null | undefined
): boolean {
  if (!page) return false;
  const title = String(page.title || '')
    .trim()
    .toLowerCase();
  const section = String(page.section || '')
    .trim()
    .toLowerCase();
  return METHODS_MARKERS.some(
    marker => title === marker || title.startsWith(marker) || section === marker
  );
}

function isMethodsOrAppendixPage(page: ReportPage): boolean {
  const title = page.title.trim().toLowerCase();
  const section = (page.section || '').trim().toLowerCase();
  if (isHowToReadReportPage(page)) {
    return true;
  }
  if (APPENDIX_MARKERS.some(marker => title.includes(marker) || section.includes(marker))) {
    return true;
  }
  return section.startsWith('evidence') || section.startsWith('appendix');
}

function isStructuralReportPage(page: ReportPage): boolean {
  const section = (page.section || '').trim().toLowerCase();
  const title = page.title.trim().toLowerCase();
  if (
    STRUCTURAL_SECTIONS.has(section) ||
    [...STRUCTURAL_SECTIONS].some(
      marker => section.startsWith(`${marker} `) || section.startsWith(`${marker}·`)
    )
  ) {
    return true;
  }
  if (STRUCTURAL_TITLES.has(title) || title.startsWith('executive summary')) return true;
  return isMethodsOrAppendixPage(page);
}

function isSourceFindingPage(page: ReportPage): boolean {
  if (isVariantSection(page.section)) return false;
  if (isStructuralReportPage(page)) return false;
  if (page.hideFromExport) return false;
  return true;
}

function pageHasVisual(page: ReportPage): boolean {
  return page.objects.some(
    obj => obj.kind === 'chart' || obj.kind === 'table' || obj.kind === 'image'
  );
}

function pageBodyText(page: ReportPage): string {
  return page.objects
    .filter(obj => obj.kind === 'text' && (obj.slotId || '').toLowerCase() !== 'title')
    .map(obj => String(obj.text || '').trim())
    .filter(Boolean)
    .join('\n');
}

function maxPctGapPp(text: string): number {
  let best = 0;
  const source = String(text || '');
  PCT_PAIR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PCT_PAIR_RE.exec(source))) {
    const left = Number(match[1]);
    const right = Number(match[2]);
    if (Number.isFinite(left) && Number.isFinite(right)) {
      best = Math.max(best, Math.abs(left - right));
    }
  }
  return best;
}

function cleanFindingTitle(title: string, body = ''): string {
  let text = String(title || '').trim();
  if (!text) return '';
  if (INCOMPLETE_PCT_VS_RE.test(text)) {
    PCT_PAIR_RE.lastIndex = 0;
    const pair = PCT_PAIR_RE.exec(String(body || ''));
    if (pair) {
      const stem = text.replace(INCOMPLETE_PCT_VS_RE, '').replace(/[ \-–—:]+$/u, '');
      text = `${stem} (${pair[1]}% vs ${pair[2]}%)`.trim();
    } else {
      text = text
        .replace(INCOMPLETE_PCT_VS_RE, '')
        .replace(/[ \-–—:(]+$/u, '')
        .trim();
    }
  }
  return text;
}

function findingStrength(page: ReportPage): [number, number, number, number] {
  const section = (page.section || '').trim().toLowerCase();
  const title = page.title || '';
  const body = pageBodyText(page);
  const gap = Math.max(maxPctGapPp(title), maxPctGapPp(body));
  const gapScore = gap > 0 && gap < WEAK_GAP_PP ? gap * 0.05 : gap;
  const insights = ['insights', 'findings', 'headline findings'].includes(section) ? 1 : 0;
  const visual = pageHasVisual(page) ? 1 : 0;
  const substance = Math.min(title.trim().length, 120) / 120;
  return [insights, visual, gapScore, substance];
}

function isWeakGapPage(page: ReportPage): boolean {
  const gap = Math.max(maxPctGapPp(page.title || ''), maxPctGapPp(pageBodyText(page)));
  return gap > 0 && gap < WEAK_GAP_PP;
}

function pickFindingPages(sources: ReportPage[], slots: number): ReportPage[] {
  if (slots <= 0) return [];
  const ranked = [...sources].sort((a, b) => {
    const left = findingStrength(a);
    const right = findingStrength(b);
    for (let i = 0; i < left.length; i += 1) {
      if (left[i]! !== right[i]!) return right[i]! - left[i]!;
    }
    return 0;
  });
  const strong = ranked.filter(page => !isWeakGapPage(page));
  // Drop tiny % gaps when any stronger page exists — do not pad the board with them.
  if (strong.length) return strong.slice(0, slots);
  return ranked.slice(0, slots);
}

function studyTitleFromPages(pages: ReportPage[]): string {
  for (const page of pages) {
    const section = (page.section || '').trim().toLowerCase();
    const title = page.title.trim();
    if (
      section === 'title' &&
      title &&
      !['study', 'report', 'untitled'].includes(title.toLowerCase())
    ) {
      return title;
    }
  }
  for (const page of pages) {
    if ((page.section || '').trim().toLowerCase() === 'title' && page.title.trim()) {
      return page.title.trim();
    }
  }
  return '';
}

function clonePageForVariant(
  page: ReportPage,
  options: { section: string; titlePrefix?: string }
): ReportPage {
  const prefix = String(options.titlePrefix || '').trim();
  const body = pageBodyText(page);
  let title = cleanFindingTitle(page.title, body);
  if (prefix && title && !title.toLowerCase().startsWith(prefix.toLowerCase())) {
    title = `${prefix}: ${title}`;
  }
  return {
    ...page,
    id: newId('page'),
    title,
    section: options.section,
    hideFromExport: false,
    hideFromPublish: false,
    objects: page.objects.map(obj => {
      const next = { ...obj, id: newId('obj') };
      if (next.kind === 'text' && (next.slotId || '').toLowerCase() === 'title') {
        next.text = title;
      }
      return next;
    }),
  };
}

function boardTitlePage(options: {
  section: string;
  studyTitle: string;
  kind: ReportReshapeKind;
  audienceLabel?: string;
}): ReportPage {
  const layoutId = 'title_page';
  const study = String(options.studyTitle || '').trim();
  let headline = 'Board briefing';
  let subtitle = study || 'Five slides for the board. Full report kept.';
  if (options.kind === 'short') {
    headline = 'Short version';
    subtitle = study || 'Condensed report. Full report kept.';
  } else if (options.kind === 'audience') {
    const audience = String(options.audienceLabel || '').trim() || 'Audience';
    headline = `For ${audience}`;
    subtitle = study || 'Audience version. Full report kept.';
  } else if (study) {
    headline = study;
    subtitle = 'Board briefing';
  }
  return {
    id: newId('page'),
    title: headline,
    layoutId,
    section: options.section,
    hideFromExport: false,
    hideFromPublish: false,
    objects: [
      {
        id: newId('obj'),
        kind: 'text',
        frame: frameForSlot(layoutId, 'title') || { x: 0.08, y: 0.28, w: 0.84, h: 0.18 },
        zIndex: 1,
        hidden: false,
        slotId: 'title',
        text: headline,
        textStyle: { ...DEFAULT_TEXT_STYLE, fontSizePt: 32, bold: true },
        runs: [],
        binding: null,
        shapeType: null,
        imageUrl: null,
        runId: null,
        pinId: null,
        tableSpecId: null,
        tableStyle: normalizeTableStyle(undefined),
        tableRules: [],
        tableEdits: normalizeTableEdits(undefined),
        tableNote: '',
        keepLive: true,
      },
      {
        id: newId('obj'),
        kind: 'text',
        frame: frameForSlot(layoutId, 'subtitle') || { x: 0.08, y: 0.5, w: 0.84, h: 0.12 },
        zIndex: 2,
        hidden: false,
        slotId: 'subtitle',
        text: subtitle,
        textStyle: { ...DEFAULT_TEXT_STYLE, fontSizePt: 18 },
        runs: [],
        binding: null,
        shapeType: null,
        imageUrl: null,
        runId: null,
        pinId: null,
        tableSpecId: null,
        tableStyle: normalizeTableStyle(undefined),
        tableRules: [],
        tableEdits: normalizeTableEdits(undefined),
        tableNote: '',
        keepLive: true,
      },
    ],
  };
}

function defaultRecommendationBullets(pages: ReportPage[], count: number): string[] {
  const wanted = Math.max(1, Math.min(count || 3, 8));
  const bullets: string[] = [];
  for (const page of pages) {
    const title = cleanFindingTitle(page.title, pageBodyText(page));
    if (!title) continue;
    bullets.push(title);
    if (bullets.length >= wanted) break;
  }
  while (bullets.length < wanted) bullets.push('Add an implication here.');
  return bullets.slice(0, wanted);
}

function recommendationsPage(options: {
  section: string;
  bullets: string[];
  title?: string;
}): ReportPage {
  const layoutId = 'title_and_content';
  const title = options.title || 'Recommendations';
  const lines = options.bullets.map(item => String(item).trim()).filter(Boolean);
  // Plain lines — listStyle:bullet adds the marker in the editor.
  const body = (lines.length ? lines : ['Add an implication here.']).join('\n');
  return {
    id: newId('page'),
    title,
    layoutId,
    section: options.section,
    hideFromExport: false,
    hideFromPublish: false,
    objects: [
      {
        id: newId('obj'),
        kind: 'text',
        frame: frameForSlot(layoutId, 'title') || { x: 0.06, y: 0.06, w: 0.88, h: 0.12 },
        zIndex: 1,
        hidden: false,
        slotId: 'title',
        text: title,
        textStyle: { ...DEFAULT_TEXT_STYLE, fontSizePt: 28, bold: true },
        runs: [],
        binding: null,
        shapeType: null,
        imageUrl: null,
        runId: null,
        pinId: null,
        tableSpecId: null,
        tableStyle: normalizeTableStyle(undefined),
        tableRules: [],
        tableEdits: normalizeTableEdits(undefined),
        tableNote: '',
        keepLive: true,
      },
      {
        id: newId('obj'),
        kind: 'text',
        frame: frameForSlot(layoutId, 'content') || { x: 0.06, y: 0.22, w: 0.88, h: 0.68 },
        zIndex: 2,
        hidden: false,
        slotId: 'content',
        text: body,
        textStyle: { ...DEFAULT_TEXT_STYLE, listStyle: 'bullet', fontSizePt: 18 },
        runs: [],
        binding: null,
        shapeType: null,
        imageUrl: null,
        runId: null,
        pinId: null,
        tableSpecId: null,
        tableStyle: normalizeTableStyle(undefined),
        tableRules: [],
        tableEdits: normalizeTableEdits(undefined),
        tableNote: '',
        keepLive: true,
      },
    ],
  };
}

export function reshapeReportDocument(
  document: ReportDocument | unknown,
  options: {
    kind: ReportReshapeKind | string;
    maxSlides?: number;
    audienceLabel?: string;
    includeRecommendations?: boolean | null;
    recommendationCount?: number;
    recommendationBullets?: string[] | null;
    placement?: 'front' | 'end' | string;
  }
): ReportReshapeResult {
  const doc = normalizeReportDocument(document);
  const kind = String(options.kind || '')
    .trim()
    .toLowerCase() as ReportReshapeKind;
  if (kind !== 'board' && kind !== 'short' && kind !== 'audience') {
    throw new Error('kind must be board, short, or audience');
  }
  const slideCap = Math.max(1, Math.min(Number(options.maxSlides) || 5, 20));
  const section = sectionLabel(kind, options.audienceLabel);
  let wantRecs = options.includeRecommendations;
  if (wantRecs == null) wantRecs = kind === 'board' || kind === 'audience';
  wantRecs = Boolean(wantRecs);
  let wantTitle = kind === 'board' || slideCap >= 4;
  let findingSlots = Math.max(0, slideCap - (wantTitle ? 1 : 0) - (wantRecs ? 1 : 0));
  if (findingSlots === 0 && slideCap >= 1 && !wantRecs) {
    findingSlots = 1;
    wantTitle = false;
  } else if (findingSlots === 0 && wantRecs && slideCap >= 2) {
    findingSlots = Math.max(1, slideCap - 1 - (wantTitle ? 1 : 0));
    if (findingSlots < 1) {
      wantTitle = false;
      findingSlots = Math.max(1, slideCap - 1);
    }
  }

  const kept = doc.pages.filter(page => (page.section || '') !== section);
  const sources = kept.filter(isSourceFindingPage);
  let chosen = pickFindingPages(sources, findingSlots);
  if (!chosen.length && sources.length && findingSlots > 0) {
    chosen = sources.slice(0, 1);
  }
  const titlePrefix =
    kind === 'audience' && String(options.audienceLabel || '').trim()
      ? String(options.audienceLabel).trim()
      : '';

  const variantPages: ReportPage[] = [];
  if (wantTitle) {
    variantPages.push(
      boardTitlePage({
        section,
        studyTitle: studyTitleFromPages(kept),
        kind,
        audienceLabel: options.audienceLabel,
      })
    );
  }
  for (const page of chosen) {
    variantPages.push(clonePageForVariant(page, { section, titlePrefix }));
  }

  if (wantRecs) {
    const bullets = (options.recommendationBullets || [])
      .map(item => String(item).trim())
      .filter(Boolean);
    const resolved =
      bullets.length > 0
        ? bullets
        : defaultRecommendationBullets(chosen, options.recommendationCount ?? 3);
    const recTitle = kind === 'board' ? 'Implications' : 'Recommendations';
    variantPages.push(recommendationsPage({ section, bullets: resolved, title: recTitle }));
  }

  let trimmed = variantPages;
  if (trimmed.length > slideCap) {
    if (wantRecs && trimmed.length >= 2) {
      const head = wantTitle ? trimmed.slice(0, 1) : [];
      const tail = trimmed.slice(-1);
      const mid = trimmed.slice(head.length, trimmed.length - 1);
      const keepMid = Math.max(0, slideCap - head.length - tail.length);
      trimmed = [...head, ...mid.slice(0, keepMid), ...tail];
    } else {
      trimmed = trimmed.slice(0, slideCap);
    }
  }

  const place = String(options.placement || 'front')
    .trim()
    .toLowerCase();
  const pages =
    place === 'end' || place === 'after' || place === 'back'
      ? [...kept, ...trimmed]
      : [...trimmed, ...kept];

  return {
    ok: true,
    document: { ...doc, pages },
    variantSection: section,
    variantPageIds: trimmed.map(page => page.id),
    keptFull: true,
    kind,
    note: `${section} version added at the ${
      place === 'end' || place === 'after' || place === 'back' ? 'end' : 'front'
    }. Full report kept.`,
  };
}

/**
 * Chat cannot take a .pptx. Point update-in-place asks to Report → Export instead of
 * reshaping, building a new deck, or claiming the feature is missing.
 */
export const POWERPOINT_UPDATE_NOT_YET =
  'Chat cannot take a PowerPoint file. Open Report → Export → PowerPoint → Update a deck you already have, choose the .pptx, review what will change, then Update deck.';

/**
 * True when chat asks to push new figures into a deck the client already has.
 * Point them to Report → Export; do not invent a review UI in chat.
 */
export function asksPowerpointUpdateInPlace(message: string): boolean {
  const folded = String(message || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!folded) return false;
  if (!/\b(?:power\s*point|powerpoint|\.?pptx|deck)\b/.test(folded)) return false;
  return (
    /\bpowerpoint update\b/.test(folded) ||
    /\bupdate in place\b/.test(folded) ||
    /\bupdate (?:an? |the )?(?:existing |exported |uploaded |client(?:'s)? )?(?:powerpoint|power\s*point|\.pptx|pptx|deck)\b/.test(
      folded
    ) ||
    /\b(?:push|refresh|replace)\b.{0,48}\b(?:numbers?|figures?|data|wave)\b.{0,40}\b(?:into|in)\b.{0,24}\b(?:deck|powerpoint|power\s*point|pptx)\b/.test(
      folded
    ) ||
    /\b(?:new |latest )?wave (?:numbers?|figures?)\b.{0,40}\b(?:into|in)\b.{0,24}\b(?:existing |exported |uploaded )?(?:deck|powerpoint|pptx)\b/.test(
      folded
    )
  );
}

/**
 * True when chat asks to build a deck from the survey, not reshape a stored report.
 * ``short`` / ``deck`` / ``audience`` overlap both products — reshape must not win
 * on those words alone when the ask is a new PowerPoint / client deck.
 * Update-in-place asks are not new builds (see asksPowerpointUpdateInPlace).
 */
export function asksNewClientDeckBuild(message: string): boolean {
  const folded = String(message || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!folded) return false;
  if (asksPowerpointUpdateInPlace(folded)) return false;
  if (
    /\bversion of (?:the )?(?:report|findings|deck)\b/.test(folded) ||
    /\bboard version\b/.test(folded) ||
    /\baudience version\b/.test(folded) ||
    /\bshort version\b/.test(folded) ||
    /\bcondensed version\b/.test(folded) ||
    /\bbrief version\b/.test(folded) ||
    /\brefine for\b/.test(folded) ||
    /\bkeep (?:the )?full report\b/.test(folded) ||
    /\b(?:of|from) (?:the )?existing report\b/.test(folded) ||
    /\bboard deck\b/.test(folded)
  ) {
    return false;
  }
  return (
    /\bclient[- ]?deck\b/.test(folded) ||
    /\b(?:power\s*point|powerpoint)\b/.test(folded) ||
    /\b\.?pptx\b/.test(folded) ||
    /\b(?:make|build|create|export|generate|put together)\b.{0,64}\b(?:presentation|slide deck|(?:a |an |the )?(?:short )?deck)\b/.test(
      folded
    )
  );
}

export function parseReportReshapeRequest(message: string): ReportReshapeRequest | null {
  const text = String(message || '').trim();
  if (!text) return null;
  const folded = text.toLowerCase().replace(/\s+/g, ' ');

  // New client-deck / PowerPoint builds must reach the agent (build_client_deck).
  // Do not treat "short client deck" or "deck … audience" as a report reshape —
  // the chat interceptor would otherwise POST /report/reshape and refuse on an
  // empty report instead of building a deck.
  if (asksNewClientDeckBuild(folded)) return null;

  const boardHit =
    /\b(board|exec|executive|c[-\s]?suite)\b.{0,40}\b(version|deck|slides?|report)\b/.test(
      folded
    ) ||
    /\b(version|deck|slides?|report)\b.{0,40}\b(board|exec|executive|c[-\s]?suite)\b/.test(
      folded
    ) ||
    /\b5\s*slides?\b.{0,40}\bboard\b/.test(folded) ||
    /\bboard\b.{0,30}\b5\s*slides?\b/.test(folded) ||
    /\bfindings?\b.{0,40}\bfor (?:the )?board\b/.test(folded) ||
    /\bboard version\b/.test(folded);

  // Prefer version/slides/report — bare "… deck" used to steal "short client deck"
  // builds. New-deck exclusion above is the primary guard; this keeps short
  // reshape tied to report/findings wording.
  const shortHit =
    /\b(short|shorter|condensed|brief)\b.{0,30}\b(version|slides?|report)\b/.test(folded) ||
    /\b(version|slides?|report)\b.{0,30}\b(short|shorter|condensed|brief)\b/.test(folded);

  const audienceHit =
    /\bfor (?:a |the )?(?:different |new )?audience\b/.test(folded) ||
    /\baudience version\b/.test(folded) ||
    /\brefine for (?:a |an |the )?[\w\s-]{2,40}\b/.test(folded) ||
    /\bfor (?:the )?(board|executives?|leadership|clients?|stakeholders?)\b/.test(folded);

  let kind: ReportReshapeKind | null = null;
  let audienceLabel = '';

  if (boardHit) {
    kind = 'board';
  } else if (shortHit) {
    kind = 'short';
  } else if (audienceHit) {
    kind = 'audience';
    const match = folded.match(
      /\bfor (?:a |an |the )?([\w][\w\s-]{1,40}?)(?:\s+(?:version|deck|slides?|report)\b|$)/
    );
    if (match?.[1]) {
      const candidate = match[1].trim().replace(/[.,]+$/, '');
      if (
        candidate &&
        !['different audience', 'new audience', 'audience', 'a different audience'].includes(
          candidate
        )
      ) {
        audienceLabel = candidate.replace(/\b\w/g, ch => ch.toUpperCase());
      }
    }
    if (!audienceLabel) {
      for (const named of ['board', 'executives', 'leadership', 'clients', 'stakeholders']) {
        if (new RegExp(`\\b${named}\\b`).test(folded)) {
          audienceLabel = named.replace(/\b\w/g, ch => ch.toUpperCase());
          break;
        }
      }
    }
  }

  if (!kind) return null;

  let maxSlides = kind === 'board' ? 5 : kind === 'short' ? 8 : 6;
  const slideMatch = folded.match(/\b(\d{1,2})\s*slides?\b/);
  if (slideMatch) {
    maxSlides = Math.max(1, Math.min(Number(slideMatch[1]) || maxSlides, 20));
  }

  let includeRecommendations: boolean | null = null;
  let recommendationCount = 3;
  if (/\brecommendations?\b/.test(folded)) {
    includeRecommendations = true;
    const recMatch = folded.match(/\b(\d)\s*recommendations?\b/);
    if (recMatch) recommendationCount = Math.max(1, Math.min(Number(recMatch[1]) || 3, 8));
  } else if (kind === 'short') {
    includeRecommendations = false;
  }

  return {
    kind,
    maxSlides,
    audienceLabel,
    includeRecommendations,
    recommendationCount,
    placement: 'front',
  };
}

/** Wire shape the deck export endpoint accepts (snake_case). */
export function reportDocumentForApi(document: ReportDocument | unknown): Record<string, unknown> {
  const doc = normalizeReportDocument(document);
  return {
    page_width_in: doc.pageWidthIn,
    page_height_in: doc.pageHeightIn,
    aspect: doc.aspect,
    default_labels: {
      net: doc.defaultLabels.net,
      total: doc.defaultLabels.total,
    },
    output_language: doc.outputLanguage,
    page_footer: {
      base_line: doc.pageFooter.baseLine,
      page_numbers: doc.pageFooter.pageNumbers,
      page_number_template: doc.pageFooter.pageNumberTemplate,
    },
    theme: reportThemeForApi(doc.theme),
    page_templates: doc.pageTemplates.map(template => ({
      id: template.id,
      name: template.name,
      kind: template.kind,
      layout_id: template.layoutId,
      title: template.title,
      section: template.section,
      objects: template.objects,
    })),
    pages: doc.pages.map(page => ({
      id: page.id,
      title: page.title,
      layout_id: page.layoutId,
      section: page.section,
      hide_from_export: page.hideFromExport,
      hide_from_publish: page.hideFromPublish,
      objects: page.objects.map(obj => ({
        id: obj.id,
        kind: obj.kind,
        frame: obj.frame,
        z_index: obj.zIndex,
        hidden: obj.hidden,
        slot_id: obj.slotId,
        text: obj.text,
        text_style: {
          font_family: obj.textStyle.fontFamily,
          font_size_pt: obj.textStyle.fontSizePt,
          color: obj.textStyle.color,
          bold: obj.textStyle.bold,
          italic: obj.textStyle.italic,
          underline: obj.textStyle.underline,
          strikethrough: obj.textStyle.strikethrough,
          align: obj.textStyle.align,
          vertical_align: obj.textStyle.verticalAlign,
          line_spacing: obj.textStyle.lineSpacing,
          list_style: obj.textStyle.listStyle,
          list_indent: obj.textStyle.listIndent,
        },
        paragraphs: (obj.paragraphs || []).map(para => ({
          text: para.text,
          list_style: para.listStyle,
          list_indent: para.listIndent,
        })),
        runs: obj.runs.map(run => ({
          text: run.text,
          bold: run.bold,
          italic: run.italic,
          underline: run.underline,
          strikethrough: run.strikethrough,
          color: run.color,
          font_family: run.fontFamily,
          font_size_pt: run.fontSizePt,
          href: run.href,
          binding: textBindingForApi(run.binding),
        })),
        binding: textBindingForApi(obj.binding),
        shape_type: obj.shapeType,
        image_url: obj.imageUrl,
        run_id: obj.runId,
        pin_id: obj.pinId,
        table_spec_id: obj.tableSpecId,
        table_style: tableStyleForApi(obj.tableStyle),
        table_rules: tableRulesForApi(obj.tableRules),
        table_edits: tableEditsForApi(obj.tableEdits),
        table_note: obj.kind === 'table' ? obj.tableNote || '' : '',
        output_language: obj.outputLanguage || '',
        chart_type: obj.kind === 'chart' ? obj.chartType || null : null,
        chart_palette:
          obj.kind === 'chart' && obj.chartPalette?.length ? [...obj.chartPalette] : null,
        keep_live: obj.keepLive,
      })),
    })),
  };
}

/** True when a visible text box on the page already states the base ("Base: …", "n = …", or a live base). */
export function pageStatesBase(page: Pick<ReportPage, 'objects'> | null | undefined): boolean {
  if (!page) return false;
  return page.objects.some(obj => {
    if (obj.kind !== 'text' || obj.hidden) return false;
    if (obj.binding?.kind === 'sample_size') return true;
    if (obj.runs.some(run => run.binding?.kind === 'sample_size')) return true;
    return /^\s*(?:base\b|n\s*=|unweighted\b)/i.test(objectPlainTextForFit(obj));
  });
}
