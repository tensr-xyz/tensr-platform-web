import {
  bannerColumns,
  bannerHeading,
  bannerRowStatText,
  type BannerCell,
  type BannerColumn,
  type BannerRow,
} from '@/lib/flow-survey';

export type NumberTraceRow = {
  label: string;
  value: string;
  /** Accent colour for the value (R check match). */
  accent?: boolean;
};

export type NumberTraceBreakdownRow = {
  label: string;
  percent: string;
  n: string;
};

export type NumberTrace = {
  value: string;
  context: string;
  rows: NumberTraceRow[];
  respondentCount: number | null;
  showRespondentsLabel: string;
  /** Column stub breakdown for public drill-down (TEN-171 C1). */
  breakdown?: NumberTraceBreakdownRow[];
  breakdownTitle?: string;
};

/** Paper TEN-100 · Output · Provenance inspector (extends 9f). */
export type ProvenanceInspector = {
  value: string;
  context: string;
  question: string;
  countsAs: string;
  group: string;
  filter: string;
  weight: string;
  people: string;
  test: string;
  run: string;
  respondentCount: number | null;
  showRespondentsLabel: string;
  rChecked: boolean;
};

type TraceTest = {
  stub_row_id?: string;
  left?: string;
  right?: string;
  significant?: boolean;
  p_adjusted?: number | null;
  p_value?: number | null;
  statistic?: number | null;
  left_n?: number | null;
  right_n?: number | null;
  comparison_type?: string;
  banner_id?: string;
};

function finiteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function formatCount(value: number, places = 0): string {
  if (places <= 0) return Math.round(value).toLocaleString('en-GB');
  return value.toLocaleString('en-GB', {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  });
}

function formatPercent(value: number, digits: number): string {
  const places = Math.max(0, Math.min(6, Math.trunc(digits)));
  const text = value.toFixed(places);
  return `${places > 0 ? text.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1') : text}%`;
}

/** p < 0.01 / p < 0.05 / p = 0.03 — Displayr-style thresholds, not variable names. */
export function formatTraceP(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '';
  if (value < 0.001) return 'p < 0.001';
  if (value < 0.01) return 'p < 0.01';
  if (value < 0.05) return 'p < 0.05';
  return `p = ${value.toFixed(2)}`;
}

function columnLabel(
  name: string,
  columnLabels: { name: string; label: string }[] | undefined
): string {
  const found = (columnLabels || []).find(item => item.name === name);
  const label = found?.label?.trim();
  return label && label !== name ? label : name;
}

function weightLabel(
  book: Record<string, unknown>,
  columnLabels?: { name: string; label: string }[]
): string {
  const weight = book.weight as
    | { label?: string; column?: string; weight_aware?: boolean }
    | undefined;
  if (!weight?.weight_aware) return '';
  const named = String(weight.label || '').trim();
  if (named && !/^(none|unweighted|null)$/i.test(named) && named !== weight.column) {
    return named;
  }
  const column = String(weight.column || book.resolved_weight || '').trim();
  if (!column || /^(none|unweighted|null)$/i.test(column)) return '';
  return columnLabel(column, columnLabels);
}

function filterLabel(
  book: Record<string, unknown>,
  columnLabels?: { name: string; label: string }[]
): string {
  const filter = book.filter_ref as
    | { filters?: { column?: string; value?: unknown }[] }
    | undefined;
  const named = (filter?.filters || [])
    .map(item => {
      const column = String(item.column || '').trim();
      if (!column) return '';
      const value =
        item.value == null || item.value === ''
          ? ''
          : Array.isArray(item.value)
            ? item.value.map(String).join(', ')
            : String(item.value);
      return value
        ? `${columnLabel(column, columnLabels)} = ${value}`
        : columnLabel(column, columnLabels);
    })
    .filter(Boolean);
  return named.length ? named.join(', ') : 'None';
}

function testsFor(book: Record<string, unknown>): TraceTest[] {
  const block = book.tests;
  if (Array.isArray(block)) return block as TraceTest[];
  if (Array.isArray((block as { items?: TraceTest[] } | undefined)?.items)) {
    return (block as { items: TraceTest[] }).items;
  }
  if (Array.isArray(book.cell_comparisons)) return book.cell_comparisons as TraceTest[];
  return [];
}

