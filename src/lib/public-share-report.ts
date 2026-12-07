/**
 * Strip author / agent internals before a public viewer renders a saved report.
 * The API also drops these keys; this is defense in depth for older payloads (TEN-171).
 */

import type { AnalysisReport } from '@/lib/analysis-report-types';

const DROP_KEYS = ['analysis_log', 'session_trace'] as const;

/** Copy of a public-share report with analysis_log / session_trace removed. */
export function publicShareReportForViewer(
  report: AnalysisReport | null | undefined
): AnalysisReport | null {
  if (!report || typeof report !== 'object') return null;
  const next: AnalysisReport = { ...report };
  for (const key of DROP_KEYS) {
    if (key in next) {
      delete (next as Record<string, unknown>)[key];
    }
  }
  return next;
}
