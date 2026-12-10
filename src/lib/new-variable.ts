/** New variable dialog (TEN-162): what each tool needs, the request it sends, and the names it adds. */

export type VariableTool =
  | 'log'
  | 'sqrt'
  | 'center'
  | 'standardize'
  | 'rank'
  | 'unit_interval'
  | 'case_shares'
  | 'set_missing'
  | 'cap'
  | 'midpoints'
  | 'top_k'
  | 'bottom_k'
  | 'first_value'
  | 'last_value'
  | 'count_selected'
  | 'one_of'
  | 'combinations'
  | 'combine_mentions'
  | 'chaid_combine'
  | 'rebase_to_net'
  | 'date_period'
  | 'date_contrast'
  | 'date_shift';

export type VariableToolGroup = {
  label: string;
  tools: { value: VariableTool; label: string }[];
};

export const VARIABLE_TOOL_GROUPS: VariableToolGroup[] = [
  {
    label: 'Scale',
    tools: [
      { value: 'log', label: 'Log' },
      { value: 'sqrt', label: 'Square root' },
      { value: 'center', label: 'Centre' },
      { value: 'standardize', label: 'Z-score' },
      { value: 'rank', label: 'Rank' },
      { value: 'unit_interval', label: '0\u20131' },
      { value: 'case_shares', label: 'Share of total' },
    ],
  },
  {
    label: 'Clean',
    tools: [
      { value: 'set_missing', label: 'Set to missing' },
      { value: 'cap', label: 'Cap at a number' },
      { value: 'midpoints', label: 'From midpoints' },
    ],
  },
  {
    label: 'Answers',
    tools: [
      { value: 'top_k', label: 'Top box' },
      { value: 'bottom_k', label: 'Bottom box' },
      { value: 'first_value', label: 'First' },
      { value: 'last_value', label: 'Last' },
      { value: 'count_selected', label: 'Number picked' },
      { value: 'one_of', label: 'Which one' },
      { value: 'combinations', label: 'Combinations' },
      { value: 'combine_mentions', label: 'First with others' },
      { value: 'chaid_combine', label: 'Combine by pattern' },
      { value: 'rebase_to_net', label: 'Rebase to NET' },
    ],
  },
  {
    label: 'Dates',
    tools: [
      { value: 'date_period', label: 'Week, month, quarter, year' },
      { value: 'date_contrast', label: 'Compare periods' },
      { value: 'date_shift', label: 'Add time' },
    ],
  },
];

export type DateRangeDraft = { label: string; start: string; end: string };

export type VariableOptions = {
  scope: 'variable' | 'case';
  above: string;
  below: string;
  high: string;
  low: string;
  k: string;
  period: 'week' | 'month' | 'quarter' | 'year';
  weekStart: string;
  yearStartMonth: string;
  ranges: DateRangeDraft[];
  amount: string;
  unit: 'days' | 'weeks' | 'months' | 'years';
  timezone: string;
  name: string;
  /** Second question for CHAID category combining. */
  basedOn: string;
  chaidMode: 'any' | 'adjacent';
};

export const WEEK_STARTS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function defaultOptions(): VariableOptions {
  return {
    scope: 'variable',
    above: '',
    below: '',
    high: '',
    low: '',
    k: '2',
    period: 'month',
    weekStart: 'Monday',
    yearStartMonth: 'January',
    ranges: [
      { label: '', start: '', end: '' },
      { label: '', start: '', end: '' },
    ],
    amount: '',
    unit: 'days',
    timezone: '',
    name: '',
    basedOn: '',
    chaidMode: 'any',
  };
}

export type QuestionChoice = {
  name: string;
  label?: string | null;
  type?: string | null;
  measure?: string | null;
  role?: string | null;
  value_labels?: Record<string, string> | null;
};

/** One new variable from all the picked questions, or one for each picked question. */
export function makesOneVariable(tool: VariableTool): boolean {
  return [
    'first_value',
    'last_value',
    'count_selected',
    'one_of',
    'combinations',
    'chaid_combine',
  ].includes(tool);
}

const SINGLE_DATE_TOOLS: VariableTool[] = ['date_period', 'date_contrast', 'date_shift'];

export function isDateTool(tool: VariableTool): boolean {
  return SINGLE_DATE_TOOLS.includes(tool);
}

const NUMERIC_TOOLS: VariableTool[] = [
  'log',
  'sqrt',
  'center',
  'standardize',
  'rank',
  'unit_interval',
  'case_shares',
  'set_missing',
  'cap',
  'top_k',
  'bottom_k',
];

function isNumericQuestion(question: QuestionChoice): boolean {
  const type = String(question.type || '').toLowerCase();
  return (
    ['numeric', 'number', 'float', 'integer', 'double'].includes(type) ||
    String(question.measure || '').toLowerCase() === 'scale'
  );
}

function isDateQuestion(question: QuestionChoice): boolean {
  return /date|time/i.test(String(question.type || ''));
}

/**
 * Weights are not answers, so no tool takes them as input. A column listed twice is listed once
 * (names compare without case or surrounding spaces).
 */
