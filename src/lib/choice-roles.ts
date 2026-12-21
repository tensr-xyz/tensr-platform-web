import { columnKind, type ColumnKindRecord } from '@/lib/column-kind';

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

export type ChoiceColumn = string | ({ name: string } & ColumnKindRecord);

function choiceColumnName(column: ChoiceColumn): string {
  return typeof column === 'string' ? column : String(column.name || '');
}

/**
 * Starting roles for a choice file. A weight comes from the API record.
 * Best, worst, task and the rest stay attributes until the user marks them.
 * Name and label are not used.
 */
export function suggestChoiceRoles(columns: ChoiceColumn[]): Record<string, ChoiceRole> {
  const roles: Record<string, ChoiceRole> = {};
  for (const column of columns) {
    const name = choiceColumnName(column);
    if (!name) continue;
    if (typeof column !== 'string' && columnKind(column) === 'weight') {
      roles[name] = 'weight';
    } else {
      roles[name] = 'attribute';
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
  return {
    roles,
    items,
    individual: savedOp === 'maxdiff_hb' || savedOp === 'conjoint_hb',
    savedOp,
    setColumns,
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
] as const;
const MAXDIFF_INDIVIDUAL_KEYS = [
  'best_column',
  'worst_column',
  'set_columns',
  'items',
  'respondent_column',
  'weight_column',
] as const;

export function maxdiffAnalyzeBody(input: {
  roles: Record<string, ChoiceRole>;
  columns: string[];
  items: string;
  segment?: string;
  individual: boolean;
  savedOp?: string;
  savedSetColumns?: string[];
}): { op: 'maxdiff_count' | 'maxdiff_mnl' | 'maxdiff_hb'; body: Record<string, unknown> } {
  const named = (role: ChoiceRole) =>
    Object.entries(input.roles).find(([, value]) => value === role)?.[0];
  const all = (role: ChoiceRole) =>
    Object.entries(input.roles)
      .filter(([, value]) => value === role)
      .map(([column]) => column);
  const shownColumns = all('shown');
  const setColumns = input.savedSetColumns?.length ? input.savedSetColumns : shownColumns;
  const op =
    input.individual || input.savedOp === 'maxdiff_hb'
      ? 'maxdiff_hb'
      : input.savedOp === 'maxdiff_count'
        ? 'maxdiff_count'
        : setColumns.length && named('best')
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
  if (op === 'maxdiff_hb') body.respondent_column = named('respondent') || 'respondent';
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
  | 'class_probabilities';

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
    const shownColumns = all('shown');
    const setColumns = input.savedSetColumns?.length ? input.savedSetColumns : shownColumns;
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
