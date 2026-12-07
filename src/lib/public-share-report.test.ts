import type { AnalysisReport } from '@/lib/analysis-report-types';
import { publicShareReportForViewer } from './public-share-report';

function base(overrides: Partial<AnalysisReport> = {}): AnalysisReport {
  return {
    meta: {
      title: 'Awareness',
      generated_at: '2026-01-01T00:00:00.000Z',
      rows_dataset: 100,
    },
    tables: [{ title: 't', columns: ['A'], rows: [['1']] }],
    summary: 'ok',
    ...overrides,
  };
}

describe('publicShareReportForViewer', () => {
  it('drops analysis_log and session_trace from three payload shapes', () => {
    const cases: AnalysisReport[] = [
      base({
        analysis_log: 'MODEL finish {{r1.n_used}} {{table:r1}}',
        session_trace: 'I have not yet read the per-country percentages',
      }),
      base({
        analysis_log: 'step role=primary prior_result_id:abc',
        session_trace: 'rejected_alternative: skipped',
      }),
      base({
        analysis_log: 'COMPUTE x = 1.\nMODEL finish',
        // no session_trace
      }),
    ];
    for (const report of cases) {
      const cleaned = publicShareReportForViewer(report);
      expect(cleaned).not.toBeNull();
      expect(cleaned!.analysis_log).toBeUndefined();
      expect(cleaned!.session_trace).toBeUndefined();
      expect(cleaned!.meta.title).toBe('Awareness');
      expect(cleaned!.tables).toHaveLength(1);
      // Original unchanged.
      expect(report.analysis_log).toBeTruthy();
    }
  });

  it('returns null for empty input and leaves clean reports intact', () => {
    expect(publicShareReportForViewer(null)).toBeNull();
    expect(publicShareReportForViewer(undefined)).toBeNull();
    const clean = base();
    const out = publicShareReportForViewer(clean)!;
    expect(out.summary).toBe('ok');
    expect(out.analysis_log).toBeUndefined();
  });
});
