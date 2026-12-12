/** Tables → select category cells → Filter (TEN-161 C8). */

export type SelectedCategoryCell = {
  /** Stub / question column name. */
  column: string;
  /** Answer label the user sees (never a code). */
  label: string;
};

let selectedCategories: SelectedCategoryCell[] = [];
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

/** Remember a clicked value cell. Same stub accumulates; a new stub replaces. */
export function rememberSelectedCategory(
  cell: SelectedCategoryCell | null
): SelectedCategoryCell[] {
  if (!cell?.column || !cell?.label) {
    selectedCategories = [];
    notify();
    return selectedCategories;
  }
  const next = { column: cell.column, label: cell.label };
  if (selectedCategories.length && selectedCategories[0].column !== next.column) {
    selectedCategories = [next];
  } else if (!selectedCategories.some(item => item.label === next.label)) {
    selectedCategories = [...selectedCategories, next];
  }
  notify();
  return selectedCategories;
}

export function clearSelectedCategories(): void {
  selectedCategories = [];
  notify();
}

export function getSelectedCategories(): SelectedCategoryCell[] {
  return selectedCategories;
}

export function subscribeSelectedCategories(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Collect unique answer labels from selected value rows on one stub. */
export function answersFromSelectedCategories(
  cells: SelectedCategoryCell[]
): { column: string; answers: string[] } | null {
  const usable = cells
    .map(cell => ({
      column: String(cell.column || '').trim(),
      label: String(cell.label || '').trim(),
    }))
    .filter(cell => cell.column && cell.label);
  if (!usable.length) return null;
  const column = usable[0].column;
  if (usable.some(cell => cell.column !== column)) {
    return null;
  }
  const answers = Array.from(new Set(usable.map(cell => cell.label)));
  return { column, answers };
}

export function filterFromSelectedPath(datasetId: string): string {
  return `/datasets/${datasetId}/filter-from-answers`;
}
