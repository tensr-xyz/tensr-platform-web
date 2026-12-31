import type { AnalysisReportChart } from './analysis-report-types';
import {
  applyBannerConditionalColour,
  applyBannerEndPointLabels,
  applyBannerSecondaryY,
} from './chart-banner-axis-settings';
import { applyBannerErrorBars, applyBannerTrendLine } from './chart-banner-overlays';
import { mapChartFromBannerSeries } from './chart-banner-map';
import { distributionFromBannerSeries } from './chart-banner-distribution';
import {
  bookHasMeanRows,
  meanSeriesLabel,
  meansAxisTitle,
  meansSeriesFromExplodedContinuousBook,
  type BannerChartValueKind,
} from './chart-banner-means';
import { pictographChartFromBannerSeries } from './chart-banner-pictograph';
import { specialChartFromBannerSeries } from './chart-banner-special';
import {
  BANNER_SPECIALIST_KINDS,
  collapseNestedBannerSeries,
  specialistChartFromBannerSeries,
  type BannerSpecialistKind,
} from './chart-banner-specialists';
import { tileChartFromBannerSeries } from './chart-banner-tiles';
import { CHART_HIGHLIGHT_ACCENT, CHART_HIGHLIGHT_MUTED } from './chart-theme';
import { cleanPersonLabel } from './flow-columns';
import { assignLikertSides, isDivergingNeutral, signDivergingValues } from './likert-diverging';
import { type TableSignificanceSettings } from './table-significance';
import { displayStampedFooter } from '@/lib/api-result-copy';

export type BannerColumn = {
  id: string;
  label?: string;
  column_label?: string;
  letter_slot?: string;
  codes?: { column?: string; code?: string }[];
};

export type BannerCell = {
  banner_id: string;
  stub_row_id?: string;
  percent?: number | null;
  projected_thousands?: number | null;
  index?: number | null;
  row_percent?: number | null;
  total_percent?: number | null;
  count?: number | null;
  mean?: number | null;
  /** Standard deviation when the API stamped one on a mean/sd cell. */
  sd?: number | null;
  untested_symbol?: string;
  low_base?: boolean;
  column_unweighted_n?: number;
  column_weighted_n?: number;
  unweighted_n?: number;
  weighted_n?: number;
  effective_base?: number | null;
  standard_error?: number | null;
  z_statistic?: number | null;
  missing_count?: number | null;
  column_responses_percent?: number | null;
  ci_low?: number | null;
  ci_high?: number | null;
  provenance?: {
    row_uid_bitset?: string;
    origin_bitsets?: Record<string, { row_uid_bitset?: string }>;
    provenance_unavailable?: string;
  };
};

/** Extra stacked lines for statistics beyond the Show chips (Paper 5d). */
export function extraCellStatLines(
  cell: BannerCell | undefined,
  statistics: string[],
  digits = 1
): string[] {
  if (!cell) return [];
  const kinds = new Set(statistics);
  const lines: string[] = [];
  if (kinds.has('z_statistic') && typeof cell.z_statistic === 'number') {
    lines.push(`z ${cell.z_statistic.toFixed(Math.max(digits, 2))}`);
  }
  if (kinds.has('standard_error') && typeof cell.standard_error === 'number') {
    lines.push(`se ${cell.standard_error.toFixed(Math.max(digits, 3))}`);
  }
  if (kinds.has('effective_base') && typeof cell.effective_base === 'number') {
    lines.push(`eff ${formatGroupedNumber(cell.effective_base, 0)}`);
  }
  if (kinds.has('missing_count') && typeof cell.missing_count === 'number') {
    lines.push(`miss ${formatGroupedNumber(cell.missing_count, 0)}`);
  }
  if (
    kinds.has('confidence_interval') &&
    typeof cell.ci_low === 'number' &&
    typeof cell.ci_high === 'number'
  ) {
    lines.push(`ci ${cell.ci_low.toFixed(digits)}–${cell.ci_high.toFixed(digits)}%`);
  }
  if (kinds.has('column_responses_percent') && typeof cell.column_responses_percent === 'number') {
    lines.push(`resp ${cell.column_responses_percent.toFixed(digits)}%`);
  }
  return lines;
}

export type BannerRow = {
  id: string;
  label?: string;
  column?: string;
  source_text_column?: string | null;
  kind?: string;
  /** Stub letter when paired item tests run inside a banner column (TEN-190). */
  letter_slot?: string;
  cells?: BannerCell[];
};

/** Stub label with its paired letter when McNemar letters the rows. */
export function stubRowHeading(row: Pick<BannerRow, 'label' | 'id' | 'letter_slot'>): string {
  const label = String(row.label || row.id || '').trim();
  const slot = String(row.letter_slot || '')
    .trim()
    .toUpperCase();
  if (!slot || !label || slot.toLowerCase() === label.toLowerCase()) return label;
  return `${label} (${slot})`;
}

export type SigLetter = {
  stub_row_id?: string;
  banner_id?: string;
  letter?: string;
  comparison_type?: string;
};

export type SurveyCell = {
  bitset: string;
  textColumn: string;
  claim: string;
  /** Stub/code label only (no percent) — used for Also in interviews (TEN-303 C8). */
  label?: string;
  base: string;
  weight: string;
  percent: string;
  n: string;
  letter: string;
  /** When the book came from a slim analyze run, Evidence can restore the bitset. */
  runId?: string;
  stubRowId?: string;
  bannerId?: string;
};

function isAffirmativeBannerToken(text: string): boolean {
  const generic = text.trim().toLowerCase();
  if (
    generic === 'selected' ||
    generic === 'yes' ||
    generic === 'y' ||
    generic === 'true' ||
    generic === '1' ||
    generic === '1.0'
  ) {
    return true;
  }
  const asNumber = Number(generic);
  return Number.isFinite(asNumber) && asNumber === 1;
}

function looksLikeColumnCode(text: string, column = ''): boolean {
  const value = text.trim();
  if (!value) return true;
  if (value.includes('_') && !value.includes(' ')) return true;
  const name = column.trim();
  return Boolean(name && value.toLowerCase() === name.toLowerCase() && name.includes('_'));
}

/** Banner column label a person reads. Bare 0/1 codes use the variable / audience name. */
export function bannerHeading(column: BannerColumn, audienceLabel = ''): string {
  const raw = column.label || column.id;
  const splitAt = raw.indexOf('=');
  const value = raw && raw !== column.id && splitAt >= 0 ? raw.slice(splitAt + 1) : raw;
  const generic = value.trim().toLowerCase();
  const codeName = String(column.codes?.[0]?.column || '').trim();
  const columnLabel = (column.column_label || '').trim();
  const audience = audienceLabel.trim();
  // Prefer a person-facing name: audience, then a real variable label, never a code.
  const variable = (
    (audience && (isAffirmativeBannerToken(value) || generic === '0' || generic === '0.0')
      ? audience
      : '') ||
    (columnLabel && !looksLikeColumnCode(columnLabel, codeName) ? columnLabel : '') ||
    audience ||
    columnLabel ||
    ''
  ).trim();
  // Affirmative 0/1 codes ("1", "1.0", Selected, Yes) show the item label, not the code.
  // Reach dichotomies become "{brand} readers" / "Non-readers" (TEN-41).
  const affirmative = isAffirmativeBannerToken(value);
  const negative =
    generic === 'not selected' ||
    generic === 'no' ||
    generic === 'n' ||
    generic === 'false' ||
    generic === '0' ||
    generic === '0.0';
  if (
    (affirmative || negative) &&
    variable &&
    variable.toLowerCase() !== generic &&
    variable.toLowerCase() !== 'selected' &&
    variable.toLowerCase() !== 'not selected'
  ) {
    const item = variable.includes(':') ? variable.split(':').slice(1).join(':').trim() : variable;
    const brand = cleanPersonLabel(item || variable) || item || variable;
    const reach = /\b(reach|readership|readers|past\s+\d+|last\s+\d+)\b/i.test(variable);
    if (reach && brand) {
      return negative ? 'Non-readers' : `${brand} readers`;
    }
    const shown = negative ? `Not ${brand}` : brand;
    return cleanPersonLabel(shown) || shown;
  }
  const label = value;
  if (label && label !== column.id) {
    const split = label.indexOf('=');
    const shown = split >= 0 ? label.slice(split + 1) : label;
    return cleanPersonLabel(shown) || shown;
  }
  const code = column.codes?.[0]?.code;
  if (code != null && String(code).trim() && !isAffirmativeBannerToken(String(code))) {
    return String(code);
  }
  if (audience && affirmative) return cleanPersonLabel(audience) || audience;
  const split = label.indexOf('=');
  const shown = split >= 0 ? label.slice(split + 1) : label;
  return cleanPersonLabel(shown) || shown;
}

