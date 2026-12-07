/**
 * Academic output styles: the one place for table layout, p values, results sentences and
 * reference lines. Copy, preview, Word, PDF and chart export read from here, so no result card
 * carries its own rule. The API keeps the same rules in `app/output_styles.py`.
 */

export type OutputStyleId = 'apa7' | 'harvard' | 'mla' | 'chicago' | 'spss';

export const DEFAULT_OUTPUT_STYLE: OutputStyleId = 'apa7';

export type OutputStyle = {
  id: OutputStyleId;
  label: string;
  /** "0.023" when true, ".023" when false. */
  leadingZero: boolean;
  /** What a p below .001 prints as, after the symbol. */
  pFloor: string;
  defaultDecimals: number;
  /** horizontal: rules above/below the header and under the last row. grid: every cell boxed. */
  tableRules: 'horizontal' | 'grid';
  italicSymbols: boolean;
  font: string;
  fontSizePt: number;
  lineSpacing: number;
  chartFont: string;
  chartGridlines: boolean;
  caption: 'apa' | 'colon' | 'period' | 'title_only';
  notePrefix: string;
  referencesHeading: string;
  /** SPSS prints this in place of "p". */
  sigLabel?: string;
};

export const OUTPUT_STYLES: Record<OutputStyleId, OutputStyle> = {
  apa7: {
    id: 'apa7',
    label: 'APA 7',
    leadingZero: false,
    pFloor: '< .001',
    defaultDecimals: 2,
    tableRules: 'horizontal',
    italicSymbols: true,
    font: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 2,
    chartFont: 'Times New Roman',
    chartGridlines: false,
    caption: 'apa',
    notePrefix: 'Note.',
    referencesHeading: 'References',
  },
  harvard: {
    id: 'harvard',
    label: 'Harvard',
    leadingZero: true,
    pFloor: '< 0.001',
    defaultDecimals: 2,
    tableRules: 'horizontal',
    italicSymbols: true,
    font: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 1.5,
    chartFont: 'Arial',
    chartGridlines: false,
    caption: 'colon',
    notePrefix: 'Source:',
    referencesHeading: 'Reference list',
  },
  mla: {
    id: 'mla',
    label: 'MLA',
    leadingZero: true,
    pFloor: '< 0.001',
    defaultDecimals: 2,
    tableRules: 'horizontal',
    italicSymbols: true,
    font: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 2,
    chartFont: 'Times New Roman',
    chartGridlines: false,
    caption: 'period',
    notePrefix: 'Source:',
    referencesHeading: 'Works cited',
  },
  chicago: {
    id: 'chicago',
    label: 'Chicago',
    leadingZero: true,
    pFloor: '< 0.001',
    defaultDecimals: 2,
    tableRules: 'horizontal',
    italicSymbols: true,
    font: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 2,
    chartFont: 'Times New Roman',
    chartGridlines: false,
    caption: 'period',
    notePrefix: 'Source:',
    referencesHeading: 'Bibliography',
  },
  spss: {
    id: 'spss',
    label: 'SPSS-style table',
    leadingZero: false,
    pFloor: '.000',
    defaultDecimals: 3,
    tableRules: 'grid',
    italicSymbols: false,
    font: 'Arial',
    fontSizePt: 10,
    lineSpacing: 1.15,
    chartFont: 'Arial',
    chartGridlines: true,
    caption: 'title_only',
    notePrefix: 'Note.',
    referencesHeading: 'References',
    sigLabel: 'Sig. (2-tailed)',
  },
};

/** The order the style picker shows. */
export const OUTPUT_STYLE_ORDER: OutputStyleId[] = ['apa7', 'harvard', 'mla', 'chicago', 'spss'];

const ALIASES: Record<string, OutputStyleId> = {
  apa: 'apa7',
  apa7: 'apa7',
  apaseventh: 'apa7',
  apa7thedition: 'apa7',
  harvard: 'harvard',
  harvardstyle: 'harvard',
  harvardreferencing: 'harvard',
  mla: 'mla',
  mla9: 'mla',
  mlastyle: 'mla',
  chicago: 'chicago',
  chicagostyle: 'chicago',
  chicagomanual: 'chicago',
  turabian: 'chicago',
  spss: 'spss',
  spssstyle: 'spss',
  spsstable: 'spss',
  spssstyletable: 'spss',
  spssoutput: 'spss',
};

/** A style id from an id, a label or a spoken name. Null when it is not an academic style. */
export function resolveOutputStyleId(value: unknown): OutputStyleId | null {
  if (typeof value !== 'string') return null;
  return ALIASES[value.toLowerCase().replace(/[^a-z0-9]+/g, '')] ?? null;
}

export function getOutputStyle(value?: unknown): OutputStyle {
  return OUTPUT_STYLES[resolveOutputStyleId(value) ?? DEFAULT_OUTPUT_STYLE];
}

/** Statistics that cannot pass 1, so APA and SPSS print them without a leading zero. */
const BOUNDED_SYMBOLS = new Set([
  'r',
  'rs',
  'r²',
  'R²',
  'η²',
  'ηp²',
  'ω²',
  'φ',
  'V',
  'α',
  'β',
  'p',
  'ρ',
  'τ',
  'κ',
  'w',
]);

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

function dropLeadingZero(text: string): string {
  return text.replace(/^(-?)0\./, '$1.');
}

