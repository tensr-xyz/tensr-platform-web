import { analysisDisplayName } from '@/lib/analysis-definitions';
import type { RecipeReferenceFile, RecipeTableDefaults, SavedRecipe } from '@/lib/api-client';

const PREP_STEP_LABELS: Record<string, string> = {
  weight: 'Weight',
  rake: 'Weight to targets',
  join: 'Join files',
  stack: 'Stack waves',
  filter: 'Filter',
  recode: 'Recode',
  derive: 'Derived question',
  clean: 'Clean data',
  report: 'Report',
};

const MAX_TABLE_DECIMALS = 3;

/** Keep the two table settings a recipe can carry. Anything else is dropped. */
export function normalizeTableDefaults(raw: unknown): RecipeTableDefaults {
  if (!raw || typeof raw !== 'object') return {};
  const row = raw as Record<string, unknown>;
  const out: RecipeTableDefaults = {};
  const places =
    typeof row.decimal_places === 'string' ? Number(row.decimal_places) : row.decimal_places;
  if (
    typeof places === 'number' &&
    Number.isInteger(places) &&
    places >= 0 &&
    places <= MAX_TABLE_DECIMALS
  ) {
    out.decimal_places = places;
  }
  if (row.show_bases === true) out.show_bases = true;
  return out;
}

/** The settings as one plain phrase for the editor and the chat ("whole numbers, bases shown"). */
export function tableDefaultsSummary(raw: unknown): string {
  const defaults = normalizeTableDefaults(raw);
  const parts: string[] = [];
  if (defaults.decimal_places !== undefined) {
    parts.push(
      defaults.decimal_places === 0
        ? 'whole numbers'
        : `${defaults.decimal_places} decimal place${defaults.decimal_places === 1 ? '' : 's'}`
    );
  }
  if (defaults.show_bases) parts.push('bases shown');
  return parts.join(', ');
}

