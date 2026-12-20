export type ChoiceRole =
  | 'respondent'
  | 'task'
  | 'alternative'
  | 'chosen'
  | 'best'
  | 'worst'
  | 'shown'
  | 'weight'
  | 'attribute'
  | 'price'
  | 'segment'
  | 'ignore';

/** Roles that may appear on many columns (wide MaxDiff grids). */
const MULTI_COLUMN_ROLES = new Set<ChoiceRole>(['best', 'worst', 'shown']);

const ROLE_HINTS: { role: ChoiceRole; pattern: RegExp }[] = [
  { role: 'respondent', pattern: /respondent|resp_?id|participant|user_id/i },
  { role: 'task', pattern: /task|set_id|profile_id|question/i },
  { role: 'alternative', pattern: /alternative|alt$|concept/i },
  { role: 'chosen', pattern: /chosen|choice|selected/i },
  // Wide MaxDiff tasks (md_t1_best) and plain best/worst columns for Analyses → MaxDiff.
  { role: 'best', pattern: /(^|_)best(_item)?$/i },
  { role: 'worst', pattern: /(^|_)worst(_item)?$/i },
  { role: 'shown', pattern: /(^|_)shown\d+$/i },
  { role: 'weight', pattern: /(^|_)(weight|wt|design_weight)$/i },
  { role: 'price', pattern: /^price$|price_attribute/i },
  { role: 'segment', pattern: /^segment$|_segment$/i },
];

export function suggestChoiceRoles(columns: string[]): Record<string, ChoiceRole> {
  const roles: Record<string, ChoiceRole> = {};
  const used = new Set<ChoiceRole>();
  for (const column of columns) {
    const hint = ROLE_HINTS.find(
      item =>
        item.pattern.test(column) && (MULTI_COLUMN_ROLES.has(item.role) || !used.has(item.role))
    );
    if (hint) {
      roles[column] = hint.role;
      if (!MULTI_COLUMN_ROLES.has(hint.role)) used.add(hint.role);
    } else if (/^price$|price_attribute/i.test(column) && !used.has('price')) {
      roles[column] = 'price';
      used.add('price');
    } else if (/^segment$|_segment$/i.test(column) && !used.has('segment')) {
      roles[column] = 'segment';
      used.add('segment');
    } else {
      roles[column] = 'attribute';
    }
  }
  return roles;
}

export function rolesFromSavedChoiceBody(body: Record<string, unknown>): {
  roles: Record<string, ChoiceRole>;
  items: string;
  individual: boolean;
  savedOp?: string;
  setColumns: string[];
  choiceModel: string;
  nClasses?: number;
  covariate: string;
} {
  const roles: Record<string, ChoiceRole> = {};
  const assign = (role: ChoiceRole, value: unknown) => {
    if (typeof value === 'string' && value.trim()) roles[value] = role;
  };
  assign('best', body.best_column);
  assign('worst', body.worst_column);
  assign('chosen', body.chosen_column);
  assign('task', body.profile_id_column || body.task_column);
  assign('respondent', body.respondent_column);
  const attributes = Array.isArray(body.attribute_columns) ? body.attribute_columns : [];
  for (const attribute of attributes) {
    if (typeof attribute === 'string' && attribute.trim()) roles[attribute] = 'attribute';
  }
  const items = Array.isArray(body.items) ? body.items.map(item => String(item)).join(', ') : '';
  const setColumns = Array.isArray(body.set_columns)
    ? body.set_columns.map(item => String(item))
    : [];
  const savedOp = typeof body.__op === 'string' ? body.__op : undefined;
  const choiceModel = typeof body.choice_model === 'string' ? body.choice_model : '';
  const nClasses = typeof body.n_classes === 'number' ? body.n_classes : undefined;
  const covariate =
    typeof body.covariate_column === 'string' && body.covariate_column.trim()
      ? body.covariate_column
      : '';
  return {
    roles,
    items,
    individual: savedOp === 'maxdiff_hb' || savedOp === 'conjoint_hb',
    savedOp,
    setColumns,
    choiceModel,
    nClasses,
    covariate,
  };
}

