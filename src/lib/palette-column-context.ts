import { isTableTextCategorical } from '@/lib/flow-columns';
import { labelledMeasure } from '@/lib/measure-level';

/**
 * Column the Responses sheet has in focus. ⌘K reads this for type-fit suggestions.
 * Labels only — never codes or machine column names in user-facing copy.
 */

/**
 * numeric: a scale (age, spend). ordinal: an ordered rating (agree → disagree).
 * categorical: unordered categories (region, gender), including multi-response sets.
 */
export type PaletteColumnKind = 'numeric' | 'ordinal' | 'categorical' | 'text' | 'unknown';

/** The column metadata the kind is read from. Same fields the Responses sheet already holds. */
export type PaletteColumnLike = {
  type?: string | null;
  measure?: string | null;
  value_labels?: Record<string, string> | null;
  labels?: Record<string, string> | null;
  n_unique?: number | null;
  n_rows?: number | null;
  multi_response?: boolean;
  coded_multi?: boolean;
};

export type PaletteColumnContext = {
  /** Human-readable variable / question label. */
  label: string;
  kind: PaletteColumnKind;
};

let current: PaletteColumnContext | null = null;
const listeners = new Set<() => void>();

export function getPaletteColumnContext(): PaletteColumnContext | null {
  return current;
}

export function setPaletteColumnContext(next: PaletteColumnContext | null): void {
  const same =
    (current == null && next == null) ||
    (current != null && next != null && current.label === next.label && current.kind === next.kind);
  if (same) return;
  current = next;
  listeners.forEach(listener => listener());
}

export function subscribePaletteColumnContext(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Map sheet / metadata type strings onto the suggestion kinds. */
export function paletteColumnKindFromType(type: string | null | undefined): PaletteColumnKind {
  const folded = String(type || '')
    .trim()
    .toLowerCase();
  if (!folded) return 'unknown';
  if (['numeric', 'number', 'float', 'integer', 'double', 'int', 'continuous'].includes(folded)) {
    return 'numeric';
  }
  if (['text', 'string', 'open', 'open_end', 'open-end', 'verbatim'].includes(folded)) {
    return 'text';
  }
  if (
    [
      'categorical',
      'category',
      'nominal',
      'ordinal',
      'factor',
      'boolean',
      'bool',
      'binary',
      'single',
      'multiple',
    ].includes(folded)
  ) {
    return 'categorical';
  }
  return 'unknown';
}

const TEXT_TYPES = new Set(['text', 'open', 'open_end', 'open-end', 'verbatim']);

/**
 * Kind of a column from everything the sheet knows about it, not the storage type alone.
 * A coded question (numbers with value labels, or a measure of nominal) is categorical even
 * when it is stored as a number; an ordered label set or an ordinal measure reads as a rating.
 */
export function paletteColumnKindFromColumn(
  column: PaletteColumnLike | null | undefined
): PaletteColumnKind {
  if (!column) return 'unknown';
  const type = String(column.type || '')
    .trim()
    .toLowerCase();
  if (TEXT_TYPES.has(type)) return 'text';
  if (column.multi_response || column.coded_multi) return 'categorical';

  const measure = String(column.measure || '')
    .trim()
    .toLowerCase();
  if (measure === 'nominal') return 'categorical';
  if (measure === 'ordinal') return 'ordinal';
  if (measure === 'scale') return 'numeric';

  const labels = column.value_labels || column.labels || {};
  if (Object.keys(labels).length > 0) {
    return labelledMeasure(labels) === 'ordinal' ? 'ordinal' : 'categorical';
  }

  if (type === 'string') {
    const nUnique = Number(column.n_unique);
    if (!Number.isFinite(nUnique) || nUnique < 1) return 'text';
    return isTableTextCategorical({ ...column, type: 'string' }) ? 'categorical' : 'text';
  }
  return paletteColumnKindFromType(type);
}
