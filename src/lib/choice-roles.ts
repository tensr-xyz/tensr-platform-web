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

export type ChoiceColumn = string | ({ name: string; label?: string | null } & ColumnKindRecord);

function choiceColumnName(column: ChoiceColumn): string {
  return typeof column === 'string' ? column : String(column.name || '');
}

function choiceColumnLabel(column: ChoiceColumn): string {
  if (typeof column === 'string') return '';
  return String(column.label || '').trim();
}

function attributeSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export type WideCbcLayout = {
  choiceColumns: string[];
  attributeColumns: string[];
  attributeNames: string[];
};

/**
 * A wide choice file stores one choice column and the option attributes for each task.
 * The stored question label names the task. When the file has no label, the design
 * column name is the same structure. MaxDiff, pricing, and purchase-intent labels do not match.
 */
export function wideCbcLayout(columns: ChoiceColumn[]): WideCbcLayout | null {
  const choices = new Map<number, string>();
  const attributes = new Map<string, { task: number; alt: number; name: string }>();
  for (const column of columns) {
    const name = choiceColumnName(column);
    if (!name) continue;
    const label = choiceColumnLabel(column);
    const choiceLabel = label.match(/^CBC task\s+(\d+)\s*:\s*which option\b/i);
    const choiceName = name.match(/^(?:cbc|wide)_t(\d+)_choice$/i);
    const choiceTask = choiceLabel
      ? Number(choiceLabel[1])
      : choiceName
        ? Number(choiceName[1])
        : NaN;
    if (Number.isFinite(choiceTask)) {
      choices.set(choiceTask, name);
      continue;
    }
    const attrLabel = label.match(/^CBC task\s+(\d+)\s+option\s+(\d+)\s*:\s*(.+)$/i);
    const attrName = name.match(/^(?:cbc|wide)_t(\d+)_(?:alt|opt)(\d+)_([A-Za-z0-9_]+)$/i);
    if (attrLabel) {
      attributes.set(name, {
        task: Number(attrLabel[1]),
        alt: Number(attrLabel[2]),
        name: attributeSlug(attrLabel[3]),
      });
    } else if (attrName) {
      attributes.set(name, {
        task: Number(attrName[1]),
        alt: Number(attrName[2]),
        name: attributeSlug(attrName[3]),
      });
    }
  }
  if (choices.size < 2 || attributes.size < 4) return null;
  const tasks = [...choices.keys()].sort((a, b) => a - b);
  const attributeNames = [
    ...new Set(
      [...attributes.values()]
        .filter(item => item.task === tasks[0] && item.alt === 1)
        .map(item => item.name)
        .filter(Boolean)
    ),
  ];
  if (!attributeNames.length) return null;
  for (const task of tasks) {
    const alts = new Set(
      [...attributes.values()].filter(item => item.task === task).map(item => item.alt)
    );
    if (alts.size < 2) return null;
    for (const alt of alts) {
      const names = new Set(
        [...attributes.values()]
          .filter(item => item.task === task && item.alt === alt)
          .map(item => item.name)
      );
      if (attributeNames.some(attribute => !names.has(attribute))) return null;
    }
  }
  return {
    choiceColumns: tasks.map(task => choices.get(task) as string),
    attributeColumns: [...attributes.keys()],
    attributeNames,
  };
}

const MAXDIFF_LABEL_TASK =
  /(?:max\s*diff|maxdiff)\s+task\s+(\d+)\s*:\s*(?:(most\s+important)|(least\s+important)|item\s+(\d+)\s+shown)/i;
const MAXDIFF_NAME_TASK = /^(.*?)(\d+)_(best|worst|shown(\d+))$/i;

export type WideMaxdiffLayout = {
  tasks: number[];
  best: Record<number, string>;
  worst: Record<number, string>;
  shown: string[];
};

