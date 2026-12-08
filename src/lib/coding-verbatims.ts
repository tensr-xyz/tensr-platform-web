/** Client helpers for TEN-148 C5–C7 coding editor tools. */

export type VerbatimSearchMode = 'contains' | 'whole_word' | 'regex';

export type VerbatimFilter = {
  column: string;
  op?: string;
  value: string | string[];
};

export type VerbatimRow = {
  row: number;
  respondent_id: string;
  text: string;
  themes?: string[];
};

export type VerbatimQuery = {
  textColumn: string;
  themeColumn?: string;
  theme?: string;
  rowFilters?: VerbatimFilter[];
  search?: string;
  searchMode?: VerbatimSearchMode;
  groupSimilar?: boolean;
  limit?: number;
};

export const VERBATIM_SEARCH_MODES: { id: VerbatimSearchMode; label: string }[] = [
  { id: 'contains', label: 'Contains' },
  { id: 'whole_word', label: 'Whole word' },
  { id: 'regex', label: 'Regex' },
];

export function verbatimQueryBody(query: VerbatimQuery): Record<string, unknown> {
  return {
    text_column: query.textColumn,
    ...(query.themeColumn ? { theme_column: query.themeColumn } : {}),
    ...(query.theme ? { theme: query.theme } : {}),
    row_filters: (query.rowFilters || []).map(filter => ({
      column: filter.column,
      op: filter.op || '=',
      value: filter.value,
    })),
    ...(query.search ? { search: query.search, search_mode: query.searchMode || 'contains' } : {}),
    group_similar: Boolean(query.groupSimilar),
    limit: query.limit ?? 500,
  };
}

export function codingProposeBody(input: {
  textColumn: string;
  useModel?: boolean;
  confirm?: boolean;
  splitSentiment?: boolean;
}): Record<string, unknown> {
  return {
    text_column: input.textColumn,
    use_model: Boolean(input.useModel),
    confirm_verbatims_sent: Boolean(input.confirm),
    split_sentiment: input.splitSentiment !== false,
  };
}

export function codingApplyBody(input: {
  textColumn: string;
  codes: unknown[];
  overrides?: Record<string, string[]>;
  lockedKeys?: string[];
  codeKeys?: string[] | null;
  useModel?: boolean;
  jobId?: string | null;
}): Record<string, unknown> {
  return {
    text_column: input.textColumn,
    codes: input.codes,
    overrides: input.overrides || {},
    locked_keys: input.lockedKeys || [],
    ...(input.codeKeys != null ? { code_keys: input.codeKeys } : {}),
    use_model: Boolean(input.useModel),
    ...(input.jobId ? { job_id: input.jobId } : {}),
  };
}

/** True when a pre-coded CSV (id + codes) should use Keep pre-coded apply. */
export function isPrecodedAssignmentFile(filename: string, assignmentCount: number): boolean {
  const lower = filename.toLowerCase();
  return assignmentCount > 0 && (lower.endsWith('.csv') || lower.endsWith('.tsv'));
}