/** Concatenate column letters in A–Z order; keep uppercase when both cases appear. */
export function concatenateLetters(chars: string[]): string {
  const best = new Map<string, string>();
  for (const raw of chars) {
    const letter = String(raw || '').trim();
    if (!letter) continue;
    const key = letter.toUpperCase();
    const prior = best.get(key);
    if (!prior || (prior === prior.toLowerCase() && letter === letter.toUpperCase())) {
      best.set(key, letter === letter.toUpperCase() ? key : letter);
    }
  }
  return [...best.keys()]
    .sort((left, right) => left.localeCompare(right))
    .map(key => best.get(key) || key)
    .join('');
}

export function lettersFor(letters: SigLetter[], rowId: string, bannerId: string): string {
  const onCell = letters.filter(
    item => item.stub_row_id === rowId && item.banner_id === bannerId && item.letter
  );
  // Column letters and paired McNemar row letters never share a cell.
  const rowLetters = onCell.filter(item => item.comparison_type === 'row_pair');
  const restMarks = onCell.filter(
    item =>
      item.comparison_type === 'cell_vs_row_complement' ||
      item.comparison_type === 'subgroup_vs_total'
  );
  const columnLetters = onCell.filter(
    item =>
      item.comparison_type !== 'paired_item' &&
      item.comparison_type !== 'row_pair' &&
      item.comparison_type !== 'cell_vs_row_complement' &&
      item.comparison_type !== 'subgroup_vs_total'
  );
  const hasColumn = columnLetters.length > 0;
  const chosen = hasColumn
    ? columnLetters
    : onCell.filter(item => item.comparison_type === 'paired_item');
  const parts = [
    concatenateLetters(chosen.map(item => String(item.letter || ''))),
    concatenateLetters(rowLetters.map(item => String(item.letter || ''))),
    restMarks.map(item => String(item.letter || '')).join(''),
  ].filter(Boolean);
  return parts.join(' ');
}

export function codedStub(
  column: string,
  meta?: {
    coded_multi?: boolean;
    multi_response?: boolean;
    code_delimiter?: string | null;
    source_text_column?: string | null;
  }
): {
  column: string;
  multiple_response?: boolean;
  value_delimiter?: string;
} {
  const name = String(column || '').trim();
  const multi =
    Boolean(meta?.coded_multi) ||
    Boolean(meta?.multi_response) ||
    Boolean(String(meta?.source_text_column || '').trim());
  if (!multi) return { column: name || column };
  const delimiter = String(meta?.code_delimiter || '|').trim() || '|';
  return { column: name || column, multiple_response: true, value_delimiter: delimiter };
}

export function efficiencyPercent(value: unknown): string {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return '';
  const percent = number <= 1 ? number * 100 : number;
  return `${percent.toFixed(1)}%`;
}

function bitsetFrom(cell: BannerCell): string {
  if (cell.provenance?.provenance_unavailable) return '';
  const direct = cell.provenance?.row_uid_bitset;
  if (direct) return direct;
  const origins = cell.provenance?.origin_bitsets;
  if (!origins) return '';
  for (const item of Object.values(origins)) {
    if (item?.row_uid_bitset) return item.row_uid_bitset;
  }
  return '';
}