function columnForLetter(columns: BannerColumn[], letter: string): BannerColumn | undefined {
  return columns.find(
    column => String(column.letter_slot || '').toUpperCase() === letter.toUpperCase()
  );
}

/** Exact p for a cell panel. Thresholds stay on formatTraceP for other lines. */
export function formatExactP(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '';
  if (value < 0.0001) return `p = ${value.toExponential(2)}`;
  return `p = ${value.toFixed(4)}`;
}

function testDetail(test: TraceTest | undefined, comparedWith: string): string {
  if (!test) return comparedWith;
  const bits = [
    comparedWith,
    test.statistic != null && Number.isFinite(Number(test.statistic))
      ? `statistic ${Number(test.statistic).toFixed(3)}`
      : '',
    formatExactP(test.p_adjusted ?? test.p_value),
    test.left_n != null && test.right_n != null ? `bases ${test.left_n} and ${test.right_n}` : '',
  ].filter(Boolean);
  return bits.join(' · ');
}

function cellVsRest(book: Record<string, unknown>): boolean {
  if (book.cell_vs_rest === true) return true;
  const spec = book.spec as { cell_vs_rest?: unknown } | undefined;
  return spec?.cell_vs_rest === true;
}

/** Letters on a cell name columns this cell is significantly higher than. */
export function significanceTrace(
  book: Record<string, unknown>,
  rowId: string,
  bannerId: string,
  letters: string
): string {
  if (String(book.significance_display || '') === 'none') return 'None';
  const tests = testsFor(book);
  if (cellVsRest(book)) {
    const test = tests.find(
      item =>
        item.stub_row_id === rowId &&
        item.left === bannerId &&
        (item.right === 'total' ||
          item.comparison_type === 'cell_vs_row_complement' ||
          item.comparison_type === 'subgroup_vs_total')
    );
    if (!test) return 'None';
    return testDetail(test, 'Compared with the rest of the row');
  }
  const slots = letters.trim();
  if (!slots) return 'None';
  const columns = bannerColumns(book);
  const parts: string[] = [];
  for (const letter of slots.split(/\s+/)) {
    const other = columnForLetter(columns, letter);
    if (!other || other.id === bannerId) continue;
    const test = tests.find(
      item =>
        item.stub_row_id === rowId &&
        item.significant === true &&
        ((item.left === bannerId && item.right === other.id) ||
          (item.right === bannerId && item.left === other.id))
    );
    parts.push(testDetail(test, `Higher than ${bannerHeading(other)}`));
  }
  if (parts.length) return parts.join('; ');
  const any = tests.find(
    item =>
      item.stub_row_id === rowId && (item.left === bannerId || item.right === bannerId)
  );
  if (!any) return 'None';
  const otherId = any.left === bannerId ? any.right : any.left;
  const other = columns.find(column => column.id === otherId);
  const compared = other
    ? `compared with ${bannerHeading(other)}`
    : otherId
      ? `compared with ${otherId}`
      : '';
  return testDetail(any, compared) || 'None';
}

function rCheckRow(book: Record<string, unknown>): NumberTraceRow | null {
  const kind = String(book.r_check || book.rCheck || '')
    .trim()
    .toLowerCase();
  const statement = String(book.r_statement || book.rStatement || '').trim();
  if (!kind && !statement) return null;
  if (kind === 'verified' || kind === 'match' || /^match/i.test(statement)) {
    return {
      label: 'R check',
      value: statement || 'Matches',
      accent: true,
    };
  }
  if (kind === 'mismatch' || /mismatch|differ/i.test(statement)) {
    return { label: 'R check', value: statement || 'Does not match' };
  }
  if (kind === 'pending') {
    return { label: 'R check', value: statement || 'Checking…' };
  }
  if (statement) return { label: 'R check', value: statement };
  return null;
}

