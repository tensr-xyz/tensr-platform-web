/** Which saved version of a project's file is current, and how versions fold into waves (TEN-163). */

export type VersionRow = {
  dataset_id?: string;
  id?: string;
  origin_dataset_id?: string | null;
  parent_dataset_id?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
};

export function versionRowId(row: VersionRow): string {
  return row.dataset_id || row.id || '';
}

/**
 * The project's current version. The project's own active id wins even when the file list has
 * not caught up with a version that was just saved. Without an active id, the first file.
 */
export function currentVersionId(activeId: string | null | undefined, files: VersionRow[]): string {
  const named = String(activeId || '').trim();
  if (named) return named;
  return files[0] ? versionRowId(files[0]) : '';
}

/**
 * Tables File / Check-someone-else's-tables id for the open project (TEN-155 C1).
 * A leftover File-picker id from another project is ignored; the in-use / active
 * id still wins when the list has not caught up (TEN-303 just-saved).
 */
export function projectScopedVersionId(
  chosen: string | null | undefined,
  files: VersionRow[],
  activeId?: string | null
): string {
  const listed = new Set(
    files.map(row => versionRowId(row)).filter(id => Boolean(String(id || '').trim()))
  );
  const pick = String(chosen || '').trim();
  if (pick && listed.has(pick)) return pick;
  return currentVersionId(activeId, files);
}

/**
 * The project list with one project's current version set. Used when Undo puts an earlier
 * version back: every screen reads the current version from here, so it must move at once,
 * before the project is read again. Other projects, and the same list when nothing changes,
 * come back as they were.
 */
export function withCurrentVersion<T extends { id: string; active_dataset_id?: string | null }>(
  projects: T[],
  projectId: string,
  datasetId: string
): T[] {
  const target = datasetId.trim();
  if (!projectId || !target) return projects;
  const needsChange = projects.some(
    item => item.id === projectId && String(item.active_dataset_id || '') !== target
  );
  if (!needsChange) return projects;
  return projects.map(item =>
    item.id === projectId ? { ...item, active_dataset_id: target } : item
  );
}

/**
 * The row for the current version. A version the list does not hold yet is stood in for by a
 * bare row, so a screen reads the new file rather than quietly showing an older one.
 */
export function currentVersionRow<T extends VersionRow>(
  activeId: string | null | undefined,
  files: T[]
): T | undefined {
  const id = currentVersionId(activeId, files);
  if (!id) return undefined;
  return files.find(row => versionRowId(row) === id) || ({ dataset_id: id } as T);
}

function lineageKey(row: VersionRow, byId: Map<string, VersionRow>): string {
  if (row.origin_dataset_id) return String(row.origin_dataset_id);
  let walk: VersionRow = row;
  const seen = new Set<string>();
  while (walk.parent_dataset_id && !seen.has(versionRowId(walk))) {
    seen.add(versionRowId(walk));
    const parent = byId.get(String(walk.parent_dataset_id));
    if (!parent) return String(walk.parent_dataset_id);
    walk = parent;
  }
  return versionRowId(walk);
}

function newer(left: VersionRow, right: VersionRow): boolean {
  return (
    String(left.updated_at || left.created_at || '') >
    String(right.updated_at || right.created_at || '')
  );
}

/**
 * One entry per file lineage. Saving labels or answers makes a new version of the same file, and
 * Undo leaves that version behind, so neither adds a wave. The entry is the current version when
 * the lineage holds it, otherwise its newest version.
 */
export function waveEntries<T extends VersionRow>(files: T[], currentId: string): T[] {
  const byId = new Map(files.map(row => [versionRowId(row), row]));
  const order: string[] = [];
  const chosen = new Map<string, T>();
  for (const row of files) {
    const key = lineageKey(row, byId);
    const held = chosen.get(key);
    if (!held) {
      order.push(key);
      chosen.set(key, row);
      continue;
    }
    if (versionRowId(held) === currentId) continue;
    if (versionRowId(row) === currentId || newer(row, held)) chosen.set(key, row);
  }
  return order.map(key => chosen.get(key) as T);
}