/** Whole or projected figures with thousands separators (en-GB). */
export function formatGroupedNumber(value: number, places = 0): string {
  if (!Number.isFinite(value)) return '';
  const digits = Math.max(0, Math.trunc(places));
  if (digits <= 0) return Math.round(value).toLocaleString('en-GB');
  return value.toLocaleString('en-GB', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/**
 * Projected thousands in a dedicated (000s) column — Paper 14b / TEN-245.
 * Whole numbers with thousands separators: 24,498.
 */
export function formatProjectedThousands(thousands: number): string {
  if (!Number.isFinite(thousands)) return '';
  return formatGroupedNumber(thousands, 0);
}

/**
 * Compact projected thousands with a unit — Paper 5d/6n/14b footnotes.
 * ≥100 → whole + k (1,014k); smaller → one decimal (47.5k).
 */
export function formatProjectedK(thousands: number): string {
  if (!Number.isFinite(thousands)) return '0k';
  const places = Math.abs(thousands) >= 100 ? 0 : 1;
  const shown = formatGroupedNumber(thousands, places).replace(/\.0$/, '');
  return `${shown}k`;
}

/** Universe / population footnote label — Paper 14b: "105,700k". */
export function formatUniverseThousands(thousands: number): string {
  return formatProjectedK(thousands);
}

/**
 * A mean row quotes the mean. An SD row quotes the standard deviation.
 * SD cells also carry the mean, so reading `mean` on both rows repeats it.
 */
export function bannerRowStatText(
  cell: BannerCell | undefined,
  rowKind: string | undefined,
  digits: number
): string {
  if (!cell) return '—';
  const kind = String(rowKind || '')
    .trim()
    .toLowerCase();
  const places = Math.max(1, Number.isFinite(digits) ? Math.trunc(digits) : 1);
  if (kind === 'sd') {
    return cell.sd != null && Number.isFinite(cell.sd) ? Number(cell.sd).toFixed(places) : '—';
  }
  return cell.mean != null && Number.isFinite(cell.mean) ? Number(cell.mean).toFixed(places) : '—';
}

/** Column %, projected thousands, and index in one cell when those stats are toggled on. */
export function mediaCellText(
  cell: BannerCell | undefined,
  figure: 'percent' | 'row_percent' | 'total_percent' = 'percent',
  digits = 1,
  options?: { includeProjected?: boolean; includeIndex?: boolean }
): string {
  if (!cell) return '—';
  const value =
    figure === 'row_percent'
      ? cell.row_percent
      : figure === 'total_percent'
        ? cell.total_percent
        : cell.percent;
  let shown = value != null ? `${value.toFixed(digits)}%` : '—';
  if (figure === 'percent') {
    const includeProjected = options?.includeProjected === true;
    const projected = cell.projected_thousands;
    if (includeProjected && typeof projected === 'number' && Number.isFinite(projected)) {
      const labelled = formatProjectedK(projected);
      shown = shown === '—' ? labelled : `${shown} · ${labelled}`;
    }
    const includeIndex = options?.includeIndex === true;
    const index = cell.index;
    if (includeIndex && typeof index === 'number' && Number.isFinite(index)) {
      const idx = `idx ${Math.round(index).toLocaleString('en-GB')}`;
      shown = shown === '—' ? idx : `${shown} · ${idx}`;
    }
  }
  return shown;
}

/** Paper 5d stacked cell lines: percent, projected+index, unweighted n — only toggled stats. */
export function mediaCellLines(
  cell: BannerCell | undefined,
  digits = 1,
  options?: { includeProjected?: boolean; includeUnweighted?: boolean; includeIndex?: boolean }
): { percent: string; detail: string; base: string } {
  if (!cell) return { percent: '—', detail: '', base: '' };
  const percent =
    cell.percent != null && Number.isFinite(cell.percent)
      ? `${cell.percent.toFixed(digits)}%`
      : '—';
  const parts: string[] = [];
  const includeProjected = options?.includeProjected === true;
  const projected = cell.projected_thousands;
  if (includeProjected && typeof projected === 'number' && Number.isFinite(projected)) {
    parts.push(formatProjectedK(projected));
  }
  const includeIndex = options?.includeIndex === true;
  const index = cell.index;
  if (includeIndex && typeof index === 'number' && Number.isFinite(index)) {
    parts.push(`idx ${Math.round(index).toLocaleString('en-GB')}`);
  }
  const includeUnweighted = options?.includeUnweighted === true;
  const n = cell.unweighted_n;
  const base =
    includeUnweighted && typeof n === 'number' && Number.isFinite(n)
      ? `n ${formatGroupedNumber(n)}`
      : '';
  return { percent, detail: parts.join(' · '), base };
}

export function selectionFromCell(
  book: Record<string, unknown>,
  row: BannerRow,
  cell: BannerCell | undefined,
  letter = ''
): SurveyCell | null {
  if (!cell) return null;
  const bitset = bitsetFrom(cell);
  const weight = book.resolved_weight || (book.weight as { column?: string } | undefined)?.column;
  const percent = cell.percent != null ? `${cell.percent.toFixed(1)}%` : '';
  const count = cell.unweighted_n != null ? String(cell.unweighted_n) : '';
  const runId = String(book.run_id || book.analysis_run_id || '').trim();
  const stubRowId = String(cell.stub_row_id || row.id || '').trim();
  const bannerId = String(cell.banner_id || '').trim();
  return {
    bitset,
    textColumn: row.source_text_column || row.column || '',
    claim: [row.label, percent, count ? `n ${count}` : ''].filter(Boolean).join(' · '),
    label: String(row.label || '').trim(),
    base: cell.column_unweighted_n != null ? String(cell.column_unweighted_n) : '',
    weight: weight ? String(weight) : '',
    percent,
    n: count,
    letter,
    ...(runId ? { runId } : {}),
    ...(stubRowId ? { stubRowId } : {}),
    ...(bannerId ? { bannerId } : {}),
  };
}

export function bannerColumns(book: Record<string, unknown>): BannerColumn[] {
  const stored = (book.banner_columns as BannerColumn[]) || [];
  if (stored.length) return stored;
  return Array.from(
    new Map(
      ((book.rows as BannerRow[]) || [])
        .flatMap(row => row.cells || [])
        .map(cell => [cell.banner_id, { id: cell.banner_id, label: cell.banner_id }])
    ).values()
  );
}

function percentText(value: number): string {
  return `${value.toFixed(0)}%`;
}

/** One sentence from a themes grid: the largest theme, then the largest significant segment gap. */
export function themeRead(book: Record<string, unknown>): {
  text: string;
  rowId: string;
  bannerId: string;
} {
  const rows = ((book.rows as BannerRow[]) || []).filter(
    row => (row.kind || 'value') === 'value' && row.label
  );
  const columns = bannerColumns(book);
  const letters = (book.letters as SigLetter[]) || [];
  const total = (row: BannerRow) =>
    (row.cells || []).find(cell => cell.banner_id === 'total')?.percent ?? null;
  const largest = [...rows].sort((a, b) => (total(b) ?? -1) - (total(a) ?? -1))[0];
  if (!largest || total(largest) == null) return { text: '', rowId: '', bannerId: '' };
  let text = `${largest.label} is the largest theme, at ${percentText(total(largest) as number)} overall.`;
  let pick = { rowId: largest.id, bannerId: 'total' };
  let best = -1;
  for (const letter of letters) {
    const row = rows.find(item => item.id === letter.stub_row_id);
    const host = columns.find(column => column.id === letter.banner_id);
    if (!row || !host || !letter.letter) continue;
    const high = (row.cells || []).find(cell => cell.banner_id === host.id)?.percent;
    for (const slot of letter.letter) {
      const source = columns.find(
        column =>
          String((column as { letter_slot?: string }).letter_slot || '').toUpperCase() ===
          slot.toUpperCase()
      );
      const low = source
        ? (row.cells || []).find(cell => cell.banner_id === source.id)?.percent
        : null;
      if (typeof high !== 'number' || typeof low !== 'number' || !source) continue;
      if (high - low > best) {
        best = high - low;
        text = `${largest.label} is the largest theme, at ${percentText(total(largest) as number)} overall. ${row.label} is higher in ${bannerHeading(host)} (${percentText(high)}) than ${bannerHeading(source)} (${percentText(low)}) at 95%.`;
        pick = { rowId: row.id, bannerId: host.id };
      }
    }
  }
  if (best < 0 && columns.some(column => column.id !== 'total')) {
    text += ' No segment differs significantly.';
  }
  return { text, ...pick };
}

/** The line under a banner. The API stamps it; web displays it unchanged. */
export function bannerFootnote(
  book: Record<string, unknown>,
  settings?: TableSignificanceSettings | null,
  options?: { customNote?: string | null }
): string {
  void settings;
  return displayStampedFooter(book, options?.customNote);
}

export type BannerChartValue = {
  name: string;
  value: number;
  letter?: string;
  /** Unweighted (or weighted fallback) cell count for hover tips. */
  n?: number;
  /** Column base for proportion SE / CI (never the cell count). */
  columnBase?: number;
  /** Cell standard error (same units as `value`, usually percent points). */
  se?: number;
  /** Respondent bitset for this cell, when the table still carries it. Used for real Venn overlaps. */
  bitset?: string;
  /** SD from a paired means-table SD row (error bars). Distribution charts use `distributions`. */
  sd?: number;
  ciLow?: number;
  ciHigh?: number;
  effectiveBase?: number;
};
export type BannerChartSeries = {
  label: string;
  values: BannerChartValue[];
  /** `mean` when values came from cell.mean on a numeric stub (TEN-146 C15). */
  valueKind?: BannerChartValueKind;
  /** Source column for this stub row, when the book names one set per row. */
  column?: string;
  /** Real answers per banner column, from the table book. */
  distributions?: BannerColumnDistribution[];
};

/** One banner column's answers: bins, quartiles, density, and the values. */
export type BannerColumnDistribution = {
  name: string;
  bannerId?: string;
  n: number;
  bins: { start: number; end: number; count: number }[];
  box: {
    min: number;
    q1: number;
    median: number;
    q3: number;
    max: number;
    outliers?: number[];
  };
  density: { x: number; y: number }[];
  values: number[];
};

/** Copy error-bar stats onto a chart value when the cell carries them. */
function cellErrorStats(cell: BannerCell | undefined): Partial<BannerChartValue> {
  if (!cell) return {};
  const out: Partial<BannerChartValue> = {};
  if (typeof cell.standard_error === 'number' && Number.isFinite(cell.standard_error)) {
    out.se = cell.standard_error;
  }
  if (typeof cell.ci_low === 'number' && Number.isFinite(cell.ci_low)) out.ciLow = cell.ci_low;
  if (typeof cell.ci_high === 'number' && Number.isFinite(cell.ci_high)) out.ciHigh = cell.ci_high;
  if (typeof cell.effective_base === 'number' && Number.isFinite(cell.effective_base)) {
    out.effectiveBase = cell.effective_base;
  }
  const columnBase =
    typeof cell.column_unweighted_n === 'number' && Number.isFinite(cell.column_unweighted_n)
      ? cell.column_unweighted_n
      : typeof cell.column_weighted_n === 'number' && Number.isFinite(cell.column_weighted_n)
        ? cell.column_weighted_n
        : undefined;
  if (columnBase !== undefined && columnBase > 0) out.columnBase = columnBase;
  return out;
}

/** Cell count shown as "n" on chart hover; prefer unweighted, else weighted. */
function cellHoverCount(cell: BannerCell | undefined): number | undefined {
  if (!cell) return undefined;
  if (typeof cell.unweighted_n === 'number' && Number.isFinite(cell.unweighted_n)) {
    return cell.unweighted_n;
  }
  if (typeof cell.weighted_n === 'number' && Number.isFinite(cell.weighted_n)) {
    return cell.weighted_n;
  }
  return undefined;
}

/** Parallel counts for pie / donut / funnel when any slice has an n. */
function seriesCounts(values: { n?: number }[]): number[] | undefined {
  if (!values.some(item => typeof item.n === 'number' && Number.isFinite(item.n))) return undefined;
  return values.map(item => (typeof item.n === 'number' && Number.isFinite(item.n) ? item.n : 0));
}

/** Footnote for charts that draw the same column letters as the table. */
export function chartSignificanceNote(book: Record<string, unknown> | null): string | undefined {
  if (!book) return undefined;
  const letters = book.letters as unknown[] | undefined;
  if (String(book.significance_display || '') === 'none' || !letters?.length) return undefined;
  const named = String(book.letter_test || '').trim();
  if (book.paired_within_items || named.toLowerCase().startsWith('paired')) {
    return named || 'Paired McNemar test at 95%. Letters mark significant differences.';
  }
  // A means table is tested with a column-means test, even when an older book
  // stored the proportions footnote (TEN-146 C15).
  if (bookHasMeanRows(book)) {
    if (named && !/column proportions/i.test(named)) return named;
    return 'Column means test at 95%. Letters mark columns whose mean is significantly higher.';
  }
  return (
    named || 'Column proportions test at 95%. Letters mark columns that are significantly higher.'
  );
}

/** SD values keyed by stub column → banner id (paired with mean rows). */
function sdLookupFromBook(rows: BannerRow[]): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const row of rows) {
    if (row.kind !== 'sd') continue;
    const stub = String(row.column || '').trim();
    if (!stub) continue;
    const byBanner = out.get(stub) || new Map<string, number>();
    for (const cell of row.cells || []) {
      if (typeof cell.sd === 'number' && Number.isFinite(cell.sd) && cell.banner_id) {
        byBanner.set(String(cell.banner_id), cell.sd);
      }
    }
    out.set(stub, byBanner);
  }
  return out;
}

