/** Table styling, persistent rules, and in-table edits (Displayr-style presentation). */

import { localiseBook } from '@/lib/output-labels';

export const TABLE_STYLE_PRESETS = [
  'default',
  'banded',
  'compact',
  'client',
  'brand_health',
] as const;
export type TableStylePreset = (typeof TABLE_STYLE_PRESETS)[number];

/** House / Banded / Minimal — labels from report-editor artboard 9a. */
export const HOUSE_STYLE_OPTIONS: { id: TableStylePreset; label: string }[] = [
  { id: 'default', label: 'House' },
  { id: 'banded', label: 'Banded' },
  { id: 'compact', label: 'Minimal' },
];

export const RULE_TYPES = [
  'hide_small_base',
  'hide_empty',
  'hide_non_significant',
  'sort',
  'show_top_k',
  'colour_scale',
  'highlight',
  'shade_alternate_rows',
  'shade_net_rows',
  'shade_alternate_spans',
  'add_rank_column',
  'add_difference_column',
  'add_span_average',
  'add_span_total',
  'add_effective_base_row',
  'add_row_difference',
  'text_for_missing',
  'text_for_small',
  'text_on_threshold',
  'hide_decimals',
  'colour_chosen',
  'highlight_vs_reference',
  'show_row_range',
  'stats_to_top',
  'rolling_average',
] as const;
export type TableRuleType = (typeof RULE_TYPES)[number];

export type HideMode = 'hide_row' | 'blank_cell';
export type RuleAxis = 'rows' | 'columns' | 'both';
export type SortDirection = 'asc' | 'desc';
export type HighlightOp = 'above' | 'below' | 'equal';
export type StatKey =
  | 'percent'
  | 'row_percent'
  | 'total_percent'
  | 'count'
  | 'mean'
  | 'unweighted_n';

export type TableCellFormat = {
  rowId: string;
  columnId: string;
  fill: string;
  color: string;
  bold: boolean;
  borderColor: string;
  borderWidthPt: number;
};

export type TableStyle = {
  preset: TableStylePreset;
  fontFamily: string;
  fontSizePt: number;
  headerFill: string;
  headerColor: string;
  bodyFill: string;
  bodyColor: string;
  borderColor: string;
  borderWidthPt: number;
  freezeHeader: boolean;
  rowHeights: Record<string, number>;
  columnWidths: Record<string, number>;
  cellFormats: TableCellFormat[];
};

export type TableRule = {
  id: string;
  type: TableRuleType;
  enabled: boolean;
  mode?: HideMode;
  threshold?: number;
  axis?: RuleAxis;
  by?: string;
  direction?: SortDirection;
  protectNets?: boolean;
  k?: number;
  statistic?: StatKey;
  columnId?: string | null;
  leftColumnId?: string | null;
  rightColumnId?: string | null;
  /** Row difference: first / second row by label or id. */
  rowA?: string | null;
  rowB?: string | null;
  label?: string | null;
  lowColor?: string;
  highColor?: string;
  op?: HighlightOp;
  value?: number;
  fill?: string;
  color?: string;
  /** Text a rule writes into a cell, or adds after its value. */
  text?: string;
  /** Decimal places kept when hiding decimals without rounding. */
  places?: number;
  /** Rows or columns a colour rule is aimed at (labels or ids). */
  rowIds?: string[];
  columnIds?: string[];
  /** What a comparison rule colours against: the NET row, or one column. */
  reference?: string;
  start?: number;
  end?: number | null;
};

export type TableNetMerge = {
  id: string;
  label: string;
  rowIds: string[];
  hideMembers: boolean;
};

export type TableEdits = {
  renames: Record<string, string>;
  hiddenRowIds: string[];
  hiddenColumnIds: string[];
  rowOrder: string[];
  merges: TableNetMerge[];
};

export type PresentationCellStyle = {
  rowId: string;
  columnId: string;
  fill?: string;
  color?: string;
  bold?: boolean;
  borderColor?: string;
  borderWidthPt?: number;
  /** Replaces the cell's text. */
  text?: string;
  /** Added after the cell's text. */
  suffix?: string;
};

export type BannerBookLike = {
  banner_columns?: Array<Record<string, unknown>>;
  rows?: Array<Record<string, unknown>>;
  cells?: Array<Record<string, unknown>>;
  stubs?: Array<Record<string, unknown>>;
  letters?: Array<Record<string, unknown>>;
  tests?: unknown;
  [key: string]: unknown;
};

export type PresentedBook = BannerBookLike & {
  rows: Array<Record<string, unknown>>;
  presentation: {
    style: TableStyle;
    rules: TableRule[];
    edits: TableEdits;
    cellStyles: PresentationCellStyle[];
  };
};

const RULE_TYPE_SET = new Set<string>(RULE_TYPES);
const PRESET_SET = new Set<string>(TABLE_STYLE_PRESETS);
const HIDE_MODES = new Set<HideMode>(['hide_row', 'blank_cell']);
const AXES = new Set<RuleAxis>(['rows', 'columns', 'both']);
const SORT_DIRECTIONS = new Set<SortDirection>(['asc', 'desc']);
const HIGHLIGHT_OPS = new Set<HighlightOp>(['above', 'below', 'equal']);
const STAT_KEYS = new Set<StatKey>([
  'percent',
  'row_percent',
  'total_percent',
  'count',
  'mean',
  'unweighted_n',
]);

export const DEFAULT_TABLE_STYLE: TableStyle = {
  preset: 'default',
  fontFamily: 'Inter',
  fontSizePt: 10,
  headerFill: '#F6F6F3',
  headerColor: '#1B1C1A',
  bodyFill: '#FFFFFF',
  bodyColor: '#1B1C1A',
  borderColor: '#E7E6E1',
  borderWidthPt: 0.5,
  freezeHeader: true,
  rowHeights: {},
  columnWidths: {},
  cellFormats: [],
};

const PRESET_OVERRIDES: Partial<Record<TableStylePreset, Partial<TableStyle>>> = {
  banded: {
    bodyFill: '#FFFFFF',
    headerFill: '#F6F6F3',
    borderWidthPt: 0.5,
  },
  compact: { fontSizePt: 8, borderWidthPt: 0.25, headerFill: '#FFFFFF' },
  client: {
    fontFamily: 'Georgia',
    fontSizePt: 11,
    headerFill: '#1B1C1A',
    headerColor: '#FFFFFF',
    borderColor: '#1B1C1A',
  },
  brand_health: {
    headerFill: '#E8F1ED',
    headerColor: '#1E6B58',
    borderColor: '#1E6B58',
  },
};

const PRESET_ALIASES: Record<string, TableStylePreset> = {
  house: 'default',
  minimal: 'compact',
};

const HEX6 = /^[0-9A-Fa-f]{6}$/;
const HEX3 = /^[0-9A-Fa-f]{3}$/;

function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(16).slice(2, 12)}`;
}

function coerceHexColor(value: unknown, fallback: string): string {
  if (value == null) return fallback;
  let text = String(value).trim();
  if (text.startsWith('#')) text = text.slice(1);
  if (HEX3.test(text))
    text = text
      .split('')
      .map(ch => ch + ch)
      .join('');
  if (!HEX6.test(text)) return fallback;
  return `#${text.toUpperCase()}`;
}

function coerceFloat(value: unknown, fallback: number, minimum?: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  if (minimum != null && number < minimum) return fallback;
  return number;
}

function coerceInt(value: unknown, fallback: number, minimum?: number): number {
  const number = Number.parseInt(String(value), 10);
  if (!Number.isFinite(number)) return fallback;
  if (minimum != null && number < minimum) return fallback;
  return number;
}

function coerceBool(value: unknown, fallback: boolean): boolean {
  if (value == null) return fallback;
  if (typeof value === 'boolean') return value;
  const text = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(text)) return true;
  if (['0', 'false', 'no', 'off'].includes(text)) return false;
  return fallback;
}

export function normalizeCellFormat(raw: unknown): TableCellFormat | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const rowId = String(source.row_id || source.rowId || '').trim();
  const columnId = String(source.column_id || source.columnId || '').trim();
  if (!rowId || !columnId) return null;
  return {
    rowId,
    columnId,
    fill: coerceHexColor(source.fill || source.background, '#FFFFFF'),
    color: coerceHexColor(source.color || source.text_color || source.textColor, '#1B1C1A'),
    bold: coerceBool(source.bold, false),
    borderColor: coerceHexColor(source.border_color || source.borderColor, '#E7E6E1'),
    borderWidthPt: coerceFloat(source.border_width_pt ?? source.borderWidthPt, 0.5, 0),
  };
}

export function tableStylePresetLabel(preset: TableStylePreset | string): string {
  const key = String(preset || '')
    .trim()
    .toLowerCase();
  const mapped = PRESET_ALIASES[key] || (PRESET_SET.has(key) ? (key as TableStylePreset) : null);
  const option = HOUSE_STYLE_OPTIONS.find(item => item.id === mapped);
  if (option) return option.label;
  if (key === 'client') return 'Client';
  if (key === 'brand_health') return 'Brand health';
  return 'House';
}

export function tableRuleLabel(rule: TableRule, columnLabels?: Record<string, string>): string {
  switch (rule.type) {
    case 'hide_small_base':
      if (rule.mode === 'blank_cell') {
        return `Amber when base under ${rule.threshold ?? 30}`;
      }
      return `Hide rows with base under ${rule.threshold ?? 30}`;
    case 'hide_empty':
      return rule.axis === 'columns'
        ? 'Hide empty columns'
        : rule.axis === 'both'
          ? 'Hide empty rows and columns'
          : 'Hide empty rows';
    case 'hide_non_significant':
      return 'Hide rows with nothing significant';
    case 'sort': {
      const order = rule.direction === 'asc' ? 'low to high' : 'high to low';
      const by = String(rule.by || 'average');
      if (by === 'average') return `Sort rows by average (${order})`;
      if (by === 'row_base') return `Sort rows by sample size (${order})`;
      // Chat may resolve to a banner id, or keep the printed label (TEN-147 C5).
      // Bare ids without a label map stay "a column" (not "Sort rows by a").
      const fromMap =
        columnLabels?.[by]?.trim() ||
        Object.values(columnLabels || {})
          .find(label => label.trim().toLowerCase() === by.toLowerCase())
          ?.trim() ||
        '';
      const printedLabel = /[A-Z\s]/.test(by) ? by.trim() : '';
      const column = fromMap || printedLabel;
      return column ? `Sort rows by ${column} (${order})` : `Sort rows by a column (${order})`;
    }
    case 'show_top_k':
      return `Show top ${rule.k ?? 5} rows`;
    case 'colour_scale':
      return 'Colour scale on values';
    case 'highlight':
      if (rule.op === 'above' && rule.color?.toUpperCase() === '#1E6B58') {
        return 'Bold + green when significantly higher';
      }
      if (rule.op === 'below' && (rule.statistic === 'unweighted_n' || rule.fill === '#F5E6C8')) {
        return `Amber when base under ${rule.value ?? 50}`;
      }
      if (rule.op === 'above') return `Highlight values above ${rule.value ?? 0}`;
      if (rule.op === 'below') return `Highlight values below ${rule.value ?? 0}`;
      return `Highlight values equal to ${rule.value ?? 0}`;
    case 'shade_alternate_rows':
      return 'Shade alternate rows';
    case 'shade_net_rows':
      return 'Shade NET rows';
    case 'shade_alternate_spans':
      return 'Shade alternate column groups';
    case 'hide_decimals': {
      const places = rule.places ?? 0;
      return places === 0
        ? 'Hide decimals without rounding'
        : `Show ${places} decimal${places === 1 ? '' : 's'} without rounding`;
    }
    case 'add_rank_column':
      return rule.label?.trim() ? `Add rank column (${rule.label.trim()})` : 'Add rank column';
    case 'add_difference_column':
      return rule.label?.trim()
        ? `Add difference column (${rule.label.trim()})`
        : 'Add difference between columns';
    case 'add_span_average':
      return 'Average within each span';
    case 'add_span_total':
      return 'Total within each span';
    case 'add_effective_base_row':
      return rule.label?.trim()
        ? `Add effective base row (${rule.label.trim()})`
        : 'Add effective base row';
    case 'add_row_difference':
      return rule.label?.trim()
        ? `Add difference between rows (${rule.label.trim()})`
        : 'Add difference between rows';
    case 'text_for_missing':
      return `Show ${rule.text || '–'} in empty cells`;
    case 'text_for_small':
      return `Show ${rule.text || '<1%'} for values under ${rule.value ?? 1}`;
    case 'text_on_threshold':
      return `Add ${rule.text || '▲'} to values ${rule.op === 'below' ? 'below' : 'above'} ${rule.value ?? 50}`;
    case 'colour_chosen': {
      const rows = rule.rowIds?.length ?? 0;
      const cols = (rule.columnIds || [])
        .map(id => columnLabels?.[id]?.trim() || '')
        .filter(Boolean);
      if (rows && cols.length)
        return `Colour ${rows} row${rows === 1 ? '' : 's'} and ${cols.join(', ')}`;
      if (rows) return `Colour ${rows} chosen row${rows === 1 ? '' : 's'}`;
      if (cols.length) return `Colour ${cols.join(', ')}`;
      return 'Colour chosen rows or columns';
    }
    case 'highlight_vs_reference': {
      const word = rule.op === 'below' ? 'below' : 'above';
      const ref = String(rule.reference || 'net');
      if (ref.toLowerCase() === 'net') return `Colour cells ${word} the NET`;
      const column = columnLabels?.[ref]?.trim();
      return column ? `Colour cells ${word} ${column}` : `Colour cells ${word} one column`;
    }
    case 'show_row_range':
      return rule.end
        ? `Show rows ${rule.start ?? 1} to ${rule.end}`
        : `Show rows from ${rule.start ?? 1}`;
    case 'stats_to_top':
      return 'Move bottom statistics to the top';
    case 'rolling_average': {
      const periods = rule.k ?? 2;
      return `Replace values with ${periods}-wave rolling average`;
    }
    default:
      return 'Table rule';
  }
}

