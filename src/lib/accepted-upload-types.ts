/** Client allowlist for dataset upload. Must match tensr-api parse_upload_bytes. */
export const ACCEPTED_UPLOAD_EXTENSIONS = [
  'csv',
  'tsv',
  'xlsx',
  'xls',
  'sav',
  'zsav',
  'dta',
  'sss',
  'mdd',
  'qpack',
  'parquet',
  'json',
  'zip',
] as const;

export const ACCEPTED_UPLOAD_DOT_EXTENSIONS = ACCEPTED_UPLOAD_EXTENSIONS.map(ext => `.${ext}`);

export const ACCEPTED_UPLOAD_ACCEPT = ACCEPTED_UPLOAD_DOT_EXTENSIONS.join(',');

export const ACCEPTED_UPLOAD_HELP =
  'CSV, TSV, Excel (.xlsx, .xls), JSON records, SPSS (.sav, .zsav), Stata (.dta), Triple-S (.sss), Dimensions (.mdd), a Q package (.qpack), Parquet, or a zip holding one data file.';

/** Short list for drop zones and file menus. */
export const ACCEPTED_UPLOAD_SHORT_LABEL =
  '.sav .zsav .dta CSV TSV Excel Triple-S Dimensions Q package Parquet zip';

/** Table definitions and syntax are not datasets. Say where each one goes. */
const SCRIPT_UPLOAD_GUIDANCE: Record<string, string> = {
  job: 'A WinCross job holds table definitions, not responses. Upload your data file first, then bring the job in from Tables.',
  axis: 'A Quantum axis holds table definitions, not responses. Upload your data file first, then bring it in from Tables.',
  sps: 'SPSS syntax holds labels and recodes, not responses. Upload the .sav or data file it was written for.',
  spss: 'SPSS syntax holds labels and recodes, not responses. Upload the .sav or data file it was written for.',
};

/** Why a file was turned away, in words that say what to do instead. */
export function uploadRejectionMessage(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return (
    SCRIPT_UPLOAD_GUIDANCE[ext] || `Use a file in one of these formats: ${ACCEPTED_UPLOAD_HELP}`
  );
}

export function isAcceptedUploadExtension(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase();
  return !!ext && (ACCEPTED_UPLOAD_EXTENSIONS as readonly string[]).includes(ext);
}
