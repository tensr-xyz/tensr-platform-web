/**
 * What a column is, from the API record. Name and label are not used.
 * Imported columns Tensr did not create count as raw questions unless the
 * record says otherwise.
 */

export type ColumnKind = 'raw_question' | 'user_variable' | 'derived' | 'weight' | 'id';

export type ColumnKindRecord = {
  column_kind?: string | null;
  column_type?: string | null;
  role?: string | null;
  producing_operation?: string | null;
  source_text_column?: string | null;
  first_theme_of?: string | null;
};

const KINDS = new Set<ColumnKind>(['raw_question', 'user_variable', 'derived', 'weight', 'id']);

/** Operations Tensr records when it writes a coded, sentiment, or score column. */
const DERIVED_OPS = new Set([
  'open_end_coding',
  'open_end_coding_scratch',
  'code_open_text',
  'first_theme',
  'sentiment_coding',
  'text_classification',
  'segment_membership',
  'interview_code_variables',
]);

/** Operations Tensr records when it writes a weight. */
const WEIGHT_OPS = new Set(['rake', 'poststratify', 'combine_weights', 'scale_total']);

/** Operations Tensr records when the user makes a variable. */
const USER_OPS = new Set([
  'create_variables',
  'recode',
  'derive_binary',
  'merge_small_categories',
  'attach_answers',
  'label_edit',
  'sps_apply',
  'sps_translate',
  'replay',
  'merge_datasets',
  'reorder_variables',
]);

function stampedKind(column: ColumnKindRecord): ColumnKind | '' {
  const raw = String(column.column_kind || column.column_type || '')
    .trim()
    .toLowerCase();
  if (KINDS.has(raw as ColumnKind)) return raw as ColumnKind;
  return '';
}

/** The column type on the API record. */
export function columnKind(column: ColumnKindRecord | null | undefined): ColumnKind {
  if (!column) return 'raw_question';
  const stamped = stampedKind(column);
  if (stamped) return stamped;

  const role = String(column.role || '')
    .trim()
    .toLowerCase();
  if (role === 'weight') return 'weight';
  if (role === 'id' || role === 'admin') return 'id';

  const producing = String(column.producing_operation || '')
    .trim()
    .toLowerCase();
  if (WEIGHT_OPS.has(producing) || producing.endsWith('_scores'))
    return producing.endsWith('_scores') ? 'derived' : 'weight';
  if (DERIVED_OPS.has(producing)) return 'derived';
  if (USER_OPS.has(producing)) return 'user_variable';

  if (String(column.source_text_column || '').trim()) return 'derived';
  if (String(column.first_theme_of || '').trim()) return 'derived';

  return 'raw_question';
}

/** Tables and banners: raw questions and user-made variables. */
export function acceptsTableColumn(column: ColumnKindRecord | null | undefined): boolean {
  const kind = columnKind(column);
  return kind === 'raw_question' || kind === 'user_variable';
}

/** Weight pickers: weights only. */
export function acceptsWeightColumn(column: ColumnKindRecord | null | undefined): boolean {
  return columnKind(column) === 'weight';
}

/** Survey pass setup: raw questions only. */
export function acceptsSurveyQuestion(column: ColumnKindRecord | null | undefined): boolean {
  return columnKind(column) === 'raw_question';
}

export type WaveColumnRecord = {
  treat_as_wave?: boolean | null;
};

/** Wave pickers: columns the user marked as a wave. */
export function acceptsWaveColumn(column: WaveColumnRecord | null | undefined): boolean {
  return column?.treat_as_wave === true;
}
