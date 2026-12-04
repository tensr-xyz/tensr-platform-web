/**
 * Cross-language stacks (Paper "TEN-257 · Sources · Stack, matched questions in other languages"):
 * a question that matches by name but is worded differently in each file shows its wording per
 * file, the first file's (the project language) leading, and its answer labels side by side.
 */

export type WordingColumn = {
  name: string;
  label?: string | null;
  value_labels?: Record<string, string>;
};

export type FileWording = { fileId: string; fileName: string; text: string };

export type LabelPair = { code: string; labels: FileWording[] };

const fold = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

const ownColumn = (columns: WordingColumn[] | undefined, name: string) =>
  (columns || []).find(column => column.name === name);

/**
 * How the question is worded in each file, or null when it reads the same everywhere (or only
 * one file words it). The first picked file leads.
 */
export function questionWording(
  column: string,
  picked: string[],
  columnsById: Record<string, WordingColumn[] | undefined>,
  nameOf: (fileId: string) => string
): FileWording[] | null {
  const found: FileWording[] = [];
  for (const fileId of picked) {
    const text = String(ownColumn(columnsById[fileId], column)?.label || '').trim();
    if (text && text !== column) found.push({ fileId, fileName: nameOf(fileId), text });
  }
  if (found.length < 2) return null;
  return new Set(found.map(item => fold(item.text))).size > 1 ? found : null;
}

/**
 * Answer labels per code where files word them differently, codes in order, at most `limit`.
 * Empty when the labels agree.
 */
export function labelPairs(
  column: string,
  picked: string[],
  columnsById: Record<string, WordingColumn[] | undefined>,
  nameOf: (fileId: string) => string,
  limit = 8
): LabelPair[] {
  const codes = new Set<string>();
  for (const fileId of picked) {
    for (const code of Object.keys(ownColumn(columnsById[fileId], column)?.value_labels || {})) {
      codes.add(code);
    }
  }
  const ordered = [...codes].sort((left, right) => {
    const a = Number(left);
    const b = Number(right);
    return Number.isFinite(a) && Number.isFinite(b) ? a - b : left.localeCompare(right);
  });
  const pairs: LabelPair[] = [];
  for (const code of ordered) {
    const labels: FileWording[] = [];
    for (const fileId of picked) {
      const text = String(
        ownColumn(columnsById[fileId], column)?.value_labels?.[code] || ''
      ).trim();
      if (text) labels.push({ fileId, fileName: nameOf(fileId), text });
    }
    if (labels.length >= 2 && new Set(labels.map(item => fold(item.text))).size > 1) {
      pairs.push({ code, labels });
    }
  }
  return pairs.slice(0, limit);
}

/** Matched columns whose wording or answer labels differ between files, for the pairs toggle. */
export function wordingRowIds(
  rows: { id: string; left: string; right: string; kind: string }[],
  picked: string[],
  columnsById: Record<string, WordingColumn[] | undefined>,
  nameOf: (fileId: string) => string
): Set<string> {
  const ids = new Set<string>();
  for (const row of rows) {
    if (row.kind !== 'matched' || row.left !== row.right) continue;
    if (
      questionWording(row.left, picked, columnsById, nameOf) ||
      labelPairs(row.left, picked, columnsById, nameOf, 1).length
    ) {
      ids.add(row.id);
    }
  }
  return ids;
}