function cellValueText(
  cell: BannerCell,
  digits: number,
  figure: 'percent' | 'count' | 'mean',
  rowKind?: string
): string {
  if (figure === 'mean') {
    return bannerRowStatText(cell, rowKind || 'mean', digits);
  }
  if (figure === 'count') {
    const raw = cell.count ?? cell.unweighted_n;
    const n = finiteNumber(raw);
    return n == null ? '—' : formatCount(n);
  }
  if (cell.percent != null && Number.isFinite(cell.percent)) {
    return formatPercent(cell.percent, digits);
  }
  const n = finiteNumber(cell.unweighted_n ?? cell.count);
  return n == null ? '—' : formatCount(n);
}

/**
 * Paper 9f number-trace fields from a banner cell: value, stub · banner,
 * respondents, weighted base, filter, significance, optional R check.
 */
export function numberTraceFromCell(
  book: Record<string, unknown>,
  row: BannerRow,
  column: BannerColumn,
  cell: BannerCell | undefined,
  letters = '',
  opts?: {
    digits?: number;
    figure?: 'percent' | 'count' | 'mean';
    columnLabels?: { name: string; label: string }[];
  }
): NumberTrace | null {
  if (!cell) return null;
  const digits = opts?.digits ?? 0;
  const figure = opts?.figure ?? 'percent';
  const banner = bannerHeading(column);
  const stub = String(row.label || '').trim() || 'Row';
  const respondents = finiteNumber(cell.unweighted_n);
  const baseUnweighted = finiteNumber(cell.column_unweighted_n);
  const weightedCell = finiteNumber(cell.weighted_n ?? cell.count);
  const baseWeighted = finiteNumber(cell.column_weighted_n);
  const weight = weightLabel(book, opts?.columnLabels);
  const weightAware = Boolean(
    (book.weight as { weight_aware?: boolean } | undefined)?.weight_aware
  );

  const respondentText =
    respondents != null && baseUnweighted != null
      ? `${formatCount(respondents)} of ${formatCount(baseUnweighted)}${
          column.id !== 'total' && banner ? ` · ${banner}` : ''
        }`
      : respondents != null
        ? formatCount(respondents)
        : '—';

  const weightedText =
    weightAware && weightedCell != null && baseWeighted != null
      ? `${formatCount(weightedCell, 1)} of ${formatCount(baseWeighted, 1)}${
          weight ? ` · ${weight}` : ''
        }`
      : weightAware && weight
        ? weight
        : 'Unweighted';

  const rows: NumberTraceRow[] = [
    { label: 'Respondents', value: respondentText },
    { label: 'Weighted', value: weightedText },
    { label: 'Filter', value: filterLabel(book, opts?.columnLabels) },
    {
      label: 'Significance',
      value: significanceTrace(book, row.id, column.id, letters),
    },
  ];
  const rRow = rCheckRow(book);
  if (rRow) rows.push(rRow);

  return {
    value: cellValueText(cell, digits, figure, row.kind),
    context: `${stub} · ${banner}`,
    rows,
    respondentCount: respondents,
    showRespondentsLabel:
      respondents != null ? `Show the ${formatCount(respondents)} respondents` : 'Show respondents',
  };
}

function pageBaseFromBook(book: Record<string, unknown>, pageBaseN?: number | null): number | null {
  if (pageBaseN != null && Number.isFinite(pageBaseN) && pageBaseN > 0) {
    return Math.round(pageBaseN);
  }
  const used = finiteNumber(book.n_used);
  if (used != null && used > 0) return Math.round(used);
  const total = bannerColumns(book).find(
    column => column.id === 'total' || /^total$/i.test(String(column.label || ''))
  );
  if (!total) return null;
  const rows = (book.rows as BannerRow[]) || [];
  for (const row of rows) {
    const kind = String(row.kind || 'value');
    if (kind !== 'value') continue;
    const cell = (row.cells || []).find(item => item.banner_id === total.id);
    const base = finiteNumber(cell?.column_unweighted_n);
    if (base != null && base > 0) return Math.round(base);
  }
  return null;
}

