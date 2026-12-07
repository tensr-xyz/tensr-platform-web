/**
 * When project tabs may call /projects/{id}/tables or /overview.
 *
 * The API's named-id fast path needs dataset_ids. Hitting those routes with an
 * empty list while project files are still loading forces an owner-wide scan
 * and often a second named request once files arrive (TEN-55).
 *
 * null  — do not fetch yet (files unknown)
 * ''    — project settled with no files (plain path is fine)
 * "a,b" — named-id fast path
 */
export function namedProjectFileKey(
  fileIds: Iterable<string>,
  projectFilesSettled: boolean
): string | null {
  const ids = [...new Set([...fileIds].map(id => String(id || '').trim()).filter(Boolean))].sort();
  if (ids.length) return ids.join(',');
  if (projectFilesSettled) return '';
  return null;
}

/** True once namedProjectFileKey is non-null (fetch is allowed). */
export function projectFileListReady(
  fileIds: Iterable<string>,
  projectFilesSettled: boolean
): boolean {
  return namedProjectFileKey(fileIds, projectFilesSettled) !== null;
}