export function formatStatNumber(
  value: unknown,
  style: OutputStyle | OutputStyleId | string | null | undefined,
  options: { decimals?: number | null; bounded?: boolean } = {}
): string {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  const number = toNumber(value);
  if (number === null) return '—';
  const places = Math.max(0, Math.min(6, options.decimals ?? st.defaultDecimals));
  let text = Math.abs(number).toFixed(places);
  if (number < 0 && Number(text) !== 0) text = `-${text}`;
  return options.bounded && !st.leadingZero ? dropLeadingZero(text) : text;
}

/** The bare p value as the style prints it: ".023", "0.023", "< .001". */
export function formatPValue(
  p: unknown,
  style?: OutputStyle | OutputStyleId | string | null,
  places = 3
): string {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  const raw = toNumber(p);
  if (raw === null) return '—';
  const value = Math.min(Math.max(raw, 0), 1);
  if (!st.sigLabel && value < 10 ** -places) return st.pFloor;
  const text = value.toFixed(places);
  return st.leadingZero ? text : text.replace(/^0\./, '.');
}

/** "p = .023" or "p < .001" in prose. SPSS-style names the column "Sig. (2-tailed)". */
export function pPhrase(p: unknown, style?: OutputStyle | OutputStyleId | string | null): string {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  const shown = formatPValue(p, st);
  const label = st.sigLabel ?? 'p';
  if (shown === '—') return `${label} = —`;
  return shown.startsWith('<') ? `${label} ${shown}` : `${label} = ${shown}`;
}

export type SentenceMarkup = 'plain' | 'html' | 'markdown';

function symbolText(text: string, style: OutputStyle, markup: SentenceMarkup): string {
  // APA sets Latin statistic symbols in italics; Greek letters (χ², η², ω²) stay upright.
  if (!style.italicSymbols || markup === 'plain' || /^[\u0370-\u03ff]/.test(text)) return text;
  return markup === 'html' ? `<i>${text}</i>` : `*${text}*`;
}

function dfText(item: unknown): string {
  const number = toNumber(item);
  if (number === null) return String(item);
  return Number.isInteger(number) ? String(number) : number.toFixed(1);
}

export type ResultsSentenceInput = {
  /** The statistic's symbol: t, F, χ², U, z, r. */
  statistic: string;
  value: unknown;
  df?: unknown;
  p?: unknown;
  effects?: Array<[string, unknown]>;
  n?: unknown;
  markup?: SentenceMarkup;
  decimals?: number | null;
};

/** One reported result: "t(98) = 2.31, p = .023, d = 0.46". */
export function resultsSentence(
  style: OutputStyle | OutputStyleId | string | null | undefined,
  input: ResultsSentenceInput
): string {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  const markup = input.markup ?? 'plain';
  const dfList = (Array.isArray(input.df) ? input.df : [input.df]).filter(
    item => item !== null && item !== undefined
  );
  const stat = formatStatNumber(input.value, st, {
    decimals: input.decimals,
    bounded: BOUNDED_SYMBOLS.has(input.statistic),
  });
  const sym = symbolText(input.statistic, st, markup);
  const parts: string[] = [];
  if (st.sigLabel) {
    parts.push(`${sym} = ${stat}`);
    if (dfList.length) parts.push(`df = ${dfList.map(dfText).join(', ')}`);
  } else {
    let inner = dfList.map(dfText).join(', ');
    if (input.n !== null && input.n !== undefined) {
      const nText = `${symbolText('N', st, markup)} = ${dfText(input.n)}`;
      inner = inner ? `${inner}, ${nText}` : nText;
    }
    parts.push(inner ? `${sym}(${inner}) = ${stat}` : `${sym} = ${stat}`);
  }
  if (input.p !== null && input.p !== undefined) {
    const phrase = pPhrase(input.p, st);
    parts.push(st.sigLabel ? phrase : phrase.replace('p', symbolText('p', st, markup)));
  }
  for (const [symbol, amount] of input.effects ?? []) {
    parts.push(
      `${symbolText(symbol, st, markup)} = ${formatStatNumber(amount, st, {
        decimals: input.decimals,
        bounded: BOUNDED_SYMBOLS.has(symbol),
      })}`
    );
  }
  return parts.join(', ');
}

/** The caption as [label line, title line]. Styles that join them leave the title line empty. */
export function tableCaption(
  style: OutputStyle | OutputStyleId | string | null | undefined,
  number: string | number,
  title: string
): [string, string] {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  const label = `Table ${number}`;
  if (st.caption === 'apa') return [label, title];
  if (st.caption === 'colon') return [`${label}: ${title}`, ''];
  if (st.caption === 'period') return [`${label}. ${title}`, ''];
  return [title, ''];
}

/** Statistic symbols set in italics when they head a column. df is not one of them. */
const ITALIC_HEADERS = new Set([
  'n',
  'N',
  'M',
  'SD',
  'SE',
  'F',
  't',
  'p',
  'r',
  'z',
  'U',
  'W',
  'H',
  'd',
  'g',
]);

export function isItalicHeader(label: string, style: OutputStyle): boolean {
  return style.italicSymbols && ITALIC_HEADERS.has(label.trim());
}

