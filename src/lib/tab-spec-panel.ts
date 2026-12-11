/** Helpers for Paper 10h · Tables → Build from a spec. */

export type TabSpecStatus = 'matched' | 'check_match' | 'needs_question' | string;

export type TabSpecRefusal = {
  code?: string;
  reason?: string;
  hand_work?: string;
  raw?: string;
};

export type TabSpecCandidate = {
  column: string;
  label: string;
  confidence?: number;
};

/** One question or banner column Tensr matched from the words on the plan. */
export type TabSpecMatch = {
  text?: string;
  column?: string | null;
  label?: string;
  confidence?: number;
  method?: string;
  candidates?: TabSpecCandidate[];
  hint?: string;
  ambiguous?: boolean;
};

/** A pick made in the review step, sent back on build. */
export type TabSpecChoice = {
  stub_columns?: string[];
  banner_columns?: string[];
  /** Base typed as code and checked against the file, in place of the plan's words. */
  base_text?: string;
  /** Columns typed as code and checked against the file. */
  banner_text?: string;
};

export type TabSpecChange = {
  kind: 'added' | 'removed' | 'changed' | string;
  title: string;
  detail?: string;
};

export type TabSpecRow = {
  index: number;
  title: string;
  banner_label: string;
  status: TabSpecStatus;
  status_label?: string;
  stub_text?: string;
  confidence?: number;
  stub_matches?: TabSpecMatch[];
  banner_matches?: TabSpecMatch[];
  stub_column?: string | null;
  banner_columns?: string[];
  refusal?: TabSpecRefusal | null;
  refusals?: TabSpecRefusal[];
  warnings?: TabSpecRefusal[];
  spec_body?: Record<string, unknown> | null;
  /** Number of the earlier row this one repeats. A repeat is built once, through that row. */
  duplicate_of?: number | null;
};

/** Question and answer words a setup file gives, compared with the open file. */
export type TabSpecLabels = {
  n_changes?: number;
  n_questions?: number;
  n_answers?: number;
  unmatched?: number;
  line?: string;
  questions?: Array<{ before: string; after: string }>;
  answers?: Array<{
    question: string;
    n_changed: number;
    examples: Array<{ before: string; after: string }>;
  }>;
};

export type TabSpecReport = {
  ok?: boolean;
  filename?: string;
  n_tables?: number;
  n_banners?: number;
  n_matched?: number;
  n_needs_you?: number;
  n_check?: number;
  n_duplicates?: number;
  /** Labels in a setup file (SPSS VARIABLE LABELS, VALUE LABELS). Null when it had none. */
  labels?: TabSpecLabels | null;
  nothing_to_build?: boolean;
  variables?: TabSpecCandidate[];
  ignored_columns?: string[];
  /** Which tool wrote a setup file (WinCross job, Quantum axis, SPSS syntax). Empty for a tab plan. */
  source_kind?: string;
  /** What the setup file held that was not brought across, in plain words. */
  not_carried?: string[];
  changes?: TabSpecChange[];
  saved_plan?: TabSpecSavedPlan | null;
  tables?: TabSpecRow[];
  status_labels?: Record<string, string>;
  summary_line?: string;
  file_line?: string;
};

export type TabSpecSavedPlan = {
  filename?: string;
  saved_at?: string | null;
  n_tables?: number;
};

export type TabSpecBuildResult = {
  ok?: boolean;
  changes?: TabSpecChange[];
  saved_plan?: TabSpecSavedPlan | null;
  n_built?: number;
  n_skipped?: number;
  n_repeats?: number;
  /** How many question and answer labels were saved as a new version before building. */
  labels_applied?: number;
  built?: Array<{ index?: number; title?: string; spec_id?: string }>;
  /** The Excel banner book made from the built tables, when it was asked for. */
  banner_book_file?: string;
  /** Word / PowerPoint exports from the same book (TEN-156 C6), when asked for. */
  banner_book_files?: string[];
  skipped?: Array<{ index?: number; title?: string; reason?: string }>;
};

export function tabSpecFileLine(
  report: TabSpecReport | null | undefined,
  fallbackName?: string
): string {
  if (report?.file_line) return report.file_line;
  const tables = report?.n_tables ?? 0;
  const banners = report?.n_banners ?? 0;
  const tableBit = tables === 1 ? '1 table' : `${tables} tables`;
  if (!banners) return tableBit;
  const bannerBit = banners === 1 ? '1 banner' : `${banners} banners`;
  return `${tableBit} · ${bannerBit}`;
}

