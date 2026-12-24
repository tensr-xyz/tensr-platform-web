/**
 * What a palette dialog shows for a column: the question label, and what kind of answers it
 * holds, so a picker can offer only the columns a technique can use.
 */

export type SchemaColumn = {
  name: string;
  label?: string | null;
  type?: string | null;
  measure?: string | null;
  value_labels?: Record<string, string> | null;
  multi_response?: boolean | null;
  source_text_column?: string | null;
  first_theme_of?: string | null;
  coded_multi?: boolean | null;
  producing_operation?: string | null;
  column_kind?: string | null;
  column_type?: string | null;
  role?: string | null;
  codeframe?: { source_text_column?: string | null } | null;
  sentiment_frame?: { source_text_column?: string | null } | null;
  classifier_frame?: { source_text_column?: string | null } | null;
  n_unique?: number | null;
  n_rows?: number | null;
  missing_count?: number | null;
  storage_type?: string | null;
  open_end?: boolean | null;
};

export type DialogColumnKind = 'any' | 'volume' | 'intent';

export type ColumnOption = {
  name: string;
  /** The question label, or the name when the file stores none. */
  label: string;
  /** Numeric means a count or an amount, not a coded choice. */
  numeric: boolean;
  /** How many stored answer labels the column has. Zero when the file stores none. */
  valueLabelCount: number;
  /** Stored answer labels, keyed by the code. Empty when the file stores none. */
  valueLabels: Record<string, string>;
  /** True when the dataset stamps this column as a weight. */
  weight: boolean;
};

/** Same negated ends the purchase-intent calibration uses to read a buy scale. */
const NEGATED_INTENT =
  /\b(not|never|no|none|won'?t|wouldn'?t|unlikely|definitely\s+not|neither|nor|dis\w+)\b/i;

function numericLabelOrder(labels: Record<string, string>): string[] {
  const rows: { code: number; label: string }[] = [];
  for (const [raw, label] of Object.entries(labels)) {
    const code = Number(raw);
    const text = label.trim();
    if (!Number.isFinite(code) || !text) continue;
    rows.push({ code, label: text });
  }
  rows.sort((a, b) => a.code - b.code);
  return rows.map(row => row.label);
}

/** A 5-point scale whose answer labels run from a negated end to a positive end. */
export function isIntentScale(option: ColumnOption): boolean {
  if (option.weight) return false;
  const ordered = numericLabelOrder(option.valueLabels);
  if (ordered.length !== 5) return false;
  const lowNegated = NEGATED_INTENT.test(ordered[0]);
  const highNegated = NEGATED_INTENT.test(ordered[ordered.length - 1]);
  return lowNegated !== highNegated;
}

function isWeightColumn(column: SchemaColumn | undefined): boolean {
  if (!column) return false;
  const marks = [column.role, column.column_kind, column.column_type, column.type];
  return marks.some(mark => (mark ?? '').toString().trim().toLowerCase() === 'weight');
}

/**
 * Options for the given column names, in order, using the schema's labels and types.
 * While the schema is still loading (`null`) nothing counts as numeric yet, so a volume picker
 * never briefly offers every column. A column the schema doesn't list stays selectable.
 */
export function columnOptions(
  names: readonly string[],
  schema: readonly SchemaColumn[] | null | undefined
): ColumnOption[] {
  const byName = new Map((schema ?? []).map(column => [column.name, column]));
  return names.map(name => {
    const column = byName.get(name);
    const label = (column?.label ?? '').toString().trim();
    const labels = column?.value_labels;
    const valueLabels: Record<string, string> = {};
    if (labels) {
      for (const [code, text] of Object.entries(labels)) {
        if (text == null) continue;
        valueLabels[String(code)] = String(text);
      }
    }
    return {
      name,
      label: label || name,
      numeric: schema ? (column ? column.type === 'numeric' : true) : false,
      valueLabelCount: labels ? Object.keys(labels).length : 0,
      valueLabels,
      weight: isWeightColumn(column),
    };
  });
}

/**
 * The options a dialog field may offer.
 * `volume` keeps counts and amounts. `intent` keeps 5-point questions.
 * A SAV often stores those codes as numbers, so the filter uses the answer
 * labels and leaves out weights, which have none.
 */
export function optionsForKind(
  options: readonly ColumnOption[],
  kind: DialogColumnKind = 'any'
): ColumnOption[] {
  if (kind === 'volume') return options.filter(option => option.numeric);
  if (kind === 'intent') return options.filter(isIntentScale);
  return [...options];
}

/** The label to show for a column name, falling back to the name itself. */
export function labelFor(options: readonly ColumnOption[], name: string): string {
  return options.find(option => option.name === name)?.label ?? name;
}

/** The plain sentence for a picker that has nothing to offer. */
export function emptyColumnsMessage(kind: DialogColumnKind, loading: boolean, hasColumns: boolean) {
  if (loading) return 'Fetching columns…';
  if (!hasColumns) return 'Open a dataset to choose columns.';
  if (kind === 'volume') {
    return 'This file has no numeric volume or spend questions. Share of wallet needs a count or an amount for each brand.';
  }
  if (kind === 'intent') {
    return 'This file has no 5-point purchase intent questions.';
  }
  return 'This file has no questions this can use.';
}