/** The reference lines for the software and for the R check, in the style's reference format. */
export function citationLines(
  style: OutputStyle | OutputStyleId | string | null | undefined,
  options: { year: number; accessed?: string; softwareVersion?: string; softwareUrl?: string }
): string[] {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  const { year } = options;
  const v = options.softwareVersion ? ` (version ${options.softwareVersion})` : '';
  const url = (options.softwareUrl ?? '').trim();
  const rUrl = 'https://www.R-project.org/';
  const rTitle = 'R: A language and environment for statistical computing';
  const rTitleCaps = 'R: A Language and Environment for Statistical Computing';
  const when = options.accessed ? ` (Accessed: ${options.accessed})` : '';
  switch (st.id) {
    case 'apa7':
      return [
        `Tensr. (${year}). Tensr${v} [Computer software].${url ? ` ${url}` : ''}`,
        `R Core Team. (${year}). ${rTitle} [Computer software]. R Foundation for Statistical Computing. ${rUrl}`,
      ];
    case 'harvard':
      return [
        `Tensr (${year}) Tensr${v}.${url ? ` Available at: ${url}${when}.` : ''}`,
        `R Core Team (${year}) ${rTitle}. Vienna: R Foundation for Statistical Computing. Available at: ${rUrl}${when}.`,
      ];
    case 'mla':
      return [
        `Tensr. Tensr${v}. ${year}${url ? `, ${url}.` : '.'}`,
        `R Core Team. ${rTitleCaps}. R Foundation for Statistical Computing, ${year}, www.R-project.org.`,
      ];
    case 'chicago':
      return [
        `Tensr. ${year}. Tensr${v}.${url ? ` ${url}.` : ''}`,
        `R Core Team. ${year}. ${rTitleCaps}. Vienna: R Foundation for Statistical Computing. ${rUrl}.`,
      ];
    default:
      return [
        `Analysis run in Tensr${v}, ${year}.`,
        `Results checked against R (R Core Team, ${year}).`,
      ];
  }
}

/** Re-round every numeric cell to `decimals`, leaving labels, counts and p values alone. */
export function roundCells(
  rows: string[][],
  columns: string[],
  decimals: number | null | undefined
): string[][] {
  if (decimals === null || decimals === undefined) return rows;
  const places = Math.max(0, Math.min(6, decimals));
  return rows.map(row =>
    row.map((cell, index) => {
      if (index === 0) return cell;
      const header = (columns[index] ?? '').trim();
      if (/^(n|N|df|base|count|p|sig\.?.*)$/i.test(header) || /%|\bp\b/i.test(header)) return cell;
      const text = cell.trim();
      if (!/^-?\d+\.\d+$/.test(text)) return cell;
      const rounded = Number(text).toFixed(places);
      return rounded;
    })
  );
}

/** The reference section for a document, dated to `today`. */
export function referenceSection(
  style: OutputStyle | OutputStyleId | string | null | undefined,
  today: Date = new Date()
): { heading: string; lines: string[] } {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  const accessed = `${today.getDate()} ${today.toLocaleString('en-GB', { month: 'long' })} ${today.getFullYear()}`;
  return {
    heading: st.referencesHeading,
    lines: citationLines(st, { year: today.getFullYear(), accessed }),
  };
}

/** Chart look for a style: font, gridlines, and a grayscale option. */
export function chartLook(
  style: OutputStyle | OutputStyleId | string | null | undefined,
  options: { grayscale?: boolean } = {}
): { fontFamily: string; gridlines: boolean; ink: string; accent: string; grid: string } {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  return {
    fontFamily: `${st.chartFont}, ${st.chartFont === 'Arial' ? 'Helvetica, sans-serif' : 'Times, serif'}`,
    gridlines: st.chartGridlines,
    ink: options.grayscale ? '#000000' : '#1B1C1A',
    accent: options.grayscale ? '#4D4D4D' : '#1E6B58',
    grid: options.grayscale ? '#BFBFBF' : '#E7E6E1',
  };
}

const P_COLUMN =
  /^(p|p[- ]?value|sig\.?|sig\. \(2-tailed\)|significance|adjusted p|adj\.? p|p[- ]?adj|p \(adj\)|p[- ]?adjusted)$/i;
const ADJUSTED_P_COLUMN = /^(adjusted p|adj\.? p|p[- ]?adj|p \(adj\)|p[- ]?adjusted)$/i;