const MAXDIFF_COUNT_KEYS = [
  'best_column',
  'worst_column',
  'items',
  'segment_column',
  'weight_column',
  'set_columns',
] as const;
const MAXDIFF_MNL_KEYS = [
  'best_column',
  'worst_column',
  'set_columns',
  'items',
  'weight_column',
  'respondent_column',
  'n_classes',
  'choice_model',
  'covariate_column',
  'rank_columns',
] as const;
const MAXDIFF_INDIVIDUAL_KEYS = [
  'best_column',
  'worst_column',
  'set_columns',
  'items',
  'respondent_column',
  'weight_column',
  'n_classes',
  'choice_model',
] as const;

export function maxdiffAnalyzeBody(input: {
  roles: Record<string, ChoiceRole>;
  columns: string[];
  items: string;
  segment?: string;
  individual: boolean;
  savedOp?: string;
  savedSetColumns?: string[];
  choiceModel?: string;
  nClasses?: number;
  covariateColumn?: string;
}): { op: 'maxdiff_count' | 'maxdiff_mnl' | 'maxdiff_hb'; body: Record<string, unknown> } {
  const named = (role: ChoiceRole) =>
    Object.entries(input.roles).find(([, value]) => value === role)?.[0];
  const all = (role: ChoiceRole) =>
    Object.entries(input.roles)
      .filter(([, value]) => value === role)
      .map(([column]) => column);
  const detectedSets = input.columns.filter(column => /^set_\d+$/i.test(column));
  const shownColumns = all('shown');
  const setColumns = input.savedSetColumns?.length
    ? input.savedSetColumns
    : detectedSets.length
      ? detectedSets
      : shownColumns;
  const choiceModel = (input.choiceModel || '').trim();
  const wantsHb =
    input.individual || input.savedOp === 'maxdiff_hb' || choiceModel === 'multiclass_hb';
  const wantsMnl =
    !wantsHb &&
    (input.savedOp === 'maxdiff_mnl' ||
      choiceModel === 'latent_class' ||
      choiceModel === 'rank_ordered' ||
      Boolean(input.covariateColumn) ||
      (setColumns.length && named('best')));
  const op = wantsHb
    ? 'maxdiff_hb'
    : input.savedOp === 'maxdiff_count' && !choiceModel && !input.covariateColumn
      ? 'maxdiff_count'
      : wantsMnl
        ? 'maxdiff_mnl'
        : 'maxdiff_count';
  const itemList = input.items
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
  const body: Record<string, unknown> = {
    best_column: named('best'),
    worst_column: named('worst'),
  };
  const weight = named('weight');
  if (weight) body.weight_column = weight;
  if (itemList.length) body.items = itemList;
  if (op === 'maxdiff_count') {
    if (input.segment) body.segment_column = input.segment;
    // Wide shown columns help prepare stack every task when no variable set is attached.
    if (setColumns.length) body.set_columns = setColumns;
  } else if (setColumns.length) {
    body.set_columns = setColumns;
  }
  if (op === 'maxdiff_hb' || op === 'maxdiff_mnl') {
    const respondent = named('respondent');
    if (respondent) body.respondent_column = respondent;
    else if (op === 'maxdiff_hb') body.respondent_column = 'respondent';
  }
  if (choiceModel && (op === 'maxdiff_mnl' || op === 'maxdiff_hb')) body.choice_model = choiceModel;
  if (input.nClasses && input.nClasses >= 2 && (op === 'maxdiff_mnl' || op === 'maxdiff_hb')) {
    body.n_classes = input.nClasses;
  }
  if (input.covariateColumn && op === 'maxdiff_mnl') body.covariate_column = input.covariateColumn;
  if (choiceModel === 'rank_ordered' && op === 'maxdiff_mnl' && setColumns.length) {
    body.rank_columns = setColumns;
  }
  const allowed: readonly string[] =
    op === 'maxdiff_count'
      ? MAXDIFF_COUNT_KEYS
      : op === 'maxdiff_mnl'
        ? MAXDIFF_MNL_KEYS
        : MAXDIFF_INDIVIDUAL_KEYS;
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) delete body[key];
  }
  return { op, body };
}

