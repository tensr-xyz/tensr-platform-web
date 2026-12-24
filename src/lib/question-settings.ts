/** Logic behind the question settings drawer on Details (TEN-163). */

export type StructureOption = {
  id: string;
  label: string;
  kind: string;
  help: string;
  needs_rows_and_columns?: boolean;
};

export type ValuesPayload = {
  values?: string[];
  counts?: Record<string, number>;
  value_labels?: Record<string, string>;
  flagged_missing?: string[];
  /** Sets only: whether every item has the same labelled answers. */
  shared?: boolean;
};

export type AnswerRow = {
  code: string;
  /** Code as loaded. A code edit is measured against this. */
  originalCode?: string;
  label: string;
  people: number | null;
  missing: boolean;
};

export type ValueAttributeEdit = {
  labels: Record<string, string>;
  missing: string[];
  not_missing: string[];
  codes: Record<string, string>;
};

/** Normalise "1", "1.0" and 1 to one code string so labels and counts line up. */
export function codeKey(value: unknown): string {
  const text = String(value ?? '').trim();
  if (/^-?\d+\.0+$/.test(text)) return text.replace(/\.0+$/, '');
  return text;
}

/** One row per answer in the file, labelled, with its head count and missing flag. */
export function answerRows(payload: ValuesPayload | null | undefined): AnswerRow[] {
  if (!payload) return [];
  const labels = new Map<string, string>();
  for (const [code, label] of Object.entries(payload.value_labels || {})) {
    labels.set(codeKey(code), String(label ?? ''));
  }
  const counts = new Map<string, number>();
  for (const [code, count] of Object.entries(payload.counts || {})) {
    counts.set(codeKey(code), Number(count));
  }
  const flagged = new Set((payload.flagged_missing || []).map(codeKey));
  const codes: string[] = [];
  for (const code of (payload.values || []).map(codeKey)) {
    if (code && !codes.includes(code)) codes.push(code);
  }
  for (const code of flagged) if (!codes.includes(code)) codes.push(code);
  return codes.map(code => ({
    code,
    originalCode: code,
    label: labels.get(code) ?? '',
    people: counts.has(code) ? (counts.get(code) as number) : null,
    missing: flagged.has(code),
  }));
}

/** Only what the user changed: new labels, and codes newly flagged or cleared. */
export function valueAttributeEdit(before: AnswerRow[], after: AnswerRow[]): ValueAttributeEdit {
  const original = new Map(before.map(row => [row.code, row]));
  const edit: ValueAttributeEdit = { labels: {}, missing: [], not_missing: [], codes: {} };
  for (const row of after) {
    const priorKey = row.originalCode || row.code;
    const prior = original.get(priorKey) || original.get(row.code);
    if (!prior) continue;
    const nextCode = codeKey(row.code);
    if (nextCode && nextCode !== codeKey(prior.code)) edit.codes[prior.code] = nextCode;
    const label = row.label.replace(/\s+/g, ' ').trim();
    if (label && label !== prior.label) edit.labels[prior.code] = label;
    if (row.missing && !prior.missing) edit.missing.push(nextCode || prior.code);
    if (!row.missing && prior.missing) edit.not_missing.push(nextCode || prior.code);
  }
  return edit;
}

export type PasteResult = {
  changes?: { field?: string; code?: string; after?: string }[];
  unmatched?: { code?: string }[];
  unread?: string[];
};

