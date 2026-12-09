/**
 * The owner's picker for what viewers of a published link can change (TEN-152).
 * Options come from the API (`viewer-control-options`); the picks go back as
 * controls on the share. Everything here is labels: no field names reach a reader.
 */

export type PickerOption = { value: string; label: string };

/** How a viewer picks an answer. Buttons, tabs and slider take one answer at a time. */
export type ChoiceStyle = 'dropdown' | 'listbox' | 'buttons' | 'tabs' | 'slider' | 'visualization';

const CHOICE_STYLES: readonly string[] = [
  'dropdown',
  'listbox',
  'buttons',
  'tabs',
  'slider',
  'visualization',
];

export function choiceStyleOf(kind: unknown): ChoiceStyle {
  const value = String(kind ?? '').trim();
  return CHOICE_STYLES.includes(value) ? (value as ChoiceStyle) : 'dropdown';
}

export type PickerFilter = {
  column: string;
  label: string;
  /** What the API suggests: a small set is a drop-down, a longer one a list box. */
  type: ChoiceStyle | 'date';
  options: PickerOption[];
  optionCount: number;
};

export type PickerWeight = { column: string; label: string };

export type PickerOptions = {
  datasetId: string | null;
  filters: PickerFilter[];
  weights: PickerWeight[];
};

export type FilterPick = {
  column: string;
  type: ChoiceStyle | 'date';
  /** Hidden in view mode (still on the share for explore / owner). */
  hideFromViewers?: boolean;
};

export type PickerSelection = {
  /** Picked filters by column. */
  filters: Record<string, FilterPick>;
  weighting: boolean;
  /** Explore mode: hide chosen columns from the public filter list. */
  exploreMode: boolean;
  /** Columns hidden when explore mode is on (labels resolved from options). */
  exploreHiddenColumns: string[];
  /**
   * Column the viewer may swap (variable control). Empty = off.
   * Alternatives are every other offered filter column.
   */
  variableSwapColumn: string;
};

/** Value stored on the share for "no weighting". The API labels it Unweighted. */
export const UNWEIGHTED_CHOICE = 'none';

const CHOICE_TYPES = ['dropdown', 'listbox'] as const;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

export function normalizePickerOptions(raw: unknown): PickerOptions {
  const body = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const filters: PickerFilter[] = [];
  for (const row of Array.isArray(body.filters) ? body.filters : []) {
    if (!row || typeof row !== 'object') continue;
    const item = row as Record<string, unknown>;
    const column = text(item.column);
    if (!column) continue;
    const kind = text(item.type);
    const type = kind === 'date' ? 'date' : choiceStyleOf(kind);
    const options: PickerOption[] = [];
    for (const option of Array.isArray(item.options) ? item.options : []) {
      if (!option || typeof option !== 'object') continue;
      const value = text((option as Record<string, unknown>).value);
      if (!value) continue;
      options.push({ value, label: text((option as Record<string, unknown>).label) || value });
    }
    const count = Number(item.option_count);
    filters.push({
      column,
      label: text(item.label) || column,
      type,
      options,
      optionCount: Number.isFinite(count) && count > 0 ? count : options.length,
    });
  }
  const weights: PickerWeight[] = [];
  for (const row of Array.isArray(body.weights) ? body.weights : []) {
    if (!row || typeof row !== 'object') continue;
    const item = row as Record<string, unknown>;
    const column = text(item.column);
    if (column) weights.push({ column, label: text(item.label) || column });
  }
  return { datasetId: text(body.dataset_id) || null, filters, weights };
}

export function emptyPickerSelection(): PickerSelection {
  return {
    filters: {},
    weighting: false,
    exploreMode: false,
    exploreHiddenColumns: [],
    variableSwapColumn: '',
  };
}

/** The picks already on a share, read back from its saved controls. */
export function selectionFromControls(
  controls: unknown,
  config?: { exploreMode?: boolean; exploreHiddenColumns?: unknown }
): PickerSelection {
  const selection = emptyPickerSelection();
  if (config?.exploreMode) selection.exploreMode = true;
  if (Array.isArray(config?.exploreHiddenColumns)) {
    selection.exploreHiddenColumns = config.exploreHiddenColumns
      .map(column => text(column))
      .filter(Boolean);
  }
  if (!Array.isArray(controls)) return selection;
  for (const row of controls) {
    if (!row || typeof row !== 'object') continue;
    const item = row as Record<string, unknown>;
    const type = text(item.type);
    if (type === 'weight') {
      selection.weighting = true;
      continue;
    }
    if (type === 'variable' || type === 'variable_swap') {
      selection.variableSwapColumn = text(item.column);
      continue;
    }
    const column = text(item.column);
    if (!column) continue;
    const hideFromViewers = Boolean(item.hide_from_viewers || item.hideFromViewers);
    if (type === 'date') {
      selection.filters[column] = { column, type, hideFromViewers };
    } else if (CHOICE_STYLES.includes(type)) {
      selection.filters[column] = {
        column,
        type: choiceStyleOf(type),
        hideFromViewers,
      };
    }
  }
  return selection;
}

