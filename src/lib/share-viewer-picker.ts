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
  /**
   * Columns combined into one left-rail Groups list (market × role).
   * Empty = each filter stays its own control.
   */
  groupColumns: string[];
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
    groupColumns: [],
  };
}

const MAX_GROUP_COMBINATIONS = 80;

/** Cross-product Groups control from two or more picked filters (labels, never codes). */
export function buildCombinedGroupControl(
  options: PickerOptions,
  groupColumns: string[]
): Record<string, unknown> | null {
  const parts = groupColumns
    .map(column => options.filters.find(filter => filter.column === column))
    .filter((filter): filter is PickerFilter => Boolean(filter && filter.type !== 'date'));
  if (parts.length < 2) return null;
  const valueLists = parts.map(part => part.options.map(option => option.value).filter(Boolean));
  if (valueLists.some(list => !list.length)) return null;
  let combos: string[][] = [[]];
  for (const values of valueLists) {
    const next: string[][] = [];
    for (const prefix of combos) {
      for (const value of values) next.push([...prefix, value]);
    }
    combos = next;
    if (combos.length > MAX_GROUP_COMBINATIONS) {
      combos = combos.slice(0, MAX_GROUP_COMBINATIONS);
      break;
    }
  }
  const values: string[] = [];
  const value_labels: Record<string, string> = {};
  const option_filters: Record<string, { column: string; op: string; value: string }[]> = {};
  for (const combo of combos) {
    if (combo.length !== parts.length) continue;
    const code = combo.join('|');
    const label = combo
      .map((value, index) => {
        const match = parts[index]?.options.find(option => option.value === value);
        return match?.label || value;
      })
      .join(' ')
      .trim();
    if (!label) continue;
    values.push(code);
    value_labels[code] = label;
    option_filters[code] = combo.map((value, index) => ({
      column: parts[index]!.column,
      op: 'equals',
      value,
    }));
  }
  if (!values.length) return null;
  return {
    id: 'groups',
    type: 'dropdown',
    label: 'Groups',
    values,
    value_labels,
    option_filters,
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
  const groupColumns: string[] = [];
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
    const optionFilters = item.option_filters || item.optionFilters;
    if (optionFilters && typeof optionFilters === 'object' && !Array.isArray(optionFilters)) {
      const first = Object.values(optionFilters as Record<string, unknown>).find(
        clauses => Array.isArray(clauses) && clauses.length
      ) as { column?: string }[] | undefined;
      if (Array.isArray(first)) {
        for (const clause of first) {
          const column = text(clause?.column);
          if (column && !groupColumns.includes(column)) groupColumns.push(column);
        }
      }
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
  if (groupColumns.length >= 2) {
    selection.groupColumns = groupColumns;
    for (const column of groupColumns) {
      if (!selection.filters[column]) {
        selection.filters[column] = { column, type: 'dropdown' };
      }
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

/** Non-date filter columns currently ticked (order follows the options list). */
export function pickedChoiceColumns(options: PickerOptions, selection: PickerSelection): string[] {
  return options.filters
    .filter(filter => filter.type !== 'date' && Boolean(selection.filters[filter.column]))
    .map(filter => filter.column);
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
  const groupColumns = Array.isArray(selection.groupColumns) ? selection.groupColumns : [];
  const groupSet = new Set(groupColumns.map(text).filter(Boolean));
  const combined =
    groupSet.size >= 2
      ? buildCombinedGroupControl(
          options,
          groupColumns.filter(column => Boolean(selection.filters[column]))
        )
      : null;
  if (combined) {
    const before = saved.get('groups') || saved.get('__groups__');
    out.push({
      ...(before && text(before.id) ? { id: text(before.id) } : { id: 'groups' }),
      ...combined,
    });
  }
  for (const filter of options.filters) {
    const pick = selection.filters[filter.column];
    if (!pick) continue;
    // Combined into the Groups rail — do not also offer as a separate chip.
    if (combined && groupSet.has(filter.column)) continue;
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
