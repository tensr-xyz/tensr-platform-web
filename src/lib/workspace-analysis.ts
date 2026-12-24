import { ApiRequestError } from '@/lib/api-error';
import { apiClient } from '@/lib/api-client';
import type { AnalysisReport, AnalyzeResponse } from '@/lib/analysis-report-types';
import { waitForAnalysisRun } from '@/lib/analysis-runs';
import { captureProductEvent, captureProductException, errorClass } from '@/lib/product-analytics';

export type AnalysisEnvelope = AnalyzeResponse;

async function resolvePendingEnvelope(envelope: AnalyzeResponse): Promise<AnalyzeResponse> {
  const status = String(envelope.status || '');
  const runId = String(envelope.run_id || '').trim();
  if (status !== 'pending' || !runId) return envelope;
  const run = await waitForAnalysisRun(runId);
  if (!run || String(run.status || '') === 'pending') {
    throw new Error('The table is still running. Open it again in a moment.');
  }
  if (String(run.status || '') === 'failed') {
    throw new Error('The table could not be built.');
  }
  const resolved = run as AnalyzeResponse & {
    id?: string;
    derived_dataset_id?: string;
    derived_dataset?: Record<string, unknown>;
    saved_variables?: Array<Record<string, unknown>>;
  };
  return {
    ...envelope,
    result: run.result,
    report: run.report,
    run_id: run.id,
    provenance: run.provenance ?? envelope.provenance,
    derived_dataset_id: resolved.derived_dataset_id ?? envelope.derived_dataset_id,
    derived_dataset: resolved.derived_dataset ?? envelope.derived_dataset,
    saved_variables: resolved.saved_variables ?? envelope.saved_variables,
  };
}

export async function runDatasetAnalysis(
  datasetId: string,
  op: string,
  body: Record<string, unknown>
): Promise<AnalysisEnvelope> {
  const started = performance.now();
  captureProductEvent('analysis_started', {
    dataset_id: datasetId,
    analysis_type: op,
    where: 'setup',
  });
  try {
    const startedEnvelope = await apiClient.datasets.analyze.run(datasetId, op, body);
    const envelope = await resolvePendingEnvelope(startedEnvelope);
    captureProductEvent('analysis_completed', {
      dataset_id: datasetId,
      analysis_type: op,
      where: 'setup',
      duration_ms: Math.round(performance.now() - started),
      output_type: envelope.report ? 'report' : 'result',
    });
    return envelope;
  } catch (error) {
    captureProductException(error, { where: 'setup', dataset_id: datasetId });
    captureProductEvent('analysis_failed', {
      dataset_id: datasetId,
      analysis_type: op,
      where: 'setup',
      error_class: errorClass(error),
      error_message: (error instanceof Error ? error.message : String(error)).slice(0, 200),
      http_status: error instanceof ApiRequestError ? error.status : null,
    });
    throw error;
  }
}

/** Map tensr-api correlation result to legacy dialog shape. */
export function adaptCorrelationResults(envelope: AnalysisEnvelope) {
  const raw = envelope.result;
  const cols = (raw.columns as string[]) || [];
  const matrixObj = (raw.matrix as Record<string, Record<string, number>>) || {};
  const correlation_matrix = cols.map(row =>
    cols.map(col => {
      const v = matrixObj[row]?.[col];
      return typeof v === 'number' ? v : Number(v) || 0;
    })
  );
  const report = envelope.report as { summary?: string } | undefined;
  return {
    variables: cols,
    correlation_matrix,
    p_values: cols.map(() => cols.map(() => 0)),
    sample_sizes: cols.map(() => cols.map(() => 0)),
    interpretation: report?.summary || '',
    report_content: JSON.stringify(envelope.report ?? raw, null, 2),
    report_timestamp: new Date().toISOString(),
  };
}

export function adaptLinearRegressionResults(envelope: AnalysisEnvelope) {
  const raw = envelope.result;
  const coeffs = (raw.coefficients as Record<string, number>) || {};
  const pvals = (raw.p_values as Record<string, number>) || {};
  const report = envelope.report as { summary?: string } | undefined;
  return {
    dependent_variable: raw.dependent,
    independent_variables: raw.independents,
    coefficients: coeffs,
    p_values: pvals,
    r_squared: raw.r_squared,
    adj_r_squared: raw.adj_r_squared,
    f_statistic: raw.f_statistic,
    f_pvalue: raw.f_pvalue,
    n_observations: raw.n_observations,
    interpretation: report?.summary || '',
    report_content: JSON.stringify(envelope.report ?? raw, null, 2),
    report_timestamp: new Date().toISOString(),
  };
}

export function adaptAnovaResults(envelope: AnalysisEnvelope) {
  const raw = envelope.result;
  const report = envelope.report as { summary?: string; narrative?: string } | undefined;
  return {
    ...raw,
    effect_size: raw.eta_squared ?? raw.effect_size,
    interpretation: report?.summary || report?.narrative || '',
    report_content: JSON.stringify(envelope.report ?? raw, null, 2),
    report_timestamp: new Date().toISOString(),
  };
}

export function adaptChiSquareResults(envelope: AnalysisEnvelope) {
  const raw = envelope.result;
  const report = envelope.report as { summary?: string } | undefined;
  return {
    ...raw,
    interpretation: report?.summary || '',
    report_content: JSON.stringify(envelope.report ?? raw, null, 2),
    report_timestamp: new Date().toISOString(),
  };
}

export function adaptDescriptivesResults(envelope: AnalysisEnvelope) {
  return envelope.result;
}

export function adaptGenericTestResults(envelope: AnalysisEnvelope) {
  const raw = envelope.result;
  const report = envelope.report as { summary?: string; narrative?: string } | undefined;
  return {
    ...raw,
    interpretation: report?.summary || report?.narrative || '',
    report_content: JSON.stringify(envelope.report ?? raw, null, 2),
    report_timestamp: new Date().toISOString(),
  };
}

export function adaptLogisticRegressionResults(envelope: AnalysisEnvelope) {
  const raw = envelope.result;
  const report = envelope.report as { summary?: string } | undefined;
  return {
    ...raw,
    interpretation: report?.summary || '',
    report_content: JSON.stringify(envelope.report ?? raw, null, 2),
    report_timestamp: new Date().toISOString(),
  };
}

/** Map tensr-api descriptives (`describe` JSON) to legacy means table shape. */
export function adaptDescriptivesToMeans(
  result: Record<string, unknown>
): Record<
  string,
  { n: number; mean: number; std_dev: number; min?: number; max?: number; median?: number }
> {
  const desc = (result.describe as Record<string, Record<string, number>>) || {};
  const cols = (result.columns as string[]) || Object.keys(desc.mean || {});
  const out: Record<
    string,
    { n: number; mean: number; std_dev: number; min?: number; max?: number; median?: number }
  > = {};
  for (const col of cols) {
    out[col] = {
      n: Number(desc.count?.[col] ?? 0),
      mean: Number(desc.mean?.[col] ?? 0),
      std_dev: Number(desc.std?.[col] ?? 0),
      min: desc.min?.[col] != null ? Number(desc.min[col]) : undefined,
      max: desc.max?.[col] != null ? Number(desc.max[col]) : undefined,
      median: desc['50%']?.[col] != null ? Number(desc['50%'][col]) : undefined,
    };
  }
  return out;
}