function parseShownP(text: string): number | null {
  const cleaned = text.trim().replace(/^[<>]\s*/, '');
  if (!/^\d?\.\d+$|^\d(?:\.\d+)?$/.test(cleaned)) return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

/** Re-print every p-value column in the style, so a result changes style without re-running. */
export function restylePValueCells(
  rows: string[][],
  columns: string[],
  style: OutputStyle | OutputStyleId | string | null | undefined
): string[][] {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  const pColumns = columns.map(column => P_COLUMN.test(column.trim()));
  if (!pColumns.some(Boolean)) return rows;
  return rows.map(row =>
    row.map((cell, index) => {
      if (!pColumns[index]) return cell;
      const trimmed = cell.trim();
      const parsed = parseShownP(trimmed);
      if (parsed === null) return cell;
      // "< .001" and ".000" both mean a p too small to print.
      if (trimmed.startsWith('<') && parsed <= 0.001) return st.pFloor;
      if (trimmed.startsWith('>')) {
        return `> ${st.leadingZero ? parsed.toFixed(3) : parsed.toFixed(3).replace(/^0\./, '.')}`;
      }
      return formatPValue(parsed, st);
    })
  );
}

/** The column headings in the style: SPSS-style tables name the p column "Sig.". */
export function restyleColumnHeaders(
  columns: string[],
  style: OutputStyle | OutputStyleId | string | null | undefined
): string[] {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  return columns.map(column => {
    if (!P_COLUMN.test(column.trim())) return column;
    // An adjusted p keeps its name in a style that prints "p"; the SPSS-style heading is "Sig.".
    if (ADJUSTED_P_COLUMN.test(column.trim())) return st.sigLabel ? 'Sig.' : column;
    return st.sigLabel ? 'Sig.' : 'p';
  });
}

/** Re-print "p = 0.040" and "p < .001" inside a written sentence in the style. */
export function restyleProseP(
  textValue: string,
  style: OutputStyle | OutputStyleId | string | null | undefined
): string {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  return textValue.replace(
    /\b(?:p|Sig\.(?: \(2-tailed\))?)\s*(=|<|>)\s*(\d?\.\d+|1(?:\.0+)?)(?!\d)/g,
    (_match, operator: string, shown: string) => {
      const value = Number(shown);
      if (operator === '<') {
        if (value <= 0.001) {
          return st.sigLabel ? `${st.sigLabel} = ${st.pFloor}` : `p ${st.pFloor}`;
        }
        return `${st.sigLabel ?? 'p'} < ${formatPValue(value, st)}`;
      }
      if (operator === '>') return `${st.sigLabel ?? 'p'} > ${formatPValue(value, st)}`;
      return pPhrase(value, st);
    }
  );
}

function hexToGray(hex: string): string {
  const full = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
  const red = parseInt(full.slice(1, 3), 16);
  const green = parseInt(full.slice(3, 5), 16);
  const blue = parseInt(full.slice(5, 7), 16);
  const level = Math.round(0.299 * red + 0.587 * green + 0.114 * blue)
    .toString(16)
    .padStart(2, '0');
  return `#${level}${level}${level}`;
}

/** A pale gray such as #e5e7eb: a stroke nobody draws data or an axis in. */
function isPaleStroke(stroke: string): boolean {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(stroke.trim());
  if (!hex) return /^(?:lightgr[ae]y|gainsboro|whitesmoke)$/i.test(stroke.trim());
  const full = hex[1].length === 3 ? hex[1].replace(/(.)/g, '$1$1') : hex[1];
  const level = [0, 2, 4].map(at => parseInt(full.slice(at, at + 2), 16));
  const spread = Math.max(...level) - Math.min(...level);
  return Math.min(...level) >= 200 && spread <= 24;
}

/**
 * Remove gridlines from a chart svg however the chart library names them: elements or groups
 * whose class or id says "grid", and dashed or hairline pale-gray rules that run across the plot
 * (a chart that does not label its gridlines still draws them that way).
 */
function withoutGridlines(svg: string): string {
  let out = svg;
  const named = /(?:class|id)="[^"]*grid[^"]*"/i;
  // A group named for the grid, with only lines and paths inside it.
  out = out.replace(/<g\b[^>]*>(?:\s*<(?:line|path)\b[^>]*\/>)*\s*<\/g>/gi, group =>
    named.test(group.slice(0, group.indexOf('>') + 1)) ? '' : group
  );
  out = out.replace(/<(?:line|path)\b[^>]*\/>/gi, element => {
    if (named.test(element)) return '';
    if (!/^<line\b/i.test(element)) return element;
    const stroke = /\bstroke="([^"]*)"/i.exec(element)?.[1] ?? '';
    const dashed = /\bstroke-dasharray="[^"]*[1-9][^"]*"/i.test(element);
    const [x1, x2, y1, y2] = ['x1', 'x2', 'y1', 'y2'].map(name =>
      Number(new RegExp(`\\b${name}="(-?[\\d.]+)"`, 'i').exec(element)?.[1])
    );
    const straight = x1 === x2 || y1 === y2;
    return straight && dashed && isPaleStroke(stroke) ? '' : element;
  });
  return out;
}

/**
 * A chart in the style: its font, no gridlines where the style has none, and an optional
 * grayscale for print. Works on any svg string, so every chart type follows the style.
 */
export function styleChartSvg(
  svg: string,
  style: OutputStyle | OutputStyleId | string | null | undefined,
  options: { grayscale?: boolean } = {}
): string {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  const look = chartLook(st, options);
  let out = svg;
  if (!st.chartGridlines) out = withoutGridlines(out);
  out = out.replace(/font-family="[^"]*"/g, `font-family="${look.fontFamily}"`);
  out = out.replace(/<svg\b(?![^>]*font-family=)/i, `<svg font-family="${look.fontFamily}"`);
  if (options.grayscale) {
    out = out.replace(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g, hexToGray);
  }
  return out;
}

