/** Responses column menu prep ops (Paper TEN-161 · Prep ops). Each op saves a version. */

export type ResponsesPrepOpId =
  | 'filter'
  | 'set_missing'
  | 'hide_empty'
  | 'merge_other'
  | 'cut_off'
  | 'exclude_from_averages'
  | 'filter_by_question'
  | 'hide_uninteresting';

export type ResponsesPrepOp = {
  id: ResponsesPrepOpId;
  /** Label shown in the Responses column menu. */
  label: string;
  pathSegment: string;
  /** Optional prompt before POST. Return null to cancel. */
  promptAnswers?: boolean;
  /** Prompt for the gate question name (filter one by another). */
  promptByQuestion?: boolean;
  /** Whole-file op: ignore the clicked column. */
  wholeFile?: boolean;
};

/** Menu entries QA expects: Filter, Set missing, Hide empty, Merge Other, Cut-off (+ C8–C10). */
export const RESPONSES_PREP_OPS: ResponsesPrepOp[] = [
  {
    id: 'filter',
    label: 'Filter',
    pathSegment: 'filter-from-answers',
    promptAnswers: true,
  },
  {
    id: 'filter_by_question',
    label: 'Filter by question',
    pathSegment: 'filter-question-by-question',
    promptByQuestion: true,
    promptAnswers: true,
  },
  {
    id: 'set_missing',
    label: 'Set missing',
    pathSegment: 'set-dont-know-missing',
  },
  {
    id: 'exclude_from_averages',
    label: 'Exclude from averages',
    pathSegment: 'exclude-dont-know-from-averages',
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
  {
    id: 'hide_uninteresting',
    label: 'Hide uninteresting',
    pathSegment: 'hide-uninteresting',
    wholeFile: true,
  },
];

/** Reorder moves for filters / weights / hidden (C10). */
export const RESPONSES_REORDER_MOVES: { id: string; label: string; move: string }[] = [
  { id: 'filters_top', label: 'Move filters to top', move: 'filters_top' },
  { id: 'weights_top', label: 'Move weights to top', move: 'weights_top' },
  { id: 'hidden_bottom', label: 'Move hidden to bottom', move: 'hidden_bottom' },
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
  answers?: string[],
  by?: string
): Record<string, unknown> | null {
  if (op.wholeFile) {
    return {};
  }
  if (op.promptByQuestion) {
    const gate = String(by || '').trim();
    const list = (answers || []).map(a => String(a || '').trim()).filter(Boolean);
    if (!gate || !list.length) return null;
    return { column, by: gate, answers: list };
  }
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
    case 'filter_by_question':
      return 'Question filtered by another, saved as a new version.';
    case 'set_missing':
      return "Don't know marked as missing in a new version.";
    case 'exclude_from_averages':
      return "Don't know kept in percentages, excluded from averages.";
    case 'hide_empty':
      return 'Empty end answers hidden in a new version.';
    case 'merge_other':
      return 'Other labels merged in a new version.';
    case 'cut_off':
      return 'Cut-off text removed in a new version.';
    case 'hide_uninteresting':
      return 'IDs and timestamps hidden in a new version.';
    default:
      return 'Saved as a new version.';
  }
}

export function reorderVariablesPrepPath(datasetId: string): string {
  return `/datasets/${datasetId}/reorder-variables-prep`;
}
