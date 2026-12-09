/** Short badge for an upload file name: SAV, CSV, XLS, … */
export function fileMark(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'csv' || ext === 'tsv') return ext.toUpperCase();
  if (ext === 'tab' || ext === 'txt' || ext === 'dat') return 'TXT';
  if (ext === 'xlsx' || ext === 'xls' || ext === 'xlsb') return 'XLS';
  if (ext === 'parquet') return 'PQ';
  if (ext === 'zsav') return 'SAV';
  if (['sav', 'dta', 'sss', 'json'].includes(ext)) return ext.toUpperCase();
  return 'FILE';
}
