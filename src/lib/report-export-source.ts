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

function pageCount(body: Awaited<ReturnType<ReportDocumentRead>>): number {
  if (!body?.has_document) return 0;
  const pages = body.document?.pages;
  return Array.isArray(pages) ? pages.length : 0;
}

/**
 * The first candidate (in the order given) whose stored Report has pages.
 * Reads run together, so the wait is one round trip. A read that fails counts as
 * "no pages" for that file. Returns '' when no file has a Report.
 */
export async function pickReportDocumentDataset(
  candidates: string[],
  read: ReportDocumentRead
): Promise<string> {
  if (!candidates.length) return '';
  const counts = await Promise.all(
    candidates.map(id =>
      read(id)
        .then(pageCount)
        .catch(() => 0)
    )
  );
  const at = counts.findIndex(count => count > 0);
  return at >= 0 ? candidates[at] : '';
}