export function tabSpecSummaryLine(report: TabSpecReport | null | undefined): string {
  if (report?.summary_line) return report.summary_line;
  const matched = report?.n_matched ?? 0;
  const needs = report?.n_needs_you ?? 0;
  return `${matched} matched · ${needs} need you · stat tests, bases and nets taken from the spec`;
}

export function tabSpecStatusLabel(row: TabSpecRow): string {
  if (row.status_label) return row.status_label;
  if (row.status === 'matched') return 'Matched';
  if (row.status === 'check_match') return 'Check match';
  if (row.status === 'needs_question') return 'Pick question';
  return String(row.status || 'Unknown');
}

export function tabSpecIsMatched(row: TabSpecRow): boolean {
  return row.status === 'matched';
}

/** A row that repeats an earlier table. It is built once, so it never counts on its own. */
export function tabSpecIsRepeat(row: TabSpecRow): boolean {
  return Boolean(row.duplicate_of);
}

/** What the status column says for a repeat. */
export function tabSpecRepeatLabel(row: TabSpecRow): string {
  return row.duplicate_of ? `Same as ${row.duplicate_of}` : '';
}

export function tabSpecBuildLabel(matched: number): string {
  if (matched <= 0) return 'Build tables';
  if (matched === 1) return 'Build 1 table';
  return `Build ${matched.toLocaleString('en-GB')} tables`;
}

export function tabSpecReviewLabel(needs: number): string {
  if (needs <= 0) return 'Review';
  return `Review ${needs.toLocaleString('en-GB')}`;
}

export function tabSpecPreviewRows(
  report: TabSpecReport | null | undefined,
  options?: { reviewOnly?: boolean; limit?: number }
): TabSpecRow[] {
  const reviewOnly = Boolean(options?.reviewOnly);
  const limit = options?.limit ?? 8;
  const rows = report?.tables || [];
  // Review lists every row that was not matched outright, even once a pick settles it.
  const filtered = reviewOnly ? rows.filter(row => !tabSpecIsMatched(row)) : rows;
  return filtered.slice(0, Math.max(1, limit));
}

/** "98%" for a match. Empty when the row has no match to score. */
export function tabSpecConfidenceLabel(confidence: number | undefined | null): string {
  if (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence <= 0) return '';
  return `${Math.round(confidence * 100)}%`;
}

/** Pieces of a row (rows or columns) that still need a person: unmatched or not confident. */
export function tabSpecOpenMatches(matches: TabSpecMatch[] | undefined): TabSpecMatch[] {
  return (matches || []).filter(
    match => !match.column || (match.confidence ?? 0) < 0.85 || Boolean(match.ambiguous)
  );
}

/** The suggestion for a piece: its best candidate, or the column it matched. */
export function tabSpecSuggestion(match: TabSpecMatch): string {
  if (match.column) return match.column;
  return match.candidates?.[0]?.column || '';
}

/** Picks made in the review step. Keys come from `tabSpecPickKey`. */
export type TabSpecPicks = Record<string, string>;

/** The "no columns" choice in a banner picker. */
export const TAB_SPEC_TOTAL_ONLY = '__total__';

export function tabSpecPickKey(
  index: number,
  kind: 'stub' | 'banner' | 'base_code' | 'banner_code',
  position: number
): string {
  return `${index}:${kind}:${position}`;
}

function openPositions(matches: TabSpecMatch[] | undefined, blank: boolean): number[] {
  const list = matches || [];
  if (!list.length) return blank ? [0] : [];
  return list.flatMap((match, position) =>
    !match.column || (match.confidence ?? 0) < 0.85 || match.ambiguous ? [position] : []
  );
}

function bannerIsBlank(row: TabSpecRow): boolean {
  return !(row.banner_matches || []).length && (!row.banner_label || row.banner_label === '—');
}

/** A banner written as code cannot be re-picked column by column; it is fixed on the plan. */
function bannerPickable(row: TabSpecRow): boolean {
  return !(row.banner_matches || []).some(match => match.method === 'banner code');
}

