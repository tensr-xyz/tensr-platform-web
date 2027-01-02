import { flowJson } from '@/lib/flow-api';
import {
  normalizeReportDocument,
  reportDocumentForApi,
  type ReportDocument,
} from '@/lib/report-document';

/**
 * Rewrite the chosen commentary from the current numbers of the tables it is linked to.
 * The server reads each table, writes the new text from its shares, and leaves the
 * author's words alone when the table has nothing to cite. Nothing is saved here; the
 * editor saves the document it gets back like any other edit.
 */
export async function rewriteCommentaryFromTables(
  datasetId: string,
  document: ReportDocument,
  items: Array<{ page_id: string; object_id: string }>,
  reportFilter = ''
): Promise<{ document: ReportDocument; rewritten: number }> {
  const body = await flowJson<{
    document?: Record<string, unknown>;
    rewritten?: unknown[];
  }>(`/datasets/${datasetId}/report/live-text/refresh`, {
    method: 'POST',
    body: JSON.stringify({
      document: reportDocumentForApi(document),
      rewrite: items,
      save: false,
      ...(reportFilter ? { report_filter: reportFilter } : {}),
    }),
  });
  if (!body.document || !Array.isArray(body.document.pages)) {
    return { document, rewritten: 0 };
  }
  return {
    document: normalizeReportDocument(body.document),
    rewritten: Array.isArray(body.rewritten) ? body.rewritten.length : 0,
  };
}