/** Ready-made rules offered from the Rules ▾ menu / + Add rule. */
export const TABLE_RULE_CATALOG: {
  id: string;
  label: string;
  rule: Omit<TableRule, 'id' | 'enabled'> & { enabled?: boolean };
}[] = [
  {
    id: 'sig-higher',
    label: 'Bold + green when significantly higher',
    rule: {
      type: 'highlight',
      op: 'above',
      value: 0,
      statistic: 'percent',
      fill: '#E8F1ED',
      color: '#1E6B58',
    },
  },
  {
    id: 'amber-base',
    label: 'Amber when base under 50',
    rule: {
      type: 'highlight',
      op: 'below',
      value: 50,
      statistic: 'unweighted_n',
      fill: '#F5E6C8',
      color: '#A15C12',
    },
  },
  {
    id: 'hide-small-base',
    label: 'Hide rows with small base',
    rule: { type: 'hide_small_base', mode: 'hide_row', threshold: 30, axis: 'rows' },
  },
  {
    id: 'blank-small-base',
    label: 'Blank cells with small base',
    rule: { type: 'hide_small_base', mode: 'blank_cell', threshold: 30, axis: 'rows' },
  },
  {
    id: 'hide-empty',
    label: 'Hide empty rows and columns',
    rule: { type: 'hide_empty', axis: 'both' },
  },
  {
    id: 'hide-nonsig',
    label: 'Hide rows with nothing significant',
    rule: { type: 'hide_non_significant', axis: 'rows' },
  },
  {
    id: 'sort-desc',
    label: 'Sort rows by average (high to low)',
    rule: { type: 'sort', by: 'average', direction: 'desc', protectNets: true },
  },
  {
    id: 'top-k',
    label: 'Show top 5 rows',
    rule: { type: 'show_top_k', k: 5, by: 'average', direction: 'desc', protectNets: true },
  },
  {
    id: 'colour-scale',
    label: 'Colour scale on values',
    rule: { type: 'colour_scale', statistic: 'percent', lowColor: '#FFFFFF', highColor: '#1E6B58' },
  },
  {
    id: 'shade-alt',
    label: 'Shade alternate rows',
    rule: { type: 'shade_alternate_rows', fill: '#F6F6F3' },
  },
  {
    id: 'shade-spans',
    label: 'Shade alternate column groups',
    rule: { type: 'shade_alternate_spans', fill: '#F6F6F3' },
  },
  {
    id: 'shade-net',
    label: 'Shade NET rows',
    rule: { type: 'shade_net_rows', fill: '#E8F1ED' },
  },
  {
    id: 'hide-decimals',
    label: 'Hide decimals without rounding',
    rule: { type: 'hide_decimals', places: 0, statistic: 'percent' },
  },
  {
    id: 'add-rank',
    label: 'Add rank column',
    rule: {
      type: 'add_rank_column',
      by: 'average',
      direction: 'desc',
      statistic: 'percent',
      protectNets: true,
      label: 'Rank',
    },
  },
  {
    id: 'add-difference',
    label: 'Add difference between columns',
    rule: {
      type: 'add_difference_column',
      statistic: 'percent',
    },
  },
  {
    id: 'span-average',
    label: 'Average within each span',
    rule: { type: 'add_span_average' },
  },
  {
    id: 'span-total',
    label: 'Total within each span',
    rule: { type: 'add_span_total' },
  },
  {
    id: 'effective-base',
    label: 'Add effective base row',
    rule: { type: 'add_effective_base_row', label: 'Effective base' },
  },
  {
    id: 'row-difference',
    label: 'Add difference between rows',
    rule: { type: 'add_row_difference', statistic: 'percent' },
  },
  {
    id: 'above-net',
    label: 'Highlight cells above the NET',
    rule: {
      type: 'highlight_vs_reference',
      reference: 'net',
      op: 'above',
      statistic: 'percent',
      fill: '#E8F1ED',
      color: '#1E6B58',
    },
  },
  {
    id: 'below-net',
    label: 'Highlight cells below the NET',
    rule: {
      type: 'highlight_vs_reference',
      reference: 'net',
      op: 'below',
      statistic: 'percent',
      fill: '#F5E6C8',
      color: '#A15C12',
    },
  },
  {
    id: 'text-over',
    label: 'Add ▲ to values above 50',
    rule: { type: 'text_on_threshold', op: 'above', value: 50, text: '▲', statistic: 'percent' },
  },
  {
    id: 'text-small',
    label: 'Show <1% for values under 1',
    rule: { type: 'text_for_small', value: 1, text: '<1%', statistic: 'percent' },
  },
  {
    id: 'missing-symbol',
    label: 'Show – in empty cells',
    rule: { type: 'text_for_missing', text: '–' },
  },
  {
    id: 'row-range',
    label: 'Show rows 1 to 10',
    rule: { type: 'show_row_range', start: 1, end: 10 },
  },
  {
    id: 'stats-top',
    label: 'Move bottom statistics to the top',
    rule: { type: 'stats_to_top' },
  },
  {
    id: 'rolling-average',
    label: 'Replace values with 2-wave rolling average',
    rule: { type: 'rolling_average', k: 2, statistic: 'percent', axis: 'columns' },
  },
];

export function normalizeTableStyle(raw: unknown): TableStyle {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  let presetRaw = String(source.preset || DEFAULT_TABLE_STYLE.preset)
    .trim()
    .toLowerCase();
  if (PRESET_ALIASES[presetRaw]) presetRaw = PRESET_ALIASES[presetRaw];
  let preset = presetRaw as TableStylePreset;
  if (!PRESET_SET.has(preset)) preset = DEFAULT_TABLE_STYLE.preset;
  const base: TableStyle = {
    ...DEFAULT_TABLE_STYLE,
    ...(PRESET_OVERRIDES[preset] || {}),
    preset,
    rowHeights: {},
    columnWidths: {},
    cellFormats: [],
  };
  const rowHeightsRaw = source.row_heights || source.rowHeights;
  const columnWidthsRaw = source.column_widths || source.columnWidths;
  const rowHeights: Record<string, number> = {};
  if (rowHeightsRaw && typeof rowHeightsRaw === 'object') {
    for (const [key, value] of Object.entries(rowHeightsRaw as Record<string, unknown>)) {
      const label = String(key).trim();
      if (!label) continue;
      rowHeights[label] = coerceFloat(value, 18, 1);
    }
  }
  const columnWidths: Record<string, number> = {};
  if (columnWidthsRaw && typeof columnWidthsRaw === 'object') {
    for (const [key, value] of Object.entries(columnWidthsRaw as Record<string, unknown>)) {
      const label = String(key).trim();
      if (!label) continue;
      columnWidths[label] = coerceFloat(value, 80, 1);
    }
  }
  const formats: TableCellFormat[] = [];
  for (const item of (source.cell_formats || source.cellFormats || []) as unknown[]) {
    const fmt = normalizeCellFormat(item);
    if (fmt) formats.push(fmt);
  }
  return {
    preset,
    fontFamily:
      String(source.font_family || source.fontFamily || base.fontFamily).trim() || base.fontFamily,
    fontSizePt: coerceFloat(source.font_size_pt ?? source.fontSizePt, base.fontSizePt, 4),
    headerFill: coerceHexColor(source.header_fill || source.headerFill, base.headerFill),
    headerColor: coerceHexColor(source.header_color || source.headerColor, base.headerColor),
    bodyFill: coerceHexColor(source.body_fill || source.bodyFill, base.bodyFill),
    bodyColor: coerceHexColor(source.body_color || source.bodyColor, base.bodyColor),
    borderColor: coerceHexColor(source.border_color || source.borderColor, base.borderColor),
    borderWidthPt: coerceFloat(
      source.border_width_pt ?? source.borderWidthPt,
      base.borderWidthPt,
      0
    ),
    freezeHeader: coerceBool(source.freeze_header ?? source.freezeHeader, base.freezeHeader),
    rowHeights,
    columnWidths,
    cellFormats: formats,
  };
}

