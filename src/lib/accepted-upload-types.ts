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

/**
 * Chat also takes finished tables: a PowerPoint deck or a Word report to check against the
 * open data. They are never uploaded as datasets, so the upload allowlist above is unchanged.
 */
export const CHAT_TABLE_DOCUMENT_EXTENSIONS = ['pptx', 'docx'] as const;

export const CHAT_ATTACHMENT_ACCEPT = [
  ACCEPTED_UPLOAD_ACCEPT,
  ...CHAT_TABLE_DOCUMENT_EXTENSIONS.map(ext => `.${ext}`),
].join(',');

export const CHAT_ATTACHMENT_HELP = `${ACCEPTED_UPLOAD_HELP.replace(/\.$/, '')}, or a PowerPoint (.pptx) or Word (.docx) file of tables to check.`;

export function isAcceptedChatAttachment(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return (
    isAcceptedUploadExtension(name) ||
    (CHAT_TABLE_DOCUMENT_EXTENSIONS as readonly string[]).includes(ext)
  );
}

/** What chat tells the agent about files the composer refused, so it never answers "nothing was attached". */
export function refusedAttachmentNote(refused: string[]): string {
  const items = refused.map(item => item.trim()).filter(Boolean);
  if (!items.length) return '';
  return `Not attached (the app refused ${items.length === 1 ? 'this file' : 'these files'}): ${items.join(' ')}`;
}