/**
 * The same cells the table shows, as one series per row (with column letters when tested).
 * Numeric means tables plot cell.mean on mean rows only — never the SD row or column base
 * (TEN-146 C15). Category tables still use column percent.
 */
function distributionsFromBook(
  book: Record<string, unknown>,
  stub: string,
  columns: BannerColumn[],
  headingOf: (column: BannerColumn) => string
): BannerColumnDistribution[] {
  const blocks = Array.isArray(book.column_distributions) ? book.column_distributions : [];
  const block = blocks.find(
    item =>
      item &&
      typeof item === 'object' &&
      String((item as { column?: string }).column || '') === stub
  ) as { banners?: unknown[] } | undefined;
  const banners = Array.isArray(block?.banners) ? block.banners : [];
  if (!banners.length) return [];
  const out: BannerColumnDistribution[] = [];
  for (const column of columns) {
    const hit = banners.find(
      item =>
        item &&
        typeof item === 'object' &&
        String((item as { banner_id?: string }).banner_id || '') === column.id
    ) as Record<string, unknown> | undefined;
    if (!hit) continue;
    const bins = Array.isArray(hit.bins) ? hit.bins : [];
    const density = Array.isArray(hit.density) ? hit.density : [];
    const values = Array.isArray(hit.values) ? hit.values : [];
    const box =
      hit.box && typeof hit.box === 'object' ? (hit.box as Record<string, unknown>) : null;
    if (!box || !bins.length) continue;
    const num = (value: unknown) =>
      typeof value === 'number' && Number.isFinite(value) ? value : null;
    const min = num(box.min);
    const q1 = num(box.q1);
    const median = num(box.median);
    const q3 = num(box.q3);
    const max = num(box.max);
    if (min == null || q1 == null || median == null || q3 == null || max == null) continue;
    out.push({
      name: headingOf(column),
      bannerId: column.id,
      n: typeof hit.n === 'number' && Number.isFinite(hit.n) ? hit.n : values.length,
      bins: bins.flatMap(bin => {
        if (!bin || typeof bin !== 'object') return [];
        const row = bin as Record<string, unknown>;
        const start = num(row.start);
        const end = num(row.end);
        const count = num(row.count);
        return start == null || end == null || count == null ? [] : [{ start, end, count }];
      }),
      box: {
        min,
        q1,
        median,
        q3,
        max,
        outliers: Array.isArray(box.outliers)
          ? box.outliers.filter(
              (item): item is number => typeof item === 'number' && Number.isFinite(item)
            )
          : [],
      },
      density: density.flatMap(point => {
        if (!point || typeof point !== 'object') return [];
        const row = point as Record<string, unknown>;
        const x = num(row.x);
        const y = num(row.y);
        return x == null || y == null ? [] : [{ x, y: Math.max(0, y) }];
      }),
      values: values.filter(
        (item): item is number => typeof item === 'number' && Number.isFinite(item)
      ),
    });
  }
  return out;
}

export function chartSeriesFromBook(book: Record<string, unknown> | null): BannerChartSeries[] {
  if (!book) return [];
  const allRows = ((book.rows as BannerRow[]) || []).filter(row => row && row.label);
  const meanRows = allRows.filter(row => row.kind === 'mean');
  const hosts = bannerColumns(book).filter(column => column.id !== 'total');
  const columns = hosts.length ? hosts : bannerColumns(book);
  const letters = (book.letters as SigLetter[]) || [];
  const showLetters =
    String(book.significance_display || '') !== 'none' && letters.some(item => item.letter);
  const paired = Boolean(book.paired_within_items);

  if (meanRows.length) {
    const sdLookup = sdLookupFromBook(allRows);
    // Means charts keep Total so the bar matches the table (TEN-146 C15).
    const meanColumns = bannerColumns(book);
    const columnsForMeans = meanColumns.length ? meanColumns : columns;
    // Chart only the stubs the table asked for. Extra mean rows (e.g. a log
    // transform sitting beside spend) must not become a second series when the
    // open table's stub list names one column (TEN-146 C15).
    const specStubs = ((book.spec as { stubs?: { column?: string }[] } | undefined)?.stubs || [])
      .map(item => String(item?.column || '').trim())
      .filter(Boolean);
    const allowed =
      specStubs.length > 0
        ? new Set(specStubs)
        : new Set([String(meanRows[0]?.column || '').trim()].filter(Boolean));
    const focusedMeans = meanRows.filter(row => {
      const column = String(row.column || '').trim();
      return !allowed.size || allowed.has(column);
    });
    const rowsToChart = focusedMeans.length ? focusedMeans : meanRows.slice(0, 1);
    return rowsToChart
      .map(row => {
        const stub = String(row.column || '').trim();
        const sdForStub = stub ? sdLookup.get(stub) : undefined;
        const distributions = distributionsFromBook(book, stub, columnsForMeans, column =>
          paired && column.letter_slot
            ? bannerHeading({ ...column, letter_slot: undefined })
            : bannerHeading(column)
        );
        return {
          label: paired ? stubRowHeading(row) : meanSeriesLabel(String(row.label)),
          valueKind: 'mean' as const,
          ...(distributions.length ? { distributions } : {}),
          values: columnsForMeans.map(column => {
            const found = (row.cells || []).find(item => item.banner_id === column.id);
            const raw =
              typeof found?.mean === 'number' && Number.isFinite(found.mean) ? found.mean : null;
            const letter = showLetters ? lettersFor(letters, row.id, column.id) : '';
            const heading =
              paired && column.letter_slot
                ? bannerHeading({ ...column, letter_slot: undefined })
                : bannerHeading(column);
            const n = cellHoverCount(found);
            const sd = sdForStub?.get(String(column.id));
            return {
              name: heading,
              value: raw != null ? raw : 0,
              ...(letter ? { letter } : {}),
              ...(n !== undefined ? { n } : {}),
              ...(typeof sd === 'number' && Number.isFinite(sd) ? { sd } : {}),
              ...cellErrorStats(found),
            };
          }),
        };
      })
      .filter(row => row.values.some(item => Number.isFinite(item.value)));
  }

  // Legacy saved books that pinned every float as a category stay one-%-per-amount
  // until retabulated. Collapse them to one mean series so Chart/Map never plot
  // value frequencies or bases as Percent (TEN-146 C15).
  const collapsed = meansSeriesFromExplodedContinuousBook(book);
  if (collapsed.length) return collapsed;

  const rows = allRows.filter(
    row =>
      row.kind !== 'net' &&
      row.kind !== 'base' &&
      row.kind !== 'mean' &&
      row.kind !== 'sd' &&
      row.kind !== 'header'
  );
  return rows
    .map(row => ({
      label: paired ? stubRowHeading(row) : String(row.label),
      ...(String(row.column || '').trim() ? { column: String(row.column).trim() } : {}),
      valueKind: 'percent' as const,
      values: columns.map(column => {
        const found = (row.cells || []).find(item => item.banner_id === column.id);
        // Prefer percent; never fall back to the column base as a fake %.
        const raw =
          typeof found?.percent === 'number' && Number.isFinite(found.percent)
            ? found.percent
            : null;
        const letter = showLetters ? lettersFor(letters, row.id, column.id) : '';
        // Paired tables drop column letter_slots; never paint them on the axis.
        const heading =
          paired && column.letter_slot
            ? bannerHeading({ ...column, letter_slot: undefined })
            : bannerHeading(column);
        const n = cellHoverCount(found);
        const bitset = found ? bitsetFrom(found) : '';
        return {
          name: heading,
          value: raw != null ? raw : 0,
          ...(letter ? { letter } : {}),
          ...(n !== undefined ? { n } : {}),
          ...(bitset ? { bitset } : {}),
          ...cellErrorStats(found),
        };
      }),
    }))
    .filter(row => row.values.some(item => item.value));
}

