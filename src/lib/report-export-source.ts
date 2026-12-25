/**
 * Which file's Report the Export dialog should read.
 *
 * A project can hold several files (a cleaned copy, an earlier wave). The Report
 * editor reads its pages from the file its tables were built on, which is not
 * always the project's active file. If Export reads a different file it sees no
 * pages and lists loose findings instead of the Report's slides.
 */

export type ReportDocumentRead = (datasetId: string) => Promise<{
  has_document?: boolean;
  document?: { pages?: unknown } | null;
} | null>;

/** Candidate ids in the order they should be tried: first seen wins, blanks dropped. */
export function reportExportCandidates(...groups: Array<ReadonlyArray<string | null | undefined>>) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const group of groups) {
    for (const raw of group) {
      const id = String(raw || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/**
 * Export from the project header reads only the file in use — never every working
 * version (TEN-158 C6: ~31 parallel report/document GETs hung Coffee).
 */
export function inUseExportCandidates(inUseId: string | null | undefined): string[] {
  return reportExportCandidates([inUseId]);
}

/**
 * Pins for the header Export dialog: only the in-use file, and only while Export
 * is open (TEN-158 C5/C6). Passing every project dataset id fanned out /runs.
 */
export function exportPinFileIds(
  exportOpen: boolean,
  inUseId: string | null | undefined
): string[] {
  if (!exportOpen) return [];
  return inUseExportCandidates(inUseId);
}

/**
 * Report page formats wait for Pages to include; data formats (CSV / SPSS /
 * Stata / scripts) must stay clickable while pages are still loading (TEN-158 C5).
 */
export function exportFormatWaitsForReportPages(formatId: string): boolean {
  const id = String(formatId || '')
    .trim()
    .toLowerCase();
  return id !== 'csv' && id !== 'sav' && id !== 'dta' && id !== 'scripts';
}

function pageCount(body: Awaited<ReturnType<ReportDocumentRead>>): number {
  if (!body?.has_document) return 0;
  const pages = body.document?.pages;
  return Array.isArray(pages) ? pages.length : 0;
}

/**
 * The first candidate (in the order given) whose stored Report has pages.
 * Reads one file at a time and stops on the first hit so a long candidate list
 * cannot fan out (TEN-158 C6). A read that fails counts as "no pages".
 * Returns '' when no file has a Report.
 */
export async function pickReportDocumentDataset(
  candidates: string[],
  read: ReportDocumentRead
): Promise<string> {
  for (const id of candidates) {
    try {
      if (pageCount(await read(id)) > 0) return id;
    } catch {
      // Treat as no pages for that file.
    }
  }
  return '';
}

/**
 * The file an export is built on: the project's current file first, the same one the Report
 * reads. The file a saved table or pin was built on is only a fallback, because a table kept
 * from an earlier file would otherwise send the export to that older file.
 */
export function currentExportDatasetId(
  currentId: string | null | undefined,
  ...fallbacks: Array<ReadonlyArray<string | null | undefined>>
): string {
  return reportExportCandidates([currentId], ...fallbacks)[0] || '';
}

export type ReportFileFormat = 'pdf' | 'docx' | 'md' | 'print_book' | 'narrative' | 'portrait';

/** Word and PDF are built from the Report's own pages; only a project without a file falls back to pinned results. */
export function reportFileSource(args: {
  datasetId: string | null | undefined;
  pinnedRunCount: number;
}): 'report' | 'pins' | 'none' {
  if (String(args.datasetId || '').trim()) return 'report';
  return args.pinnedRunCount > 0 ? 'pins' : 'none';
}

/** The request that builds a Word or PDF file from the Report stored on `datasetId`. */
export function reportFileRequest(args: {
  datasetId: string;
  format: ReportFileFormat;
  pageIds: string[];
  name: string;
  /** Optional PDF edition: print_book / narrative / portrait (TEN-138 C5/C7). */
  edition?: string;
  paper?: string;
  header?: string;
  footer?: string;
  logoLabel?: string;
}): { path: string; init: { method: 'POST'; headers: Record<string, string>; body: string } } {
  const format = args.format === 'md' ? 'md' : args.format;
  const body: Record<string, unknown> = {
    page_ids: args.pageIds,
    name: args.name,
    format,
  };
  if (args.edition) body.edition = args.edition;
  if (args.paper) body.paper = args.paper;
  if (args.header) body.header = args.header;
  if (args.footer) body.footer = args.footer;
  if (args.logoLabel) body.logo_label = args.logoLabel;
  return {
    path: `/datasets/${encodeURIComponent(args.datasetId)}/export/report?format=${format}`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  };
}

/**
 * What the export dialog does about the Report's pages. It opens at once; while the file that
 * holds the Report is still being found it waits inside ('wait'), it never calls that an empty
 * Report. 'none' = nothing to read (not a Report, or no file), 'read' = read the pages now.
 */
export function reportPagesPlan(input: {
  kind: string;
  datasetId?: string | null;
  datasetPending?: boolean;
}): 'wait' | 'none' | 'read' {
  if (input.kind !== 'report') return 'none';
  if (input.datasetId) return 'read';
  return input.datasetPending ? 'wait' : 'none';
}

/**
 * Top-bar Export mounts the dialog as soon as it is open. It never waits for the
 * file that holds the Report — that wait happens inside the dialog.
 */
export function shouldMountExportDialog(
  exportOpen: boolean,
  projectId: string | null | undefined
): boolean {
  return Boolean(exportOpen && String(projectId || '').trim());
}