function shortText(value: unknown, fallback: string): string {
  const text = String(value ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ')
    .slice(0, 24);
  return text || fallback;
}

function idList(value: unknown): string[] {
  const items = typeof value === 'string' ? value.split(',') : Array.isArray(value) ? value : [];
  const out: string[] = [];
  for (const item of items) {
    const text = String(item).trim();
    if (text && !out.includes(text)) out.push(text);
  }
  return out;
}

function normalizeAxis(raw: unknown, fallback: RuleAxis = 'rows'): RuleAxis {
  const axis = String(raw || fallback)
    .trim()
    .toLowerCase() as RuleAxis;
  return AXES.has(axis) ? axis : fallback;
}

export function normalizeTableRule(raw: unknown): TableRule | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  let type = String(source.type || source.rule_type || source.ruleType || '')
    .trim()
    .toLowerCase();
  const aliases: Record<string, TableRuleType> = {
    color_scale: 'colour_scale',
    colorscale: 'colour_scale',
    top_k: 'show_top_k',
    topk: 'show_top_k',
    hide_small_bases: 'hide_small_base',
    hide_low_base: 'hide_small_base',
    shade_nets: 'shade_net_rows',
    shade_alternate: 'shade_alternate_rows',
    shade_spans: 'shade_alternate_spans',
    shade_alternate_span: 'shade_alternate_spans',
    hide_nonsig: 'hide_non_significant',
    hide_non_sig: 'hide_non_significant',
    rank_column: 'add_rank_column',
    add_rank: 'add_rank_column',
    difference_column: 'add_difference_column',
    add_difference: 'add_difference_column',
    column_difference: 'add_difference_column',
    span_average: 'add_span_average',
    average_within_span: 'add_span_average',
    span_total: 'add_span_total',
    total_within_span: 'add_span_total',
    effective_base: 'add_effective_base_row',
    effective_base_row: 'add_effective_base_row',
    row_difference: 'add_row_difference',
    difference_between_rows: 'add_row_difference',
    missing_symbol: 'text_for_missing',
    missing_data_symbol: 'text_for_missing',
    replace_small_values: 'text_for_small',
    add_text_over_threshold: 'text_on_threshold',
    hide_decimal: 'hide_decimals',
    truncate_decimals: 'hide_decimals',
    decimals_without_rounding: 'hide_decimals',
    colour_rows_or_columns: 'colour_chosen',
    color_chosen: 'colour_chosen',
    highlight_vs_net: 'highlight_vs_reference',
    colour_vs_column: 'highlight_vs_reference',
    row_range: 'show_row_range',
    move_stats_to_top: 'stats_to_top',
    bottom_stats_to_top: 'stats_to_top',
    rolling_avg: 'rolling_average',
    rolling_mean: 'rolling_average',
    replace_with_rolling_average: 'rolling_average',
    moving_average: 'rolling_average',
  };
  type = aliases[type] || type;
  if (!RULE_TYPE_SET.has(type)) return null;
  const rule: TableRule = {
    id: String(source.id || '').trim() || newId('rule'),
    type: type as TableRuleType,
    enabled: coerceBool(source.enabled, true),
  };
  if (type === 'hide_small_base') {
    const mode = String(source.mode || 'hide_row')
      .trim()
      .toLowerCase() as HideMode;
    rule.mode = HIDE_MODES.has(mode) ? mode : 'hide_row';
    rule.threshold = coerceInt(source.threshold ?? source.min_base, 30, 0);
    rule.axis = normalizeAxis(source.axis, 'rows');
  } else if (type === 'hide_empty') {
    rule.axis = normalizeAxis(source.axis, 'both');
  } else if (type === 'hide_non_significant') {
    rule.axis = normalizeAxis(source.axis, 'rows');
  } else if (type === 'sort' || type === 'show_top_k' || type === 'add_rank_column') {
    rule.by =
      String(source.by || source.column_id || source.columnId || 'average').trim() || 'average';
    const direction = String(source.direction || 'desc')
      .trim()
      .toLowerCase() as SortDirection;
    rule.direction = SORT_DIRECTIONS.has(direction) ? direction : 'desc';
    rule.protectNets = coerceBool(source.protect_nets ?? source.protectNets, true);
    if (type === 'show_top_k') {
      rule.k = coerceInt(source.k ?? source.top_k ?? source.topK, 5, 1);
    }
    if (type === 'add_rank_column') {
      const statistic = String(source.statistic || 'percent')
        .trim()
        .toLowerCase() as StatKey;
      rule.statistic = STAT_KEYS.has(statistic) ? statistic : 'percent';
      const label = String(source.label || source.column_label || source.columnLabel || '').trim();
      rule.label = label || 'Rank';
    }
  } else if (type === 'colour_scale') {
    const statistic = String(source.statistic || 'percent')
      .trim()
      .toLowerCase() as StatKey;
    rule.statistic = STAT_KEYS.has(statistic) ? statistic : 'percent';
    rule.columnId = String(source.column_id || source.columnId || '').trim() || null;
    rule.lowColor = coerceHexColor(source.low_color || source.lowColor, '#FFFFFF');
    rule.highColor = coerceHexColor(source.high_color || source.highColor, '#1E6B58');
  } else if (type === 'highlight') {
    const statistic = String(source.statistic || 'percent')
      .trim()
      .toLowerCase() as StatKey;
    rule.statistic = STAT_KEYS.has(statistic) ? statistic : 'percent';
    const op = String(source.op || source.operator || 'above')
      .trim()
      .toLowerCase() as HighlightOp;
    rule.op = HIGHLIGHT_OPS.has(op) ? op : 'above';
    rule.value = coerceFloat(source.value, 50);
    rule.fill = coerceHexColor(source.fill, '#E8F1ED');
    rule.color = coerceHexColor(source.color, '#1B1C1A');
    rule.columnId = String(source.column_id || source.columnId || '').trim() || null;
  } else if (type === 'shade_alternate_rows') {
    rule.fill = coerceHexColor(source.fill, '#F6F6F3');
  } else if (type === 'shade_net_rows') {
    rule.fill = coerceHexColor(source.fill, '#E8F1ED');
  } else if (type === 'shade_alternate_spans') {
    rule.fill = coerceHexColor(source.fill, '#F6F6F3');
  } else if (type === 'hide_decimals') {
    const places = coerceInt(source.places ?? source.decimals ?? source.value, 0, 0);
    rule.places = Math.min(places, 6);
    const statistic = String(source.statistic || 'percent')
      .trim()
      .toLowerCase() as StatKey;
    rule.statistic = STAT_KEYS.has(statistic) ? statistic : 'percent';
    rule.columnId = String(source.column_id || source.columnId || '').trim() || null;
  } else if (type === 'add_difference_column') {
    const statistic = String(source.statistic || 'percent')
      .trim()
      .toLowerCase() as StatKey;
    rule.statistic = STAT_KEYS.has(statistic) ? statistic : 'percent';
    rule.leftColumnId =
      String(
        source.left_column_id ||
          source.leftColumnId ||
          source.column_a ||
          source.columnA ||
          source.left ||
          ''
      ).trim() || null;
    rule.rightColumnId =
      String(
        source.right_column_id ||
          source.rightColumnId ||
          source.column_b ||
          source.columnB ||
          source.right ||
          ''
      ).trim() || null;
    const label = String(source.label || source.column_label || source.columnLabel || '').trim();
    rule.label = label || null;
  } else if (type === 'add_span_average' || type === 'add_span_total') {
    // no extra fields
  } else if (type === 'add_effective_base_row') {
    const label = String(source.label || source.row_label || source.rowLabel || '').trim();
    rule.label = label || 'Effective base';
  } else if (type === 'add_row_difference') {
    const statistic = String(source.statistic || 'percent')
      .trim()
      .toLowerCase() as StatKey;
    rule.statistic = STAT_KEYS.has(statistic) ? statistic : 'percent';
    rule.rowA =
      String(source.row_a || source.rowA || source.left_row || source.leftRow || '').trim() || null;
    rule.rowB =
      String(source.row_b || source.rowB || source.right_row || source.rightRow || '').trim() ||
      null;
    const label = String(source.label || source.row_label || source.rowLabel || '').trim();
    rule.label = label || null;
  } else if (type === 'text_for_missing') {
    rule.text = shortText(source.text ?? source.symbol, '–');
  } else if (type === 'text_for_small' || type === 'text_on_threshold') {
    const statistic = String(source.statistic || 'percent')
      .trim()
      .toLowerCase() as StatKey;
    rule.statistic = STAT_KEYS.has(statistic) ? statistic : 'percent';
    if (type === 'text_for_small') {
      rule.value = coerceFloat(source.value ?? source.threshold, 1);
      rule.text = shortText(source.text, '<1%');
    } else {
      const op = String(source.op || source.operator || 'above')
        .trim()
        .toLowerCase() as HighlightOp;
      rule.op = HIGHLIGHT_OPS.has(op) ? op : 'above';
      rule.value = coerceFloat(source.value, 50);
      rule.text = shortText(source.text, '▲');
    }
    rule.columnId = String(source.column_id || source.columnId || '').trim() || null;
  } else if (type === 'colour_chosen') {
    rule.rowIds = idList(source.row_ids ?? source.rowIds ?? source.rows);
    rule.columnIds = idList(source.column_ids ?? source.columnIds ?? source.columns);
    rule.fill = coerceHexColor(source.fill, '#E8F1ED');
    rule.color = coerceHexColor(source.color, '#1B1C1A');
  } else if (type === 'highlight_vs_reference') {
    const statistic = String(source.statistic || 'percent')
      .trim()
      .toLowerCase() as StatKey;
    rule.statistic = STAT_KEYS.has(statistic) ? statistic : 'percent';
    rule.reference =
      String(source.reference || source.column_id || source.columnId || 'net').trim() || 'net';
    const op = String(source.op || source.operator || 'above')
      .trim()
      .toLowerCase();
    rule.op = op === 'below' ? 'below' : 'above';
    rule.fill = coerceHexColor(source.fill, '#E8F1ED');
    rule.color = coerceHexColor(source.color, '#1B1C1A');
  } else if (type === 'show_row_range') {
    let start = coerceInt(source.start ?? source.from, 1, 1);
    const endRaw = source.end ?? source.to;
    let end = endRaw == null || endRaw === '' ? 0 : coerceInt(endRaw, 0, 1);
    if (end && end < start) [start, end] = [end, start];
    rule.start = start;
    rule.end = end || null;
  } else if (type === 'rolling_average') {
    rule.k = coerceInt(source.k ?? source.periods ?? source.window, 2, 2);
    const statistic = String(source.statistic || 'percent')
      .trim()
      .toLowerCase() as StatKey;
    rule.statistic = STAT_KEYS.has(statistic) ? statistic : 'percent';
    const axis = String(source.axis || 'columns')
      .trim()
      .toLowerCase() as RuleAxis;
    rule.axis = axis === 'rows' ? 'rows' : 'columns';
  }
  return rule;
}

export function normalizeTableRules(raw: unknown): TableRule[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeTableRule).filter((rule): rule is TableRule => Boolean(rule));
}