/** Which pieces of a row the review step lets a person pick. */
export function tabSpecPickable(row: TabSpecRow): { stub: number[]; banner: number[] } {
  if (tabSpecIsMatched(row)) return { stub: [], banner: [] };
  return {
    stub: openPositions(row.stub_matches, !(row.stub_matches || []).length),
    banner: bannerPickable(row) ? openPositions(row.banner_matches, bannerIsBlank(row)) : [],
  };
}

const BASE_CODE_REASONS = new Set(['unsupported_base']);
const BANNER_CODE_REASONS = new Set(['banner_logic', 'banner_unmatched', 'banner_empty']);

function refusalCodes(row: TabSpecRow): Set<string> {
  const all = [...(row.refusals || []), ...(row.refusal ? [row.refusal] : [])];
  return new Set(all.map(item => String(item?.code || '')).filter(Boolean));
}

/** Which parts of a row the review step lets a person write as code (DP shorthand). */
export function tabSpecCodeable(row: TabSpecRow): { base: boolean; banner: boolean } {
  if (tabSpecIsMatched(row)) return { base: false, banner: false };
  const codes = refusalCodes(row);
  return {
    base: [...codes].some(code => BASE_CODE_REASONS.has(code)),
    banner: [...codes].some(code => BANNER_CODE_REASONS.has(code)),
  };
}

/** The code a person typed for a row, once it has been checked against the file. */
export function tabSpecTypedCode(
  row: TabSpecRow,
  picks: TabSpecPicks
): { base_text?: string; banner_text?: string } {
  const out: { base_text?: string; banner_text?: string } = {};
  const base = (picks[tabSpecPickKey(row.index, 'base_code', 0)] || '').trim();
  const banner = (picks[tabSpecPickKey(row.index, 'banner_code', 0)] || '').trim();
  if (base) out.base_text = base;
  if (banner) out.banner_text = banner;
  return out;
}

/** The choice to send for a row, or undefined until every open piece has a pick. */
export function tabSpecChoiceFor(row: TabSpecRow, picks: TabSpecPicks): TabSpecChoice | undefined {
  const typed = tabSpecTypedCode(row, picks);
  const open = tabSpecPickable(row);
  // Columns written as code replace the column pickers.
  if (typed.banner_text) open.banner = [];
  if (!open.stub.length && !open.banner.length && !typed.base_text && !typed.banner_text) {
    return undefined;
  }
  const choice: TabSpecChoice = { ...typed };
  if (open.stub.length) {
    const matches = row.stub_matches || [];
    const length = Math.max(matches.length, 1);
    const columns: string[] = [];
    for (let position = 0; position < length; position += 1) {
      const picked = picks[tabSpecPickKey(row.index, 'stub', position)];
      const column = open.stub.includes(position) ? picked : matches[position]?.column || '';
      if (!column) return undefined;
      columns.push(column);
    }
    choice.stub_columns = columns;
  }
  if (open.banner.length) {
    const matches = row.banner_matches || [];
    const length = Math.max(matches.length, 1);
    const columns: string[] = [];
    for (let position = 0; position < length; position += 1) {
      const picked = picks[tabSpecPickKey(row.index, 'banner', position)];
      const column = open.banner.includes(position) ? picked : matches[position]?.column || '';
      if (!column) return undefined;
      if (column !== TAB_SPEC_TOTAL_ONLY) columns.push(column);
    }
    choice.banner_columns = columns;
  }
  return choice;
}

/** Has the person settled this row? Matched rows are always settled. */
export function tabSpecRowReady(row: TabSpecRow, picks: TabSpecPicks): boolean {
  if (tabSpecIsMatched(row)) return true;
  return Boolean(tabSpecChoiceFor(row, picks));
}

/** Every pick that is complete, by row number, ready to send on build. */
export function tabSpecChoices(
  report: TabSpecReport | null | undefined,
  picks: TabSpecPicks
): Record<string, TabSpecChoice> {
  const out: Record<string, TabSpecChoice> = {};
  for (const row of report?.tables || []) {
    const choice = tabSpecChoiceFor(row, picks);
    if (choice) out[String(row.index)] = choice;
  }
  return out;
}