export function conjointBodyFromRoles(
  roles: Record<string, ChoiceRole>,
  options: { priceAttribute?: string; segment?: string; layout: 'long' | 'wide' }
): Record<string, unknown> {
  const columnsFor = (role: ChoiceRole) =>
    Object.entries(roles)
      .filter(([, value]) => value === role)
      .map(([column]) => column);
  const attributes = columnsFor('attribute');
  if (options.layout === 'wide') {
    return {
      layout: 'wide',
      chosen_column: 'chosen',
      profile_id_column: 'task_key',
      attribute_columns: attributes,
      price_attribute: options.priceAttribute || columnsFor('price')[0] || undefined,
      segment_column: options.segment || columnsFor('segment')[0] || undefined,
      wide_map: {
        respondent: columnsFor('respondent')[0],
        task: columnsFor('task')[0],
        chosen: columnsFor('chosen')[0],
        alternatives: [],
      },
    };
  }
  return {
    chosen_column: columnsFor('chosen')[0],
    profile_id_column: columnsFor('task')[0],
    attribute_columns: attributes,
    respondent_column: columnsFor('respondent')[0],
    price_attribute: options.priceAttribute || columnsFor('price')[0] || undefined,
    segment_column: options.segment || columnsFor('segment')[0] || undefined,
  };
}

export type ChoiceVariableKey =
  | 'utilities_mean0'
  | 'utilities_mean0_max100'
  | 'utilities_mean0_mean100'
  | 'utilities_min0'
  | 'utilities_min0_max100'
  | 'utilities_min0_mean100'
  | 'coefficients'
  | 'preference_shares'
  | 'preference_shares_k'
  | 'top_items'
  | 'rlh'
  | 'correct_predictions'
  | 'class_membership'
  | 'class_probabilities'
  | 'rlh_keep';

export const CHOICE_VARIABLE_GROUPS: {
  title: string;
  /** Preference shares only exist for item-style choices such as MaxDiff items. */
  itemsOnly?: boolean;
  options: { value: ChoiceVariableKey; label: string }[];
}[] = [
  {
    title: 'Utilities',
    options: [
      { value: 'utilities_mean0', label: 'Mean 0' },
      { value: 'utilities_mean0_max100', label: 'Mean 0, largest range 100' },
      { value: 'utilities_mean0_mean100', label: 'Mean 0, average range 100' },
      { value: 'utilities_min0', label: 'Lowest 0' },
      { value: 'utilities_min0_max100', label: 'Lowest 0, largest range 100' },
      { value: 'utilities_min0_mean100', label: 'Lowest 0, average range 100' },
      { value: 'coefficients', label: 'As estimated' },
    ],
  },
  {
    title: 'Preference shares',
    itemsOnly: true,
    options: [
      { value: 'preference_shares', label: 'Share of preference (%)' },
      { value: 'preference_shares_k', label: 'Share when K are shown together' },
    ],
  },
  {
    title: 'How well it fits each person',
    options: [
      { value: 'rlh', label: 'Root likelihood' },
      { value: 'correct_predictions', label: 'Share of choices predicted' },
      { value: 'rlh_keep', label: 'Keep choosers above a root-likelihood cutoff' },
    ],
  },
  {
    title: 'Segments from choices',
    options: [
      { value: 'class_membership', label: 'Segment membership' },
      { value: 'class_probabilities', label: 'Probability of each segment' },
    ],
  },
  {
    title: 'Top items for reach (TURF)',
    itemsOnly: true,
    options: [{ value: 'top_items', label: 'Yes or no: among their top items' }],
  },
];