/** Chart kinds that remap the same banner cells (Displayr table ↔ visualization). */
export type BannerChartKind =
  | 'bar'
  | 'stacked'
  | 'stacked_100'
  | 'horizontal'
  | 'ranked'
  | 'line'
  | 'area'
  | 'area_stacked'
  | 'area_stacked_100'
  | 'pie'
  | 'donut'
  | 'funnel'
  | 'heatmap'
  | 'word_cloud'
  | 'diverging'
  | 'bubble'
  | 'radar'
  | 'density'
  | 'violin'
  | 'histogram'
  | 'box'
  | 'clustered_pie'
  | 'number_tile'
  | 'gauge'
  | 'map'
  | 'pictograph'
  | 'dot'
  | 'snake'
  | BannerSpecialistKind;

export const BANNER_CHART_KINDS: { value: BannerChartKind; label: string }[] = [
  { value: 'bar', label: 'Bar' },
  { value: 'stacked', label: 'Stacked' },
  { value: 'stacked_100', label: '100%' },
  { value: 'horizontal', label: 'Horizontal' },
  { value: 'ranked', label: 'Ranked' },
  { value: 'line', label: 'Line' },
  { value: 'area', label: 'Area' },
  { value: 'area_stacked', label: 'Stacked area' },
  { value: 'area_stacked_100', label: '100% area' },
  { value: 'pie', label: 'Pie' },
  { value: 'donut', label: 'Donut' },
  { value: 'clustered_pie', label: 'Clustered pie' },
  { value: 'funnel', label: 'Funnel' },
  { value: 'heatmap', label: 'Heatmap' },
  { value: 'word_cloud', label: 'Word cloud' },
  { value: 'diverging', label: 'Diverging' },
  { value: 'bubble', label: 'Bubble' },
  { value: 'radar', label: 'Radar' },
  { value: 'density', label: 'Density' },
  { value: 'violin', label: 'Violin' },
  { value: 'histogram', label: 'Histogram' },
  { value: 'box', label: 'Box' },
  { value: 'pictograph', label: 'Pictograph' },
  { value: 'dot', label: 'Dot' },
  { value: 'snake', label: 'Snake' },
  { value: 'number_tile', label: 'Number tile' },
  { value: 'gauge', label: 'Gauge' },
  { value: 'map', label: 'Map' },
  // TEN-170 specialists — same Tables → Chart picker path.
  { value: 'sankey', label: 'Sankey' },
  { value: 'venn', label: 'Venn' },
  { value: 'palm', label: 'Palm' },
  { value: 'parallel', label: 'Parallel Coordinates' },
  { value: 'stream', label: 'Stream' },
  { value: 'sparkline', label: 'Sparklines' },
  { value: 'bump', label: 'Bump' },
  { value: 'time_window', label: 'Time Window' },
  { value: 'pyramid', label: 'Pyramid' },
  { value: 'mekko', label: 'Mekko' },
  { value: 'bean', label: 'Bean' },
  { value: 'histogram_2d', label: '2D Histogram' },
  { value: 'categorised_histogram', label: 'Categorised Histogram' },
  { value: 'labelled_scatter', label: 'Labelled Scatter' },
  { value: 'labelled_bubble', label: 'Labelled Bubble' },
  { value: 'bar_crosstab', label: 'Bar Crosstab' },
  { value: 'bar_race', label: 'Bar Race' },
  { value: 'bar_skews', label: 'Bar with Skews' },
];

/** Chart styling that applies to any kind (Displayr Chart tab: labels, legend, sort). */
export type BannerChartSort = 'table' | 'desc' | 'asc';
export type BannerChartErrorBars = 'none' | 'se' | 'ci';
export type BannerChartTrend = 'none' | 'linear' | 'ma' | 'loess' | 'spline';
export type BannerChartConditional = 'none' | 'above_mean' | 'traffic';
export type BannerChartStyle = {
  sort?: BannerChartSort;
  dataLabels?: boolean;
  /** outside / inside / centre — only applied when data labels are on. */
  labelPosition?: 'outside' | 'inside' | 'centre';
  /** Fixed decimals for data labels (0–2). */
  labelDecimals?: 0 | 1 | 2;
  /** Free-text note shown with the chart. '' clears it. */
  annotation?: string;
  /** Notes pinned to one category label. */
  pinnedNotes?: { label: string; text: string }[];
  legend?: boolean;
  /** Replaces the chart title. Undefined keeps the table's own title; '' removes it. */
  title?: string;
  /** Replaces the title on the answers axis. Undefined keeps the default; '' removes it. */
  answersTitle?: string;
  /** Replaces the title on the values axis. Undefined keeps the default; '' removes it. */
  valuesTitle?: string;
  /** Whiskers on bar / column / line: off, ±1 SE, or ~95% CI. */
  errorBars?: BannerChartErrorBars;
  /** Trend overlay on line charts: off, linear fit, or moving average. */
  trendLine?: BannerChartTrend;
  /** Put series after the first on a right-hand Y scale (line, 2+ series). */
  secondaryY?: boolean;
  /** Label each line/area at its last category. */
  endPointLabels?: boolean;
  /** Recolour marks from their values. */
  conditionalColour?: BannerChartConditional;
};

export const BANNER_CHART_ERROR_BARS: { value: BannerChartErrorBars; label: string }[] = [
  { value: 'none', label: 'Off' },
  { value: 'se', label: 'SE' },
  { value: 'ci', label: '95% CI' },
];

export const BANNER_CHART_TRENDS: { value: BannerChartTrend; label: string }[] = [
  { value: 'none', label: 'Off' },
  { value: 'linear', label: 'Linear' },
  { value: 'ma', label: 'Moving avg' },
  { value: 'loess', label: 'LOESS' },
  { value: 'spline', label: 'Spline' },
];

type AxisTitledChart = AnalysisReportChart & { x_label: string; y_label: string };

function hasAxisTitles(chart: AnalysisReportChart): chart is AxisTitledChart {
  if (
    chart.kind === 'heatmap' ||
    chart.kind === 'pie' ||
    chart.kind === 'donut' ||
    chart.kind === 'pie_clustered' ||
    chart.kind === 'word_cloud' ||
    chart.kind === 'radar' ||
    chart.kind === 'number_tile' ||
    chart.kind === 'gauge' ||
    chart.kind === 'map'
  )
    return false;
  return 'x_label' in chart && 'y_label' in chart && 'categories' in chart;
}

/**
 * The titles on the two axes as the reader sees them: the answers (categories)
 * and the values (percent). A horizontal bar has them the other way round on
 * the page, so this names them by meaning rather than by side. Null when the
 * chart has no axes (pie, donut, funnel, heatmap).
 */
export function chartAxisTitles(
  chart: AnalysisReportChart | null
): { answers: string; values: string } | null {
  if (!chart || !hasAxisTitles(chart)) return null;
  return chart.kind === 'bar_horizontal' || chart.kind === 'bar_diverging'
    ? { answers: chart.y_label || '', values: chart.x_label || '' }
    : { answers: chart.x_label || '', values: chart.y_label || '' };
}

export const BANNER_CHART_SORTS: { value: BannerChartSort; label: string }[] = [
  { value: 'table', label: 'Table order' },
  { value: 'desc', label: 'High to low' },
  { value: 'asc', label: 'Low to high' },
];