export function usableQuestions(
  questions: QuestionChoice[],
  weightNames: string[] = []
): QuestionChoice[] {
  const weights = new Set(weightNames.map(name => name.trim().toLowerCase()));
  const seen = new Set<string>();
  const kept: QuestionChoice[] = [];
  for (const question of questions) {
    const key = question.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    if (String(question.role || '').toLowerCase() === 'weight' || weights.has(key)) continue;
    seen.add(key);
    kept.push(question);
  }
  return kept;
}

/** The questions a tool offers. A tool never offers an empty list: it falls back to every question. */
export function questionsFor(
  tool: VariableTool,
  allQuestions: QuestionChoice[],
  weightNames: string[] = []
): QuestionChoice[] {
  const questions = usableQuestions(allQuestions, weightNames);
  let narrowed: QuestionChoice[] = questions;
  if (isDateTool(tool)) narrowed = questions.filter(isDateQuestion);
  else if (NUMERIC_TOOLS.includes(tool)) {
    narrowed = questions.filter(
      question => isNumericQuestion(question) || Object.keys(question.value_labels || {}).length > 0
    );
  }
  return narrowed.length ? narrowed : questions;
}

export function questionLabel(question: QuestionChoice): string {
  const label = String(question.label || '').trim();
  return label || question.name.replace(/_/g, ' ');
}