/**
 * Body for saving a fitted individual-utility model as variables. MaxDiff reads the best,
 * worst and set columns; conjoint reads the chosen, task and attribute columns.
 */
export function choiceVariablesBody(input: {
  mode: 'cbc' | 'maxdiff';
  roles: Record<string, ChoiceRole>;
  columns: string[];
  kinds: ChoiceVariableKey[];
  savedSetColumns?: string[];
  items?: string;
  kAlternatives?: number;
  topItems?: number;
  segments?: number;
  rlhCutoff?: number;
}): Record<string, unknown> {
  const named = (role: ChoiceRole) =>
    Object.entries(input.roles).find(([, value]) => value === role)?.[0];
  const all = (role: ChoiceRole) =>
    Object.entries(input.roles)
      .filter(([, value]) => value === role)
      .map(([column]) => column);
  const body: Record<string, unknown> = {
    variables: input.kinds,
    respondent_column: named('respondent') || 'respondent',
  };
  if (input.mode === 'maxdiff') {
    const detectedSets = input.columns.filter(column => /^set_\d+$/i.test(column));
    const shownColumns = all('shown');
    const setColumns = input.savedSetColumns?.length
      ? input.savedSetColumns
      : detectedSets.length
        ? detectedSets
        : shownColumns;
    body.analysis_type = 'maxdiff_hb';
    body.best_column = named('best');
    body.worst_column = named('worst');
    if (setColumns.length) body.set_columns = setColumns;
    const itemList = (input.items || '')
      .split(',')
      .map(item => item.trim())
      .filter(Boolean);
    if (itemList.length) body.items = itemList;
  } else {
    body.analysis_type = 'conjoint_hb';
    body.chosen_column = named('chosen');
    body.task_column = named('task');
    body.attribute_columns = all('attribute');
  }
  if (input.kinds.includes('preference_shares_k') && input.kAlternatives) {
    body.k_alternatives = input.kAlternatives;
  }
  if (input.kinds.includes('top_items') && input.topItems) body.top_n = input.topItems;
  if (
    (input.kinds.includes('class_membership') || input.kinds.includes('class_probabilities')) &&
    input.segments
  ) {
    body.n_classes = input.segments;
  }
  if (
    input.kinds.includes('rlh_keep') &&
    input.rlhCutoff != null &&
    Number.isFinite(input.rlhCutoff)
  ) {
    body.rlh_cutoff = input.rlhCutoff;
  }
  return body;
}

/** The first thing to fix before variables can be saved, in plain words. */
export function choiceVariablesProblem(input: {
  mode: 'cbc' | 'maxdiff';
  roles: Record<string, ChoiceRole>;
  kinds: ChoiceVariableKey[];
  segments?: number;
  topItems?: number;
}): string | null {
  const has = (role: ChoiceRole) => Object.values(input.roles).includes(role);
  if (!input.kinds.length) return 'Pick at least one variable to save';
  if (input.mode === 'maxdiff' && (!has('best') || !has('worst'))) {
    return 'Mark the best and worst columns';
  }
  if (input.mode === 'cbc' && (!has('chosen') || !has('task') || !has('attribute'))) {
    return 'Mark chosen, task, and at least one attribute';
  }
  if (!has('respondent')) return 'Mark the respondent column';
  const wantsSegments =
    input.kinds.includes('class_membership') || input.kinds.includes('class_probabilities');
  if (input.kinds.includes('top_items') && input.topItems !== undefined && !(input.topItems >= 1)) {
    return 'Say how many top items to flag (1 or more)';
  }
  if (wantsSegments && !(Number(input.segments) >= 2)) {
    return 'Say how many segments to find (2 or more)';
  }
  return null;
}