/**
 * Small multiples: one panel per banner column (group), each plotting the stub
 * rows as categories. Shape matches a one-column table so bar / column / line
 * put answers on the axis in one colour. Needs two or more stub rows and two
 * or more groups to have something to split.
 */
export function smallMultipleSeries(
  series: BannerChartSeries[]
): { label: string; series: BannerChartSeries[] }[] {
  // Means tables are often one metric row × many banner columns (TEN-146 C14
  // box/histogram small multiples). Split whenever there are 2+ groups, even
  // with a single series row.
  if (!series.length) return [];
  const names: string[] = [];
  for (const row of series) {
    for (const item of row.values) if (!names.includes(item.name)) names.push(item.name);
  }
  if (names.length < 2) return [];
  return names.map(name => ({
    label: name,
    // One series row per answer with a single cell for this group — same shape
    // as a Total-only table, so bar / horizontal / line use answersOnAxis.
    series: series.map(row => {
      const cell = row.values.find(item => item.name === name);
      const letter = cell?.letter?.trim();
      const n = cell?.n;
      const valueKind = (row as BannerChartSeries & { valueKind?: BannerChartValueKind }).valueKind;
      const distributions = (row.distributions || []).filter(item => item.name === name);
      return {
        label: row.label,
        ...(valueKind ? { valueKind } : {}),
        ...(distributions.length ? { distributions } : {}),
        values: [
          {
            name,
            value: cell?.value ?? 0,
            ...(letter ? { letter } : {}),
            ...(typeof n === 'number' && Number.isFinite(n) ? { n } : {}),
            ...(typeof cell?.se === 'number' ? { se: cell.se } : {}),
            ...(typeof cell?.ciLow === 'number' ? { ciLow: cell.ciLow } : {}),
            ...(typeof cell?.ciHigh === 'number' ? { ciHigh: cell.ciHigh } : {}),
            ...(typeof cell?.effectiveBase === 'number'
              ? { effectiveBase: cell.effectiveBase }
              : {}),
            ...(typeof cell?.columnBase === 'number' ? { columnBase: cell.columnBase } : {}),
            ...(typeof cell?.sd === 'number' ? { sd: cell.sd } : {}),
          },
        ],
      };
    }),
  }));
}

function seriesLetters(values: BannerChartValue[], categories: string[]): string[] | undefined {
  const letters = categories.map(
    name => values.find(item => item.name === name)?.letter?.trim() || ''
  );
  return letters.some(Boolean) ? letters : undefined;
}

/** The label a named answer points at (exact, then partial), or undefined when none does. */
export function matchHighlightLabel(
  labels: string[],
  answer: string | undefined
): string | undefined {
  const needle = String(answer || '')
    .trim()
    .toLowerCase();
  if (!needle) return undefined;
  const exact = labels.find(label => label.toLowerCase() === needle);
  if (exact) return exact;
  return labels.find(
    label => label.toLowerCase().includes(needle) || needle.includes(label.toLowerCase())
  );
}

function pickHighlightLabel(
  labels: string[],
  highlightAnswer: string | undefined
): string | undefined {
  if (!labels.length) return undefined;
  return matchHighlightLabel(labels, highlightAnswer) ?? labels[0];
}

/**
 * Ranked horizontal bars: stub rows as categories, sorted by the chosen banner
 * column, with one answer in the accent colour and the rest grey (Paper 14c).
 */
export function rankedHighlightCategoryLabels(series: BannerChartSeries[]): string[] {
  if (!series.length) return [];
  if (series.length === 1 && (series[0]?.values.length ?? 0) > 1) {
    return series[0]!.values.map(item => item.name);
  }
  return series.map(row => row.label);
}

type PivotRow = { label: string; value: number; letter: string; n?: number };

/**
 * One value per answer: a single stub row spreads its banner columns; several
 * stub rows read one banner column (the named one, else the first that is not Total).
 */
function pivotBannerSeries(
  series: BannerChartSeries[],
  valueColumn: string | undefined,
  fallbackName: string
): { rows: PivotRow[]; seriesName: string } {
  if (series.length === 1 && (series[0]?.values.length ?? 0) > 1) {
    return {
      seriesName: fallbackName,
      rows: series[0]!.values.map(item => ({
        label: item.name,
        value: item.value,
        letter: item.letter?.trim() || '',
        ...(typeof item.n === 'number' && Number.isFinite(item.n) ? { n: item.n } : {}),
      })),
    };
  }
  const columnNames = series[0]!.values.map(item => item.name);
  const prefer =
    (valueColumn && columnNames.includes(valueColumn) ? valueColumn : undefined) ||
    columnNames.find(name => name.toLowerCase() !== 'total') ||
    columnNames[0] ||
    '';
  return {
    seriesName: prefer || fallbackName,
    rows: series.map(row => {
      const cell = row.values.find(item => item.name === prefer) ??
        row.values[0] ?? { name: '', value: 0 };
      return {
        label: row.label,
        value: cell.value,
        letter: cell.letter?.trim() || '',
        ...(typeof cell.n === 'number' && Number.isFinite(cell.n) ? { n: cell.n } : {}),
      };
    }),
  };
}

/**
 * Same table cells as a report chart. Pie uses one series across categories:
 * a single stub row → pie of banner columns; several rows → pie of the first column.
 * Column letters (and significance_note) match the table when the book was tested.
 * Ranked pivots stub rows onto the Y axis, sorts by %, and accents one answer.
 */
