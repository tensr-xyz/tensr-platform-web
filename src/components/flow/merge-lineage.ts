import type { SourceFile } from '@/components/flow/sources-screen';

/**
 * Lineage for a merged working version on Sources (Paper "TEN-257 · Sources · Merged source
 * lineage"): which files it was made from, how, and whether the rows add up.
 */

export type MergeKind = 'stack' | 'join';

export type LineagePart = { name: string; rows: number | null };

export type MergeLineage = {
  kind: MergeKind;
  /** "Stacked from 2 files" / "Joined from 2 files". */
  how: string;
  parts: LineagePart[];
  /** "200 + 200 = 400 rows", only for a stack whose parts add up to the result. */
  sumText: string | null;
};

const STACK_OPERATIONS = new Set(['fuse_waves', 'stack', 'stack_files', 'wave_stack']);
const JOIN_OPERATIONS = new Set(['merge_datasets', 'join', 'join_files']);

function cleanNames(file: SourceFile): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of file.source_filenames || []) {
    const name = String(raw || '').trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

/** How a file was merged, or null when it is not a merge of several files. */
export function mergeKind(file: SourceFile): MergeKind | null {
  const operation = String(file.producing_operation || '').toLowerCase();
  const label = String(file.lineage_label || '').toLowerCase();
  if (STACK_OPERATIONS.has(operation) || /\b(stack|stacked|wave stack)\b/.test(label)) {
    return 'stack';
  }
  if (JOIN_OPERATIONS.has(operation) || /\b(join|joined|merge|merged)\b/.test(label)) {
    return 'join';
  }
  return null;
}

/**
 * A file belongs under Working versions when Tensr made it: it names a parent, or it is a stack,
 * join or merge of two or more files (a merge may carry no single parent).
 */
export function isWorkingVersion(file: SourceFile): boolean {
  if (file.parent_dataset_id) return true;
  if (mergeKind(file) && cleanNames(file).length >= 2) return true;
  return mergeKind(file) !== null && Boolean(file.origin_dataset_id);
}

function sameName(left: string, right: string): boolean {
  const strip = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/\.[a-z0-9]{2,5}$/, '');
  return strip(left) === strip(right);
}

function plural(count: number): string {
  return count === 1 ? '1 file' : `${count} files`;
}

/** The originals under a merged file, with the rows each had. Null for anything not merged. */
export function mergeLineage(file: SourceFile, uploads: SourceFile[]): MergeLineage | null {
  const kind = mergeKind(file);
  const names = cleanNames(file);
  if (!kind || names.length < 2) return null;
  const used = new Set<number>();
  const parts: LineagePart[] = names.map(name => {
    const index = uploads.findIndex(
      (row, at) =>
        !used.has(at) &&
        [row.original_filename, ...(row.source_filenames || [])].some(
          candidate => candidate && sameName(String(candidate), name)
        )
    );
    if (index < 0) return { name, rows: null };
    used.add(index);
    const rows = uploads[index].n_rows;
    return { name, rows: typeof rows === 'number' && rows > 0 ? rows : null };
  });
  let sumText: string | null = null;
  const total = file.n_rows;
  if (kind === 'stack' && typeof total === 'number' && parts.every(part => part.rows !== null)) {
    const sum = parts.reduce((all, part) => all + (part.rows || 0), 0);
    if (sum === total) {
      const fmt = (value: number) => value.toLocaleString('en-US');
      sumText = `${parts.map(part => fmt(part.rows || 0)).join(' + ')} = ${fmt(total)} rows`;
    }
  }
  return {
    kind,
    how: `${kind === 'stack' ? 'Stacked' : 'Joined'} from ${plural(parts.length)}`,
    parts,
    sumText,
  };
}