/** Nets on the plan that Tensr could not add, by name, from every row. */
export function tabSpecNetNotes(report: TabSpecReport | null | undefined): string[] {
  const out: string[] = [];
  for (const row of report?.tables || []) {
    for (const item of row.warnings || []) {
      if (item?.code === 'net_unresolved' && item.reason) out.push(`${row.title}: ${item.reason}`);
    }
  }
  return out;
}

/** Fill every open piece of a row with Tensr's best suggestion. */
export function tabSpecSuggestedPicks(row: TabSpecRow): TabSpecPicks {
  const out: TabSpecPicks = {};
  const open = tabSpecPickable(row);
  open.stub.forEach(position => {
    const match = (row.stub_matches || [])[position];
    const column = match ? tabSpecSuggestion(match) : '';
    if (column) out[tabSpecPickKey(row.index, 'stub', position)] = column;
  });
  open.banner.forEach(position => {
    const match = (row.banner_matches || [])[position];
    const column = match ? tabSpecSuggestion(match) : '';
    if (column) out[tabSpecPickKey(row.index, 'banner', position)] = column;
  });
  return out;
}

/** How many tables the Build button will make once picks are counted. */
export function tabSpecBuildableCount(
  report: TabSpecReport | null | undefined,
  picks: TabSpecPicks
): number {
  return (report?.tables || []).filter(row => !tabSpecIsRepeat(row) && tabSpecRowReady(row, picks))
    .length;
}

/** Rows still waiting on a person once picks are counted. */
export function tabSpecOpenCount(
  report: TabSpecReport | null | undefined,
  picks: TabSpecPicks
): number {
  const own = (report?.tables || []).filter(row => !tabSpecIsRepeat(row)).length;
  return own - tabSpecBuildableCount(report, picks);
}

/** Variable options for a picker: the row's own candidates first, then everything else. */
export function tabSpecPickerOptions(
  report: TabSpecReport | null | undefined,
  match: TabSpecMatch | undefined
): TabSpecCandidate[] {
  const first = (match?.candidates || []).filter(item => item.column);
  const seen = new Set(first.map(item => item.column));
  const rest = (report?.variables || []).filter(item => !seen.has(item.column));
  return [...first, ...rest];
}

export function tabSpecChangeLine(change: TabSpecChange): string {
  const verb =
    change.kind === 'added' ? 'Added' : change.kind === 'removed' ? 'Removed' : 'Changed';
  return change.detail ? `${verb}: ${change.title}. ${change.detail}` : `${verb}: ${change.title}`;
}

/** Heading for the review: a tab plan, or tables brought in from another tool's setup file. */
export function tabSpecHeading(report: TabSpecReport | null | undefined): {
  eyebrow: string;
  title: string;
} {
  const kind = String(report?.source_kind || '').trim();
  if (!kind) return { eyebrow: 'Tables → Build from a spec', title: 'Build tables from your spec' };
  return { eyebrow: 'Sources → Add data → Setup file', title: `Bring in your tables from ${kind}` };
}

/** The lines to show under "Not carried across". Blank lines never reach the screen. */
export function tabSpecNotCarried(report: TabSpecReport | null | undefined): string[] {
  return (report?.not_carried || []).map(line => String(line || '').trim()).filter(Boolean);
}

/** Do the labels in a setup file differ from this data? Only then is there something to apply. */
export function tabSpecLabelsToApply(report: TabSpecReport | null | undefined): number {
  return Math.max(0, Number(report?.labels?.n_changes ?? 0));
}

/** The lines under "Labels in the file": the summary, then a few before and after pairs. */
export function tabSpecLabelLines(report: TabSpecReport | null | undefined): string[] {
  const labels = report?.labels;
  if (!labels) return [];
  const lines = [String(labels.line || '').trim()];
  for (const item of labels.questions || []) lines.push(`${item.before} → ${item.after}`);
  for (const item of labels.answers || []) {
    const shown = (item.examples || []).map(pair => `${pair.before} → ${pair.after}`).join(', ');
    const more = item.n_changed - (item.examples || []).length;
    lines.push(`${item.question}: ${shown}${more > 0 ? ` and ${more} more` : ''}`);
  }
  return lines.filter(Boolean);
}

/** The main button: build tables, or only bring the labels across when the file had no tables. */
export function tabSpecPrimaryLabel(buildable: number, labelsOnly: boolean): string {
  return labelsOnly ? 'Apply labels' : tabSpecBuildLabel(buildable);
}
