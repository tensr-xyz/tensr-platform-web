/** Responses column menu: hide/unhide + drag reorder (Paper TEN-161 artboard). */

export type ResponsesVisibilityColumn = {
  name: string;
  label?: string | null;
  role?: string | null;
  user_hidden?: boolean | null;
};

/** True when the user hid this question from pickers and Tables. */
export function isUserHiddenColumn(column: ResponsesVisibilityColumn | null | undefined): boolean {
  if (!column) return false;
  if (column.user_hidden) return true;
  // Persist path always sets both; accept role=helper + prior local hide by name.
  return false;
}

/** Sheet headers omit user-hidden questions; system helpers without user_hidden stay. */
export function sheetColumnsWithoutUserHidden<T extends ResponsesVisibilityColumn>(
  columns: T[]
): T[] {
  return columns.filter(column => !isUserHiddenColumn(column));
}

/** Questions the Filter by question picker may offer. A hidden question stays out. */
export function filterByQuestionOptions(
  columns: ResponsesVisibilityColumn[],
  currentName: string
): { value: string; label: string }[] {
  return columns
    .filter(column => column.name && column.name !== currentName && !isUserHiddenColumn(column))
    .map(column => ({
      value: column.name,
      label: String(column.label || column.name),
    }));
}

/** Labels that should leave stub/banner pickers after a hide. */
export function pickerExcludesUserHidden(
  columns: ResponsesVisibilityColumn[],
  pickerNames: string[]
): string[] {
  const blocked = new Set(
    columns.filter(isUserHiddenColumn).flatMap(column => {
      const names = [column.name, String(column.label || '').trim()].filter(Boolean);
      return names;
    })
  );
  return pickerNames.filter(name => !blocked.has(name));
}

/**
 * Drag a column header onto another: remove `fromName`, insert it before `toName`.
 * Returns null when the drop is a no-op or a name is missing.
 */
export function columnOrderAfterDrag(
  order: string[],
  fromName: string,
  toName: string
): string[] | null {
  const from = String(fromName || '');
  const to = String(toName || '');
  if (!from || !to || from === to) return null;
  const next = order.map(String);
  const fromIndex = next.indexOf(from);
  const toIndex = next.indexOf(to);
  if (fromIndex < 0 || toIndex < 0) return null;
  next.splice(fromIndex, 1);
  const insertAt = next.indexOf(to);
  if (insertAt < 0) return null;
  next.splice(insertAt, 0, from);
  if (next.every((name, index) => name === order[index])) return null;
  return next;
}

export function hideQuestionsPath(datasetId: string): string {
  return `/datasets/${datasetId}/hide-questions`;
}

export function reorderVariablesPath(datasetId: string): string {
  return `/datasets/${datasetId}/reorder-variables`;
}

export function hideQuestionsBody(column: string): Record<string, unknown> {
  return { columns: [column] };
}

export function unhideAllBody(): Record<string, unknown> {
  return { unhide_all: true };
}

export function reorderOrderBody(columns: string[]): Record<string, unknown> {
  return { move: 'order', columns };
}