/** A wide MaxDiff file stores best, worst, and shown columns for each task. */
export function wideMaxdiffLayout(columns: ChoiceColumn[]): WideMaxdiffLayout | null {
  const best: Record<number, string> = {};
  const worst: Record<number, string> = {};
  const shown: { task: number; slot: number; name: string }[] = [];
  const labelled = columns.some(column => MAXDIFF_LABEL_TASK.test(choiceColumnLabel(column)));
  for (const column of columns) {
    const name = choiceColumnName(column);
    if (!name) continue;
    const label = choiceColumnLabel(column);
    const fromLabel = label.match(MAXDIFF_LABEL_TASK);
    if (fromLabel) {
      const task = Number(fromLabel[1]);
      if (fromLabel[2]) best[task] = name;
      else if (fromLabel[3]) worst[task] = name;
      else shown.push({ task, slot: Number(fromLabel[4]), name });
      continue;
    }
    if (labelled) continue;
    const fromName = name.match(MAXDIFF_NAME_TASK);
    if (!fromName) continue;
    const task = Number(fromName[2]);
    const role = fromName[3].toLowerCase();
    if (role === 'best') best[task] = name;
    else if (role === 'worst') worst[task] = name;
    else shown.push({ task, slot: Number(fromName[4]), name });
  }
  const tasks = [...new Set([...Object.keys(best), ...Object.keys(worst)].map(Number))].sort(
    (a, b) => a - b
  );
  if (!tasks.length) return null;
  if (tasks.some(task => !best[task] || !worst[task])) return null;
  shown.sort((a, b) => a.task - b.task || a.slot - b.slot);
  return { tasks, best, worst, shown: shown.map(item => item.name) };
}

function maxdiffSideRole(
  column: ChoiceColumn,
  layout: WideMaxdiffLayout | null
): ChoiceRole | null {
  const name = choiceColumnName(column);
  const label = choiceColumnLabel(column);
  if (typeof column !== 'string' && columnKind(column) === 'weight') return 'weight';
  if (/^weight$/i.test(label)) return 'weight';
  if (/\bsegment\b/i.test(label) || (!label && /^segment$/i.test(name))) return 'segment';
  if (typeof column !== 'string' && columnKind(column) === 'id') return 'respondent';
  if (/\brespondent\b/i.test(label) || (!label && /^(resp_id|respondent)$/i.test(name))) {
    return 'respondent';
  }
  if (!layout) return null;
  return 'ignore';
}

/** Starting roles for the MaxDiff dialog. Every wide task is marked. */
export function suggestMaxdiffRoles(columns: ChoiceColumn[]): Record<string, ChoiceRole> {
  const base = suggestChoiceRoles(columns);
  const layout = wideMaxdiffLayout(columns);
  if (!layout) return base;
  const best = new Set(Object.values(layout.best));
  const worst = new Set(Object.values(layout.worst));
  const shown = new Set(layout.shown);
  const roles: Record<string, ChoiceRole> = {};
  for (const column of columns) {
    const name = choiceColumnName(column);
    if (!name) continue;
    if (best.has(name)) roles[name] = 'best';
    else if (worst.has(name)) roles[name] = 'worst';
    else if (shown.has(name)) roles[name] = 'shown';
    else roles[name] = maxdiffSideRole(column, layout) || base[name] || 'ignore';
  }
  return roles;
}

/** Why MaxDiff Run stays off. Null means the mapping can run. */
export function maxdiffMappingProblem(
  roles: Record<string, ChoiceRole>,
  columns: ChoiceColumn[]
): string | null {
  const layout = wideMaxdiffLayout(columns);
  if (layout) {
    if (layout.tasks.some(task => roles[layout.best[task]] !== 'best')) {
      return 'Mark every MaxDiff task as best';
    }
    if (layout.tasks.some(task => roles[layout.worst[task]] !== 'worst')) {
      return 'Mark every MaxDiff task as worst';
    }
    return null;
  }
  const has = (role: ChoiceRole) => Object.values(roles).includes(role);
  if (!has('best') || !has('worst')) return 'Mark the best and worst columns';
  return null;
}

const MAXDIFF_LIST_RANK: Record<string, number> = {
  best: 0,
  worst: 1,
  weight: 2,
  segment: 3,
  shown: 4,
  respondent: 5,
};

/** Best and worst first, then shown, weight, and segment. Other questions follow. */
export function maxdiffDialogColumns(
  columns: string[],
  roles: Record<string, ChoiceRole>
): string[] {
  return [...columns].sort((left, right) => {
    const leftRank = MAXDIFF_LIST_RANK[roles[left] || ''] ?? 9;
    const rightRank = MAXDIFF_LIST_RANK[roles[right] || ''] ?? 9;
    if (leftRank !== rightRank) return leftRank - rightRank;
    return columns.indexOf(left) - columns.indexOf(right);
  });
}

