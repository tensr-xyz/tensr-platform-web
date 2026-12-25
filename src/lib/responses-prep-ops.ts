/** Responses column menu prep ops (Paper TEN-161 · Prep ops). Each op saves a version. */

export type ResponsesPrepOpId =
  | 'filter'
  | 'set_missing'
  | 'hide_empty'
  | 'merge_other'
  | 'cut_off'
  | 'exclude_from_averages'
  | 'filter_by_question'
  | 'hide_uninteresting'
  | 'split_sample'
  | 'clear_missing'
  | 'add_empty'
  | 'combine_by_value'
  | 'combine_by_geography'
  | 'make_unique_ids'
  | 'delete_pii'
  | 'random_subset';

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
  /** Prompt for one typed label (empty category, missing value). */
  promptLabel?: boolean;
  /** Prompt for answers to combine. */
  promptCombine?: boolean;
  /** Prompt for named regions and the countries in each. */
  promptGeography?: boolean;
  /** Prompt for subset size and optional seed. */
  promptSubset?: boolean;
  /** Detect personal-data columns, then confirm before delete. */
  confirmPii?: boolean;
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
  {
    id: 'split_sample',
    label: 'Train / test split',
    pathSegment: 'split-sample',
    wholeFile: true,
  },
  {
    id: 'clear_missing',
    label: 'Turn missing off',
    pathSegment: 'clear-missing-value',
    promptLabel: true,
  },
  {
    id: 'add_empty',
    label: 'Add empty',
    pathSegment: 'add-empty-category',
    promptLabel: true,
  },
  {
    id: 'combine_by_value',
    label: 'Combine by value',
    pathSegment: 'combine-by-value',
    promptCombine: true,
  },
  {
    id: 'combine_by_geography',
    label: 'Combine by geography',
    pathSegment: 'combine-by-geography',
    promptGeography: true,
  },
  {
    id: 'make_unique_ids',
    label: 'Make unique IDs',
    pathSegment: 'make-unique-ids',
  },
  {
    id: 'delete_pii',
    label: 'Delete personal data',
    pathSegment: 'delete-pii',
    wholeFile: true,
    confirmPii: true,
  },
  {
    id: 'random_subset',
    label: 'Random subset',
    pathSegment: 'random-subset',
    wholeFile: true,
    promptSubset: true,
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

export type GeographyGroup = { label: string; values: string[] };

/** "North America: United States, Canada; Europe: United Kingdom" */
export function parseGeographyGroups(raw: string): GeographyGroup[] {
  const groups: GeographyGroup[] = [];
  for (const part of String(raw || '').split(';')) {
    const text = part.trim();
    if (!text) continue;
    const split = text.indexOf(':');
    if (split < 1) return [];
    const label = text.slice(0, split).trim();
    const values = text
      .slice(split + 1)
      .split(',')
      .map(item => item.trim())
      .filter(Boolean);
    if (!label || !values.length) return [];
    groups.push({ label, values });
  }
  return groups;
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
  by?: string,
  groups?: GeographyGroup[]
): Record<string, unknown> | null {
  if (op.confirmPii) {
    return { confirm: true };
  }
  if (op.id === 'split_sample') {
    return { parts: ['train', 'test'], seed: 42 };
  }
  if (op.promptSubset) {
    return null;
  }
  if (op.wholeFile) {
    return {};
  }
  if (op.id === 'make_unique_ids') {
    return { column };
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
  if (op.promptLabel) {
    const label = String(answers?.[0] || '').trim();
    if (!label) return null;
    if (op.id === 'add_empty') return { column, label };
    return { columns: [column], values: [label] };
  }
  if (op.promptCombine) {
    const list = (answers || []).map(a => String(a || '').trim()).filter(Boolean);
    if (list.length < 2) return null;
    return { column, values: list };
  }
  if (op.promptGeography) {
    const named = (groups || []).filter(group => group.label && group.values.length);
    if (!named.length) return null;
    return { column, groups: named };
  }
  return columnPrepBody(column);
}

/** Parse "200" or "200 seed=42" for a random subset. */
export function parseRandomSubset(raw: string): { n: number; seed?: number } | null {
  const text = String(raw || '').trim();
  const match = text.match(/^(\d+)(?:\s+seed\s*=\s*(-?\d+))?$/i);
  if (!match) return null;
  const n = Number(match[1]);
  if (!Number.isInteger(n) || n < 1) return null;
  if (match[2] == null) return { n };
  return { n, seed: Number(match[2]) };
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
    case 'split_sample':
      return 'Train and test filters saved as a new version.';
    case 'clear_missing':
      return 'Missing turned off in a new version.';
    case 'add_empty':
      return 'Empty category added in a new version.';
    case 'combine_by_value':
      return 'Answers combined in a new version.';
    case 'combine_by_geography':
      return 'Countries grouped into regions in a new version.';
    case 'make_unique_ids':
      return 'Duplicate IDs made unique in a new version.';
    case 'delete_pii':
      return 'Personal data removed in a new version.';
    case 'random_subset':
      return 'Random subset saved as a new version.';
    default:
      return 'Saved as a new version.';
  }
}

export function reorderVariablesPrepPath(datasetId: string): string {
  return `/datasets/${datasetId}/reorder-variables-prep`;
}
