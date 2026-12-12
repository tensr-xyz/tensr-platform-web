/** Short badge for an upload file name: SAV, CSV, XLS, SSS… */
export function fileMark(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'csv' || ext === 'tsv') return ext.toUpperCase();
  if (ext === 'tab' || ext === 'txt' || ext === 'dat' || ext === 'asc') return 'TXT';
  if (ext === 'xlsx' || ext === 'xls' || ext === 'xlsb') return 'XLS';
  if (ext === 'parquet') return 'PQ';
  if (ext === 'zsav') return 'SAV';
  if (ext === 'qpack') return 'QP';
  if (ext === 'mdd') return 'MDD';
  if (['sav', 'dta', 'sss', 'json'].includes(ext)) return ext.toUpperCase();
  return 'FILE';
}

/**
 * Kind badge when the upload name is a zip that held Triple-S / Dimensions members.
 * Prefer the structure member over a generic FILE mark (TEN-158 C1).
 */
export function fileMarkFromSources(
  name: string,
  sourceFilenames: Array<string | null | undefined> = []
): string {
  for (const source of sourceFilenames) {
    const text = String(source || '').trim();
    if (!text) continue;
    const mark = fileMark(text);
    if (mark === 'SSS' || mark === 'MDD' || mark === 'QP') return mark;
    if (mark !== 'FILE') return mark;
  }
  return fileMark(name);
}