/** What the list shows. Two questions with the same label also show their stored name. */
export function questionOptionLabels(questions: QuestionChoice[]): Record<string, string> {
  const counts = new Map<string, number>();
  for (const question of questions) {
    const key = questionLabel(question).toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const labels: Record<string, string> = {};
  for (const question of questions) {
    const label = questionLabel(question);
    labels[question.name] =
      (counts.get(label.toLowerCase()) || 0) > 1 ? `${label} (${question.name})` : label;
  }
  return labels;
}

function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** Why Add is not ready yet, in words. Empty when the request can be sent. */
export function newVariableProblem(
  tool: VariableTool,
  picked: string[],
  options: VariableOptions
): string {
  if (!picked.length)
    return isDateTool(tool) ? 'Pick a date question.' : 'Pick at least one question.';
  if (isDateTool(tool) && picked.length > 1 && tool !== 'date_period' && tool !== 'date_shift') {
    return 'Pick one date question.';
  }
  if (['center', 'standardize', 'rank', 'unit_interval'].includes(tool)) {
    if (options.scope === 'case' && picked.length < 2) {
      return 'Within each respondent needs two or more questions.';
    }
  }
  if (tool === 'set_missing') {
    const above = parseNumber(options.above);
    const below = parseNumber(options.below);
    if (options.above.trim() && above === null) return 'Above needs a number.';
    if (options.below.trim() && below === null) return 'Below needs a number.';
    if (above === null && below === null) return 'Enter a number to set above or below.';
  }
  if (tool === 'cap') {
    const high = parseNumber(options.high);
    const low = parseNumber(options.low);
    if (options.high.trim() && high === null) return 'The top limit needs a number.';
    if (options.low.trim() && low === null) return 'The bottom limit needs a number.';
    if (high === null && low === null) return 'Enter a number to cap at.';
    if (high !== null && low !== null && low > high)
      return 'The bottom limit is above the top limit.';
  }
  if (tool === 'top_k' || tool === 'bottom_k') {
    const k = parseNumber(options.k);
    if (k === null || !Number.isInteger(k) || k < 1)
      return 'How many answers needs a whole number.';
  }
  if (
    (tool === 'one_of' ||
      tool === 'combinations' ||
      tool === 'rebase_to_net' ||
      tool === 'combine_mentions') &&
    picked.length < 2
  ) {
    return 'Pick two or more questions.';
  }
  if (tool === 'chaid_combine') {
    if (picked.length !== 1) return 'Pick one question whose categories to combine.';
    if (!options.basedOn.trim()) return 'Pick a second question to base the combining on.';
    if (options.basedOn === picked[0]) {
      return 'The second question must be different from the first.';
    }
  }
  if (tool === 'date_contrast') {
    const used = options.ranges.filter(range => range.start || range.end);
    if (used.length < 2) return 'Give two date ranges to compare.';
    for (const range of used) {
      if (range.start && range.end && range.start > range.end) {
        return 'A range ends before it starts.';
      }
    }
    const names = used.map(range => range.label.trim().toLowerCase()).filter(Boolean);
    if (new Set(names).size !== names.length) return 'Two ranges have the same name.';
  }
  if (tool === 'date_shift') {
    const amount = parseNumber(options.amount);
    if (amount === null && !options.timezone.trim()) return 'Enter an amount or a time zone.';
    if (options.amount.trim() && amount === null) return 'The amount needs a number.';
    if (
      amount !== null &&
      (options.unit === 'months' || options.unit === 'years') &&
      !Number.isInteger(amount)
    ) {
      return `A number of ${options.unit} needs a whole number.`;
    }
  }
  return '';
}

export type NewVariableRequest = Record<string, unknown> & {
  operation: VariableTool;
  columns: string[];
};

/** The body for POST /datasets/{id}/create-variables. */
export function newVariableRequest(
  tool: VariableTool,
  picked: string[],
  options: VariableOptions
): NewVariableRequest {
  const body: NewVariableRequest = { operation: tool, columns: picked };
  if (['center', 'standardize', 'rank', 'unit_interval'].includes(tool)) {
    body.scope = options.scope;
  }
  if (tool === 'set_missing') {
    const above = parseNumber(options.above);
    const below = parseNumber(options.below);
    if (above !== null) body.above = above;
    if (below !== null) body.below = below;
  }
  if (tool === 'cap') {
    const high = parseNumber(options.high);
    const low = parseNumber(options.low);
    if (high !== null) body.high = high;
    if (low !== null) body.low = low;
  }
  if (tool === 'top_k' || tool === 'bottom_k') body.k = parseNumber(options.k);
  if (tool === 'date_period') {
    body.period = options.period;
    if (options.period === 'week') body.week_start = options.weekStart.toLowerCase();
    if (options.period === 'quarter' || options.period === 'year') {
      body.year_start_month = options.yearStartMonth.toLowerCase();
    }
  }
  if (tool === 'date_contrast') {
    body.ranges = options.ranges
      .filter(range => range.start || range.end)
      .map(range => ({
        ...(range.label.trim() ? { label: range.label.trim() } : {}),
        ...(range.start ? { start: range.start } : {}),
        ...(range.end ? { end: range.end } : {}),
      }));
  }
  if (tool === 'date_shift') {
    body.amount = parseNumber(options.amount) ?? 0;
    body.unit = options.unit;
    if (options.timezone.trim()) body.to_timezone = options.timezone.trim();
  }
  if (tool === 'chaid_combine') {
    body.based_on = options.basedOn;
    body.mode = options.chaidMode;
  }
  const name = options.name.trim();
  if (name && (makesOneVariable(tool) || picked.length === 1)) body.label = name;
  return body;
}

const SCALE_WORDS: Partial<Record<VariableTool, string>> = {
  log: 'log of',
  sqrt: 'square root of',
  center: 'centred',
  standardize: 'z-score',
  rank: 'rank',
  unit_interval: '0\u20131',
  case_shares: 'share of total',
};

function list(names: string[]): string {
  if (names.length <= 3) return names.join(', ');
  return `${names.length} questions`;
}

/** The labels this request will add, so a person sees them before pressing Add. */
export function previewLabels(
  tool: VariableTool,
  pickedLabels: string[],
  options: VariableOptions
): string[] {
  const name = options.name.trim();
  if (!pickedLabels.length) return [];
  if (makesOneVariable(tool)) {
    if (name) return [name];
    if (tool === 'chaid_combine') {
      return [`${pickedLabels[0] || 'Categories'} (combined by pattern)`];
    }
    const lead = {
      first_value: 'First answer across',
      last_value: 'Last answer across',
      count_selected: 'Number selected from',
      one_of: 'Which one of',
      combinations: 'Combinations of',
    }[tool as 'first_value'];
    return [`${lead} ${list(pickedLabels)}`];
  }
  if (tool === 'combine_mentions') {
    return [`Mentions from ${list(pickedLabels)}`];
  }
  return pickedLabels.map(label => {
    if (name && pickedLabels.length === 1) return name;
    if (tool === 'log') return `Log of ${label}`;
    if (tool === 'sqrt') return `Square root of ${label}`;
    if (
      tool === 'center' ||
      tool === 'standardize' ||
      tool === 'rank' ||
      tool === 'unit_interval'
    ) {
      const within = options.scope === 'case' ? ', within respondent' : '';
      return `${label} (${SCALE_WORDS[tool]}${within})`;
    }
    if (tool === 'case_shares') return `${label} (share of total)`;
    if (tool === 'set_missing') return `${label} (outliers removed)`;
    if (tool === 'cap') return `${label} (capped)`;
    if (tool === 'midpoints') return `${label} (midpoints)`;
    if (tool === 'rebase_to_net') return `${label} (rebased to NET)`;
    if (tool === 'top_k' || tool === 'bottom_k') {
      const k = parseNumber(options.k) ?? 2;
      const word = tool === 'top_k' ? 'top' : 'bottom';
      return k === 1 ? `${label} (${word} box)` : `${label} (${word} ${k} box)`;
    }
    if (tool === 'date_period') return `${label} (${options.period} start)`;
    if (tool === 'date_contrast') return `${label} (compared periods)`;
    return `${label} (shifted)`;
  });
}

export function addLabel(count: number, busy = false): string {
  if (busy) return 'Adding…';
  return count === 1 ? 'Add 1 variable' : `Add ${count} variables`;
}

export function addedNote(labels: string[]): string {
  if (labels.length === 1) return `Added \u2018${labels[0]}\u2019 as a new variable.`;
  return `Added ${labels.length} new variables.`;
}