function columnBreakdown(
  book: Record<string, unknown>,
  column: BannerColumn,
  digits: number
): NumberTraceBreakdownRow[] {
  const rows = ((book.rows as BannerRow[]) || []).filter(row => {
    const kind = String(row.kind || 'value');
    return !['mean', 'sd', 'base', 'header'].includes(kind);
  });
  const out: NumberTraceBreakdownRow[] = [];
  for (const row of rows) {
    const cell = (row.cells || []).find(item => item.banner_id === column.id);
    if (!cell) continue;
    const n = finiteNumber(cell.unweighted_n);
    out.push({
      label: String(row.label || row.id || '').trim() || 'Row',
      percent:
        cell.percent != null && Number.isFinite(cell.percent)
          ? formatPercent(cell.percent, digits)
          : '—',
      n: n == null ? '—' : formatCount(n),
    });
  }
  return out;
}

/**
 * Public-link number detail (TEN-171 C1): base matching the page line, test when
 * present, and the column's stub breakdown. Never placeholder "None" rows.
 */
export function publicDrillTraceFromCell(
  book: Record<string, unknown>,
  row: BannerRow,
  column: BannerColumn,
  cell: BannerCell | undefined,
  letters = '',
  opts?: {
    digits?: number;
    figure?: 'percent' | 'count' | 'mean';
    columnLabels?: { name: string; label: string }[];
    pageBaseN?: number | null;
  }
): NumberTrace | null {
  const baseTrace = numberTraceFromCell(book, row, column, cell, letters, opts);
  if (!baseTrace || !cell) return null;
  const digits = opts?.digits ?? 0;
  const pageBase = pageBaseFromBook(book, opts?.pageBaseN);
  const filter = filterLabel(book, opts?.columnLabels);
  const test = significanceTrace(book, row.id, column.id, letters);
  const weightAware = Boolean(
    (book.weight as { weight_aware?: boolean } | undefined)?.weight_aware
  );
  const weight = weightLabel(book, opts?.columnLabels);
  const weightedCell = finiteNumber(cell.weighted_n ?? cell.count);
  const baseWeighted = finiteNumber(cell.column_weighted_n);
  const respondents = finiteNumber(cell.unweighted_n);
  const columnBase = finiteNumber(cell.column_unweighted_n);
  const banner = bannerHeading(column);

  const rows: NumberTraceRow[] = [];
  if (pageBase != null) {
    rows.push({
      label: 'Base',
      value: `${formatCount(pageBase)} respondents`,
    });
  }
  if (respondents != null) {
    const ofBase =
      columnBase != null
        ? `${formatCount(respondents)} of ${formatCount(columnBase)}${
            column.id !== 'total' && banner ? ` · ${banner}` : ''
          }`
        : formatCount(respondents);
    rows.push({ label: 'This cell', value: ofBase });
  }
  if (weightAware && weightedCell != null && baseWeighted != null) {
    rows.push({
      label: 'Weighted',
      value: `${formatCount(weightedCell, 1)} of ${formatCount(baseWeighted, 1)}${
        weight ? ` · ${weight}` : ''
      }`,
    });
  } else if (weightAware && weight) {
    rows.push({ label: 'Weighted', value: weight });
  }
  if (filter && filter !== 'None') {
    rows.push({ label: 'Filter', value: filter });
  }
  if (test && test !== 'None') {
    rows.push({ label: 'Test', value: test });
  }
  const rRow = rCheckRow(book);
  if (rRow) rows.push(rRow);

  const breakdown = columnBreakdown(book, column, digits);
  return {
    ...baseTrace,
    rows,
    breakdown: breakdown.length ? breakdown : undefined,
    breakdownTitle: banner ? `Column · ${banner}` : 'Column',
  };
}

function questionLabel(
  book: Record<string, unknown>,
  row: BannerRow,
  columnLabels?: { name: string; label: string }[]
): string {
  const stubCol = String(row.column || '').trim();
  if (stubCol) {
    const labelled = columnLabel(stubCol, columnLabels);
    if (labelled && labelled !== stubCol) return labelled;
  }
  const title = String(book.title || book.headline || '').trim();
  if (title) return title.replace(/^T\d+\s*·\s*/i, '').trim() || title;
  return String(row.label || 'Question').trim();
}