export function chartFromBannerSeries(
  series: BannerChartSeries[],
  kind: BannerChartKind,
  opts?: {
    title?: string;
    yLabel?: string;
    significanceNote?: string;
    /** Label to accent on ranked charts (rest grey). Defaults to the top row. */
    highlightAnswer?: string;
    /** Banner column to plot on ranked charts when stubs are the categories. */
    valueColumn?: string;
    accent?: string;
    muted?: string;
    /** Names the answers axis (the question) on single-column charts. */
    axisLabel?: string;
    /** Pictograph layout: single icon, repeated icons, or pictograph bar. */
    pictographStyle?: 'single' | 'repeated' | 'bar';
    /** Pictograph rows below the mean use a different icon. */
    conditionalIcons?: boolean;
    /** Crosstab map: which stub answer shades the regions. */
    focusLabel?: string;
    /** Map small multiples keep the whole UK, not only the panel's matched region. */
    keepOutline?: boolean;
  }
): AnalysisReportChart | null {
  if (!series.length) return null;
  const title = opts?.title || '';
  const y_label =
    opts?.yLabel || meansAxisTitle(series, { unitHint: opts?.axisLabel || opts?.yLabel });
  const significance_note = opts?.significanceNote?.trim() || undefined;
  const value_format: 'percent' | 'plain' = y_label === 'Percent' ? 'percent' : 'plain';
  const withFormat = <T extends AnalysisReportChart>(chart: T): T =>
    ({ ...chart, value_format }) as T;

  if (kind === 'ranked' || kind === 'funnel') {
    const pivot = pivotBannerSeries(series, opts?.valueColumn, y_label);
    const rows = pivot.rows;
    const seriesName = pivot.seriesName;
    if (kind === 'funnel') {
      const letters = rows.map(row => row.letter);
      const counts = seriesCounts(rows);
      return {
        kind: 'funnel',
        title,
        stages: rows.map(row => row.label),
        values: rows.map(row => row.value),
        ...(letters.some(Boolean) ? { letters } : {}),
        ...(counts ? { counts } : {}),
        data_labels: true,
        ...(significance_note ? { significance_note } : {}),
      };
    }
    rows.sort((a, b) => b.value - a.value);
    const counts = seriesCounts(rows);
    const categories = rows.map(row => row.label);
    const highlight = pickHighlightLabel(categories, opts?.highlightAnswer);
    const accent = opts?.accent || CHART_HIGHLIGHT_ACCENT;
    const muted = opts?.muted || CHART_HIGHLIGHT_MUTED;
    const letters = rows.map(row => row.letter);
    return withFormat({
      kind: 'bar_horizontal',
      title,
      x_label: y_label,
      y_label: '',
      categories,
      series: [
        {
          name: seriesName,
          values: rows.map(row => row.value),
          ...(letters.some(Boolean) ? { letters } : {}),
          ...(counts ? { counts } : {}),
        },
      ],
      category_fills: categories.map(label => (label === highlight ? accent : muted)),
      data_labels: true,
      ...(highlight ? { highlight_category: highlight } : {}),
      ...(significance_note ? { significance_note } : {}),
    });
  }

  if (kind === 'pie' || kind === 'donut') {
    const pieKind = kind === 'donut' ? 'donut' : 'pie';
    if (series.length === 1) {
      const row = series[0]!;
      const letters = seriesLetters(
        row.values,
        row.values.map(item => item.name)
      );
      const counts = seriesCounts(row.values);
      return {
        kind: pieKind,
        title,
        categories: row.values.map(item => item.name),
        values: row.values.map(item => item.value),
        ...(letters ? { letters } : {}),
        ...(counts ? { counts } : {}),
        ...(significance_note ? { significance_note } : {}),
      };
    }
    const column = series[0]?.values[0]?.name || '';
    const cells = series.map(row => row.values.find(item => item.name === column) ?? row.values[0]);
    const letters = cells.map(cell => cell?.letter?.trim() || '');
    const counts = seriesCounts(cells.map(cell => ({ n: cell?.n })));
    // Name the column so a single pie of several groups is not anonymous.
    const pieTitle =
      column && title ? (title.includes(column) ? title : `${title} · ${column}`) : column || title;
    return {
      kind: pieKind,
      title: pieTitle,
      categories: series.map(row => row.label),
      values: cells.map(cell => cell?.value ?? 0),
      ...(letters.some(Boolean) ? { letters } : {}),
      ...(counts ? { counts } : {}),
      ...(significance_note ? { significance_note } : {}),
    };
  }

  if (kind === 'heatmap') {
    const columns = series[0]!.values.map(item => item.name);
    const letters = series.map(row =>
      columns.map(name => row.values.find(item => item.name === name)?.letter?.trim() || '')
    );
    return withFormat({
      kind: 'heatmap',
      title,
      x_label: '',
      y_label: '',
      columns,
      rows: series.map(row => row.label),
      values: series.map(row =>
        columns.map(name => row.values.find(item => item.name === name)?.value ?? 0)
      ),
      ...(series.some(row => row.values.some(item => typeof item.n === 'number'))
        ? {
            counts: series.map(row =>
              columns.map(name => {
                const n = row.values.find(item => item.name === name)?.n;
                return typeof n === 'number' && Number.isFinite(n) ? n : 0;
              })
            ),
          }
        : {}),
      ...(letters.some(row => row.some(Boolean)) ? { letters } : {}),
      data_labels: true,
      ...(significance_note ? { significance_note } : {}),
    });
  }

  if (kind === 'word_cloud') {
    // Same pivot as pie / funnel: themes (or a single row's groups) become words.
    const pivot = pivotBannerSeries(series, opts?.valueColumn, y_label);
    return {
      kind: 'word_cloud',
      title,
      words: pivot.rows.map(row => ({
        label: row.label,
        value: row.value,
        ...(typeof row.n === 'number' && Number.isFinite(row.n) ? { n: row.n } : {}),
        ...(row.letter ? { letter: row.letter } : {}),
      })),
      ...(significance_note ? { significance_note } : {}),
    };
  }

  if (
    kind === 'bubble' ||
    kind === 'radar' ||
    kind === 'density' ||
    kind === 'violin' ||
    kind === 'clustered_pie'
  ) {
    return specialChartFromBannerSeries(series, kind, {
      title,
      significanceNote: significance_note,
      axisLabel: opts?.axisLabel,
    });
  }

  if (kind === 'histogram' || kind === 'box') {
    return distributionFromBannerSeries(series, kind, {
      title,
      significanceNote: significance_note,
      axisLabel: opts?.axisLabel,
    });
  }

  if (kind === 'pictograph' || kind === 'dot' || kind === 'snake') {
    const built = pictographChartFromBannerSeries(series, kind, {
      title,
      significanceNote: significance_note,
      pictographStyle: opts?.pictographStyle,
      conditionalIcons: opts?.conditionalIcons,
    });
    return built ? withFormat(built) : null;
  }

  if (kind === 'number_tile' || kind === 'gauge') {
    return tileChartFromBannerSeries(series, kind, {
      title,
      significanceNote: significance_note,
    });
  }

  if (kind === 'map') {
    return mapChartFromBannerSeries(series, kind, {
      title,
      significanceNote: significance_note,
      focusLabel: opts?.focusLabel,
      axisLabel: opts?.axisLabel,
      keepOutline: opts?.keepOutline,
    });
  }

  if (BANNER_SPECIALIST_KINDS.has(kind as BannerSpecialistKind)) {
    return specialistChartFromBannerSeries(series, kind as BannerSpecialistKind, {
      title,
      significanceNote: significance_note,
      axisLabel: opts?.axisLabel,
    });
  }

  if (kind === 'diverging') {
    // Nested Region × Gender × Age leaves are unreadable — chart the first banner (TEN-170 C5).
    const grid = collapseNestedBannerSeries(series);
    const categories = grid[0]!.values.map(item => item.name);
    const answerLabels = grid.map(row => row.label);
    const sides = assignLikertSides(answerLabels);
    if (!sides) return null;
    const totals = categories.map(name =>
      grid.reduce(
        (sum, row) => sum + Math.abs(row.values.find(item => item.name === name)?.value ?? 0),
        0
      )
    );
    const chartSeries = grid.map(row => {
      const scaled = categories.map((name, gi) => {
        const raw = Math.abs(row.values.find(item => item.name === name)?.value ?? 0);
        const total = totals[gi] || 0;
        return total > 0 ? (raw / total) * 100 : 0;
      });
      const values = signDivergingValues(
        categories.map(() => row.label),
        scaled,
        sides
      );
      const letters = seriesLetters(row.values, categories);
      const counts = seriesCounts(
        categories.map(name => row.values.find(item => item.name === name) || {})
      );
      return {
        name: row.label,
        values,
        ...(isDivergingNeutral(row.label, sides) ? { diverging_split: true as const } : {}),
        ...(letters ? { letters } : {}),
        ...(counts ? { counts } : {}),
      };
    });
    return {
      kind: 'bar_diverging',
      title,
      x_label: 'Percent',
      y_label: opts?.axisLabel?.trim() || '',
      categories,
      series: chartSeries,
      ...(significance_note ? { significance_note } : {}),
    };
  }

  // One banner column (e.g. only Total): the answers are the categories and
  // there is a single series, so bars share one colour and the axis names them.
  // Stacked kinds keep the answers as segments of one bar.
  const answersOnAxis =
    series.every(row => row.values.length === 1) &&
    (kind === 'bar' || kind === 'horizontal' || kind === 'line' || kind === 'area');
  if (answersOnAxis) {
    const column = series[0]!.values[0]!.name;
    const answers = series.map(row => row.label);
    const letters = series.map(row => row.values[0]?.letter?.trim() || '');
    const single = [
      {
        name: column || y_label,
        values: series.map(row => row.values[0]?.value ?? 0),
        ...(letters.some(Boolean) ? { letters } : {}),
        ...(seriesCounts(series.map(row => ({ n: row.values[0]?.n })))
          ? { counts: seriesCounts(series.map(row => ({ n: row.values[0]?.n }))) }
          : {}),
      },
    ];
    const axisLabel = opts?.axisLabel?.trim() || '';
    return withFormat({
      kind: kind === 'bar' ? 'bar_grouped' : kind === 'horizontal' ? 'bar_horizontal' : kind,
      title,
      x_label: kind === 'horizontal' ? y_label : axisLabel,
      y_label: kind === 'horizontal' ? axisLabel : y_label,
      categories: answers,
      series: single,
      ...(significance_note ? { significance_note } : {}),
    } as AnalysisReportChart);
  }

  const categories = series[0]!.values.map(item => item.name);
  const chartSeries = series.map(row => {
    const values = categories.map(name => row.values.find(item => item.name === name)?.value ?? 0);
    const letters = seriesLetters(row.values, categories);
    const counts = seriesCounts(
      categories.map(name => row.values.find(item => item.name === name) || {})
    );
    return {
      name: row.label,
      values,
      ...(letters ? { letters } : {}),
      ...(counts ? { counts } : {}),
    };
  });

  if (kind === 'bar') {
    return withFormat({
      kind: 'bar_grouped',
      title,
      x_label: '',
      y_label,
      categories,
      series: chartSeries,
      ...(significance_note ? { significance_note } : {}),
    });
  }

  if (kind === 'stacked') {
    return withFormat({
      kind: 'bar_stacked',
      title,
      x_label: '',
      y_label,
      categories,
      series: chartSeries,
      ...(significance_note ? { significance_note } : {}),
    });
  }

  if (kind === 'stacked_100') {
    return withFormat({
      kind: 'bar_stacked_100',
      title,
      x_label: '',
      y_label: 'Percent',
      categories,
      series: chartSeries,
      ...(significance_note ? { significance_note } : {}),
    });
  }

  if (kind === 'horizontal') {
    return withFormat({
      kind: 'bar_horizontal',
      title,
      x_label: y_label,
      y_label: '',
      categories,
      series: chartSeries,
      ...(significance_note ? { significance_note } : {}),
    });
  }

  return withFormat({
    kind,
    title,
    x_label: '',
    y_label: kind === 'area_stacked_100' ? 'Percent' : y_label,
    categories,
    series: chartSeries,
    ...(significance_note ? { significance_note } : {}),
  } as AnalysisReportChart);
}