/** Keep labelled reference rows only. Filename alone is enough for a label. */
export function normalizeRecipeReferenceFiles(raw: unknown): RecipeReferenceFile[] {
  if (!Array.isArray(raw)) return [];
  const out: RecipeReferenceFile[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const label =
      (typeof row.label === 'string' && row.label.trim()) ||
      (typeof row.filename === 'string' && row.filename.trim()) ||
      '';
    if (!label) continue;
    const next: RecipeReferenceFile = { label };
    if (typeof row.filename === 'string' && row.filename.trim()) {
      next.filename = row.filename.trim();
    }
    if (typeof row.dataset_id === 'string' && row.dataset_id.trim()) {
      next.dataset_id = row.dataset_id.trim();
    }
    if (typeof row.note === 'string' && row.note.trim()) {
      next.note = row.note.trim();
    }
    out.push(next);
  }
  return out;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const row = value as Record<string, unknown>;
    return `{${Object.keys(row)
      .sort()
      .map(key => `${JSON.stringify(key)}:${stableJson(row[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/**
 * Replayable steps from the saved runs of a chat. One question often saves the same
 * table twice (the weighted and the unweighted view, or a re-run). A step that repeats
 * an earlier one adds nothing when the recipe runs, so it is kept once.
 */
export function recipeOpsFromRuns(
  runs: Array<{ op?: string; body?: Record<string, unknown> } | null | undefined>
): Array<{
  op: 'analysis';
  analysis_type: string;
  input: 'survey';
  body: Record<string, unknown>;
}> {
  const seen = new Set<string>();
  const ops: ReturnType<typeof recipeOpsFromRuns> = [];
  for (const run of runs) {
    if (!run || !run.op) continue;
    const body = Object.fromEntries(
      Object.entries(run.body || {}).filter(([key]) => key !== 'dataset_id')
    );
    const key = `${run.op}:${stableJson(body)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    ops.push({ op: 'analysis', analysis_type: run.op, input: 'survey', body });
  }
  return ops;
}

function stepIsWeighted(step: Record<string, unknown>): boolean {
  const body =
    step.body && typeof step.body === 'object' ? (step.body as Record<string, unknown>) : {};
  const weight = body.weight_column ?? body.weight ?? step.weight_column;
  return typeof weight === 'string' && weight.trim().length > 0;
}

/** User-facing step lines for the recipe editor. Skips import; never shows codes. */
export function recipeStepLabels(ops: unknown): string[] {
  if (!Array.isArray(ops)) return [];
  const labels: string[] = [];
  const analyses = ops.filter(
    item =>
      item &&
      typeof item === 'object' &&
      String((item as Record<string, unknown>).op || '') === 'analysis'
  ) as Array<Record<string, unknown>>;
  const typeCounts = new Map<string, number>();
  for (const step of analyses) {
    const type = String(step.analysis_type || '');
    typeCounts.set(type, (typeCounts.get(type) || 0) + 1);
  }
  const mixedWeights = (type: string) =>
    new Set(analyses.filter(step => String(step.analysis_type || '') === type).map(stepIsWeighted))
      .size > 1;
  for (const item of ops) {
    if (!item || typeof item !== 'object') continue;
    const step = item as Record<string, unknown>;
    const op = String(step.op || '').trim();
    if (!op || op === 'import') continue;

    const titled =
      (typeof step.title === 'string' && step.title.trim()) ||
      (typeof step.label === 'string' && step.label.trim()) ||
      '';
    if (titled) {
      labels.push(titled);
      continue;
    }

    if (op === 'analysis') {
      const analysisType = String(step.analysis_type || '').trim();
      const name = analysisType ? analysisDisplayName(analysisType) : 'Analysis';
      // Two steps of one kind that differ only by weight need telling apart.
      const qualifier =
        (typeCounts.get(analysisType) || 0) > 1 && mixedWeights(analysisType)
          ? stepIsWeighted(step)
            ? ' (weighted)'
            : ' (unweighted)'
          : '';
      labels.push(`${name}${qualifier}`);
      continue;
    }

    if (op === 'weight') {
      const method = String(step.method || '').trim();
      labels.push(method === 'rake' ? PREP_STEP_LABELS.rake : PREP_STEP_LABELS.weight);
      continue;
    }

    labels.push(PREP_STEP_LABELS[op] || op.replace(/_/g, ' '));
  }
  return labels;
}

/** Plain text for a lead or report when a recipe carries standing instructions. */
export function standingInstructionsBlock(
  recipe: Pick<SavedRecipe, 'when_to_use' | 'instructions' | 'reference_files'> | null
): string {
  if (!recipe) return '';
  const parts: string[] = [];
  const when = (recipe.when_to_use || '').trim();
  if (when) parts.push(`When to use: ${when}`);
  const instructions = (recipe.instructions || '').trim();
  if (instructions) parts.push(instructions);
  const refs = normalizeRecipeReferenceFiles(recipe.reference_files);
  if (refs.length) {
    parts.push(`Reference files: ${refs.map(ref => ref.label).join(', ')}.`);
  }
  return parts.join('\n\n');
}

export type RecipeUsed = {
  recipe_id: string;
  version?: number;
  name: string;
  role?: 'house_style' | 'chosen' | string;
};

/** Lines under an answer saying which recipes the assistant followed. Labels only. */
export function recipesUsedLines(used: unknown): string[] {
  if (!Array.isArray(used)) return [];
  const lines: string[] = [];
  for (const item of used) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (!name) continue;
    lines.push(row.role === 'house_style' ? `House style: ${name}` : `Used recipe: ${name}`);
  }
  return lines;
}

/** What a recipe run asks the assistant once the steps have replayed on the open file. */
export function recipeRunMessage(name: string): string {
  const label = name.trim() || 'this recipe';
  return `Run “${label}” on this file and follow its instructions.`;
}

export type ComposerRecipe = { id: string; name: string; hint: string };

type PickableRecipe = {
  recipe_id?: string;
  name?: string;
  when_to_use?: string;
  description?: string;
  instructions?: string;
  ops?: unknown[];
  applies_as_house_style?: boolean;
  table_defaults?: RecipeTableDefaults;
};

/** A recipe the user can pick for one message: it has instructions, steps or table settings. */
function recipeHasWork(recipe: PickableRecipe): boolean {
  return (
    Boolean(recipe.instructions?.trim()) ||
    recipeStepLabels(recipe.ops).length > 0 ||
    Boolean(tableDefaultsSummary(recipe.table_defaults))
  );
}

export type ComposerStarter = {
  key?: string;
  name?: string;
  description?: string;
  when_to_use?: string;
};

/** Starter keys appear as ``starter:<key>`` until the team adds them as a saved recipe. */
export const STARTER_PICK_PREFIX = 'starter:';

/**
 * Built-in starters always offered in the composer, even before the /starters fetch
 * returns and even when none have been Added in the Recipes rail (TEN-139 C4).
 */
export const COMPOSER_STARTER_FALLBACKS: ComposerStarter[] = [
  {
    key: 'brand_funnel',
    name: 'Brand funnel and awareness',
    description: 'Awareness, consideration and preference for each brand.',
    when_to_use: 'Brand funnel, brand awareness, consideration or preference questions.',
  },
  {
    key: 'nps',
    name: 'Net Promoter Score',
    description: 'NPS overall and by the groups that matter.',
    when_to_use: 'Net Promoter Score (NPS) asks, or any 0 to 10 recommend question.',
  },
  {
    key: 'satisfaction_drivers',
    name: 'Satisfaction drivers',
    description: 'What moves overall satisfaction.',
    when_to_use: 'Satisfaction drivers, what drives satisfaction or loyalty.',
  },
  {
    key: 'tracker_wave_update',
    name: 'Tracker wave update',
    description: 'Refresh a tracker with the newest wave.',
    when_to_use: 'Tracker wave update: a new wave for a study that already has earlier waves.',
  },
  {
    key: 'outlier_conflict',
    name: 'Outlier and conflict detection',
    description: 'Find conflicting stories and unusual participants in interviews.',
    when_to_use:
      'Outlier and conflict detection across depth interviews, or when stories disagree.',
  },
  {
    key: 'jobs_to_be_done',
    name: 'Jobs to be done',
    description: 'What people are trying to get done, in their words.',
    when_to_use: 'Jobs to be done, JTBD, or what someone was trying to accomplish.',
  },
  {
    key: 'triggers_barriers',
    name: 'Triggers and barriers',
    description: 'What starts action and what gets in the way.',
    when_to_use: 'Triggers and barriers, motivators and blockers, or why people start or stop.',
  },
  {
    key: 'needs_occasions',
    name: 'Needs and occasions',
    description: 'Needs by the occasion or moment of use.',
    when_to_use: 'Needs and occasions, usage occasions, or needs mapped to moments of use.',
  },
  {
    key: 'typologies_personas',
    name: 'Typologies and personas',
    description: 'Group people into a few clear types from the interviews.',
    when_to_use: 'Typologies and personas, or segments from qualitative interviews.',
  },
];

export function starterPickId(key: string): string {
  return `${STARTER_PICK_PREFIX}${key.trim()}`;
}

export function starterKeyFromPickId(id: string | null | undefined): string | null {
  const raw = String(id || '').trim();
  if (!raw.startsWith(STARTER_PICK_PREFIX)) return null;
  const key = raw.slice(STARTER_PICK_PREFIX.length).trim();
  return key || null;
}

/** API starters win on the same key; fallbacks fill any gap so the picker never omits them. */
export function mergeComposerStarters(starters?: ComposerStarter[] | null): ComposerStarter[] {
  const byKey = new Map<string, ComposerStarter>();
  for (const row of COMPOSER_STARTER_FALLBACKS) {
    const key = row.key?.trim();
    if (key) byKey.set(key, row);
  }
  for (const row of starters || []) {
    const key = row.key?.trim();
    if (!key) continue;
    byKey.set(key, { ...byKey.get(key), ...row, key });
  }
  return [...byKey.values()];
}

/**
 * The recipes listed in the chat box menu. The house style is left out because it applies to
 * every message and is shown as its own pill. A recipe with nothing to follow is left out.
 * Starters that are not yet saved still appear (id ``starter:<key>``) so the picker lists them.
 */
export function composerRecipeOptions(
  recipes: PickableRecipe[] | null | undefined,
  starters?: ComposerStarter[] | null
): ComposerRecipe[] {
  const out: ComposerRecipe[] = [];
  const names = new Set<string>();
  for (const recipe of recipes || []) {
    const id = recipe.recipe_id?.trim();
    const name = recipe.name?.trim();
    if (!id || !name || recipe.applies_as_house_style || !recipeHasWork(recipe)) continue;
    names.add(name.toLowerCase());
    out.push({
      id,
      name,
      hint: recipe.when_to_use?.trim() || recipe.description?.trim() || '',
    });
  }
  for (const starter of mergeComposerStarters(starters)) {
    const key = starter.key?.trim();
    const name = starter.name?.trim();
    if (!key || !name || names.has(name.toLowerCase())) continue;
    out.push({
      id: starterPickId(key),
      name,
      hint: starter.when_to_use?.trim() || starter.description?.trim() || '',
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** The "Sent with this message" pills a recipe adds: the house style, then the picked recipe. */
export function recipeSentLabels(
  recipes: PickableRecipe[] | null | undefined,
  pickedId: string | null | undefined,
  starters?: ComposerStarter[] | null
): string[] {
  const labels: string[] = [];
  const house = (recipes || []).find(
    recipe => recipe.applies_as_house_style && recipe.name?.trim() && recipeHasWork(recipe)
  );
  if (house?.name) labels.push(`House style · ${house.name.trim()}`);
  const picked = composerRecipeOptions(recipes, starters).find(option => option.id === pickedId);
  if (picked) labels.push(`Recipe · ${picked.name}`);
  return labels;
}
