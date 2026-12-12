'use client';

/**
 * Live-text books for pinned analysis runs under the report filter (TEN-149 C3).
 * Kept beside the saved-table path, not inside report-editor, so the canvas import
 * graph stays acyclic.
 */
import { useQueries } from '@tanstack/react-query';
import { runDocument } from '@/components/flow/run-document';
import { fetchAnalysisRun } from '@/lib/analysis-runs';
import { PROJECT_STALE_MS } from '@/lib/project-query-cache';
import { analysisRunLiveBook } from '@/lib/run-table-book';
import { useReportFilterParam } from '@/stores/report-filter-store';

/** First labelled share grid from a run document (skips the Columns key map). */
export function gridFromRunDocumentTables(
  tables: Array<{ title?: string; columns?: string[]; rows?: string[][] }> | null | undefined
): string[][] | null {
  if (!Array.isArray(tables) || !tables.length) return null;
  const primary =
    tables.find(table => {
      const title = String(table?.title || '').trim();
      return title && title !== 'Columns';
    }) || tables[0];
  if (!primary) return null;
  const columns = (primary.columns || []).map(cell => String(cell ?? ''));
  const body = (primary.rows || [])
    .filter(row => Array.isArray(row) && row.length)
    .map(row => row.map(cell => (cell == null ? '' : String(cell))));
  if (columns.length) return [columns, ...body];
  return body.length ? body : null;
}

export function useLiveTextRuns(datasetId: string | undefined | null, runIds: string[]) {
  const reportFilter = useReportFilterParam(datasetId);
  return useQueries({
    queries: runIds.map(runId => ({
      queryKey: ['live-text-run', datasetId || '', runId, reportFilter || ''] as const,
      queryFn: async () => {
        const run = await fetchAnalysisRun(runId, { reportFilter });
        if (!run) return null;
        const document = runDocument({
          op: run.op,
          title: run.report?.meta?.title,
          report: run.report,
          result: run.result,
          created_at: run.created_at,
        });
        return analysisRunLiveBook(runId, gridFromRunDocumentTables(document.tables));
      },
      enabled: Boolean(runId),
      staleTime: PROJECT_STALE_MS.page,
      retry: false,
    })),
  });
}
