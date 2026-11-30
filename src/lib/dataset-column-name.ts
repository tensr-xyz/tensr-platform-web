/** Resolve a sheet header, label, or name to the stored dataset column name. */

export type NamedColumn = {
  name?: string | null;
  label?: string | null;
};

/**
 * `/columns/{name}/values` and friends look up the parquet column by name only.
 * Sheet headers are often labels (spaces, "?", theme suffixes) — never send those.
 */
export function resolveDatasetColumnName(
  ref: string,
  columns: NamedColumn[] = [],
  options?: {
    /** Parallel preview `variable_names` for the same header index. */
    variableNames?: string[];
    headerIndex?: number;
  }
): string {
  const index = options?.headerIndex;
  if (typeof index === 'number' && index >= 0) {
    const byIndex = String(options?.variableNames?.[index] || '').trim();
    if (byIndex) return byIndex;
  }

  const text = String(ref || '').trim();
  if (!text) return '';

  const exactName = columns.find(column => String(column.name || '').trim() === text);
  if (exactName?.name) return String(exactName.name).trim();

  const exactLabel = columns.find(column => String(column.label || '').trim() === text);
  if (exactLabel?.name) return String(exactLabel.name).trim();

  const lower = text.toLowerCase();
  const soft = columns.find(column => {
    const name = String(column.name || '')
      .trim()
      .toLowerCase();
    const label = String(column.label || '')
      .trim()
      .toLowerCase();
    return name === lower || label === lower;
  });
  if (soft?.name) return String(soft.name).trim();

  return text;
}

/** Path segment for column APIs — always the stored name, URL-encoded. */
export function columnValuesRequestPath(datasetId: string, columnName: string): string {
  const id = String(datasetId || '').trim();
  const name = String(columnName || '').trim();
  return `/datasets/${id}/columns/${encodeURIComponent(name)}/values`;
}