/** A filter's choices in one line: "8 answers · Scotland, London, North East and 5 more". */
export function filterSummary(filter: PickerFilter, shown = 3): string {
  if (filter.type === 'date') return 'Date range';
  const total = Math.max(filter.optionCount, filter.options.length);
  const noun = total === 1 ? '1 answer' : `${total} answers`;
  const names = filter.options.slice(0, shown).map(option => option.label);
  if (!names.length) return noun;
  const more = total - names.length;
  const list = more > 0 ? `${names.join(', ')} and ${more} more` : names.join(', ');
  return `${noun} · ${list}`;
}

export function weightingSummary(weights: PickerWeight[]): string {
  const names = weights.map(weight => weight.label);
  if (!names.length) return 'This file has no weight to switch between';
  const all = [...names, 'Unweighted'];
  const head = all.slice(0, -1).join(', ');
  return `They choose between ${head} and ${all[all.length - 1]}`;
}

/** Controls to save on the share: only what the owner ticked, in the list's order. */
export function controlsFromSelection(
  options: PickerOptions,
  selection: PickerSelection,
  existing: unknown = []
): Array<Record<string, unknown>> {
  const saved = new Map<string, Record<string, unknown>>();
  for (const row of Array.isArray(existing) ? existing : []) {
    if (!row || typeof row !== 'object') continue;
    const item = row as Record<string, unknown>;
    const kind = text(item.type);
    const key =
      kind === 'weight'
        ? '__weight__'
        : kind === 'variable' || kind === 'variable_swap'
          ? '__variable__'
          : text(item.column);
    if (key) saved.set(key, item);
  }
  const out: Array<Record<string, unknown>> = [];
  for (const filter of options.filters) {
    const pick = selection.filters[filter.column];
    if (!pick) continue;
    const before = saved.get(filter.column);
    const type = filter.type === 'date' ? 'date' : choiceStyleOf(pick.type);
    const control: Record<string, unknown> = {
      ...(before && text(before.id) ? { id: text(before.id) } : {}),
      type,
      column: filter.column,
      label: filter.label,
      hide_from_viewers: Boolean(pick.hideFromViewers),
    };
    if (type !== 'date') {
      control.values = filter.options.map(option => option.value);
      control.value_labels = Object.fromEntries(
        filter.options.map(option => [option.value, option.label])
      );
    }
    out.push(control);
  }
  if (selection.weighting && options.weights.length) {
    const before = saved.get('__weight__');
    out.push({
      ...(before && text(before.id) ? { id: text(before.id) } : {}),
      type: 'weight',
      label: 'Weighting',
      values: [...options.weights.map(weight => weight.column), UNWEIGHTED_CHOICE],
      value_labels: Object.fromEntries(
        options.weights.map(weight => [weight.column, weight.label])
      ),
    });
  }
  const swapColumn = text(selection.variableSwapColumn);
  if (swapColumn) {
    const base = options.filters.find(filter => filter.column === swapColumn);
    const alternatives = options.filters.filter(
      filter => filter.column !== swapColumn && filter.type !== 'date'
    );
    if (base && alternatives.length) {
      const before = saved.get('__variable__');
      const values = [swapColumn, ...alternatives.map(filter => filter.column)];
      out.push({
        ...(before && text(before.id) ? { id: text(before.id) } : {}),
        type: 'variable',
        column: swapColumn,
        label: `Show · ${base.label}`,
        values,
        value_labels: Object.fromEntries(
          values.map(column => {
            const match = options.filters.find(filter => filter.column === column);
            return [column, match?.label || column];
          })
        ),
      });
    }
  }
  return out;
}

/** Explore fields to PATCH with the controls. */
export function exploreConfigFromSelection(selection: PickerSelection): {
  explore_mode: boolean;
  explore_hidden_columns: string[];
} {
  return {
    explore_mode: Boolean(selection.exploreMode),
    explore_hidden_columns: selection.exploreMode
      ? selection.exploreHiddenColumns.map(text).filter(Boolean)
      : [],
  };
}

/** "3 filters on the link" for the footer. Weighting counts as one. */
export function pickedCountLabel(options: PickerOptions, selection: PickerSelection): string {
  const count = controlsFromSelection(options, selection).length;
  if (!count) return 'No filters on the link.';
  return `${count === 1 ? '1 filter' : `${count} filters`} on the link.`;
}

export function isChoiceType(type: string): type is (typeof CHOICE_TYPES)[number] {
  return (CHOICE_TYPES as readonly string[]).includes(type);
}