/** Put labels read from a paste onto the answer rows. Rows the paste did not name stay as they are. */
export function applyPastedLabels(
  rows: AnswerRow[],
  result: PasteResult | null | undefined
): AnswerRow[] {
  const pasted = new Map<string, string>();
  for (const change of result?.changes || []) {
    if (change.field && change.field !== 'value_label') continue;
    const label = String(change.after ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    if (change.code !== undefined && label) pasted.set(codeKey(change.code), label);
  }
  if (!pasted.size) return rows;
  return rows.map(row =>
    pasted.has(row.code) ? { ...row, label: pasted.get(row.code) as string } : row
  );
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** What a paste did, in words. Never lists codes. */
export function pasteSummary(result: PasteResult | null | undefined): string {
  const read = (result?.changes || []).filter(
    item => !item.field || item.field === 'value_label'
  ).length;
  const unmatched = (result?.unmatched || []).length;
  const unread = (result?.unread || []).length;
  const parts: string[] = [];
  parts.push(
    read
      ? `${plural(read, 'label', 'labels')} read from your paste.`
      : 'No new labels in your paste.'
  );
  if (unmatched) {
    parts.push(
      `${plural(unmatched, 'line names', 'lines name')} an answer this question does not have.`
    );
  }
  if (unread) {
    parts.push(
      `${plural(unread, 'line', 'lines')} could not be read. Use one answer per line, code then label.`
    );
  }
  return parts.join(' ');
}

export function hasValueAttributeEdit(edit: ValueAttributeEdit): boolean {
  return (
    Object.keys(edit.labels).length > 0 ||
    Object.keys(edit.codes).length > 0 ||
    edit.missing.length > 0 ||
    edit.not_missing.length > 0
  );
}

/** Rows that still read as a bare code: nothing to show a reader. */
export function unlabelledCount(rows: AnswerRow[]): number {
  return rows.filter(row => !row.label.trim()).length;
}

export type SetOp = 'structure' | 'split' | 'combine' | 'combine_grid' | 'flatten';

export type SetEditBody = {
  op: SetOp;
  set?: string;
  sets?: string[];
  name?: string;
  structure?: string;
  groups?: { name: string; columns: string[] }[];
  by?: 'rows' | 'columns';
};

export function structureEdit(setRef: string, structure: string): SetEditBody {
  return { op: 'structure', set: setRef, structure };
}

export function flattenEdit(setRef: string): SetEditBody {
  return { op: 'flatten', set: setRef };
}

export function isGridStructure(structure: string | undefined | null): boolean {
  return /grid$/.test(String(structure || ''));
}

/** Grids split by row or column. Anything else splits by picking the items to move out. */
export function splitEdit(
  setRef: string,
  plan: { by: 'rows' | 'columns' } | { name: string; columns: string[] }
): SetEditBody {
  if ('by' in plan) return { op: 'split', set: setRef, by: plan.by };
  return { op: 'split', set: setRef, groups: [{ name: plan.name.trim(), columns: plan.columns }] };
}

export function combineEdit(
  setRefs: string[],
  name: string,
  asGrid: boolean,
  structure?: string
): SetEditBody {
  return {
    op: asGrid ? 'combine_grid' : 'combine',
    sets: setRefs,
    name: name.trim(),
    ...(structure ? { structure } : {}),
  };
}

/** Why a split or combine cannot be sent yet, in the customer's words. Empty when it can. */
export function restructureProblem(
  action: 'split' | 'combine',
  state: { name: string; picked: string[]; grid: boolean }
): string {
  if (action === 'split') {
    if (state.grid) return '';
    if (!state.name.trim()) return 'Name the new question.';
    if (state.picked.length < 1) return 'Pick at least one item to move into it.';
    return '';
  }
  if (state.picked.length < 1) return 'Pick at least one other question to combine with.';
  if (!state.name.trim()) return 'Name the combined question.';
  return '';
}

export type RankingPayload = {
  rows?: {
    column?: string;
    label?: string;
    average_rank?: number | null;
    ranked_n?: number;
    top_1?: number | null;
    top_2?: number | null;
    top_3?: number | null;
  }[];
  base_n?: number;
  weighted?: boolean;
  note?: string;
};

export type RankingRow = {
  label: string;
  average: string;
  first: string;
  topTwo: string;
  topThree: string;
};

/** Average rank to one decimal and shares as whole percents. A dash where nobody ranked the item. */
export function rankingRows(payload: RankingPayload | null | undefined): RankingRow[] {
  const average = (value: number | null | undefined) =>
    typeof value === 'number' && Number.isFinite(value) ? value.toFixed(1) : '–';
  const share = (value: number | null | undefined) =>
    typeof value === 'number' && Number.isFinite(value) ? `${Math.round(value)}%` : '–';
  return (payload?.rows || []).map(row => ({
    label: String(row.label || row.column || '').trim() || 'Item',
    average: average(row.average_rank),
    first: share(row.top_1),
    topTwo: share(row.top_2),
    topThree: share(row.top_3),
  }));
}

export function rankingBaseNote(payload: RankingPayload | null | undefined): string {
  const base = Number(payload?.base_n || 0);
  if (!base) return 'Nobody has ranked these items yet.';
  const people = `${base.toLocaleString()} ${base === 1 ? 'person' : 'people'}`;
  return `${payload?.weighted ? 'Weighted. ' : ''}Base: ${people} who ranked at least one item. 1 is best, so a lower average rank is preferred.`;
}
