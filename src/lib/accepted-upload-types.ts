/** Client allowlist for dataset upload. Must match tensr-api parse_upload_bytes. */
export const ACCEPTED_UPLOAD_EXTENSIONS = [
  'csv',
  'tsv',
  'tab',
  'txt',
  'dat',
  'xlsx',
  'xls',
  'xlsb',
  'sav',
  'zsav',
  'dta',
  'sss',
  'mdd',
  'ddf',
  'dzf',
  'qpack',
  'parquet',
  'json',
  'zip',
] as const;

export const ACCEPTED_UPLOAD_DOT_EXTENSIONS = ACCEPTED_UPLOAD_EXTENSIONS.map(ext => `.${ext}`);

export const ACCEPTED_UPLOAD_ACCEPT = ACCEPTED_UPLOAD_DOT_EXTENSIONS.join(',');

export const ACCEPTED_UPLOAD_HELP =
  'CSV, TSV and other delimited text (.tab, .txt, .dat), Excel (.xlsx, .xls, .xlsb), JSON records, SPSS (.sav, .zsav), Stata (.dta), Triple-S (.sss), Dimensions (.mdd with .ddf/.dzf), a Q package (.qpack), Parquet, or a zip holding one data file. Excel tables can come in as tables from Add data → Paste or enter a table.';

/** Short list for drop zones and file menus (Paper 10c / TEN-160). */
export const ACCEPTED_UPLOAD_SHORT_LABEL =
  '.sav .zsav .csv .tsv .xlsx .xlsb .dta .sss .parquet .json · Excel tables can come in as tables';

/** Project header → Import drop zone (Paper TEN-158 · Import). */
export const IMPORT_UPLOAD_SHORT_LABEL =
  '.sav .zsav .dta .sss+.asc .job .sps .mdd+.dzf .qpack .xlsx · or paste SPSS syntax';

/**
 * Setup files from other tools hold table definitions, not responses. They are not datasets,
 * so they are not in the upload allowlist. Sources reads them against the open file instead.
 */
export const SETUP_FILE_EXTENSIONS = ['job', 'axis', 'qax', 'sps', 'sp', 'spss'] as const;

export const SETUP_FILE_ACCEPT = SETUP_FILE_EXTENSIONS.map(ext => `.${ext}`).join(',');

export function isSetupFileName(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return (SETUP_FILE_EXTENSIONS as readonly string[]).includes(ext);
}

/** What to say when a setup file is dropped and no data file is open to read it against. */
export function setupFileNeedsDataMessage(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  const what =
    ext === 'job'
      ? 'A WinCross job'
      : ext === 'axis' || ext === 'qax'
        ? 'A Quantum axis'
        : 'SPSS syntax';
  return `${what} holds table definitions, not responses. Upload your data file first, then bring this in.`;
}

/** Why a file was turned away, in words that say what to do instead. */

export function uploadRejectionMessage(name: string): string {
  if (isSetupFileName(name)) return setupFileNeedsDataMessage(name);
  return `Use a file in one of these formats: ${ACCEPTED_UPLOAD_HELP}`;
}

export function isAcceptedUploadExtension(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase();
  return !!ext && (ACCEPTED_UPLOAD_EXTENSIONS as readonly string[]).includes(ext);
}

/**
 * Chat also takes finished tables: a PowerPoint/PDF deck or a Word report to check against the
 * open data. They are never uploaded as datasets, so the upload allowlist above is unchanged.
 */
export const CHAT_TABLE_DOCUMENT_EXTENSIONS = ['pptx', 'pdf', 'docx'] as const;

/** TEN-305 C48: context-only files (never cited as data). */
export const CHAT_CONTEXT_EXTENSIONS = [
  'pptx',
  'pdf',
  'docx',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'bmp',
  'txt',
  'md',
  'markdown',
] as const;

export const CHAT_CONTEXT_MAX_FILES = 4;

const MB = 1024 * 1024;

/** Per-type byte caps for context attachments (TEN-305 C48). */
export function chatContextLimitBytes(filename: string): number | null {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(ext)) return 5 * MB;
  if (ext === 'pdf') return 50 * MB;
  if (ext === 'docx' || ext === 'doc') return 30 * MB;
  if (ext === 'pptx' || ext === 'ppt') return 25 * MB;
  if (['txt', 'md', 'markdown'].includes(ext)) return 1 * MB;
  return null;
}

export function isChatContextAttachment(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return (CHAT_CONTEXT_EXTENSIONS as readonly string[]).includes(ext);
}

export const CHAT_ATTACHMENT_ACCEPT = [
  ACCEPTED_UPLOAD_ACCEPT,
  ...CHAT_CONTEXT_EXTENSIONS.map(ext => `.${ext}`),
].join(',');

export const CHAT_ATTACHMENT_HELP = `${ACCEPTED_UPLOAD_HELP.replace(/\.$/, '')}, or a PowerPoint (.pptx), PDF, Word (.docx), image, or text file for context (never cited as data).`;

export function isAcceptedChatAttachment(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return (
    isAcceptedUploadExtension(name) ||
    (CHAT_CONTEXT_EXTENSIONS as readonly string[]).includes(ext) ||
    (CHAT_TABLE_DOCUMENT_EXTENSIONS as readonly string[]).includes(ext)
  );
}

/** What chat tells the agent about files the composer refused, so it never answers "nothing was attached". */
export function refusedAttachmentNote(refused: string[]): string {
  const items = refused.map(item => item.trim()).filter(Boolean);
  if (!items.length) return '';
  return `Not attached (the app refused ${items.length === 1 ? 'this file' : 'these files'}): ${items.join(' ')}`;
}
