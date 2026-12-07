/** Responses column menu prep ops (Paper TEN-161 · Prep ops). Each op saves a version. */

export type ResponsesPrepOpId = 'filter' | 'set_missing' | 'hide_empty' | 'merge_other' | 'cut_off';

export type ResponsesPrepOp = {
  id: ResponsesPrepOpId;
  /** Label shown in the Responses column menu. */
  label: string;
  pathSegment: string;
  /** Optional prompt before POST. Return null to cancel. */
  promptAnswers?: boolean;
};

/** Menu entries QA expects: Filter, Set missing, Hide empty, Merge Other, Cut-off. */
export const RESPONSES_PREP_OPS: ResponsesPrepOp[] = [
  {
    id: 'filter',
    label: 'Filter',
    pathSegment: 'filter-from-answers',
    promptAnswers: true,
  },
  {
    id: 'set_missing',
    label: 'Set missing',
    pathSegment: 'set-dont-know-missing',
  },
  {
    id: 'hide_empty',
    label: 'Hide empty',
    pathSegment: 'hide-empty-end-categories',
  },
  {
    id: 'merge_other',
    label: 'Merge Other',
    pathSegment: 'relabel-other',
  },
  {
    id: 'cut_off',
    label: 'Cut-off',
    pathSegment: 'remove-cut-off-labels',
  },
];

export function responsesPrepOpPath(datasetId: string, op: ResponsesPrepOp): string {
  return `/datasets/${datasetId}/${op.pathSegment}`;
}

/** Split a typed answer list. Labels only — callers never send variable codes on purpose. */
export function parseFilterAnswerLabels(raw: string): string[] {
  return String(raw || '')
    .split(/[,;|]/)
    .map(part => part.trim())
    .filter(Boolean);
}

export function filterFromAnswersBody(column: string, answers: string[]): Record<string, unknown> {
  return { column, answers };
}

export function columnPrepBody(column: string): Record<string, unknown> {
  return { columns: [column] };
}

export function responsesPrepOpBody(
  op: ResponsesPrepOp,
  column: string,
  answers?: string[]
): Record<string, unknown> | null {
  if (op.promptAnswers) {
    const list = (answers || []).map(a => String(a || '').trim()).filter(Boolean);
    if (!list.length) return null;
    return filterFromAnswersBody(column, list);
  }
  return columnPrepBody(column);
}

export function responsesPrepOpNote(op: ResponsesPrepOp, summary?: string): string {
  const text = String(summary || '').trim();
  if (text) return text;
  switch (op.id) {
    case 'filter':
      return 'Filter saved as a new version.';
    case 'set_missing':
      return "Don't know marked as missing in a new version.";
    case 'hide_empty':
      return 'Empty end answers hidden in a new version.';
    case 'merge_other':
      return 'Other labels merged in a new version.';
    case 'cut_off':
      return 'Cut-off text removed in a new version.';
    default:
      return 'Saved as a new version.';
  }
}