export function normalizeTableEdits(raw: unknown): TableEdits {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const renamesRaw = source.renames || source.row_renames || source.rowRenames || {};
  const renames: Record<string, string> = {};
  if (renamesRaw && typeof renamesRaw === 'object') {
    for (const [key, value] of Object.entries(renamesRaw as Record<string, unknown>)) {
      const rowId = String(key).trim();
      const label = String(value || '').trim();
      if (rowId && label) renames[rowId] = label;
    }
  }
  const hiddenRowIds = ((source.hidden_row_ids || source.hiddenRowIds || []) as unknown[])
    .map(item => String(item).trim())
    .filter(Boolean);
  const hiddenColumnIds = ((source.hidden_column_ids || source.hiddenColumnIds || []) as unknown[])
    .map(item => String(item).trim())
    .filter(Boolean);
  const rowOrder = ((source.row_order || source.rowOrder || []) as unknown[])
    .map(item => String(item).trim())
    .filter(Boolean);
  const merges: TableNetMerge[] = [];
  for (const item of (source.merges || source.net_merges || source.netMerges || []) as unknown[]) {
    if (!item || typeof item !== 'object') continue;
    const merge = item as Record<string, unknown>;
    const rowIds = ((merge.row_ids || merge.rowIds || []) as unknown[])
      .map(rid => String(rid).trim())
      .filter(Boolean);
    if (rowIds.length < 2) continue;
    merges.push({
      id: String(merge.id || '').trim() || newId('net'),
      label: String(merge.label || 'NET').trim() || 'NET',
      rowIds,
      hideMembers: coerceBool(merge.hide_members ?? merge.hideMembers, true),
    });
  }
  return { renames, hiddenRowIds, hiddenColumnIds, rowOrder, merges };
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function rowsFromStubs(book: BannerBookLike): Array<Record<string, unknown>> {
  if (Array.isArray(book.rows) && book.rows.length) {
    return book.rows.filter(row => row && typeof row === 'object') as Array<
      Record<string, unknown>
    >;
  }
  const cells = (book.cells || []).filter(cell => cell && typeof cell === 'object') as Array<
    Record<string, unknown>
  >;
  const byKey = new Map(
    cells.map(cell => [`${cell.stub_row_id}::${cell.banner_id}`, cell] as const)
  );
  const banners = (book.banner_columns || []).filter(
    col => col && typeof col === 'object'
  ) as Array<Record<string, unknown>>;
  const rows: Array<Record<string, unknown>> = [];
  for (const stub of book.stubs || []) {
    if (!stub || typeof stub !== 'object') continue;
    const stubRows = (stub as Record<string, unknown>).rows;
    if (!Array.isArray(stubRows)) continue;
    for (const srow of stubRows) {
      if (!srow || typeof srow !== 'object') continue;
      const row = srow as Record<string, unknown>;
      const rowId = String(row.id || '').trim();
      if (!rowId) continue;
      rows.push({
        id: rowId,
        label: row.label || rowId,
        kind: row.kind,
        cells: banners.map(col => {
          const colId = String(col.id || '').trim();
          const hit = byKey.get(`${rowId}::${colId}`);
          return hit
            ? deepClone(hit)
            : { stub_row_id: rowId, banner_id: colId, percent: null, unweighted_n: null };
        }),
      });
    }
  }
  return rows;
}

/** Rows of a saved table before any edit, for the in-table row actions. */
export function tableRowsForEditing(
  book: BannerBookLike | null | undefined
): Array<{ id: string; label: string; kind: string }> {
  if (!book || typeof book !== 'object') return [];
  const seen = new Set<string>();
  const out: Array<{ id: string; label: string; kind: string }> = [];
  for (const row of rowsFromStubs(book)) {
    const id = String(row.id || '').trim();
    if (!id || seen.has(id)) continue;
    const kind = String(row.kind || 'value')
      .trim()
      .toLowerCase();
    if (kind === 'header') continue;
    seen.add(id);
    out.push({ id, label: String(row.label || id).trim() || id, kind });
  }
  return out;
}

/** Row order as the table shows it: chosen rows first, new rows after, in book order. */
export function currentRowOrder(liveRowIds: string[], chosen: string[]): string[] {
  const live = liveRowIds.map(String);
  const known = new Set(live);
  const picked = chosen
    .map(String)
    .filter((id, index, all) => known.has(id) && all.indexOf(id) === index);
  const pickedSet = new Set(picked);
  return [...picked, ...live.filter(id => !pickedSet.has(id))];
}

/** Move one row a step up (-1) or down (+1). The rest keep their place. */
export function moveRowInOrder(order: string[], rowId: string, delta: -1 | 1): string[] {
  const next = [...order];
  const from = next.indexOf(rowId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= next.length) return next;
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

export type RowDropPlacement = 'before' | 'after' | 'onto';

/**
 * Where a dragged row lands on the row it is dropped over: the top edge puts it before,
 * the bottom edge after, and the middle drops it onto the row (merge into a NET).
 */
export function rowDropPlacement(offsetY: number, height: number): RowDropPlacement {
  if (!(height > 0)) return 'onto';
  const share = Math.min(1, Math.max(0, offsetY / height));
  if (share < 0.3) return 'before';
  if (share > 0.7) return 'after';
  return 'onto';
}

/** Put one row before or after another. The rest keep their order. */
export function moveRowTo(
  order: string[],
  rowId: string,
  targetId: string,
  placement: 'before' | 'after'
): string[] {
  if (rowId === targetId || !order.includes(rowId) || !order.includes(targetId)) return [...order];
  const without = order.filter(id => id !== rowId);
  const at = without.indexOf(targetId) + (placement === 'after' ? 1 : 0);
  return [...without.slice(0, at), rowId, ...without.slice(at)];
}

/** Rows that can be merged into a NET by dragging: answers, not totals, bases or NETs. */
export function canMergeRowKind(kind: string | undefined): boolean {
  const value = String(kind || 'value')
    .trim()
    .toLowerCase();
  return !['header', 'total', 'base', 'sd', 'net', 'nets', 'net_row'].includes(value);
}

/** One column sort rule for the table: replaces any earlier sort, never stacks them. */
export function withColumnSort(
  rules: TableRule[],
  columnId: string,
  direction: SortDirection
): TableRule[] {
  const kept = rules.filter(rule => rule.type !== 'sort');
  return [
    ...kept,
    {
      id: newId('rule'),
      type: 'sort',
      enabled: true,
      by: columnId,
      direction,
      protectNets: true,
    },
  ];
}

/** Colour chosen rows (by id): one rule per colour, later picks join the same rule. */
export function withColouredRows(
  rules: TableRule[],
  rowIds: string[],
  fill = '#E8F1ED'
): TableRule[] {
  const wanted = idList(rowIds);
  if (!wanted.length) return rules;
  const existing = rules.find(rule => rule.type === 'colour_chosen' && rule.fill === fill);
  if (existing) {
    return rules.map(rule =>
      rule === existing
        ? { ...rule, enabled: true, rowIds: idList([...(rule.rowIds || []), ...wanted]) }
        : rule
    );
  }
  return [
    ...rules,
    {
      id: newId('rule'),
      type: 'colour_chosen',
      enabled: true,
      rowIds: wanted,
      columnIds: [],
      fill,
      color: '#1B1C1A',
    },
  ];
}

/** Colour one column (by id) on the page. */
export function withColouredColumn(
  rules: TableRule[],
  columnId: string,
  fill = '#E8F1ED'
): TableRule[] {
  const id = String(columnId || '').trim();
  if (!id) return rules;
  const existing = rules.find(rule => rule.type === 'colour_chosen' && rule.fill === fill);
  if (existing) {
    return rules.map(rule =>
      rule === existing
        ? { ...rule, enabled: true, columnIds: idList([...(rule.columnIds || []), id]) }
        : rule
    );
  }
  return [
    ...rules,
    {
      id: newId('rule'),
      type: 'colour_chosen',
      enabled: true,
      rowIds: [],
      columnIds: [id],
      fill,
      color: '#1B1C1A',
    },
  ];
}

/** Colour cells that are above (or below) one chosen column, replacing an earlier pick. */
export function withColumnComparison(
  rules: TableRule[],
  columnId: string,
  op: 'above' | 'below'
): TableRule[] {
  const id = String(columnId || '').trim();
  if (!id) return rules;
  const kept = rules.filter(
    rule => !(rule.type === 'highlight_vs_reference' && rule.reference === id && rule.op === op)
  );
  return [
    ...kept,
    {
      id: newId('rule'),
      type: 'highlight_vs_reference',
      enabled: true,
      reference: id,
      op,
      statistic: 'percent',
      fill: op === 'above' ? '#E8F1ED' : '#F5E6C8',
      color: op === 'above' ? '#1E6B58' : '#A15C12',
    },
  ];
}

function isNetRow(row: Record<string, unknown>): boolean {
  const kind = String(row.kind || '')
    .trim()
    .toLowerCase();
  if (['net', 'nets', 'net_row'].includes(kind)) return true;
  const label = String(row.label || '')
    .trim()
    .toUpperCase();
  return label === 'NET' || label.startsWith('NET ');
}

function isProtectedRow(row: Record<string, unknown>): boolean {
  const kind = String(row.kind || '')
    .trim()
    .toLowerCase();
  if (['header', 'total', 'base', 'sd', 'net', 'nets', 'net_row'].includes(kind)) return true;
  const label = String(row.label || '')
    .trim()
    .toUpperCase();
  return label === 'TOTAL' || label === 'BASE' || label === 'NET' || label.startsWith('NET ');
}

/**
 * Read a number from baked cell display text, ignoring trailing significance
 * letters ("69.2% BCDEFGHIJKL", "45.7%\u00a0b"). Used when the numeric field is
 * missing so rules like hide-decimals still see the figure.
 */
export function numericFromCellText(text: unknown, statistic: string = 'percent'): number | null {
  const raw = String(text ?? '')
    .trim()
    .replace(/(?:[\s\u00a0]+)[A-Za-z]+$/, '')
    .trim();
  if (!raw || raw === '—' || raw === '-' || raw === '–') return null;
  const stat = String(statistic || 'percent')
    .trim()
    .toLowerCase();
  if (stat === 'percent' || stat === 'row_percent' || stat === 'total_percent') {
    const match = raw.match(/^[-+]?\d[\d,]*(?:\.\d+)?\s*%?$/);
    if (!match) return null;
    const number = Number(raw.replace(/[,%\s]/g, ''));
    return Number.isFinite(number) ? number : null;
  }
  const match = raw.match(/^[-+]?\d[\d,]*(?:\.\d+)?$/);
  if (!match) return null;
  const number = Number(raw.replace(/,/g, ''));
  return Number.isFinite(number) ? number : null;
}

function cellStat(
  cell: Record<string, unknown> | null | undefined,
  statistic: string
): number | null {
  if (!cell) return null;
  let value: unknown = cell[statistic];
  if (value == null && statistic === 'count') value = cell.weighted_n;
  if (value == null || value === '') {
    // Lettered display text often arrives without a numeric percent (analysis
    // results, some API books). Still let rules read the figure.
    return numericFromCellText(cell.text, statistic);
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function rowSortKey(row: Record<string, unknown>, by: string): number {
  const cells = (Array.isArray(row.cells) ? row.cells : []).filter(
    cell => cell && typeof cell === 'object'
  ) as Array<Record<string, unknown>>;
  if (by === 'row_base') {
    const values = cells
      .map(cell => cellStat(cell, 'unweighted_n'))
      .filter((value): value is number => value != null);
    return values.length ? Math.max(...values) : Number.NEGATIVE_INFINITY;
  }
  if (by === 'average') {
    const values = cells
      .map(cell => cellStat(cell, 'percent') ?? cellStat(cell, 'sort_value'))
      .filter((value): value is number => value != null);
    return values.length
      ? values.reduce((a, b) => a + b, 0) / values.length
      : Number.NEGATIVE_INFINITY;
  }
  for (const cell of cells) {
    if (String(cell.banner_id || '') === by) {
      // Tables read from an analysis result carry plain numbers (means, counts) as sort_value.
      const value = cellStat(cell, 'percent') ?? cellStat(cell, 'sort_value');
      return value == null ? Number.NEGATIVE_INFINITY : value;
    }
  }
  return Number.NEGATIVE_INFINITY;
}

function bannerLabel(book: BannerBookLike, columnId: string): string {
  for (const col of book.banner_columns || []) {
    if (!col || typeof col !== 'object') continue;
    const record = col as Record<string, unknown>;
    if (String(record.id || '') === columnId) {
      const label = String(record.label || '').trim();
      return label || columnId;
    }
  }
  return columnId;
}

function resolveBannerId(book: BannerBookLike, hint: string | null | undefined): string | null {
  const text = String(hint || '').trim();
  if (!text) return null;
  if (text.toLowerCase() === 'average' || text.toLowerCase() === 'row_base') return text;
  const banners = (book.banner_columns || []).filter(
    col => col && typeof col === 'object'
  ) as Array<Record<string, unknown>>;
  for (const col of banners) {
    if (String(col.id || '') === text) return text;
  }
  const lowered = text.toLowerCase();
  for (const col of banners) {
    if (
      String(col.label || '')
        .trim()
        .toLowerCase() === lowered
    ) {
      return String(col.id || '') || null;
    }
  }
  return text;
}

function isLeafBannerColumn(col: Record<string, unknown>): boolean {
  const columnId = String(col.id || '').trim();
  if (!columnId || columnId.toLowerCase() === 'total') return false;
  if (col.derived || ['net', 'summary'].includes(String(col.kind || '').toLowerCase()))
    return false;
  return !columnId.startsWith('summary:');
}

/** Banner columns grouped by span (Q019). Spans with fewer than two leaves are not comparable. */
export function spanGroups(book: BannerBookLike | null | undefined): Array<{
  span: string;
  columnIds: string[];
  comparable: boolean;
}> {
  if (!book || typeof book !== 'object') return [];
  const groups = new Map<string, { span: string; columnIds: string[]; comparable: boolean }>();
  for (const raw of book.banner_columns || []) {
    if (!raw || typeof raw !== 'object') continue;
    const col = raw as Record<string, unknown>;
    if (!isLeafBannerColumn(col)) continue;
    const key = String(col.span || '').trim();
    if (!key || key === 'total' || key === 'summary') continue;
    const group = groups.get(key) || { span: key, columnIds: [], comparable: false };
    group.columnIds.push(String(col.id || ''));
    groups.set(key, group);
  }
  return [...groups.values()].map(group => ({
    ...group,
    comparable: group.columnIds.length >= 2,
  }));
}

function reduceStat(
  values: Array<number | null | undefined>,
  kind: 'average' | 'total'
): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (!nums.length) return null;
  if (kind === 'total') return nums.reduce((a, b) => a + b, 0);
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function applySpanSummary(
  book: BannerBookLike,
  rows: Array<Record<string, unknown>>,
  kind: 'average' | 'total'
): Array<Record<string, unknown>> {
  const prefix = `span-summary:${kind}:`;
  const banners = (
    (book.banner_columns || []).filter(col => col && typeof col === 'object') as Array<
      Record<string, unknown>
    >
  ).filter(col => !String(col.id || '').startsWith(prefix));
  for (const row of rows) {
    row.cells = (
      (Array.isArray(row.cells) ? row.cells : []) as Array<Record<string, unknown>>
    ).filter(
      cell => cell && typeof cell === 'object' && !String(cell.banner_id || '').startsWith(prefix)
    );
  }
  book.banner_columns = banners;
  const groups = spanGroups(book).filter(g => g.comparable);
  if (!groups.length) return rows;
  const word = kind === 'average' ? 'Average' : 'Total';
  const statKeys = ['percent', 'count', 'mean'] as const;
  for (const group of groups) {
    const bannerId = `${prefix}${group.span}`;
    const members = new Set(group.columnIds);
    banners.push({
      id: bannerId,
      label: `${group.span} · ${word}`,
      span: 'summary',
      kind: 'summary',
      summary: kind,
      derived: true,
    });
    for (const row of rows) {
      if (String(row.kind || '').toLowerCase() === 'header') continue;
      const sourceCells = (
        (Array.isArray(row.cells) ? row.cells : []) as Array<Record<string, unknown>>
      ).filter(
        cell => cell && typeof cell === 'object' && members.has(String(cell.banner_id || ''))
      );
      const cell: Record<string, unknown> = {
        stub_row_id: String(row.id || ''),
        banner_id: bannerId,
        kind: 'summary',
        derived: true,
      };
      for (const key of statKeys) {
        cell[key] = reduceStat(
          sourceCells.map(c => {
            const v = c[key];
            return typeof v === 'number' ? v : null;
          }),
          kind
        );
      }
      row.cells = [
        ...((Array.isArray(row.cells) ? row.cells : []) as Array<Record<string, unknown>>),
        cell,
      ];
    }
  }
  book.banner_columns = banners;
  return rows;
}

function effectiveBaseOf(cell: Record<string, unknown>): number | null {
  const bases =
    cell.bases && typeof cell.bases === 'object' ? (cell.bases as Record<string, unknown>) : {};
  const pools = [
    cell,
    bases.column && typeof bases.column === 'object'
      ? (bases.column as Record<string, unknown>)
      : {},
    bases.cell && typeof bases.cell === 'object' ? (bases.cell as Record<string, unknown>) : {},
  ];
  for (const pool of pools) {
    for (const key of [
      'column_effective_base',
      'kish_effective_base',
      'kish_ess',
      'effective_base',
    ]) {
      const value = cellStat(pool, key as StatKey);
      if (value != null) return value;
      const raw = pool[key];
      if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    }
  }
  return null;
}

function unweightedBaseOf(cell: Record<string, unknown>): number | null {
  return cellStat(cell, 'column_unweighted_n') ?? cellStat(cell, 'unweighted_n');
}

function applyEffectiveBaseRow(
  book: BannerBookLike,
  rows: Array<Record<string, unknown>>,
  label: string
): { rows: Array<Record<string, unknown>>; ok: boolean } {
  const rowId = 'derived:effective-base';
  const next = rows.filter(row => String(row.id || '') !== rowId);
  const banners = (book.banner_columns || []).filter(
    col => col && typeof col === 'object'
  ) as Array<Record<string, unknown>>;
  const cells: Array<Record<string, unknown>> = [];
  let found = false;
  for (const col of banners) {
    const columnId = String(col.id || '');
    if (!columnId) continue;
    let effective: number | null = null;
    let fallback: number | null = null;
    for (const row of next) {
      if (String(row.kind || '').toLowerCase() === 'header') continue;
      for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
        Record<string, unknown>
      >) {
        if (!cell || typeof cell !== 'object' || String(cell.banner_id || '') !== columnId)
          continue;
        if (effective == null) effective = effectiveBaseOf(cell);
        if (fallback == null) fallback = unweightedBaseOf(cell);
      }
      if (effective != null) break;
    }
    const value = effective ?? fallback;
    if (value != null) found = true;
    cells.push({
      stub_row_id: rowId,
      banner_id: columnId,
      percent: value,
      count: value,
      mean: null,
      effective_base: value,
      kind: 'base',
      derived: true,
    });
  }
  if (!found) return { rows: next, ok: false };
  next.push({ id: rowId, label: label || 'Effective base', kind: 'base', derived: true, cells });
  return { rows: next, ok: true };
}

function findBookRow(
  rows: Array<Record<string, unknown>>,
  hint: string | null | undefined
): Record<string, unknown> | null {
  const text = String(hint || '').trim();
  if (!text) return null;
  const byId = rows.find(row => String(row.id || '') === text);
  if (byId) return byId;
  const lowered = text.toLowerCase();
  return (
    rows.find(
      row =>
        String(row.label || '')
          .trim()
          .toLowerCase() === lowered
    ) || null
  );
}

function applyRowDifference(
  book: BannerBookLike,
  rows: Array<Record<string, unknown>>,
  options: {
    rowA?: string | null;
    rowB?: string | null;
    statistic?: StatKey;
    label?: string | null;
  }
): { rows: Array<Record<string, unknown>>; ok: boolean } {
  const statistic = options.statistic || 'percent';
  const plain = rows.filter(row => {
    const kind = String(row.kind || '').toLowerCase();
    if (['header', 'total', 'base', 'sd', 'net', 'nets', 'net_row', 'summary'].includes(kind)) {
      return false;
    }
    return !String(row.id || '').startsWith('derived:');
  });
  const first = options.rowA ? findBookRow(rows, options.rowA) : plain[0] || null;
  const second = options.rowB ? findBookRow(rows, options.rowB) : plain[1] || null;
  if (!first || !second || first === second) return { rows, ok: false };
  const byColumn = (row: Record<string, unknown>) => {
    const map = new Map<string, number | null>();
    for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
      Record<string, unknown>
    >) {
      if (!cell || typeof cell !== 'object') continue;
      const value = cell[statistic];
      map.set(
        String(cell.banner_id || ''),
        typeof value === 'number' && Number.isFinite(value) ? value : null
      );
    }
    return map;
  };
  const left = byColumn(first);
  const right = byColumn(second);
  const rowId = `derived:difference:${String(first.id || '')}:${String(second.id || '')}`;
  const next = rows.filter(row => String(row.id || '') !== rowId);
  const banners = (book.banner_columns || []).filter(
    col => col && typeof col === 'object'
  ) as Array<Record<string, unknown>>;
  const cells = banners.map(col => {
    const columnId = String(col.id || '');
    const a = left.get(columnId);
    const b = right.get(columnId);
    const value = a != null && b != null ? a - b : null;
    return {
      stub_row_id: rowId,
      banner_id: columnId,
      percent: value,
      count: value,
      mean: value,
      kind: 'difference',
      derived: true,
    };
  });
  const name =
    String(options.label || '').trim() ||
    `${String(first.label || first.id || '')} − ${String(second.label || second.id || '')}`;
  next.push({ id: rowId, label: name, kind: 'difference', derived: true, cells });
  return { rows: next, ok: true };
}

/** Banner ids that can feed a difference column (excludes Total and derived). */
export function comparableBannerIds(book: BannerBookLike | null | undefined): string[] {
  if (!book || typeof book !== 'object') return [];
  return (
    (book.banner_columns || []).filter(col => col && typeof col === 'object') as Array<
      Record<string, unknown>
    >
  )
    .filter(col => {
      const id = String(col.id || '').trim();
      return id && id.toLowerCase() !== 'total' && !col.derived;
    })
    .map(col => String(col.id || ''));
}

/** Banner ids a rolling average may walk. A region banner is not a wave. */
export function rollingBannerIds(book: BannerBookLike | null | undefined): string[] {
  if (!book || typeof book !== 'object') return [];
  const mode = String((book.significance_pairs as { mode?: string } | undefined)?.mode || '');
  const spec =
    book.spec && typeof book.spec === 'object' ? (book.spec as Record<string, unknown>) : {};
  const trend = String(spec.trend || book.trend || '');
  const marked = (book.banner_columns || []).some(
    col => col && typeof col === 'object' && (col as Record<string, unknown>).treat_as_wave === true
  );
  if (mode !== 'previous_wave' && trend !== 'previous_wave' && !marked) return [];
  return comparableBannerIds(book);
}

/**
 * Why a presentation rule cannot change the rendered table, or null when it can.
 * Labels only — never codes or variable names.
 */
export function tableRuleSkipReason(
  book: BannerBookLike | null | undefined,
  rule: TableRule | null | undefined
): string | null {
  if (!rule || !rule.enabled) return null;
  if (rule.type === 'add_difference_column') {
    let leftId = book ? resolveBannerId(book, rule.leftColumnId) : null;
    let rightId = book ? resolveBannerId(book, rule.rightColumnId) : null;
    if (!leftId || !rightId) {
      const clean = comparableBannerIds(book);
      if (!leftId && clean.length >= 1) leftId = clean[0]!;
      if (!rightId && clean.length >= 2) rightId = clean[1]!;
    }
    if (!leftId || !rightId || leftId === rightId) {
      return 'Need two banner columns besides Total to compare.';
    }
    return null;
  }
  if (rule.type === 'add_rank_column') {
    if (!book || typeof book !== 'object') return null;
    const rows = (Array.isArray(book.rows) ? book.rows : []).filter(
      row => row && typeof row === 'object'
    ) as Array<Record<string, unknown>>;
    const protect = rule.protectNets !== false;
    const byHint = String(rule.by || 'average').trim() || 'average';
    const by = resolveBannerId(book, byHint) || byHint;
    const statistic = rule.statistic || 'percent';
    const hasScore = rows.some(row => {
      if (protect && isProtectedRow(row)) return false;
      return rowStatValue(row, by, statistic) != null;
    });
    if (!hasScore) {
      return 'No rows to rank on this table.';
    }
    return null;
  }
  if (rule.type === 'add_span_average' || rule.type === 'add_span_total') {
    if (!spanGroups(book).some(group => group.comparable)) {
      return 'Need a span with at least two banner columns.';
    }
    return null;
  }
  if (rule.type === 'add_effective_base_row') {
    if (!book || typeof book !== 'object') return 'No base to report on this table.';
    const probeRows = (Array.isArray(book.rows) ? book.rows : []).filter(
      row => row && typeof row === 'object'
    ) as Array<Record<string, unknown>>;
    const probe = applyEffectiveBaseRow(
      { ...book },
      probeRows.map(row => ({ ...row })),
      'Effective base'
    );
    if (!probe.ok) return 'No base to report on this table.';
    return null;
  }
  if (rule.type === 'add_row_difference') {
    if (!book || typeof book !== 'object') return 'Need two different rows to compare.';
    const probeRows = (Array.isArray(book.rows) ? book.rows : []).filter(
      row => row && typeof row === 'object'
    ) as Array<Record<string, unknown>>;
    const probe = applyRowDifference({ ...book }, probeRows, {
      rowA: rule.rowA,
      rowB: rule.rowB,
      statistic: rule.statistic || 'percent',
      label: rule.label,
    });
    if (!probe.ok) return 'Need two different rows to compare.';
    return null;
  }
  if (rule.type === 'highlight_vs_reference') {
    const rows = (Array.isArray(book?.rows) ? book!.rows : []).filter(
      row => row && typeof row === 'object'
    ) as Array<Record<string, unknown>>;
    const reference = String(rule.reference || 'net');
    if (reference.toLowerCase() === 'net') {
      return rows.some(isNetRow) ? null : 'This table has no NET row to compare against.';
    }
    const ids = ((book?.banner_columns || []) as Array<Record<string, unknown>>).map(col =>
      String(col?.id || '')
    );
    const resolved = book ? resolveBannerId(book, reference) : null;
    return resolved && ids.includes(resolved)
      ? null
      : 'The column to compare against is not on this table.';
  }
  if (rule.type === 'colour_chosen') {
    return rule.rowIds?.length || rule.columnIds?.length
      ? null
      : 'Choose the rows or columns to colour.';
  }
  if (rule.type === 'shade_alternate_spans') {
    return bannerSpanOrder(book).length < 2
      ? 'This table has only one column group to shade.'
      : null;
  }
  if (rule.type === 'rolling_average') {
    const window = Math.max(2, rule.k ?? 2);
    return rollingBannerIds(book).length < window
      ? 'Need at least two wave columns for a rolling average.'
      : null;
  }
  return null;
}

function bannerSpanOrder(book: BannerBookLike | null | undefined): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  for (const banner of book?.banner_columns || []) {
    if (!banner || typeof banner !== 'object') continue;
    const record = banner as Record<string, unknown>;
    const colId = String(record.id || '')
      .trim()
      .toLowerCase();
    const key = String(record.span || record.id || '').trim() || 'column';
    if (colId === 'total' || key.toLowerCase() === 'total') continue;
    if (seen.has(key)) continue;
    seen.add(key);
    order.push(key);
  }
  return order;
}

function truncateNumberText(value: number, places: number): string {
  const kept = Math.max(0, Math.min(6, Math.trunc(places)));
  const factor = 10 ** kept;
  const truncated = Math.trunc(value * factor) / factor;
  if (kept === 0) return String(Math.trunc(truncated));
  return truncated.toFixed(kept);
}

function hideDecimalsText(value: number, places: number, statistic: string): string {
  const body = truncateNumberText(value, places);
  if (statistic === 'percent' || statistic === 'row_percent' || statistic === 'total_percent') {
    return `${body}%`;
  }
  return body;
}

function rowStatValue(row: Record<string, unknown>, by: string, statistic: string): number | null {
  const cells = (Array.isArray(row.cells) ? row.cells : []).filter(
    cell => cell && typeof cell === 'object'
  ) as Array<Record<string, unknown>>;
  if (!by || by === 'average') {
    const values = cells
      .map(cell => cellStat(cell, statistic))
      .filter((value): value is number => value != null);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  }
  if (by === 'row_base') {
    const values = cells
      .map(cell => cellStat(cell, 'unweighted_n'))
      .filter((value): value is number => value != null);
    return values.length ? Math.max(...values) : null;
  }
  for (const cell of cells) {
    if (String(cell.banner_id || '') === by) return cellStat(cell, statistic);
  }
  return null;
}

function competitionRanks(
  values: Array<{ rowId: string; value: number }>,
  descending: boolean
): Map<string, number> {
  const ordered = [...values].sort((a, b) => (descending ? b.value - a.value : a.value - b.value));
  const ranks = new Map<string, number>();
  let index = 0;
  while (index < ordered.length) {
    const score = ordered[index]!.value;
    let end = index + 1;
    while (end < ordered.length && ordered[end]!.value === score) end += 1;
    const rank = index + 1;
    for (const item of ordered.slice(index, end)) ranks.set(item.rowId, rank);
    index = end;
  }
  return ranks;
}

function appendDerivedColumn(
  book: BannerBookLike,
  rows: Array<Record<string, unknown>>,
  options: {
    columnId: string;
    label: string;
    kind: string;
    values: Map<string, number | null>;
  }
) {
  const banners = (book.banner_columns || []).filter(
    col => col && typeof col === 'object'
  ) as Array<Record<string, unknown>>;
  if (banners.some(col => String(col.id || '') === options.columnId)) {
    book.banner_columns = banners.filter(col => String(col.id || '') !== options.columnId);
    for (const row of rows) {
      row.cells = (
        (Array.isArray(row.cells) ? row.cells : []) as Array<Record<string, unknown>>
      ).filter(
        cell =>
          cell && typeof cell === 'object' && String(cell.banner_id || '') !== options.columnId
      );
    }
  }
  const nextBanners = (
    (book.banner_columns || []).filter(col => col && typeof col === 'object') as Array<
      Record<string, unknown>
    >
  ).concat([
    {
      id: options.columnId,
      label: options.label,
      kind: options.kind,
      derived: true,
    },
  ]);
  book.banner_columns = nextBanners;
  for (const row of rows) {
    const rowId = String(row.id || '');
    const value = options.values.has(rowId) ? options.values.get(rowId)! : null;
    const cells = (
      (Array.isArray(row.cells) ? row.cells : []) as Array<Record<string, unknown>>
    ).concat([
      {
        stub_row_id: rowId,
        banner_id: options.columnId,
        percent: value,
        count: value,
        mean: value,
        kind: options.kind,
        derived: true,
      },
    ]);
    row.cells = cells;
  }
}

function letterKeys(book: BannerBookLike): Set<string> {
  const keys = new Set<string>();
  for (const item of book.letters || []) {
    if (!item || typeof item !== 'object') continue;
    const letter = String(item.letter_display || item.letter || '').trim();
    if (!letter) continue;
    keys.add(`${item.stub_row_id}::${item.banner_id}`);
  }
  const pushTests = (tests: unknown) => {
    if (!Array.isArray(tests)) return;
    for (const test of tests) {
      if (!test || typeof test !== 'object') continue;
      const row = test as Record<string, unknown>;
      if (row.significant && !row.refused) {
        keys.add(`${row.stub_row_id}::${row.left}`);
        keys.add(`${row.stub_row_id}::${row.right}`);
      }
    }
  };
  pushTests(book.tests);
  if (book.tests && typeof book.tests === 'object' && !Array.isArray(book.tests)) {
    pushTests((book.tests as Record<string, unknown>).items);
  }
  return keys;
}

function blendHex(low: string, high: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const rgb = (hex: string) => {
    const text = hex.slice(1);
    return [
      parseInt(text.slice(0, 2), 16),
      parseInt(text.slice(2, 4), 16),
      parseInt(text.slice(4, 6), 16),
    ];
  };
  const [lr, lg, lb] = rgb(low);
  const [hr, hg, hb] = rgb(high);
  const r = Math.round(lr + (hr - lr) * clamped);
  const g = Math.round(lg + (hg - lg) * clamped);
  const b = Math.round(lb + (hb - lb) * clamped);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`.toUpperCase();
}

function rowIsEmpty(row: Record<string, unknown>): boolean {
  const cells = (Array.isArray(row.cells) ? row.cells : []).filter(
    cell => cell && typeof cell === 'object'
  ) as Array<Record<string, unknown>>;
  if (!cells.length) return true;
  for (const cell of cells) {
    for (const key of [
      'percent',
      'row_percent',
      'total_percent',
      'count',
      'mean',
      'unweighted_n',
    ]) {
      const value = cellStat(cell, key);
      if (value != null && value !== 0) return false;
    }
  }
  return true;
}

function columnIsEmpty(columnId: string, rows: Array<Record<string, unknown>>): boolean {
  for (const row of rows) {
    for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
      Record<string, unknown>
    >) {
      if (!cell || typeof cell !== 'object') continue;
      if (String(cell.banner_id || '') !== columnId) continue;
      for (const key of [
        'percent',
        'row_percent',
        'total_percent',
        'count',
        'mean',
        'unweighted_n',
      ]) {
        const value = cellStat(cell, key);
        if (value != null && value !== 0) return false;
      }
    }
  }
  return true;
}

function rowMinBase(row: Record<string, unknown>): number | null {
  const values: number[] = [];
  for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
    Record<string, unknown>
  >) {
    if (!cell || typeof cell !== 'object') continue;
    const value = cellStat(cell, 'unweighted_n');
    if (value != null) values.push(value);
    const colBase = cellStat(cell, 'column_unweighted_n');
    if (colBase != null) values.push(colBase);
  }
  return values.length ? Math.min(...values) : null;
}

/** True when the saved table counts people who can pick several answers at once. */
function isMultipleResponse(book: BannerBookLike | null | undefined): boolean {
  const spec =
    book && typeof book.spec === 'object' && book.spec
      ? (book.spec as Record<string, unknown>)
      : null;
  const stubs = Array.isArray(spec?.stubs) ? (spec?.stubs as unknown[]) : [];
  return stubs.some(
    stub =>
      stub &&
      typeof stub === 'object' &&
      Boolean((stub as Record<string, unknown>).multiple_response)
  );
}

/**
 * A NET of several answers is the share of people in ANY of them. For answers that
 * exclude each other (one choice per person) that is the sum of the shares. When
 * people can pick several, or the shares add past 100, the union can't be worked
 * out from the cells, so the NET cell is left empty rather than showing a wrong number.
 */
function mergeRows(
  rows: Array<Record<string, unknown>>,
  merge: TableNetMerge,
  options?: { multipleResponse?: boolean }
): Array<Record<string, unknown>> {
  const memberIds = new Set(merge.rowIds);
  const members = rows.filter(row => memberIds.has(String(row.id || '')));
  if (members.length < 2) return rows;
  const banners = new Map<string, Array<Record<string, unknown>>>();
  for (const row of members) {
    for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
      Record<string, unknown>
    >) {
      if (!cell || typeof cell !== 'object') continue;
      const colId = String(cell.banner_id || '');
      const list = banners.get(colId) || [];
      list.push(cell);
      banners.set(colId, list);
    }
  }
  const netCells: Array<Record<string, unknown>> = [];
  for (const [colId, cells] of banners.entries()) {
    const percentVals = cells.map(cell => cellStat(cell, 'percent'));
    const known = percentVals.filter((v): v is number => v != null);
    let percent: number | null = null;
    let unavailable = false;
    if (known.length) {
      const total = known.reduce((a, b) => a + b, 0);
      if (options?.multipleResponse || total > 100.05) {
        unavailable = true;
      } else {
        percent = Math.min(100, total);
      }
    }
    netCells.push({
      stub_row_id: merge.id,
      banner_id: colId,
      percent,
      count: unavailable
        ? null
        : cells.reduce((sum, cell) => sum + (cellStat(cell, 'count') || 0), 0),
      weighted_n: unavailable
        ? null
        : cells.reduce((sum, cell) => sum + (cellStat(cell, 'weighted_n') || 0), 0),
      unweighted_n: unavailable
        ? null
        : cells.reduce((sum, cell) => sum + (cellStat(cell, 'unweighted_n') || 0), 0),
      kind: 'net',
      ...(unavailable ? { net_unavailable: true } : {}),
    });
  }
  const netRow: Record<string, unknown> = {
    id: merge.id,
    label: merge.label,
    kind: 'net',
    cells: netCells,
    merged_from: [...merge.rowIds],
  };
  const out: Array<Record<string, unknown>> = [];
  let inserted = false;
  for (const row of rows) {
    const rowId = String(row.id || '');
    if (memberIds.has(rowId)) {
      if (!inserted) {
        out.push(netRow);
        inserted = true;
      }
      if (!merge.hideMembers) out.push(row);
      continue;
    }
    out.push(row);
  }
  if (!inserted) out.push(netRow);
  return out;
}

const VALUE_KEYS = ['percent', 'row_percent', 'total_percent', 'count', 'mean'] as const;

function cellIsMissing(cell: Record<string, unknown>): boolean {
  if (typeof cell.text === 'string' && cell.text.trim()) return false;
  return VALUE_KEYS.every(key => cellStat(cell, key) == null);
}

function matchesOp(value: number, op: string, threshold: number): boolean {
  return (
    (op === 'above' && value > threshold) ||
    (op === 'below' && value < threshold) ||
    (op === 'equal' && Math.abs(value - threshold) < 1e-9)
  );
}

function rowMatches(row: Record<string, unknown>, chosen: Set<string>): boolean {
  return (
    chosen.has(String(row.id || '').toLowerCase()) ||
    chosen.has(
      String(row.label || '')
        .trim()
        .toLowerCase()
    )
  );
}

function bannerMatches(book: BannerBookLike, columnId: string, chosen: Set<string>): boolean {
  return (
    chosen.has(columnId.toLowerCase()) ||
    chosen.has(bannerLabel(book, columnId).trim().toLowerCase())
  );
}

/** Trailing significance letters already on a formatted cell (e.g. "69.2% BCD"). */
export function trailingSigLetters(shown: string): string {
  const match = String(shown || '')
    .trim()
    .match(/(?:[\s\u00a0]+)([A-Za-z]+)$/);
  return match?.[1] || '';
}

/**
 * The text a cell shows once a rule has replaced it or added to it.
 * Numeric replacements (hide decimals, etc.) keep any significance letters that
 * were already on the cell; symbol/label replacements replace the whole cell.
 */
export function styledCellText(
  style: { text?: string; suffix?: string } | null | undefined,
  shown: string
): string {
  if (!style) return shown;
  if (style.text) {
    const next = style.text;
    const marks = trailingSigLetters(shown);
    // Keep letters only when the rule still shows a number (not "n/a", "<1%", "—").
    if (marks && /^-?\d/.test(next.trim()) && !/[A-Za-z]/.test(next)) {
      const join = shown.includes('\u00a0') ? '\u00a0' : ' ';
      return `${next.trim()}${join}${marks}`;
    }
    return next;
  }
  if (style.suffix && !['', '—', '-'].includes(shown.trim())) return `${shown} ${style.suffix}`;
  return shown;
}

function setCellStyle(
  styles: Map<string, PresentationCellStyle>,
  rowId: string,
  columnId: string,
  patch: Partial<PresentationCellStyle>
) {
  const key = `${rowId}::${columnId}`;
  const current = styles.get(key) || { rowId, columnId };
  styles.set(key, { ...current, ...patch, rowId, columnId });
}

export function applyTablePresentation(
  book: BannerBookLike | null | undefined,
  options?: {
    style?: unknown;
    rules?: unknown;
    edits?: unknown;
    /** Report-wide NET / Total renames. */
    defaultLabels?: { net?: string; total?: string } | null;
    /** Language for the built-in labels (NET, Total, Base, statistic names). */
    outputLanguage?: string;
  }
): PresentedBook {
  const out = deepClone(book && typeof book === 'object' ? book : {}) as BannerBookLike;
  const style = normalizeTableStyle(options?.style ?? out.table_style);
  const rules = normalizeTableRules(options?.rules ?? out.table_rules);
  const edits = normalizeTableEdits(options?.edits ?? out.table_edits);

  let rows = rowsFromStubs(out);
  for (const row of rows) {
    const rowId = String(row.id || '');
    if (edits.renames[rowId]) row.label = edits.renames[rowId];
  }
  for (const merge of edits.merges) {
    rows = mergeRows(rows, merge, { multipleResponse: isMultipleResponse(out) });
  }
  if (edits.hiddenRowIds.length) {
    const hidden = new Set(edits.hiddenRowIds);
    rows = rows.filter(row => !hidden.has(String(row.id || '')));
  }
  if (edits.hiddenColumnIds.length) {
    const hidden = new Set(edits.hiddenColumnIds);
    out.banner_columns = (out.banner_columns || []).filter(
      col =>
        col &&
        typeof col === 'object' &&
        !hidden.has(String((col as Record<string, unknown>).id || ''))
    );
    for (const row of rows) {
      row.cells = (
        (Array.isArray(row.cells) ? row.cells : []) as Array<Record<string, unknown>>
      ).filter(
        cell => cell && typeof cell === 'object' && !hidden.has(String(cell.banner_id || ''))
      );
    }
  }
  if (edits.rowOrder.length) {
    const rank = new Map(edits.rowOrder.map((rowId, index) => [rowId, index]));
    rows.sort((a, b) => {
      const aId = String(a.id || '');
      const bId = String(b.id || '');
      const aRank = rank.has(aId) ? 0 : 1;
      const bRank = rank.has(bId) ? 0 : 1;
      if (aRank !== bRank) return aRank - bRank;
      return (rank.get(aId) || 0) - (rank.get(bId) || 0);
    });
  }

  const letters = letterKeys(out);
  const cellStyles = new Map<string, PresentationCellStyle>();

  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (rule.type === 'hide_small_base') {
      const threshold = rule.threshold ?? 30;
      const mode = rule.mode || 'hide_row';
      const axis = rule.axis || 'rows';
      if (axis === 'rows' || axis === 'both') {
        if (mode === 'hide_row') {
          rows = rows.filter(row => {
            if (isProtectedRow(row)) return true;
            const base = rowMinBase(row);
            return !(base != null && base < threshold);
          });
        } else {
          for (const row of rows) {
            if (isProtectedRow(row)) continue;
            for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
              Record<string, unknown>
            >) {
              if (!cell || typeof cell !== 'object') continue;
              const base = cellStat(cell, 'unweighted_n');
              if (base != null && base < threshold) {
                cell.percent = null;
                cell.row_percent = null;
                cell.total_percent = null;
                cell.count = null;
                cell.mean = null;
                cell.low_base_suppressed = true;
                cell.blanked_small_base = true;
              }
            }
          }
        }
      }
      if ((axis === 'columns' || axis === 'both') && mode === 'hide_row') {
        const banners = (out.banner_columns || []).filter(
          col => col && typeof col === 'object'
        ) as Array<Record<string, unknown>>;
        const drop = new Set<string>();
        for (const col of banners) {
          const colId = String(col.id || '');
          if (!colId || colId === 'total') continue;
          const bases: number[] = [];
          for (const row of rows) {
            for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
              Record<string, unknown>
            >) {
              if (!cell || typeof cell !== 'object') continue;
              if (String(cell.banner_id || '') !== colId) continue;
              const value = cellStat(cell, 'column_unweighted_n') ?? cellStat(cell, 'unweighted_n');
              if (value != null) bases.push(value);
            }
          }
          if (bases.length && Math.min(...bases) < threshold) drop.add(colId);
        }
        if (drop.size) {
          out.banner_columns = banners.filter(col => !drop.has(String(col.id || '')));
          for (const row of rows) {
            row.cells = (
              (Array.isArray(row.cells) ? row.cells : []) as Array<Record<string, unknown>>
            ).filter(
              cell => cell && typeof cell === 'object' && !drop.has(String(cell.banner_id || ''))
            );
          }
        }
      }
    } else if (rule.type === 'hide_empty') {
      const axis = rule.axis || 'both';
      if (axis === 'rows' || axis === 'both') {
        rows = rows.filter(row => isProtectedRow(row) || !rowIsEmpty(row));
      }
      if (axis === 'columns' || axis === 'both') {
        const banners = (out.banner_columns || []).filter(
          col => col && typeof col === 'object'
        ) as Array<Record<string, unknown>>;
        const keep = new Set(
          banners
            .filter(
              col => String(col.id || '') === 'total' || !columnIsEmpty(String(col.id || ''), rows)
            )
            .map(col => String(col.id || ''))
        );
        out.banner_columns = banners.filter(col => keep.has(String(col.id || '')));
        for (const row of rows) {
          row.cells = (
            (Array.isArray(row.cells) ? row.cells : []) as Array<Record<string, unknown>>
          ).filter(
            cell => cell && typeof cell === 'object' && keep.has(String(cell.banner_id || ''))
          );
        }
      }
    } else if (rule.type === 'hide_non_significant') {
      const axis = rule.axis || 'rows';
      if (axis === 'rows' || axis === 'both') {
        rows = rows.filter(row => {
          if (isProtectedRow(row)) return true;
          const rowId = String(row.id || '');
          return (
            (Array.isArray(row.cells) ? row.cells : []) as Array<Record<string, unknown>>
          ).some(
            cell =>
              cell &&
              typeof cell === 'object' &&
              letters.has(`${cell.stub_row_id || rowId}::${cell.banner_id}`)
          );
        });
      }
      if (axis === 'columns' || axis === 'both') {
        const banners = (out.banner_columns || []).filter(
          col => col && typeof col === 'object'
        ) as Array<Record<string, unknown>>;
        const keep = new Set(
          banners
            .filter(col => {
              const colId = String(col.id || '');
              if (!colId || colId === 'total') return true;
              return rows.some(row => {
                const rowId = String(row.id || '');
                return letters.has(`${rowId}::${colId}`);
              });
            })
            .map(col => String(col.id || ''))
        );
        out.banner_columns = banners.filter(col => keep.has(String(col.id || '')));
        for (const row of rows) {
          row.cells = (
            (Array.isArray(row.cells) ? row.cells : []) as Array<Record<string, unknown>>
          ).filter(
            cell => cell && typeof cell === 'object' && keep.has(String(cell.banner_id || ''))
          );
        }
      }
    } else if (rule.type === 'sort') {
      const by = rule.by || 'average';
      const direction = rule.direction || 'desc';
      const protect = rule.protectNets !== false;
      const movable: Array<Record<string, unknown>> = [];
      const fixedBefore: Array<Record<string, unknown>> = [];
      const fixedAfter: Array<Record<string, unknown>> = [];
      let seenMovable = false;
      for (const row of rows) {
        if (protect && isProtectedRow(row)) {
          if (seenMovable) fixedAfter.push(row);
          else fixedBefore.push(row);
        } else {
          seenMovable = true;
          movable.push(row);
        }
      }
      movable.sort((a, b) => {
        const delta = rowSortKey(a, by) - rowSortKey(b, by);
        return direction === 'desc' ? -delta : delta;
      });
      rows = [...fixedBefore, ...movable, ...fixedAfter];
    } else if (rule.type === 'show_top_k') {
      const k = rule.k ?? 5;
      const by = rule.by || 'average';
      const protect = rule.protectNets !== false;
      const scored: Array<Record<string, unknown>> = [];
      for (const row of rows) {
        if (!(protect && isProtectedRow(row))) scored.push(row);
      }
      scored.sort((a, b) => rowSortKey(b, by) - rowSortKey(a, by));
      const top = scored.slice(0, k);
      const topIds = new Set(top.map(row => String(row.id || '')));
      const outRows: Array<Record<string, unknown>> = [];
      let inserted = false;
      for (const row of rows) {
        if (protect && isProtectedRow(row)) {
          outRows.push(row);
          continue;
        }
        if (!inserted) {
          outRows.push(...top);
          inserted = true;
        }
      }
      if (!inserted) outRows.push(...top);
      const seen = new Set<string>();
      rows = outRows.filter(row => {
        const rowId = String(row.id || '');
        if (!(isProtectedRow(row) || topIds.has(rowId))) return false;
        if (seen.has(rowId)) return false;
        seen.add(rowId);
        return true;
      });
    } else if (rule.type === 'colour_scale') {
      const statistic = rule.statistic || 'percent';
      const values: number[] = [];
      const targets: Array<{ rowId: string; columnId: string; value: number }> = [];
      for (const row of rows) {
        const rowId = String(row.id || '');
        for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
          Record<string, unknown>
        >) {
          if (!cell || typeof cell !== 'object') continue;
          const columnId = String(cell.banner_id || '');
          if (rule.columnId && columnId !== rule.columnId) continue;
          const value = cellStat(cell, statistic);
          if (value == null) continue;
          values.push(value);
          targets.push({ rowId, columnId, value });
        }
      }
      if (values.length) {
        const lowV = Math.min(...values);
        const highV = Math.max(...values);
        const span = highV === lowV ? 1 : highV - lowV;
        for (const target of targets) {
          setCellStyle(cellStyles, target.rowId, target.columnId, {
            fill: blendHex(
              rule.lowColor || '#FFFFFF',
              rule.highColor || '#1E6B58',
              (target.value - lowV) / span
            ),
          });
        }
      }
    } else if (rule.type === 'highlight') {
      const statistic = rule.statistic || 'percent';
      const op = rule.op || 'above';
      const threshold = rule.value ?? 0;
      for (const row of rows) {
        const rowId = String(row.id || '');
        for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
          Record<string, unknown>
        >) {
          if (!cell || typeof cell !== 'object') continue;
          const columnId = String(cell.banner_id || '');
          if (rule.columnId && columnId !== rule.columnId) continue;
          const value = cellStat(cell, statistic);
          if (value == null) continue;
          const hit =
            (op === 'above' && value > threshold) ||
            (op === 'below' && value < threshold) ||
            (op === 'equal' && Math.abs(value - threshold) < 1e-9);
          if (hit) {
            setCellStyle(cellStyles, rowId, columnId, {
              fill: rule.fill,
              color: rule.color,
            });
          }
        }
      }
    } else if (rule.type === 'shade_alternate_rows') {
      let visibleIndex = 0;
      for (const row of rows) {
        if (String(row.kind || '').toLowerCase() === 'header') continue;
        if (visibleIndex % 2 === 1) {
          const rowId = String(row.id || '');
          for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
            Record<string, unknown>
          >) {
            if (cell && typeof cell === 'object') {
              setCellStyle(cellStyles, rowId, String(cell.banner_id || ''), { fill: rule.fill });
            }
          }
        }
        visibleIndex += 1;
      }
    } else if (rule.type === 'shade_net_rows') {
      for (const row of rows) {
        if (!isNetRow(row)) continue;
        const rowId = String(row.id || '');
        for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
          Record<string, unknown>
        >) {
          if (cell && typeof cell === 'object') {
            setCellStyle(cellStyles, rowId, String(cell.banner_id || ''), { fill: rule.fill });
          }
        }
      }
    } else if (rule.type === 'shade_alternate_spans') {
      const spanOrder = bannerSpanOrder(out);
      if (spanOrder.length >= 2) {
        const oddSpans = new Set(spanOrder.filter((_, index) => index % 2 === 1));
        const shadedCols = new Set<string>();
        for (const banner of out.banner_columns || []) {
          if (!banner || typeof banner !== 'object') continue;
          const record = banner as Record<string, unknown>;
          const span = String(record.span || record.id || '').trim() || 'column';
          if (oddSpans.has(span)) shadedCols.add(String(record.id || ''));
        }
        for (const row of rows) {
          if (String(row.kind || '').toLowerCase() === 'header') continue;
          const rowId = String(row.id || '');
          for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
            Record<string, unknown>
          >) {
            if (!cell || typeof cell !== 'object') continue;
            const columnId = String(cell.banner_id || '');
            if (shadedCols.has(columnId)) {
              setCellStyle(cellStyles, rowId, columnId, { fill: rule.fill });
            }
          }
        }
      }
    } else if (rule.type === 'add_rank_column') {
      const byHint = String(rule.by || 'average').trim() || 'average';
      const by = resolveBannerId(out, byHint) || byHint;
      const statistic = rule.statistic || 'percent';
      const direction = rule.direction || 'desc';
      const protect = rule.protectNets !== false;
      const label = String(rule.label || 'Rank').trim() || 'Rank';
      const columnId = `rank-${rule.id || newId('rule')}`;
      const scored: Array<{ rowId: string; value: number }> = [];
      for (const row of rows) {
        const rowId = String(row.id || '');
        if (!rowId) continue;
        if (protect && isProtectedRow(row)) continue;
        const value = rowStatValue(row, by, statistic);
        if (value == null) continue;
        scored.push({ rowId, value });
      }
      const ranks = competitionRanks(scored, direction !== 'asc');
      const values = new Map<string, number | null>();
      for (const row of rows) {
        const rowId = String(row.id || '');
        if (protect && isProtectedRow(row)) {
          values.set(rowId, null);
        } else if (ranks.has(rowId)) {
          values.set(rowId, ranks.get(rowId)!);
        } else {
          values.set(rowId, null);
        }
      }
      appendDerivedColumn(out, rows, {
        columnId,
        label,
        kind: 'rank',
        values,
      });
    } else if (rule.type === 'add_difference_column') {
      let leftId = resolveBannerId(out, rule.leftColumnId);
      let rightId = resolveBannerId(out, rule.rightColumnId);
      if (!leftId || !rightId) {
        const clean = comparableBannerIds(out);
        if (!leftId && clean.length >= 1) leftId = clean[0]!;
        if (!rightId && clean.length >= 2) rightId = clean[1]!;
      }
      if (leftId && rightId && leftId !== rightId) {
        const statistic = rule.statistic || 'percent';
        const leftLabel = bannerLabel(out, leftId);
        const rightLabel = bannerLabel(out, rightId);
        const label = String(rule.label || '').trim() || `${leftLabel} − ${rightLabel}`;
        const columnId = `diff-${rule.id || newId('rule')}`;
        const values = new Map<string, number | null>();
        for (const row of rows) {
          const rowId = String(row.id || '');
          const leftVal = rowStatValue(row, leftId, statistic);
          const rightVal = rowStatValue(row, rightId, statistic);
          values.set(rowId, leftVal == null || rightVal == null ? null : leftVal - rightVal);
        }
        appendDerivedColumn(out, rows, {
          columnId,
          label,
          kind: 'difference',
          values,
        });
      }
    } else if (rule.type === 'add_span_average' || rule.type === 'add_span_total') {
      rows = applySpanSummary(out, rows, rule.type === 'add_span_average' ? 'average' : 'total');
    } else if (rule.type === 'add_effective_base_row') {
      const applied = applyEffectiveBaseRow(
        out,
        rows,
        String(rule.label || 'Effective base').trim() || 'Effective base'
      );
      if (applied.ok) rows = applied.rows;
    } else if (rule.type === 'add_row_difference') {
      const applied = applyRowDifference(out, rows, {
        rowA: rule.rowA,
        rowB: rule.rowB,
        statistic: rule.statistic || 'percent',
        label: rule.label,
      });
      if (applied.ok) rows = applied.rows;
    } else if (rule.type === 'text_for_missing') {
      const symbol = rule.text || '–';
      for (const row of rows) {
        if (String(row.kind || '').toLowerCase() === 'header') continue;
        const rowId = String(row.id || '');
        for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
          Record<string, unknown>
        >) {
          if (cell && typeof cell === 'object' && cellIsMissing(cell)) {
            setCellStyle(cellStyles, rowId, String(cell.banner_id || ''), { text: symbol });
          }
        }
      }
    } else if (rule.type === 'text_for_small' || rule.type === 'text_on_threshold') {
      const statistic = rule.statistic || 'percent';
      const threshold = rule.value ?? 0;
      const small = rule.type === 'text_for_small';
      const op = small ? 'below' : rule.op || 'above';
      for (const row of rows) {
        if (isProtectedRow(row)) continue;
        const rowId = String(row.id || '');
        for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
          Record<string, unknown>
        >) {
          if (!cell || typeof cell !== 'object') continue;
          const columnId = String(cell.banner_id || '');
          if (rule.columnId && columnId !== rule.columnId) continue;
          const value = cellStat(cell, statistic);
          if (value == null || !matchesOp(value, op, threshold)) continue;
          setCellStyle(
            cellStyles,
            rowId,
            columnId,
            small ? { text: rule.text || '' } : { suffix: rule.text || '' }
          );
        }
      }
    } else if (rule.type === 'hide_decimals') {
      const statistic = rule.statistic || 'percent';
      const places = rule.places ?? 0;
      for (const row of rows) {
        if (String(row.kind || '').toLowerCase() === 'header') continue;
        const rowId = String(row.id || '');
        for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
          Record<string, unknown>
        >) {
          if (!cell || typeof cell !== 'object') continue;
          const columnId = String(cell.banner_id || '');
          if (rule.columnId && columnId !== rule.columnId) continue;
          const value = cellStat(cell, statistic);
          if (value == null) continue;
          setCellStyle(cellStyles, rowId, columnId, {
            text: hideDecimalsText(value, places, statistic),
          });
        }
      }
    } else if (rule.type === 'colour_chosen') {
      const rowSet = new Set((rule.rowIds || []).map(item => item.toLowerCase()));
      const colSet = new Set((rule.columnIds || []).map(item => item.toLowerCase()));
      for (const row of rows) {
        if (String(row.kind || '').toLowerCase() === 'header') continue;
        const rowId = String(row.id || '');
        const rowHit = rowSet.size > 0 && rowMatches(row, rowSet);
        for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
          Record<string, unknown>
        >) {
          if (!cell || typeof cell !== 'object') continue;
          const columnId = String(cell.banner_id || '');
          if (rowHit || (colSet.size > 0 && bannerMatches(out, columnId, colSet))) {
            setCellStyle(cellStyles, rowId, columnId, { fill: rule.fill, color: rule.color });
          }
        }
      }
    } else if (rule.type === 'highlight_vs_reference') {
      const statistic = rule.statistic || 'percent';
      const op = rule.op === 'below' ? 'below' : 'above';
      const reference = String(rule.reference || 'net');
      const netValues = new Map<string, number>();
      let refId: string | null = null;
      if (reference.toLowerCase() === 'net') {
        const netRow = rows.find(isNetRow);
        if (!netRow) continue;
        for (const cell of (Array.isArray(netRow.cells) ? netRow.cells : []) as Array<
          Record<string, unknown>
        >) {
          const value = cellStat(cell, statistic);
          if (value != null) netValues.set(String(cell.banner_id || ''), value);
        }
      } else {
        refId = resolveBannerId(out, reference);
      }
      for (const row of rows) {
        if (isProtectedRow(row)) continue;
        const rowId = String(row.id || '');
        const cells = (Array.isArray(row.cells) ? row.cells : []).filter(
          cell => cell && typeof cell === 'object'
        ) as Array<Record<string, unknown>>;
        let refValue: number | null = null;
        if (refId) {
          const refCell = cells.find(cell => String(cell.banner_id || '') === refId);
          refValue = refCell ? cellStat(refCell, statistic) : null;
          if (refValue == null) continue;
        }
        for (const cell of cells) {
          const columnId = String(cell.banner_id || '');
          if (refId && columnId === refId) continue;
          const target = refId ? refValue : (netValues.get(columnId) ?? null);
          const value = cellStat(cell, statistic);
          if (target == null || value == null) continue;
          if (matchesOp(value, op, target)) {
            setCellStyle(cellStyles, rowId, columnId, { fill: rule.fill, color: rule.color });
          }
        }
      }
    } else if (rule.type === 'show_row_range') {
      const start = rule.start ?? 1;
      const end = rule.end || 0;
      let position = 0;
      rows = rows.filter(row => {
        if (isProtectedRow(row)) return true;
        position += 1;
        return position >= start && (!end || position <= end);
      });
    } else if (rule.type === 'rolling_average') {
      const window = Math.max(2, rule.k ?? 2);
      const statistic = rule.statistic || 'percent';
      const order = rollingBannerIds(out);
      if (order.length >= window) {
        for (const row of rows) {
          if (isProtectedRow(row)) continue;
          const byId = new Map<string, Record<string, unknown>>();
          for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
            Record<string, unknown>
          >) {
            if (cell && typeof cell === 'object') {
              byId.set(String(cell.banner_id || ''), cell);
            }
          }
          const originals = order.map(colId => cellStat(byId.get(colId), statistic));
          order.forEach((colId, index) => {
            const cell = byId.get(colId);
            if (!cell) return;
            if (index + 1 < window) {
              cell[statistic] = null;
              if ('text' in cell) cell.text = null;
              cell.letters = '';
              cell.arrows = '';
              return;
            }
            const slice = originals.slice(index - window + 1, index + 1);
            const nums = slice.filter((value): value is number => value != null);
            const rolled =
              nums.length === window ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
            cell[statistic] = rolled;
            if ('text' in cell) {
              cell.text =
                rolled == null
                  ? null
                  : Number.isInteger(rolled)
                    ? `${rolled}%`
                    : `${rolled.toFixed(1)}%`;
            }
          });
        }
      }
    } else if (rule.type === 'stats_to_top') {
      let lastAnswer = -1;
      rows.forEach((row, index) => {
        if (!isProtectedRow(row) && !isNetRow(row)) lastAnswer = index;
      });
      const trailing =
        lastAnswer < 0
          ? []
          : rows
              .slice(lastAnswer + 1)
              .filter(row => !isNetRow(row) && String(row.kind || '').toLowerCase() !== 'header');
      if (trailing.length) {
        const moved = new Set(trailing);
        const rest = rows.filter(row => !moved.has(row));
        const isHeader = (row: Record<string, unknown>) =>
          String(row.kind || '').toLowerCase() === 'header';
        rows = [...rest.filter(isHeader), ...trailing, ...rest.filter(row => !isHeader(row))];
      }
    }
  }

  const hasAlternateRule = rules.some(
    rule =>
      rule.enabled &&
      (rule.type === 'shade_alternate_rows' || rule.type === 'shade_alternate_spans')
  );
  if (style.preset === 'banded' && !hasAlternateRule) {
    let visibleIndex = 0;
    for (const row of rows) {
      if (String(row.kind || '').toLowerCase() === 'header') continue;
      if (visibleIndex % 2 === 1) {
        const rowId = String(row.id || '');
        for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
          Record<string, unknown>
        >) {
          if (cell && typeof cell === 'object') {
            setCellStyle(cellStyles, rowId, String(cell.banner_id || ''), { fill: '#F6F6F3' });
          }
        }
      }
      visibleIndex += 1;
    }
  }

  for (const fmt of style.cellFormats) {
    setCellStyle(cellStyles, fmt.rowId, fmt.columnId, {
      fill: fmt.fill,
      color: fmt.color,
      bold: fmt.bold,
      borderColor: fmt.borderColor,
      borderWidthPt: fmt.borderWidthPt,
    });
  }

  out.rows = rows;
  if (options?.defaultLabels || options?.outputLanguage) {
    const localised = localiseBook(out as Record<string, unknown>, {
      language: options.outputLanguage,
      renames: options.defaultLabels,
    });
    out.banner_columns = (localised as BannerBookLike).banner_columns;
    out.rows = (localised as BannerBookLike).rows;
    rows = out.rows as typeof rows;
  }
  const flat: Array<Record<string, unknown>> = [];
  for (const row of rows) {
    for (const cell of (Array.isArray(row.cells) ? row.cells : []) as Array<
      Record<string, unknown>
    >) {
      if (cell && typeof cell === 'object') flat.push(cell);
    }
  }
  if (flat.length) out.cells = flat;

  return {
    ...out,
    rows,
    presentation: {
      style,
      rules,
      edits,
      cellStyles: [...cellStyles.values()].sort((a, b) =>
        `${a.rowId}:${a.columnId}`.localeCompare(`${b.rowId}:${b.columnId}`)
      ),
    },
  };
}

/** Snake_case payload for API / document persistence. */
export function tableStyleForApi(style: TableStyle): Record<string, unknown> {
  return {
    preset: style.preset,
    font_family: style.fontFamily,
    font_size_pt: style.fontSizePt,
    header_fill: style.headerFill,
    header_color: style.headerColor,
    body_fill: style.bodyFill,
    body_color: style.bodyColor,
    border_color: style.borderColor,
    border_width_pt: style.borderWidthPt,
    freeze_header: style.freezeHeader,
    row_heights: style.rowHeights,
    column_widths: style.columnWidths,
    cell_formats: style.cellFormats.map(fmt => ({
      row_id: fmt.rowId,
      column_id: fmt.columnId,
      fill: fmt.fill,
      color: fmt.color,
      bold: fmt.bold,
      border_color: fmt.borderColor,
      border_width_pt: fmt.borderWidthPt,
    })),
  };
}

export function tableRulesForApi(rules: TableRule[]): Array<Record<string, unknown>> {
  return rules.map(rule => ({
    id: rule.id,
    type: rule.type,
    enabled: rule.enabled,
    mode: rule.mode,
    threshold: rule.threshold,
    axis: rule.axis,
    by: rule.by,
    direction: rule.direction,
    protect_nets: rule.protectNets,
    k: rule.k,
    statistic: rule.statistic,
    column_id: rule.columnId,
    left_column_id: rule.leftColumnId,
    right_column_id: rule.rightColumnId,
    label: rule.label,
    low_color: rule.lowColor,
    high_color: rule.highColor,
    op: rule.op,
    value: rule.value,
    fill: rule.fill,
    color: rule.color,
    text: rule.text,
    places: rule.places,
    row_ids: rule.rowIds,
    column_ids: rule.columnIds,
    reference: rule.reference,
    start: rule.start,
    end: rule.end,
  }));
}

export function tableEditsForApi(edits: TableEdits): Record<string, unknown> {
  return {
    renames: edits.renames,
    hidden_row_ids: edits.hiddenRowIds,
    hidden_column_ids: edits.hiddenColumnIds,
    row_order: edits.rowOrder,
    merges: edits.merges.map(merge => ({
      id: merge.id,
      label: merge.label,
      row_ids: merge.rowIds,
      hide_members: merge.hideMembers,
    })),
  };
}