const STYLE_NAME = String.raw`(apa(?:\s*7(?:th)?)?|harvard|mla(?:\s*9)?|chicago|spss(?:[-\s]?style)?(?:\s+(?:table|output))?)`;
const STYLE_VERB =
  /\b(put|switch|change|convert|reformat|format|write|show|give|use|make|set|redo|rewrite|do|print|present|restyle|can i (?:have|get)|i(?:'d| would) like)\b/i;
const STYLE_QUESTION =
  /^\s*(what|why|how|which|who|when|explain|describe|tell me (?:about|what))\b/i;

/** Words around a pure switch ("put that in APA 7 for my thesis"). Any other word is an ask. */
const SWITCH_FILLER = new Set(
  `a an the that this it them those these there here all everything results result tables table
   output outputs analysis analyses numbers stats sentence sentences text reply answer one ones
   style format formatting please now again instead also just can could would you i id i'd me my
   our to in as into using with for from of and or thanks thank thesis paper dissertation essay
   report assignment coursework write-up writeup document going want like`
    .split(/\s+/)
    .filter(Boolean)
);

/**
 * The academic style a message asks to switch to ("put that in APA 7", "Harvard style"), or
 * null. A question about a style ("what is MLA?") is not a switch.
 */
export function parseOutputStyleRequest(message: string): OutputStyleId | null {
  const textValue = String(message || '').trim();
  if (!textValue || STYLE_QUESTION.test(textValue)) return null;
  const bare = new RegExp(
    String.raw`^\s*(?:in\s+)?${STYLE_NAME}(?:\s+(?:style|format|formatting))?\s*[.!]?\s*$`,
    'i'
  );
  const trailing = new RegExp(
    String.raw`\b${STYLE_NAME}\s+(?:style|format|formatting|tables?)\b`,
    'i'
  );
  const phrased = new RegExp(
    String.raw`\b(?:in|to|as|into|using|with)\s+(?:the\s+)?${STYLE_NAME}\b`,
    'i'
  );
  const bareMatch = bare.exec(textValue);
  if (bareMatch) return resolveOutputStyleId(bareMatch[1]);
  if (!STYLE_VERB.test(textValue)) return null;
  const match = trailing.exec(textValue) || phrased.exec(textValue);
  if (!match) return null;
  // "show satisfaction by region in APA 7 style" is an analysis ask with a style, not a switch.
  const remainder = `${textValue.slice(0, match.index)} ${textValue.slice(match.index + match[0].length)}`;
  const content = remainder
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(word => word && !SWITCH_FILLER.has(word) && !STYLE_VERB.test(word));
  return content.length ? null : resolveOutputStyleId(match[1]);
}

const QUALIFIER_SUFFIX = String.raw`(?:\s+(?:style|format|formatting|tables?|referencing))`;
// "in APA 7 style", "using Harvard", "with an SPSS-style table", ", MLA format".
const QUALIFIER_PREPOSITION = String.raw`(?:in|using|with|as|into|formatted\s+(?:in|as)|(?:write|written|writing)(?:\s+(?:it|this|that|them|these|those))?\s+up(?:\s+(?:in|as|using))?)`;
const QUALIFIER_PREPOSED = new RegExp(
  String.raw`[\s,;]*\b(?:${QUALIFIER_PREPOSITION}\s+(?:the\s+|an?\s+)?)?${STYLE_NAME}${QUALIFIER_SUFFIX}\b[\s,.;!?]*`,
  'i'
);
// A bare name is only a style when a preposition leads it and the name cannot be a place or
// a program ("in Chicago", "in SPSS").
const QUALIFIER_BARE = new RegExp(
  String.raw`[\s,;]*\b${QUALIFIER_PREPOSITION}\s+(?:the\s+)?(apa(?:\s*7(?:th)?)?|harvard|mla(?:\s*9)?)\b[\s,.;!?]*`,
  'i'
);

/**
 * An analysis ask that carries a style ("satisfaction by region in APA 7 style"): the style it
 * names and the ask without it. Null when the message names no style, is a question about one,
 * or is nothing but a style (that is a switch, see parseOutputStyleRequest).
 */
export function parseOutputStyleQualifier(
  message: string
): { style: OutputStyleId; rest: string } | null {
  const textValue = String(message || '').trim();
  if (!textValue || STYLE_QUESTION.test(textValue) || parseOutputStyleRequest(textValue)) {
    return null;
  }
  const match = QUALIFIER_PREPOSED.exec(textValue) || QUALIFIER_BARE.exec(textValue);
  if (!match) return null;
  const style = resolveOutputStyleId(match[1]);
  if (!style) return null;
  const rest =
    `${textValue.slice(0, match.index)} ${textValue.slice(match.index + match[0].length)}`
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.;!?])/g, '$1')
      .replace(/\b(?:and|but|then|also|please|plus|,)\s*$/i, '')
      .trim();
  if (rest.split(/\s+/).filter(Boolean).length < 2) return null;
  return { style, rest };
}

/** What the agent says after a style switch. Nothing was run again. */
export function outputStyleSwitchedNote(id: OutputStyleId): string {
  const st = OUTPUT_STYLES[id];
  const pLook = st.sigLabel ? 'Sig. (2-tailed)' : st.leadingZero ? 'p = 0.023' : 'p = .023';
  const table =
    st.tableRules === 'grid' ? 'boxed SPSS-style tables' : 'tables with horizontal rules only';
  return `Switched to ${st.label}. Results now copy and export with ${table}, p values as ${pLook}, ${st.defaultDecimals} decimals and ${st.referencesHeading.toLowerCase()} lines for Tensr and the R check. Nothing was re-run. Use Decimals in the export dialog to change the decimals.`;
}

export type ReportedMetric = { label: string; value: string };