function reorder<T>(items: T[] | undefined, order: number[]): T[] | undefined {
  return items ? order.map(index => items[index] as T) : undefined;
}

function sortOrder(totals: number[], sort: BannerChartSort, descByDefault = false): number[] {
  const order = totals.map((_, index) => index);
  if (sort === 'table' && !descByDefault) return order;
  const direction = sort === 'asc' ? 1 : -1;
  // Stable: ties keep the table order.
  return order.sort((a, b) => direction * ((totals[a] ?? 0) - (totals[b] ?? 0)) || a - b);
}

/**
 * Chart-tab styling that works on any kind: sort order, data labels, legend.
 * Returns a new chart; the input is untouched. Sorting reorders categories by
 * their total across series (stacked reading), so letters, errors and fills
 * move with their category.
 */
export function styleBannerChart(
  chart: AnalysisReportChart | null,
  style: BannerChartStyle
): AnalysisReportChart | null {
  if (!chart) return chart;
  let next: AnalysisReportChart = { ...chart };
  const sort = style.sort ?? 'table';

  const hasCategorySeries = (
    item: AnalysisReportChart
  ): item is Extract<AnalysisReportChart, { categories: string[]; series: unknown[] }> =>
    'categories' in item && 'series' in item && Array.isArray(item.series);

  {
    if (hasCategorySeries(next)) {
      const fills = 'category_fills' in next ? next.category_fills : undefined;
      // Ranked bars are always high to low; only "low to high" flips them.
      const mode: BannerChartSort = fills?.length && sort === 'table' ? 'desc' : sort;
      const columns = next.series as { values: number[] }[];
      const totals = next.categories.map((_, index) =>
        columns.reduce((sum, ser) => sum + Math.abs(ser.values[index] ?? 0), 0)
      );
      if (mode !== 'table') {
        const order = sortOrder(totals, mode);
        next = {
          ...next,
          categories: reorder(next.categories, order) ?? [],
          series: next.series.map(ser => {
            const row = ser as {
              values: number[];
              errors?: number[];
              letters?: string[];
              [key: string]: unknown;
            };
            return {
              ...row,
              values: reorder(row.values, order) ?? [],
              ...(row.errors ? { errors: reorder(row.errors, order) } : {}),
              ...(row.letters ? { letters: reorder(row.letters, order) } : {}),
              ...(Array.isArray(row.counts)
                ? { counts: reorder(row.counts as number[], order) }
                : {}),
            };
          }),
          ...(fills ? { category_fills: reorder(fills, order) } : {}),
        } as AnalysisReportChart;
      }
    } else if (next.kind === 'pie' || next.kind === 'donut') {
      if (sort !== 'table') {
        const order = sortOrder(next.values, sort);
        next = {
          ...next,
          categories: reorder(next.categories, order) ?? [],
          values: reorder(next.values, order) ?? [],
          ...(next.letters ? { letters: reorder(next.letters, order) } : {}),
          ...(next.counts ? { counts: reorder(next.counts, order) } : {}),
        };
      }
    } else if (next.kind === 'funnel') {
      if (sort !== 'table') {
        const order = sortOrder(next.values, sort);
        next = {
          ...next,
          stages: reorder(next.stages, order) ?? [],
          values: reorder(next.values, order) ?? [],
          ...(next.letters ? { letters: reorder(next.letters, order) } : {}),
          ...(next.counts ? { counts: reorder(next.counts, order) } : {}),
        };
      }
    } else if (next.kind === 'heatmap') {
      if (sort !== 'table') {
        const totals = next.values.map(row => row.reduce((sum, value) => sum + value, 0));
        const order = sortOrder(totals, sort);
        next = {
          ...next,
          rows: reorder(next.rows, order) ?? [],
          values: reorder(next.values, order) ?? [],
          ...(next.letters ? { letters: reorder(next.letters, order) } : {}),
        };
      }
    } else if (next.kind === 'word_cloud') {
      if (sort !== 'table') {
        const order = sortOrder(
          next.words.map(word => word.value),
          sort
        );
        next = {
          ...next,
          words: reorder(next.words, order) ?? [],
        };
      }
    } else if (next.kind === 'number_tile' || next.kind === 'gauge') {
      if (sort !== 'table') {
        const order = sortOrder(
          next.tiles.map(tile => tile.value),
          sort
        );
        next = {
          ...next,
          tiles: reorder(next.tiles, order) ?? [],
        };
      }
    } else if (next.kind === 'map') {
      if (sort !== 'table') {
        const order = sortOrder(
          next.regions.map(region => region.value),
          sort
        );
        next = {
          ...next,
          regions: reorder(next.regions, order) ?? [],
        };
      }
    }
  }

  if (style.dataLabels !== undefined)
    next = { ...next, data_labels: style.dataLabels } as typeof next;
  if (style.labelPosition !== undefined)
    next = { ...next, data_label_position: style.labelPosition } as typeof next;
  if (style.labelDecimals !== undefined)
    next = { ...next, data_label_decimals: style.labelDecimals } as typeof next;
  if (style.annotation !== undefined)
    next = { ...next, annotation: style.annotation.trim() } as typeof next;
  if (style.pinnedNotes !== undefined)
    next = {
      ...next,
      pinned_notes: style.pinnedNotes
        .map(note => ({ label: note.label.trim(), text: note.text.trim() }))
        .filter(note => note.label && note.text),
    } as typeof next;
  if (style.legend !== undefined) next = { ...next, show_legend: style.legend } as typeof next;
  if (style.title !== undefined) next = { ...next, title: style.title.trim() } as typeof next;
  if (
    hasAxisTitles(next) &&
    (style.answersTitle !== undefined || style.valuesTitle !== undefined)
  ) {
    const current = chartAxisTitles(next)!;
    const answers = style.answersTitle !== undefined ? style.answersTitle.trim() : current.answers;
    const values = style.valuesTitle !== undefined ? style.valuesTitle.trim() : current.values;
    next =
      next.kind === 'bar_horizontal' || next.kind === 'bar_diverging'
        ? ({ ...next, x_label: values, y_label: answers } as typeof next)
        : ({ ...next, x_label: answers, y_label: values } as typeof next);
  }
  return next;
}

/**
 * Style the chart then attach error bars / trend / axis overlays from the banner cells.
 * Overlays run after sort so whiskers and trend follow the displayed category order.
 */
export function finishBannerChart(
  chart: AnalysisReportChart | null,
  style: BannerChartStyle,
  source?: BannerChartSeries[]
): AnalysisReportChart | null {
  let next = styleBannerChart(chart, style);
  next = applyBannerErrorBars(next, source, style.errorBars);
  next = applyBannerTrendLine(next, style.trendLine);
  next = applyBannerSecondaryY(next, style.secondaryY);
  next = applyBannerEndPointLabels(next, style.endPointLabels);
  next = applyBannerConditionalColour(next, style.conditionalColour);
  return next;
}
