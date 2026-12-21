/** Open-text columns for Score answers (Search analyses → Sentiment / Classifier). */

import type { ColumnOption, SchemaColumn } from '@/lib/dialog-columns';
import { isOpenEndColumn, type FlowColumn } from '@/lib/flow-columns';

/** Schema or metadata column shape used by the scoring picker. */
export type ScoringColumn = SchemaColumn & {
  n_unique?: number | null;
  n_rows?: number | null;
  source_text_column?: string | null;
  first_theme_of?: string | null;
  coded_multi?: boolean | null;
  multi_response?: boolean | null;
  producing_operation?: string | null;
  codeframe?: { source_text_column?: string | null; codes?: unknown } | null;
  sentiment_frame?: {
    source_text_column?: string | null;
    codes?: unknown;
    labels?: unknown;
  } | null;
  classifier_frame?: {
    source_text_column?: string | null;
    codes?: unknown;
    labels?: unknown;
  } | null;
  storage_type?: string | null;
  open_end?: boolean | null;
  treat_as_wave?: boolean | null;
};

function asFlowColumn(column: ScoringColumn): FlowColumn {
  return {
    name: column.name,
    label: column.label || column.name,
    type: column.type || undefined,
    measure: column.measure || undefined,
    value_labels: column.value_labels || undefined,
    multi_response: Boolean(column.multi_response),
    n_unique: column.n_unique ?? undefined,
    n_rows: column.n_rows ?? undefined,
    source_text_column: column.source_text_column || undefined,
    first_theme_of: column.first_theme_of || undefined,
    coded_multi: Boolean(column.coded_multi),
    producing_operation: column.producing_operation || undefined,
    codeframe: column.codeframe || undefined,
    sentiment_frame: column.sentiment_frame || undefined,
    classifier_frame: column.classifier_frame || undefined,
    storage_type: column.storage_type || undefined,
    open_end: column.open_end ?? undefined,
  };
}

/** Empty Answers picker copy. A file in use never says to open a dataset. */
export function emptyOpenTextPickerLabel(options: {
  datasetId?: string | null;
  loading?: boolean;
  hasOpenEnds: boolean;
}): string {
  if (!options.datasetId) return 'Open a dataset first';
  if (options.loading) return 'Fetching columns…';
  if (!options.hasOpenEnds) return 'This file has no open-ended answers';
  return '';
}

/**
 * Answers to score: open text only, shown by question label.
 * Prefer metadata columns (stored type + provenance) over /schema types, which
 * mark raw open ends as categorical and empty the picker (TEN-169).
 * When columns are loaded, never fall back to Region / Gender / aware_* .
 * Still loading: prefer non-numeric options until types arrive.
 */
export function openTextOptionsForScoring(
  options: readonly ColumnOption[],
  schema: readonly ScoringColumn[] | null | undefined
): { value: string; label: string }[] {
  if (schema && schema.length) {
    const byName = new Map(schema.map(column => [column.name, column]));
    return options
      .map(option => {
        const meta = byName.get(option.name);
        if (!meta) return null;
        if (!isOpenEndColumn(asFlowColumn(meta))) return null;
        return { value: option.name, label: option.label || meta.label || option.name };
      })
      .filter((row): row is { value: string; label: string } => Boolean(row));
  }
  // Schema missing: prefer non-numeric until column types load.
  return options
    .filter(option => !option.numeric)
    .map(option => ({ value: option.name, label: option.label || option.name }));
}

/** Empty Answers list label — never "Open a dataset first" when a file is in use. */
export function scoringEmptyColumnLabel(args: {
  datasetId?: string | null;
  loading?: boolean;
  hasOpenText?: boolean;
}): string {
  if (!args.datasetId) return 'Open a dataset first';
  if (args.loading) return 'Fetching columns…';
  if (!args.hasOpenText) return 'No open-text answers in this file';
  return 'Open a dataset first';
}