/** Starting roles for the conjoint dialog. A wide choice file marks every task. */
export function suggestConjointRoles(columns: ChoiceColumn[]): Record<string, ChoiceRole> {
  const base = suggestChoiceRoles(columns);
  const layout = wideCbcLayout(columns);
  if (!layout) return base;
  const choices = new Set(layout.choiceColumns);
  const attributes = new Set(layout.attributeColumns);
  const roles: Record<string, ChoiceRole> = {};
  for (const column of columns) {
    const name = choiceColumnName(column);
    if (!name) continue;
    if (base[name] === 'weight') roles[name] = 'weight';
    else if (choices.has(name)) roles[name] = 'chosen';
    else if (attributes.has(name)) roles[name] = 'attribute';
    else if (typeof column !== 'string' && columnKind(column) === 'id') roles[name] = 'respondent';
    else roles[name] = 'ignore';
  }
  return roles;
}

/** Why conjoint Run stays off. Null means the mapping can run. */
export function conjointMappingProblem(
  roles: Record<string, ChoiceRole>,
  columns: ChoiceColumn[]
): string | null {
  const layout = wideCbcLayout(columns);
  if (layout) {
    if (layout.choiceColumns.some(column => roles[column] !== 'chosen')) {
      return 'Mark every choice task as chosen';
    }
    const chosen = Object.entries(roles)
      .filter(([, role]) => role === 'chosen')
      .map(([column]) => column);
    if (chosen.some(column => !layout.choiceColumns.includes(column))) {
      return 'Only the choice tasks are chosen';
    }
    const attributes = Object.entries(roles)
      .filter(([, role]) => role === 'attribute')
      .map(([column]) => column);
    if (attributes.some(column => !layout.attributeColumns.includes(column))) {
      return 'Only the choice attributes are attributes';
    }
    if (!layout.attributeColumns.some(column => roles[column] === 'attribute')) {
      return 'Mark chosen, task, and at least one attribute';
    }
    return null;
  }
  const has = (role: ChoiceRole) => Object.values(roles).includes(role);
  if (!has('chosen') || !has('task') || !has('attribute')) {
    return 'Mark chosen, task, and at least one attribute';
  }
  const chosen = Object.values(roles).filter(role => role === 'chosen').length;
  if (chosen !== 1) return 'Mark one chosen column';
  return null;
}

/** Body for a conjoint run. A wide choice file asks the API to stack every task. */
export function conjointAnalyzeBody(input: {
  roles: Record<string, ChoiceRole>;
  columns: ChoiceColumn[];
  priceAttribute?: string;
  segment?: string;
}): Record<string, unknown> {
  const named = (role: ChoiceRole) =>
    Object.entries(input.roles).find(([, value]) => value === role)?.[0];
  const layout = wideCbcLayout(input.columns);
  if (layout && !conjointMappingProblem(input.roles, input.columns)) {
    const body: Record<string, unknown> = {
      chosen_column: 'chosen',
      profile_id_column: 'task_key',
      attribute_columns: layout.attributeNames,
      respondent_column: named('respondent'),
      price_attribute:
        input.priceAttribute || (layout.attributeNames.includes('price') ? 'price' : undefined),
      segment_column: input.segment || named('segment') || undefined,
    };
    const weight = named('weight');
    if (weight) body.weight_column = weight;
    return body;
  }
  return conjointBodyFromRoles(input.roles, {
    layout: 'long',
    priceAttribute: input.priceAttribute,
    segment: input.segment,
  });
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
  choiceModel: string;
  nClasses?: number;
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
  return {
    roles,
    items,
    individual: savedOp === 'maxdiff_hb' || savedOp === 'conjoint_hb',
    savedOp,
    setColumns,
    choiceModel,
    nClasses,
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
  const shownColumns = all('shown');
  const setColumns = input.savedSetColumns?.length ? input.savedSetColumns : shownColumns;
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
  if (input.kinds.includes('rlh') && input.rlhCutoff && input.rlhCutoff > 0) {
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