const STATISTIC_LABELS: Array<[RegExp, string]> = [
  [/^(?:t|t[- ]?(?:statistic|value))$/, 't'],
  [/^rao[-–]?scott\s*f$/, 'Rao–Scott F'],
  [/^(?:f|f[- ]?(?:statistic|value))$/, 'F'],
  [/^(?:chi[- ]?(?:square|squared)|χ²|x2|pearson\s*x?²?)(?: statistic)?$/, 'χ²'],
  [/^(?:u|u[- ]?statistic|mann[- ]?whitney u)$/, 'U'],
  [/^(?:z|z[- ]?(?:statistic|value|score))$/, 'z'],
  [/^(?:h|h[- ]?statistic|kruskal[- ]?wallis h)$/, 'H'],
  [/^(?:w|w[- ]?statistic)$/, 'W'],
];
const EFFECT_LABELS: Array<[RegExp, string]> = [
  [/^(?:cohen'?s d|d)$/, 'd'],
  [/^hedges'? g$/, 'g'],
  [/^(?:partial eta[- ]?squared|η²p|ηp²)$/, 'ηp²'],
  [/^(?:eta[- ]?squared|η²)$/, 'η²'],
  [/^cram[eé]r'?s v$/, 'V'],
];
const DF_LABEL =
  /^(?:df|degrees of freedom)(?:\s*\d)?(?:\s+(?:between|within|numerator|denominator|error|residual))?$/;
const P_LABEL = /^(?:p|p[- ]?value|sig\.?|significance)$/;
const N_LABEL = /^(?:n|total n|sample size|n used|valid n|complete rows|rows used)$/;

function plainNumber(textValue: string): number | null {
  const cleaned = textValue.replace(/,/g, '').trim();
  if (!/^-?\d*\.?\d+(?:e-?\d+)?$/i.test(cleaned)) return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

/**
 * The reported result ("t(98) = 2.31, p = .023, d = 0.46") built from a result's own figures,
 * in the style. Empty when the result has no test statistic and p value to report.
 */
export function reportedResultFromMetrics(
  metrics: ReportedMetric[] | undefined,
  style: OutputStyle | OutputStyleId | string | null | undefined,
  options: { decimals?: number | null; markup?: SentenceMarkup } = {}
): string {
  if (!metrics?.length) return '';
  let statistic: { symbol: string; value: number } | null = null;
  const df: number[] = [];
  let p: number | null = null;
  const effects: Array<[string, number]> = [];
  let total: number | null = null;
  for (const metric of metrics) {
    const label = String(metric.label || '')
      .replace(/\s*\([^)]*\)\s*$/, '')
      .trim()
      .toLowerCase();
    const raw = String(metric.value ?? '').trim();
    if (P_LABEL.test(label)) {
      if (p !== null) continue;
      const parsed = parseShownP(raw);
      if (parsed !== null) p = raw.startsWith('<') ? 0 : parsed;
      continue;
    }
    if (N_LABEL.test(label)) {
      const number = plainNumber(raw);
      if (number !== null && total === null) total = number;
      continue;
    }
    if (DF_LABEL.test(label)) {
      const number = plainNumber(raw);
      if (number !== null && df.length < 2) df.push(number);
      continue;
    }
    const statLabel = STATISTIC_LABELS.find(([pattern]) => pattern.test(label));
    if (statLabel) {
      const number = plainNumber(raw);
      if (number !== null && !statistic) statistic = { symbol: statLabel[1], value: number };
      continue;
    }
    const effectLabel = EFFECT_LABELS.find(([pattern]) => pattern.test(label));
    if (effectLabel) {
      const number = plainNumber(raw);
      if (number !== null && !effects.some(([symbol]) => symbol === effectLabel[1])) {
        effects.push([effectLabel[1], number]);
      }
    }
  }
  if (!statistic || p === null) return '';
  return resultsSentence(style, {
    statistic: statistic.symbol,
    value: statistic.value,
    df,
    p,
    effects,
    // APA reports the sample size with a chi-square: χ²(4, N = 2118) = 18.40.
    n: statistic.symbol === 'χ²' ? total : null,
    decimals: options.decimals,
    markup: options.markup,
  });
}

export type WriteUpGroup = {
  label: string;
  n: number | null;
  mean: number | null;
  sd: number | null;
};

/** The figures behind a written result, as the API collects them from the result itself. */
export type WriteUpFigures = {
  kind: 'comparison' | 'association';
  /** "one-way ANOVA", "Welch t test", "chi-square test of independence". */
  test: string;
  outcome: string;
  grouping: string;
  statistic: {
    symbol: string;
    value: number;
    df: number[];
    p: number;
    effects: Array<[string, number]>;
    n: number | null;
  };
  groups: WriteUpGroup[];
  weighted: boolean;
  /** Weighted association: Rao–Scott F named alongside χ² (TEN-40). */
  alongside?: {
    symbol: string;
    value: number;
    df: number[];
  };
  postHoc?: {
    method: string;
    /** Which rows the pairs were computed on; empty when the result does not say. */
    basis?: 'weighted' | 'unweighted' | '';
    pairs: Array<{
      a: string;
      b: string;
      diff: number | null;
      p: number | null;
      significant: boolean;
    }>;
  };
};

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Read the API's `write_up` block. Null when it is missing or has no statistic and p value. */
export function parseWriteUp(value: unknown): WriteUpFigures | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const block = value as Record<string, unknown>;
  const stat = block.statistic as Record<string, unknown> | undefined;
  if (!stat || typeof stat !== 'object') return null;
  const statValue = finiteOrNull(stat.value);
  const p = finiteOrNull(stat.p);
  if (typeof stat.symbol !== 'string' || statValue === null || p === null) return null;
  const effects: Array<[string, number]> = [];
  for (const item of Array.isArray(stat.effects) ? stat.effects : []) {
    if (Array.isArray(item) && typeof item[0] === 'string' && finiteOrNull(item[1]) !== null) {
      effects.push([item[0], item[1] as number]);
    }
  }
  const groups: WriteUpGroup[] = [];
  for (const item of Array.isArray(block.groups) ? block.groups : []) {
    if (!item || typeof item !== 'object') continue;
    const group = item as Record<string, unknown>;
    if (typeof group.label !== 'string' || !group.label.trim()) continue;
    groups.push({
      label: group.label.trim(),
      n: finiteOrNull(group.n),
      mean: finiteOrNull(group.mean),
      sd: finiteOrNull(group.sd),
    });
  }
  let postHoc: WriteUpFigures['postHoc'];
  const hoc = block.post_hoc as Record<string, unknown> | undefined;
  if (hoc && typeof hoc === 'object' && Array.isArray(hoc.pairs)) {
    const pairs = hoc.pairs.flatMap(item => {
      if (!item || typeof item !== 'object') return [];
      const pair = item as Record<string, unknown>;
      if (typeof pair.a !== 'string' || typeof pair.b !== 'string') return [];
      return [
        {
          a: pair.a,
          b: pair.b,
          diff: finiteOrNull(pair.diff),
          p: finiteOrNull(pair.p),
          significant: pair.significant === true,
        },
      ];
    });
    if (pairs.length) {
      const basis = hoc.basis === 'weighted' || hoc.basis === 'unweighted' ? hoc.basis : '';
      postHoc = { method: String(hoc.method || 'Post hoc'), basis, pairs };
    }
  }
  let alongside: WriteUpFigures['alongside'];
  const side = block.alongside as Record<string, unknown> | undefined;
  if (side && typeof side === 'object' && typeof side.symbol === 'string') {
    const sideValue = finiteOrNull(side.value);
    if (sideValue !== null) {
      alongside = {
        symbol: side.symbol,
        value: sideValue,
        df: (Array.isArray(side.df) ? side.df : []).filter(
          (item): item is number => typeof item === 'number' && Number.isFinite(item)
        ),
      };
    }
  }
  return {
    kind: block.kind === 'association' ? 'association' : 'comparison',
    test: typeof block.test === 'string' ? block.test : '',
    outcome: typeof block.outcome === 'string' ? block.outcome.trim() : '',
    grouping: typeof block.grouping === 'string' ? block.grouping.trim() : '',
    statistic: {
      symbol: stat.symbol,
      value: statValue,
      df: (Array.isArray(stat.df) ? stat.df : []).filter(
        (item): item is number => typeof item === 'number' && Number.isFinite(item)
      ),
      p,
      effects,
      n: finiteOrNull(stat.n),
    },
    groups,
    weighted: block.weighted === true,
    alongside,
    postHoc,
  };
}

function escapeForMarkup(text: string, markup: SentenceMarkup): string {
  if (markup === 'html') {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  if (markup === 'markdown') return text.replace(/([*_`\\])/g, '\\$1');
  return text;
}

const TEST_SUFFIX =
  /\s*[([]\s*(?:(?:qa|test|tests|testing|copy|demo|dummy|sample|temp|tmp|draft|wip|v\d+)\b[\s,/&-]*)+[)\]]\s*$/i;

/** "Age group (QA test)" is the group; the working tag is not part of its name. */
export function withoutTestSuffix(label: string): string {
  const clean = label.trim().replace(TEST_SUFFIX, '').trim();
  return clean || label.trim();
}

/**
 * A label read mid-sentence. "Overall satisfaction" becomes "overall satisfaction"; "NPS" and
 * "Q3 score" stay, and so does a label that opens with a name ("Brew & Co is a brand I trust").
 */
function midSentence(label: string): string {
  const clean = withoutTestSuffix(label);
  if (!/^[A-Z][a-z]/.test(clean)) return clean;
  const next = clean.split(/\s+/)[1] ?? '';
  const opensWithName = next === '&' || /^[A-Z][a-z]/.test(next) || /^['’]s$/.test(next);
  return opensWithName ? clean : `${clean[0].toLowerCase()}${clean.slice(1)}`;
}

function withArticle(phrase: string): string {
  const an = /^[aeiou]/i.test(phrase) && !/^(one|uni|use|eu)/i.test(phrase);
  return `${an ? 'An' : 'A'} ${phrase}`;
}

/**
 * The write-up for a result in the style: the sentence that states the finding with its
 * statistic, degrees of freedom, p and effect size, then each group's M and SD where the
 * result has them, the post hoc pairs, and (when a significant F across three or more groups
 * has no post hoc) what to ask for. Built from the figures, never from the plain-text lead.
 */
export function writeUpSentence(
  style: OutputStyle | OutputStyleId | string | null | undefined,
  figures: WriteUpFigures,
  options: { decimals?: number | null; markup?: SentenceMarkup } = {}
): string {
  const st = typeof style === 'object' && style ? style : getOutputStyle(style);
  const markup = options.markup ?? 'plain';
  const text = (value: string) => escapeForMarkup(value, markup);
  const sym = (value: string) => symbolText(value, st, markup);
  const { statistic } = figures;
  const decimals = options.decimals;
  let reported = resultsSentence(st, {
    statistic: statistic.symbol,
    value: statistic.value,
    df: statistic.df,
    p: statistic.p,
    effects: statistic.effects,
    n: statistic.symbol === 'χ²' ? statistic.n : null,
    decimals,
    markup,
  });
  if (figures.alongside) {
    const side = resultsSentence(st, {
      statistic: figures.alongside.symbol,
      value: figures.alongside.value,
      df: figures.alongside.df,
      p: statistic.p,
      effects: [],
      n: null,
      decimals,
      markup,
    });
    // Drop the repeated p from the alongside clause; χ² already carries p.
    const sideStat = side
      .replace(/,?\s*p\s*(?:[=<>]|<)\s*[^,]+/i, '')
      .trim()
      .replace(/,\s*$/, '');
    if (sideStat) reported = `${reported.replace(/\.$/, '')}; ${sideStat}`;
  }
  const differs = statistic.p < 0.05;
  const outcome = text(midSentence(figures.outcome));
  const grouping = text(midSentence(figures.grouping));
  const test = text(figures.test || 'test');
  const opening = (() => {
    if (figures.kind === 'association') {
      if (!outcome || !grouping) return `${withArticle(test)} gave ${reported}.`;
      const finding = differs ? 'a significant association' : 'no significant association';
      return `${withArticle(test)} showed ${finding} between ${outcome} and ${grouping}, ${reported}.`;
    }
    if (!outcome || !grouping) return `${withArticle(test)} gave ${reported}.`;
    const verb = differs ? 'differed' : 'did not differ';
    return `${withArticle(test)} showed that ${outcome} ${verb} by ${grouping}, ${reported}.`;
  })();
  const sentences = [opening];

  const measured = figures.groups.filter(group => group.mean !== null);
  const figure = (group: WriteUpGroup) => {
    const mean = formatStatNumber(group.mean, st, { decimals });
    const sd =
      group.sd === null ? '' : `, ${sym('SD')} = ${formatStatNumber(group.sd, st, { decimals })}`;
    return `${text(group.label)} (${sym('M')} = ${mean}${sd})`;
  };
  if (measured.length >= 2) {
    const ranked = [...measured].sort((a, b) => (b.mean as number) - (a.mean as number));
    const high = ranked[0];
    const low = ranked[ranked.length - 1];
    if (measured.length === 2) {
      sentences.push(
        differs
          ? `The mean was higher for ${figure(high)} than for ${figure(low)}.`
          : `The means were ${figure(measured[0])} and ${figure(measured[1])}.`
      );
    } else if (differs) {
      sentences.push(`${figure(high)} had the highest mean and ${figure(low)} the lowest.`);
    } else {
      sentences.push(`Means ranged from ${figure(low)} to ${figure(high)}.`);
    }
  }

  const hoc = figures.postHoc;
  if (hoc) {
    const method = text(hoc.method);
    const significant = hoc.pairs.filter(pair => pair.significant);
    if (!significant.length) {
      sentences.push(`${method} comparisons found no pair of groups that differed.`);
    } else {
      const shown = significant.slice(0, 6).map(pair => {
        const detail = pair.p !== null ? ` (${pPhrase(pair.p, st).replace(/^p/, sym('p'))})` : '';
        return `${text(pair.a)} and ${text(pair.b)}${detail}`;
      });
      const more = significant.length - shown.length;
      const list =
        shown.length === 1
          ? shown[0]
          : `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
      sentences.push(
        `${method} comparisons showed that ${list}${more > 0 ? `, and ${more} more pairs,` : ''} differed.`
      );
    }
    // One basis for the F test, the means and the pairs, and the write-up says which.
    if (hoc.basis === 'weighted') sentences.push('The post hoc comparisons use the weight.');
    else if (figures.weighted) sentences.push('The post hoc comparisons do not use the weight.');
  } else if (
    figures.kind === 'comparison' &&
    differs &&
    measured.length >= 3 &&
    /anova/i.test(figures.test)
  ) {
    sentences.push(
      'Post hoc comparisons were not run. Ask for Tukey HSD to see which pairs differ.'
    );
  }
  return sentences.join(' ');
}

/**
 * The reported result for a result card, export or copy: the full write-up when the result
 * carries its figures, else the statistic string built from its headline metrics.
 */
export function reportedWriteUp(
  style: OutputStyle | OutputStyleId | string | null | undefined,
  source: { metrics?: ReportedMetric[]; writeUp?: WriteUpFigures | null },
  options: { decimals?: number | null; markup?: SentenceMarkup } = {}
): string {
  if (source.writeUp) return writeUpSentence(style, source.writeUp, options);
  return reportedResultFromMetrics(source.metrics, style, options);
}

/**
 * The lead without the sentences a write-up restates: the statistic string and the plain list
 * of means. What the lead says in words (the finding, n, the weight) stays.
 */
export function leadWithoutRestatedFigures(lead: string): string {
  return lead
    .split('\n')
    .map(line =>
      line
        .split(/(?<=[.!?])\s+(?=[A-Za-z])/)
        .filter(sentence => {
          const body = sentence.trim();
          if (/^(?:Means|Medians):/.test(body)) return false;
          const hasStatistic =
            /\b(?:F|t|χ²|U|H|z|W|Weighted F|Welch's F)\s*(?:\([^)]*\))?\s*=\s*-?\d/.test(body);
          return !(hasStatistic && /\bp\s*[=<>]/.test(body));
        })
        .join(' ')
    )
    .filter(line => line.trim())
    .join('\n');
}

const OPEN_ENDINGS = new Set(
  (
    'is are was were be been of the a an and or but to by in for with that than as at on from ' +
    'between among shows showed gives gave means suggests includes reads has have had which ' +
    'where so because while if when about across per'
  ).split(' ')
);

/**
 * The lead without a last sentence that stops half way ("… is appropriate. The result is").
 * Only the final prose line is judged: no closing punctuation and a closing word a sentence
 * cannot end on, or a colon with nothing after it. Tables, lists and headings are untouched.
 */
export function withoutDanglingTail(lead: string): string {
  const lines = (lead || '').replace(/\s+$/, '').split('\n');
  const last = lines.length - 1;
  const line = lines[last] ?? '';
  const body = line.trim();
  if (!body || /^(?:[|#>*-]|\d+[.)]\s)/.test(body)) return lead;
  const sentences = body.split(/(?<=[.!?])\s+/).filter(part => part.trim());
  const tail = (sentences[sentences.length - 1] ?? '').trim();
  if (!tail) return lead;
  const words = tail.match(/[A-Za-z']+/g) ?? [];
  const cut = tail.endsWith(':')
    ? true
    : /[.!?)"'%\d]$/.test(tail) || !words.length
      ? false
      : OPEN_ENDINGS.has(words[words.length - 1].toLowerCase());
  if (!cut) return lead;
  const kept = sentences.slice(0, -1).join(' ').trim();
  const head = lines.slice(0, last);
  if (kept) head.push(kept);
  return head.join('\n').replace(/\s+$/, '');
}
