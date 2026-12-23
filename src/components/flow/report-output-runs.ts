import { analysisDisplayName } from '@/lib/analysis-definitions';
import { shownMetric } from '@/components/flow/result-tables';
import { metricsWithChosenTtest } from '@/lib/independent-ttest';

export type OutputRun = {
  id: string;
  title: string;
  op: string;
  created_at: string;
  status: string;
  file?: string;
  base?: number | null;
  weightedBase?: number | null;
  weighting?: string;
  inReport?: boolean;
  datasetId?: string;
  /** Overview deck downloads (TEN-206 C9). */
  exportId?: string;
  pdfExportId?: string;
};

/**
 * One short label for pickers. Joined brand lists like
 * "Read or visited: A, Read or visited: B, …" become the first segment.
 */
export function shortOutputTitle(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const comma = cleaned.indexOf(', ');
  if (comma > 24 && cleaned.slice(0, comma).includes(':')) {
    return cleaned.slice(0, comma).trim();
  }
  if (cleaned.length > 90) {
    return `${cleaned.slice(0, 87).trim()}…`;
  }
  return cleaned;
}

/** "aware_A × region — Unweighted, n = 30" → title, weighting note, and base. */
export function splitRunTitle(raw: string): {
  title: string;
  weighting: string;
  base: number | null;
} {
  const [head, ...rest] = raw.split(' — ');
  const tail = rest.join(' — ');
  const match = tail.match(/n\s*=\s*([\d,]+)/i);
  const weighting = tail
    .replace(/,?\s*n\s*=\s*[\d,]+/i, '')
    .replace(/[,\s]+$/, '')
    .trim();
  return {
    title: head.trim(),
    weighting,
    base: match ? Number(match[1].replace(/,/g, '')) : null,
  };
}

/** The type chip. A tool name such as compute is a label a person can read. */
export function outputKindLabel(op: string): string {
  if (op === 'compute') return 'New variable';
  const named = analysisDisplayName(op);
  if (named && named !== op && named !== op.replace(/_/g, ' ')) return named;
  const operations: Record<string, string> = {
    recode: 'Recode',
    bin: 'Bins',
    filter_apply: 'Filter',
    set_nets: 'Net',
    nps: 'NPS',
    funnel: 'Funnel',
    audience_overview: 'Audience overview',
  };
  return operations[op] || 'Analysis';
}

/** The chip a run shows: In report when pinned, Saved once complete, otherwise Draft. */
export function runState(status: string, pinned: boolean): 'In report' | 'Saved' | 'Draft' {
  if (pinned) return 'In report';
  return status === 'complete' ? 'Saved' : 'Draft';
}

/** People-scale weighted bases from a reach table are shown in thousands. */
export function weightedBaseLabel(value: number): string {
  if (!Number.isFinite(value)) return '';
  if (Math.abs(value) >= 10_000) {
    return `Weighted base ${(value / 1000).toLocaleString('en-GB', {
      maximumFractionDigits: 1,
    })} thousand`;
  }
  return `Weighted base ${value.toLocaleString('en-GB')}`;
}

/** Prefer the short stored title; fall back to report/result so Outputs never blanks. */
function runListTitle(record: Record<string, unknown>, op: string): string {
  const direct = String(record.title || '').trim();
  if (direct) return direct;
  const report =
    record.report && typeof record.report === 'object'
      ? (record.report as Record<string, unknown>)
      : undefined;
  const meta =
    report?.meta && typeof report.meta === 'object'
      ? (report.meta as Record<string, unknown>)
      : undefined;
  const fromMeta = String(meta?.title || '').trim();
  if (fromMeta) return fromMeta;
  const result =
    record.result && typeof record.result === 'object'
      ? (record.result as Record<string, unknown>)
      : undefined;
  const fromResult = String(result?.title || '').trim();
  if (fromResult) return fromResult;
  return analysisDisplayName(op);
}