function groupLabel(
  book: Record<string, unknown>,
  column: BannerColumn,
  columnLabels?: { name: string; label: string }[]
): string {
  if (column.id === 'total' || /^total$/i.test(String(column.label || ''))) return 'Total';
  const codes = column.codes || [];
  if (codes.length === 1 && codes[0]?.column) {
    const name = columnLabel(String(codes[0].column), columnLabels);
    const value = bannerHeading(column);
    return `${name} = ${value}`;
  }
  const banners = (book.spec as { banners?: { column?: string; label?: string }[] } | undefined)
    ?.banners;
  const first = (banners || []).find(item => item.column);
  if (first?.column) {
    return `${columnLabel(String(first.column), columnLabels)} = ${bannerHeading(column)}`;
  }
  return bannerHeading(column);
}

function peopleLabel(cell: BannerCell, weightAware: boolean): string {
  const respondents = finiteNumber(cell.unweighted_n);
  const baseUnweighted = finiteNumber(cell.column_unweighted_n);
  const weightedCell = finiteNumber(cell.weighted_n ?? cell.count);
  const baseWeighted = finiteNumber(cell.column_weighted_n);
  if (respondents == null || baseUnweighted == null) {
    return respondents != null ? formatCount(respondents) : '—';
  }
  const unweighted = `${formatCount(respondents)} of ${formatCount(baseUnweighted)}`;
  if (!weightAware || weightedCell == null || baseWeighted == null) return unweighted;
  return `${unweighted} (weighted ${formatCount(weightedCell, 1)} of ${formatCount(baseWeighted, 1)})`;
}

function runLabel(book: Record<string, unknown>): { text: string; rChecked: boolean } {
  const op = String(book.op || book.analysis_type || 'Crosstab').replace(/_/g, ' ');
  const when = String(book.created_at || book.run_at || '').trim();
  let whenText = '';
  if (when) {
    try {
      whenText = new Date(when).toLocaleString(undefined, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      whenText = when;
    }
  }
  const version = String(book.dataset_label || book.version_label || '').trim();
  const rRow = rCheckRow(book);
  const rChecked = Boolean(rRow?.accent);
  const parts = [op, whenText, version].filter(Boolean);
  if (rChecked) parts.push('Checked in R');
  else if (rRow) parts.push(rRow.value);
  return { text: parts.join(' · ') || op, rChecked };
}

/**
 * Full side-panel inspector (Paper TEN-100). Figures come from the same cell
 * the table paints — never a second calculation.
 */
export function provenanceInspectorFromCell(
  book: Record<string, unknown>,
  row: BannerRow,
  column: BannerColumn,
  cell: BannerCell | undefined,
  letters = '',
  opts?: {
    digits?: number;
    figure?: 'percent' | 'count' | 'mean';
    columnLabels?: { name: string; label: string }[];
  }
): ProvenanceInspector | null {
  const trace = numberTraceFromCell(book, row, column, cell, letters, opts);
  if (!trace || !cell) return null;
  const weightAware = Boolean(
    (book.weight as { weight_aware?: boolean } | undefined)?.weight_aware
  );
  const weight = weightLabel(book, opts?.columnLabels) || (weightAware ? 'Weighted' : 'None');
  const run = runLabel(book);
  const test = significanceTrace(book, row.id, column.id, letters);
  return {
    value: trace.value,
    context: trace.context,
    question: questionLabel(book, row, opts?.columnLabels),
    countsAs: String(row.label || '').trim() || 'Row',
    group: groupLabel(book, column, opts?.columnLabels),
    filter: filterLabel(book, opts?.columnLabels),
    weight,
    people: peopleLabel(cell, weightAware),
    test: test === 'None' ? 'None' : test,
    run: run.text,
    respondentCount: trace.respondentCount,
    showRespondentsLabel:
      trace.respondentCount != null
        ? `See the ${formatCount(trace.respondentCount)} people`
        : 'See the people',
    rChecked: run.rChecked,
  };
}
