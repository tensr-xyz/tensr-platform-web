import { render, screen } from '@testing-library/react';
import type { AnalysisReport } from '@/lib/analysis-report-types';
import { PLUGIN_UNVERIFIED_STATEMENT } from '@/lib/analysis-runs';
import { ReportExportMenu } from './export-menu';
import { AnalysisReportView } from './index';

function sampleReport(overrides: Partial<AnalysisReport> = {}): AnalysisReport {
  return {
    meta: {
      analysis_key: 'anova_oneway',
      title: 'One-Way ANOVA',
      subtitle: 'Age by Pos',
      generated_at: '2026-01-01T00:00:00.000Z',
      rows_dataset: 40,
    },
    summary: 'Groups differed.',
    metrics: [{ label: 'F', value: '12.3' }],
    tables: [],
    trust: { notes: [], warnings: [] },
    ...overrides,
  };
}

describe('AnalysisReportView follows the academic style on the Open page (TEN-251:C3)', () => {
  it.each([
    ['apa7', /p = \.086/],
    ['harvard', /p = 0\.086/],
    ['spss', /Sig\. \(2-tailed\) = \.086/],
  ] as const)('%s restyles the summary sentence', (style, expected) => {
    render(
      <AnalysisReportView
        outputStyle={style}
        report={sampleReport({
          summary: 'An independent-samples t-test found t(599.9) = 1.721, p = 0.086, d = 0.128.',
          metrics: [{ label: 'p-value', value: '0.086' }],
        })}
      />
    );
    expect(screen.getByText(expected)).toBeTruthy();
    const body = document.body.textContent || '';
    if (style === 'harvard') {
      expect(body).toMatch(/p-value:\s*0\.086/i);
    } else {
      expect(body).toMatch(/p-value:\s*\.086/i);
      expect(body).not.toMatch(/p-value:\s*0\.086/i);
    }
  });

  it.each([
    [
      'levene pass → equal row',
      {
        test: 'independent_samples_t',
        t_statistic: 1.721,
        p_value: 0.086,
        degrees_of_freedom: 599.9,
        cohens_d: 0.128,
        levene_test: { statistic: 0.014, p_value: 0.907 },
        ttest_equal_variances: { t_statistic: 1.754, p_value: 0.08, degrees_of_freedom: 798 },
        ttest_unequal_variances: { t_statistic: 1.721, p_value: 0.086, degrees_of_freedom: 599.9 },
      },
      /t\(798\).*p = \.080/s,
      /599\.9|Welch t test|p = \.086/,
    ],
    [
      'levene fail → Welch row',
      {
        test: 'independent_samples_t',
        t_statistic: 2.1,
        p_value: 0.041,
        degrees_of_freedom: 88.4,
        cohens_d: 0.4,
        levene_test: { statistic: 9.2, p_value: 0.002 },
        ttest_equal_variances: { t_statistic: 1.9, p_value: 0.06, degrees_of_freedom: 120 },
        ttest_unequal_variances: { t_statistic: 2.1, p_value: 0.041, degrees_of_freedom: 88.4 },
      },
      /t\(88\.4\).*p = \.041/s,
      /t\(120\)/,
    ],
    [
      'saved flag only',
      {
        test: 'independent_samples_t',
        equal_variances_assumed: true,
        t_statistic: 0.9,
        p_value: 0.37,
        degrees_of_freedom: 40.2,
        cohens_d: 0.05,
        levene_test: { statistic: 0.2, p_value: 0.66 },
        ttest_equal_variances: { t_statistic: 1.2, p_value: 0.22, degrees_of_freedom: 98 },
        ttest_unequal_variances: { t_statistic: 0.9, p_value: 0.37, degrees_of_freedom: 40.2 },
      },
      /t\(98\).*p = \.220/s,
      /40\.2|Welch/,
    ],
  ] as const)(
    'Open page lead matches the Independent Samples row (%s)',
    (_name, raw, expectLead, forbid) => {
      render(
        <AnalysisReportView
          outputStyle="apa7"
          rawResult={raw}
          report={sampleReport({
            meta: {
              analysis_key: 'ttest_independent',
              title: 'Independent-Samples T Test',
              subtitle: 'Score by Group',
              generated_at: '2026-01-01T00:00:00.000Z',
              rows_dataset: 100,
            },
            summary: `A Welch t test showed that score differed by group, t(${raw.degrees_of_freedom}) = ${raw.t_statistic}, p = ${raw.p_value}, d = ${raw.cohens_d}.`,
            answer: `A Welch t test showed that score differed by group, t(${raw.degrees_of_freedom}) = ${raw.t_statistic}, p = ${raw.p_value}, d = ${raw.cohens_d}.`,
            answer_from_result: true,
            metrics: [
              { label: 't statistic (Welch)', value: String(raw.t_statistic) },
              { label: 'p-value (Welch)', value: String(raw.p_value) },
              { label: 'df (Welch)', value: String(raw.degrees_of_freedom) },
            ],
            tables: [
              {
                id: 'levene_test',
                title: "Levene's Test for Equality of Variances",
                columns: ['', 'F', 'Sig.'],
                rows: [['Equal variances', String(raw.levene_test.statistic), '.907']],
              },
              {
                id: 'bare_test',
                title: 'Test',
                columns: ['statistic', 'p value'],
                rows: [[String(raw.levene_test.statistic), '.907']],
              },
              {
                id: 'independent_samples_test',
                title: 'Independent Samples Test',
                columns: ['', 't', 'df', 'Sig. (2-tailed)'],
                rows: [
                  [
                    'Equal variances assumed',
                    String(raw.ttest_equal_variances.t_statistic),
                    String(raw.ttest_equal_variances.degrees_of_freedom),
                    '.080',
                  ],
                ],
              },
            ],
            write_up: {
              kind: 'comparison',
              test: 'Welch t test',
              outcome: 'score',
              grouping: 'group',
              statistic: {
                symbol: 't',
                value: raw.t_statistic,
                df: [raw.degrees_of_freedom],
                p: raw.p_value,
                effects: [['d', raw.cohens_d]],
                n: null,
              },
              groups: [],
              weighted: false,
            },
          } as Partial<AnalysisReport>)}
        />
      );
      const body = document.body.textContent || '';
      expect(body).toMatch(expectLead);
      expect(body).not.toMatch(forbid);
      // One Levene block; the bare "Test" / statistic / p duplicate is gone.
      expect(body).toMatch(/Levene's Test for Equality of Variances/);
      expect(body).not.toMatch(/TestCopystatisticp value/);
    }
  );
});

describe('AnalysisReportView provenance banner', () => {
  it('prints the Stage 3 unknown sentence when provenance is missing', () => {
    render(<AnalysisReportView report={sampleReport()} />);
    const banner = screen.getByText('Traceability').closest('[role="status"]');
    expect(banner).toHaveTextContent(/traceability unknown/i);
    expect(banner).toHaveTextContent(/no stored provenance/i);
    expect(banner).toHaveTextContent(/cannot be traced to the rows they came from/i);
  });

  it('prints unavailable with the reason, not the unknown sentence', () => {
    render(
      <AnalysisReportView
        report={sampleReport()}
        provenance={{ provenance_unavailable: 'multi_origin' }}
      />
    );
    const banner = screen.getByText('Traceability').closest('[role="status"]');
    expect(banner).toHaveTextContent(/combines more than one file/i);
    expect(banner).toHaveTextContent(/not cited against a source file/i);
    expect(banner).not.toHaveTextContent(/should not be trusted/i);
    expect(screen.queryByText(/traceability unknown/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('provenance-inspector')).not.toBeInTheDocument();
  });

  it('leads with Verified against R and source-row lineage, not convention jargon', () => {
    render(
      <AnalysisReportView
        report={sampleReport({
          exclusion_summary: { rows_total: 505, rows_used: 504, rows_excluded: 1 },
          r_syntax_verification: {
            kind: 'verified',
            statement: 'R reproduced F, df and n.',
          },
          reproducibility: { r_script: 'aov(Time_90 ~ Interval, data = d)' },
          spss_syntax: 'ONEWAY Time_90 BY Interval.',
        })}
        provenance={{
          row_uid_bitset: 'BQ==',
          row_uid_bitset_miss_count: 0,
          convention: { variance_mode: 'q_taylor_srs', test_type: 't' },
        }}
        onRevealConsumedRows={() => undefined}
      />
    );
    expect(screen.getByTestId('r-syntax-badge')).toHaveTextContent('Verified against R ✓');
    expect(screen.queryByTestId('r-equivalent-syntax')).not.toBeInTheDocument();
    expect(screen.queryByTestId('spss-equivalent-syntax')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /base 504/i })).toBeInTheDocument();
    expect(screen.queryByText('Rows')).not.toBeInTheDocument();
    expect(screen.queryByText('variance_mode')).not.toBeInTheDocument();
    expect(screen.queryByTestId('provenance-inspector')).not.toBeInTheDocument();
  });

  it('shows no provenance banner when the bitset is complete', () => {
    render(
      <AnalysisReportView
        report={sampleReport()}
        provenance={{ row_uid_bitset: 'BQ==', row_uid_bitset_miss_count: 0 }}
      />
    );
    expect(screen.queryByText(/traceability unknown/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/provenance unavailable/i)).not.toBeInTheDocument();
  });

  it('shows the unverified plugin banner in amber, not a muted note only', () => {
    render(
      <AnalysisReportView
        report={sampleReport({
          meta: {
            analysis_key: 'plugin:column-summary',
            title: 'Column Summary',
            subtitle: 'Column Summary · v1.0.0',
            generated_at: '2026-01-01T00:00:00.000Z',
            rows_dataset: 505,
          },
          trust: {
            notes: ['Marketplace plugin (QuickJS / VPC-isolated executor)'],
            warnings: [PLUGIN_UNVERIFIED_STATEMENT],
          },
          plugin_verification: {
            kind: 'not_verified',
            reason: 'plugin',
            statement: PLUGIN_UNVERIFIED_STATEMENT,
          },
          r_syntax_verification: {
            kind: 'not_verified',
            reason: 'plugin',
            statement: PLUGIN_UNVERIFIED_STATEMENT,
          },
        })}
      />
    );
    expect(screen.getAllByText(/plugin output is unverified/i).length).toBeGreaterThan(0);
    expect(screen.getByText('Unverified')).toBeInTheDocument();
    expect(screen.getByText('Heads up')).toBeInTheDocument();
  });

  it('puts Export after Print', () => {
    render(<AnalysisReportView report={sampleReport()} />);
    const print = screen.getByRole('button', { name: 'Print' });
    const exportButton = screen.getByTestId('report-export-menu');
    expect(
      print.compareDocumentPosition(exportButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});

describe('ReportExportMenu', () => {
  it('lists Word, PDF, Excel, and the R script', () => {
    render(
      <ReportExportMenu
        defaultOpen
        report={sampleReport({
          reproducibility: { r_script: 'lm(points ~ age, data = d)' },
        })}
      />
    );
    expect(screen.getByRole('menuitem', { name: 'Word' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'PDF' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Excel' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'R script' })).toBeEnabled();
  });

  it('surfaces banner PowerPoint, Excel, and Word when a spec is saved', () => {
    render(
      <ReportExportMenu
        defaultOpen
        datasetId="ds-1"
        rawResult={{ spec_id: 'spec-1' }}
        report={sampleReport({
          meta: {
            analysis_key: 'banner_table',
            title: 'Brand by gender',
            subtitle: '',
            generated_at: '2026-01-01T00:00:00.000Z',
            rows_dataset: 40,
          },
        })}
      />
    );
    expect(screen.getByRole('menuitem', { name: 'Banner Word' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Banner PowerPoint' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Banner Excel' })).toBeInTheDocument();
  });
});

describe('AnalysisReportView approach copy', () => {
  const trace =
    'Step 1: `run_analysis` | type=linear_regression | role=primary | ok\n' +
    '  rejected_alternative: Regress PTS on Age, MP.\n' +
    '  prior_result_id: call_abc123';

  it('renders the Plan as Markdown and keeps the trace behind Show technical details', () => {
    const { container } = render(
      <AnalysisReportView
        report={sampleReport({
          approach: {
            plan: 'Regress **PTS** on `Age` and `MP`.',
            why_this_test: 'Points are continuous.',
            rejected_alternative: 'Regress PTS on Age and MP.',
            exploration:
              '1. Linear Regression of `PTS` on `Age` and `MP`. The model explains 62% of the variation in `PTS`.',
          },
          session_trace: trace,
        })}
      />
    );
    const approach = container.querySelector('#report-section-approach') ?? container;
    expect(approach.textContent).not.toContain('**');
    expect(approach.querySelector('strong')?.textContent).toBe('PTS');
    expect(screen.getByText(/The model explains 62% of the variation/)).toBeInTheDocument();
    expect(screen.queryByText('Considered alternative')).not.toBeInTheDocument();

    const details = screen.getByTestId('report-technical-details');
    expect(details).not.toHaveAttribute('open');
    expect(details).toHaveTextContent('Show technical details');
    expect(details).toHaveTextContent('role=primary');
    const outsideDetails = Array.from(approach.childNodes)
      .map(n => (n.contains(details) ? '' : n.textContent))
      .join(' ');
    expect(outsideDetails).not.toMatch(/role=|call_abc123|rejected_alternative/);
  });

  it('shows a genuinely different alternative', () => {
    render(
      <AnalysisReportView
        report={sampleReport({
          approach: {
            plan: 'Regress PTS on Age and MP.',
            rejected_alternative:
              'Considered keeping the columns for shot volume as predictors. Not used, because you asked for the effect independent of shot volume.',
          },
        })}
      />
    );
    expect(screen.getByText('Considered alternative')).toBeInTheDocument();
    expect(screen.getByText(/Considered keeping the columns for shot volume/)).toBeInTheDocument();
  });
});

describe('AnalysisReportView R badge states', () => {
  it('shows a pending check without claiming it is verified', () => {
    render(
      <AnalysisReportView
        report={sampleReport({
          r_syntax_verification: { kind: 'pending', statement: 'R syntax is being checked.' },
        })}
        analysisRunId="run-1"
      />
    );
    const badge = screen.getByTestId('r-syntax-badge');
    expect(badge).toHaveTextContent(/checking r syntax/i);
    expect(badge).toHaveTextContent(/being checked/i);
    expect(badge).not.toHaveTextContent(/verified against r/i);
    expect(screen.queryByTestId('r-check-retry')).not.toBeInTheDocument();
  });

  it('shows not verified when the stamp says the script missed', () => {
    render(
      <AnalysisReportView
        report={sampleReport({
          r_syntax_verification: {
            kind: 'not_verified',
            statement: 'Generated R does not reproduce the engine result.',
          },
        })}
      />
    );
    expect(screen.getByTestId('r-syntax-badge')).toHaveTextContent(/r check failed/i);
    expect(screen.getByTestId('r-syntax-badge')).toHaveTextContent(/does not reproduce/i);
  });

  it('shows R check unavailable and a re-check button when the verify lambda failed', () => {
    render(
      <AnalysisReportView
        report={sampleReport({
          r_syntax_verification: { kind: 'unknown', reason: 'verify_failed' },
        })}
        analysisRunId="run-1"
      />
    );
    expect(screen.getByTestId('r-syntax-badge')).toHaveTextContent('R check unavailable');
    expect(screen.getByTestId('r-check-retry')).toBeInTheDocument();
  });
});