export function outputRuns(rows: unknown[]): OutputRun[] {
  const runs: OutputRun[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const record = row as Record<string, unknown>;
    const id = String(record.id || '');
    const op = String(record.op || '');
    if (!id || !op) continue;
    const split = splitRunTitle(runListTitle(record, op));
    const storedBase = typeof record.base_n === 'number' ? record.base_n : null;
    const weightedBase = typeof record.weighted_base === 'number' ? record.weighted_base : null;
    runs.push({
      id,
      title: shortOutputTitle(split.title),
      op,
      created_at: String(record.created_at || ''),
      status: String(record.status || 'complete'),
      base: storedBase,
      weightedBase,
      weighting: split.weighting,
      inReport: record.in_report === true,
      datasetId: String(record.dataset_id || ''),
      file: typeof record.file === 'string' ? record.file : undefined,
      exportId: String(record.export_id || '').trim() || undefined,
      pdfExportId: String(record.pdf_export_id || '').trim() || undefined,
    });
  }
  return runs;
}

export function statusCounts(runs: OutputRun[]): { status: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const run of runs) counts.set(run.status, (counts.get(run.status) || 0) + 1);
  return [...counts.entries()].map(([status, count]) => ({ status, count }));
}

function dayStart(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function dayLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const days = Math.round((dayStart(now) - dayStart(date)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return 'Earlier';
}

export function clockLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function baseCount(run: Record<string, unknown>): number | null {
  const result = run.result as Record<string, unknown> | undefined;
  const nested =
    result?.result && typeof result.result === 'object'
      ? (result.result as Record<string, unknown>)
      : undefined;
  for (const source of [result, nested]) {
    if (!source) continue;
    for (const key of ['n_used', 'n_answered', 'unweighted_n', 'respondent_n']) {
      const value = finiteNumber(source[key]);
      if (value != null) return value;
    }
  }
  const report = run.report as { meta?: { rows_dataset?: unknown } } | undefined;
  const rows = finiteNumber(report?.meta?.rows_dataset);
  if (rows != null) return rows;
  return finiteNumber(result?.n_rows);
}

export function summaryText(run: Record<string, unknown>): string {
  const report = run.report as
    | { summary?: unknown; answer?: unknown; answer_from_result?: unknown }
    | undefined;
  if (
    report?.answer_from_result === true &&
    typeof report.answer === 'string' &&
    report.answer.trim()
  ) {
    return report.answer.trim();
  }
  return typeof report?.summary === 'string' ? report.summary.trim() : '';
}

export function metricLines(run: Record<string, unknown>): { label: string; value: string }[] {
  const report = run.report as { metrics?: unknown } | undefined;
  if (!Array.isArray(report?.metrics)) return [];
  const lines: { label: string; value: string }[] = [];
  for (const metric of report.metrics) {
    if (!metric || typeof metric !== 'object') continue;
    const record = metric as Record<string, unknown>;
    const label = String(record.label || record.name || '').trim();
    const value = record.value;
    const shown = value == null ? '' : String(value).trim();
    if (!label || !shown || shown === '—' || shown === '-' || shown === 'None') continue;
    lines.push({ label, value: shownMetric(label, shown) });
  }
  const raw =
    run.result && typeof run.result === 'object' && !Array.isArray(run.result)
      ? (run.result as { result?: unknown }).result &&
        typeof (run.result as { result?: unknown }).result === 'object'
        ? ((run.result as { result: Record<string, unknown> }).result as Record<string, unknown>)
        : (run.result as Record<string, unknown>)
      : null;
  return metricsWithChosenTtest(lines, raw) || lines;
}

/** One count per status from one de-duplicated list, so All always equals Saved plus Draft. */
export function outputCounts(
  runs: OutputRun[],
  pinned: Set<string>
): { all: number; counts: { status: 'Saved' | 'In report' | 'Draft'; count: number }[] } {
  const unique = uniqueRuns(runs);
  const states = unique.map(run => runState(run.status, pinned.has(run.id)));
  const inReport = states.filter(state => state === 'In report').length;
  const draft = states.filter(state => state === 'Draft').length;
  return {
    all: unique.length,
    counts: [
      { status: 'Saved', count: unique.length - draft },
      { status: 'In report', count: inReport },
      { status: 'Draft', count: draft },
    ],
  };
}

export function uniqueRuns(runs: OutputRun[]): OutputRun[] {
  const seen = new Set<string>();
  return runs.filter(run => {
    if (!run.id || seen.has(run.id)) return false;
    seen.add(run.id);
    return true;
  });
}
