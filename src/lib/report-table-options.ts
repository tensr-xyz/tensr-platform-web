/** The saved tables the Report's table picker offers, one entry per table. */

export type SavedTableOption = { value: string; label: string };

/**
 * One option per saved table. A table carried to a later version keeps its id, so it is listed
 * once, from the first version that holds it. Hidden and parked tables are left out. The label
 * is the table number and name, never the id.
 */
export function savedTableOptions(
  specs: ReadonlyArray<Record<string, unknown> | null | undefined> | null | undefined
): SavedTableOption[] {
  const seen = new Set<string>();
  const out: SavedTableOption[] = [];
  for (const spec of specs || []) {
    if (!spec || typeof spec !== 'object') continue;
    const id = String(spec.spec_id || spec.id || '').trim();
    if (!id || seen.has(id) || spec.hidden || spec.parked) continue;
    seen.add(id);
    const number = Number(spec.number ?? spec.table_number);
    const name = String(spec.label || spec.name || '').trim() || 'Untitled table';
    out.push({
      value: id,
      label: Number.isFinite(number) && number > 0 ? `T${number} · ${name}` : name,
    });
  }
  return out;
}

/** Where a file's saved tables are listed. `acrossVersions` adds tables saved on other versions. */
export function tableListPath(
  datasetId: string,
  acrossVersions = false,
  fileIds: readonly string[] = []
): string {
  if (!acrossVersions) return `/datasets/${datasetId}/tables`;
  const named = [...new Set(fileIds.map(id => String(id || '').trim()).filter(Boolean))];
  const query = named.length
    ? `across_versions=true&dataset_ids=${encodeURIComponent(named.join(','))}`
    : 'across_versions=true';
  return `/datasets/${datasetId}/tables?${query}`;
}

/** Slides copy for the saved-table list. A load that has not finished is never "no tables". */
export function savedTableListPlaceholder(list: {
  pending: boolean;
  failed: boolean;
  count: number;
}): string {
  if (list.pending) return 'Loading saved tables';
  if (list.failed) return 'Could not load saved tables';
  return list.count > 0 ? 'Choose a saved table' : 'No saved tables yet';
}
