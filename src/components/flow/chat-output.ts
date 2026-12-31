/**
 * Output panel fields for a finished chat turn.
 * Lead, title, and footer come from the API result. Web displays those fields
 * and does not rewrite the answer from the model text or the user's wording.
 */

import { displayFooter, displayLead, displayTitle } from '@/lib/api-result-copy';
import { analysisDisplayName } from '@/lib/analysis-definitions';
import { exclusionCopy } from '@/lib/format-agent-analysis-report';

type ToolResult = {
  name?: string;
  ok?: boolean;
  error?: unknown;
  procedure?: string;
  analysis_type?: string;
  request_body?: Record<string, unknown> | null;
  summary?: Record<string, unknown> | null;
  args?: Record<string, unknown>;
  result?: Record<string, unknown>;
  run_id?: unknown;
};

type QuestionLabel = { name: string; label?: string | null };

const KIND_LABELS: Record<string, string> = {
  anova_oneway: 'ANOVA',
  anova_twoway: 'ANOVA',
  banner_table: 'Crosstab',
  chi_square: 'Chi-square',
  descriptives: 'Descriptives',
  frequencies: 'Frequencies',
  rake: 'Weighting',
  poststratify: 'Weighting',
  ttest_independent: 't-test',
  ttest_paired: 'Paired t-test',
  mann_whitney_u: 'Mann-Whitney',
  kruskal_wallis: 'Kruskal-Wallis',
  wilcoxon_signed_rank: 'Wilcoxon',
  friedman: 'Friedman',
  sign_test: 'Sign test',
  median_test: 'Median test',
  jonckheere_terpstra: 'Jonckheere-Terpstra',
  runs_test: 'Runs test',
  shapiro_wilk: 'Shapiro-Wilk',
  kolmogorov_smirnov: 'Kolmogorov-Smirnov',
  lilliefors_ks: 'Lilliefors',
  kendalls_w: "Kendall's W",
  cochrans_q: "Cochran's Q",
  linear_regression: 'Regression',
  logistic_regression: 'Logistic regression',
  multinomial_logit: 'Multinomial logit',
  quasi_poisson_regression: 'Quasi-Poisson regression',
  bartlett_sphericity: 'Bartlett test of sphericity',
  correlation: 'Correlation',
  drivers: 'Drivers',
  export_set: 'Export',
  build_client_deck: 'Client deck',
  nps: 'NPS',
  calibrated_purchase_intent: 'Calibrated purchase intent',
  share_of_wallet: 'Share of wallet',
  funnel: 'Funnel',
  brand_duplication: 'Duplication',
  paired_brand_test: 'Paired comparison',
  turf: 'TURF',
  standout_stats: 'Standout stats',
};

function procedureOf(item: ToolResult): string {
  const args = item.args || {};
  const nested = item.result || {};
  const value =
    item.analysis_type ||
    item.procedure ||
    args.analysis_type ||
    nested.analysis_type ||
    nested.procedure ||
    item.name;
  return typeof value === 'string' ? value : '';
}

function summaryOf(item: ToolResult): Record<string, unknown> {
  const nested = item.result || {};
  const summary = item.summary || (nested.summary as Record<string, unknown> | undefined);
  return summary && typeof summary === 'object' ? summary : {};
}

function analysisItems(results: ToolResult[] | undefined): ToolResult[] {
  return (results || []).filter(item => {
    const procedure = procedureOf(item);
    return Boolean(procedure) && !['finish', 'count', 'export_set'].includes(procedure);
  });
}

function succeeded(item: ToolResult): boolean {
  if (item.ok === false || item.error) return false;
  const nested = item.result || {};
  return nested.ok !== false && !nested.error;
}

function preferredProcedure(items: ToolResult[]): string {
  const names = items.map(procedureOf);
  for (const name of [
    'build_client_deck',
    'brand_duplication',
    'paired_brand_test',
    'funnel',
    'turf',
    'nps',
    'chi_square',
    'banner_table',
    'rake',
    'frequencies',
  ]) {
    if (names.includes(name)) return name;
  }
  return names.find(name => name && name !== 'compute') || names[0] || '';
}

function itemHasFinishedThemes(item: ToolResult): boolean {
  const nested = item.result || {};
  const book =
    nested.result && typeof nested.result === 'object'
      ? (nested.result as Record<string, unknown>)
      : nested;
  const summary = summaryOf(item);
  for (const source of [book, nested, summary]) {
    const themes = (source as Record<string, unknown>).themes;
    if (Array.isArray(themes) && themes.length > 0) return true;
  }
  return false;
}

function hasStandoutThemes(results: ToolResult[] | undefined): boolean {
  return analysisItems(results).some(item => {
    if (procedureOf(item) !== 'standout_stats' || !succeeded(item)) return false;
    return itemHasFinishedThemes(item);
  });
}

/** True when this turn's primary output is a client deck build. */
export function isClientDeckResult(results: ToolResult[] | undefined): boolean {
  return analysisItems(results).some(item => procedureOf(item) === 'build_client_deck');
}

/** The analysis kind for the badge, from the result procedure. */
export function outputKind(results: ToolResult[] | undefined): string {
  const items = analysisItems(results);
  const preferred = preferredProcedure(items);
  if (preferred && KIND_LABELS[preferred]) return KIND_LABELS[preferred];
  const procedure = procedureOf(items[0] || {});
  if (!procedure) return 'Output';
  return KIND_LABELS[procedure] || analysisDisplayName(procedure);
}

export const EMPTY_TURN_ANSWER = 'The reply did not finish. Ask again.';
export const CONTINUING_TURN_ANSWER = 'This turn is still running. Nothing has been reported yet.';
export const UNFINISHED_TURN_ANSWER =
  'This turn did not end on a result, a conceptual answer, a question, or an unsupported outcome.';
export const RUN_TOOK_TOO_LONG_ANSWER =
  'This took much longer than it should and did not produce a table. Try it again, or narrow the audience or the questions.';

function isClientStub(text: string): boolean {
  return (
    text === EMPTY_TURN_ANSWER || text === CONTINUING_TURN_ANSWER || text === UNFINISHED_TURN_ANSWER
  );
}

/** The lead the API stamped, otherwise the answer the API sent. */
export function readableTurnAnswer(
  _status: string | undefined,
  text: string,
  results?: { summary?: Record<string, unknown> | null; result?: Record<string, unknown> }[]
): string {
  return displayLead(typeof text === 'string' ? text : '', results);
}

export function visibleTurnAnswer(status: string | undefined, text: string): string {
  if (status === 'awaiting_approval') return '';
  return readableTurnAnswer(status, text);
}

export function threadProseText(
  proseRaw: string,
  state: { hasLandedOutput: boolean; runStillBuilding: boolean }
): string {
  const text = typeof proseRaw === 'string' ? proseRaw : '';
  if ((state.runStillBuilding || state.hasLandedOutput) && isClientStub(text.trim())) return '';
  return text;
}

export function keptModelAnswer(streamed: string, finalText: string): string {
  const done = typeof finalText === 'string' ? finalText : '';
  if (done) return done;
  return typeof streamed === 'string' ? streamed : '';
}

/** Display the API text. Web does not edit it. */
export function guardUserText(text: string): string {
  return typeof text === 'string' ? text : '';
}

export function isProcedurePlaceholder(_text: string): boolean {
  return false;
}

export function isInvalidContractLead(_text: string): boolean {
  return false;
}

export function isToolsRanDenial(_text: string): boolean {
  return false;
}

export function isDeferredResultProse(_text: string): boolean {
  return false;
}

export function isBlandAnswer(_text: string): boolean {
  return false;
}

/** The lead the API stamped, otherwise the answer the API sent. */
export function resultLead(
  answer: string,
  results?: { summary?: Record<string, unknown> | null; result?: Record<string, unknown> }[],
  _tables?: unknown
): string {
  return displayLead(answer, results);
}

export function outputTitle(
  results: ToolResult[] | undefined,
  _answer: string,
  _columns: QuestionLabel[] = []
): string {
  return displayTitle(results);
}

export function outputTakeaway(answer: string): string {
  return typeof answer === 'string' ? answer : '';
}

export function outputBaseClause(results: ToolResult[] | undefined, _answer: string): string {
  return displayFooter(results);
}

export function outputBaseNote(_answer: string): string {
  return '';
}

/** The statistic the API stamped on the result. */
export function outputStat(results: ToolResult[] | undefined, _answer: string, _skip = ''): string {
  for (const item of analysisItems(results)) {
    const statistic = summaryOf(item).statistic;
    if (typeof statistic === 'string' && statistic.trim()) return statistic.trim();
  }
  return '';
}

export function titledWithQuestion(title: string, _columns: QuestionLabel[] = []): string {
  return typeof title === 'string' ? title : '';
}

export function withoutResultTokens(answer: string): string {
  return typeof answer === 'string' ? answer : '';
}

export function answerWithoutBase(answer: string): string {
  return typeof answer === 'string' ? answer : '';
}

export function withoutStrayEnding(text: string): string {
  return typeof text === 'string' ? text : '';
}

export function restoreListBreaks(text: string): string {
  return typeof text === 'string' ? text : '';
}

export function keepLineBreaks(text: string): string {
  return typeof text === 'string' ? text : '';
}

export function outputOpenHref(projectHref: string, kind: string, runId: string): string {
  if (kind === 'Funnel' && runId) {
    return analysisReportHref(projectHref, runId);
  }
  if (kind === 'Client deck') {
    return clientDeckReportHref(projectHref);
  }
  return `${projectHref}/tables`;
}

export function analysisReportHref(projectHref: string, runId?: string | null): string {
  if (runId) {
    return `${projectHref}/report?pane=outputs&run=${encodeURIComponent(runId)}`;
  }
  return `${projectHref}/report?pane=outputs`;
}

export function analysisSlideHref(projectHref: string, runId?: string | null): string {
  if (runId) {
    return `${projectHref}/report?pane=slides&run=${encodeURIComponent(runId)}`;
  }
  return `${projectHref}/report?pane=slides`;
}

export function clientDeckReportHref(projectHref: string): string {
  return `${projectHref}/report?pane=slides`;
}

export function isAnalysisPending(results: ToolResult[] | undefined): boolean {
  return analysisItems(results).some(item => {
    if (!succeeded(item)) return false;
    if (itemHasFinishedThemes(item)) return false;
    const nested = item.result || {};
    const summary = summaryOf(item);
    if (summary.pending === true || nested.pending === true) return true;
    const status = String(nested.status || '').toLowerCase();
    return status === 'pending' || status === 'running';
  });
}

export function pendingAnalysisKind(results: ToolResult[] | undefined): 'standout' | 'table' | '' {
  for (const item of analysisItems(results)) {
    if (!succeeded(item) || itemHasFinishedThemes(item)) continue;
    const nested = item.result || {};
    const summary = summaryOf(item);
    const status = String(nested.status || '').toLowerCase();
    const open =
      summary.pending === true ||
      nested.pending === true ||
      status === 'pending' ||
      status === 'running';
    if (!open) continue;
    return procedureOf(item) === 'standout_stats' ? 'standout' : 'table';
  }
  return '';
}

export function analysisProgressMessage(results: ToolResult[] | undefined): string {
  for (const item of analysisItems(results)) {
    const summary = summaryOf(item) as { pending?: unknown; progress_message?: unknown };
    if (summary.pending !== true) continue;
    const message = typeof summary.progress_message === 'string' ? summary.progress_message : '';
    if (message.trim()) return message.trim();
  }
  return '';
}

export function analysisFailureMessage(results: ToolResult[] | undefined): string {
  const items = analysisItems(results);
  // A later table replaces an earlier miss. Do not keep that miss above the result.
  if (items.some(succeeded)) return '';
  for (const item of items) {
    const nested = item.result || {};
    const summary = summaryOf(item);
    const failed =
      item.ok === false ||
      Boolean(item.error) ||
      nested.ok === false ||
      Boolean(nested.error) ||
      String(nested.status || '').toLowerCase() === 'failed';
    if (!failed) continue;
    const detail = String(
      summary.error || summary.line || nested.error || nested.message || item.error || ''
    ).trim();
    return detail || 'The analysis did not finish.';
  }
  return '';
}

export function outputRunIds(results: ToolResult[] | undefined): string[] {
  const items = analysisItems(results).filter(succeeded);
  const preferred = preferredProcedure(items);
  const ordered = preferred
    ? [
        ...items.filter(item => procedureOf(item) === preferred),
        ...items.filter(item => procedureOf(item) !== preferred),
      ]
    : items;
  return ordered
    .map(item => {
      const nested = item.result || {};
      const value = item.run_id ?? nested.run_id ?? nested.job_id;
      return typeof value === 'string' ? value : '';
    })
    .filter(Boolean);
}

export function hasSummaryTable(results: ToolResult[] | undefined): boolean {
  return analysisItems(results).some(item => {
    if (!succeeded(item) || procedureOf(item) === 'compute') return false;
    const summary = summaryOf(item);
    if (Array.isArray(summary.table) && summary.table.length > 0) return true;
    if (Array.isArray(summary.by_group) && summary.by_group.length > 0) return true;
    return false;
  });
}

export function outputCardReady(
  turn: { status?: string; tool_results?: ToolResult[] } | null | undefined,
  plan: boolean
): boolean {
  if (!turn) return false;
  const statusOk = turn.status === 'ok' || turn.status === 'llm_unavailable';
  if (!statusOk) return false;
  if (isAnalysisPending(turn.tool_results)) return false;
  if (plan) return hasSummaryTable(turn.tool_results);
  if (hasSummaryTable(turn.tool_results) || hasStandoutThemes(turn.tool_results)) return true;
  const runIds = outputRunIds(turn.tool_results);
  if (runIds.length > 0) {
    const onlyStandout = analysisItems(turn.tool_results).every(
      item => procedureOf(item) === 'standout_stats'
    );
    if (onlyStandout) return false;
    return true;
  }
  return (turn.tool_results || []).some(item => {
    if (procedureOf(item) !== 'build_client_deck') return false;
    const nested = item.result || {};
    if (nested.ok === false || nested.error) return false;
    return Boolean(nested.exports || nested.key || nested.run_id || nested.job_id || item.run_id);
  });
}

export function outputChecks(
  results: ToolResult[] | undefined
): { label: string; warn: boolean }[] {
  const checks: { label: string; warn: boolean }[] = [];
  for (const item of analysisItems(results)) {
    const records = summaryOf(item).preconditions;
    for (const record of (Array.isArray(records) ? records : []) as Record<string, unknown>[]) {
      const name = String(record?.name || '')
        .split('_')
        .join(' ');
      const status = String(record?.status || '');
      if (!name || status === 'skipped') continue;
      const message = String(record?.message || '').trim();
      const warn = status === 'failed' || status === 'warning';
      const trimmedMessage = message.endsWith('.') ? message.slice(0, -1) : message;
      const label =
        trimmedMessage && trimmedMessage.length <= 44
          ? trimmedMessage
          : `${name[0].toUpperCase()}${name.slice(1)} ${warn ? 'failed' : 'passed'}`;
      if (!checks.some(check => check.label === label)) checks.push({ label, warn });
    }
    for (const label of exclusionLabels(item)) {
      if (!checks.some(check => check.label === label)) checks.push({ label, warn: false });
    }
  }
  return checks;
}

function exclusionLabels(item: ToolResult): string[] {
  const result = item.result || {};
  const nested =
    result.result && typeof result.result === 'object'
      ? (result.result as Record<string, unknown>)
      : {};
  const report = (result.report || nested.report || {}) as {
    exclusion_summary?: Record<string, unknown>;
  };
  const summary = summaryOf(item);
  const exclusion =
    report.exclusion_summary || (summary.exclusion as Record<string, unknown> | undefined);
  if (!exclusion || typeof exclusion !== 'object') return [];
  const count = (key: string) => {
    const value = exclusion[key];
    return typeof value === 'number' && value > 0 ? value : 0;
  };
  const missing = count('missing_selected');
  const weight = count('zero_or_missing_weight');
  const filtered = count('filtered_out');
  const other = count('other');
  const rowsExcluded = count('rows_excluded') || missing + weight + filtered + other;
  if (!rowsExcluded) return [];
  return exclusionCopy({
    rows_total: count('rows_total'),
    rows_used: count('rows_used'),
    rows_excluded: rowsExcluded,
    missing_selected: missing,
    not_asked_selected: count('not_asked_selected'),
    not_asked_sentence:
      typeof exclusion.not_asked_sentence === 'string' ? exclusion.not_asked_sentence : undefined,
    zero_or_missing_weight: weight,
    filtered_out: filtered,
    other,
  }).filter(line => !line.startsWith('Used '));
}

export function outputTableTabLabel(title: string, number?: number | null): string {
  const label = title.trim() || 'Table';
  const saved = Number(number);
  if (Number.isFinite(saved) && saved > 0) return `T${saved} ${label}`;
  return label;
}

export function answerTables(answer: string): string {
  const blocks: string[] = [];
  let current: string[] = [];
  for (const line of String(answer || '').split('\n')) {
    if (line.trim().startsWith('|')) {
      current.push(line);
      continue;
    }
    if (current.length) blocks.push(current.join('\n'));
    current = [];
  }
  if (current.length) blocks.push(current.join('\n'));
  return blocks.join('\n\n');
}

export function answerWithoutTables(answer: string): string {
  return String(answer || '')
    .split('\n')
    .filter(line => !line.trim().startsWith('|'))
    .join('\n')
    .trim();
}

/** Respondent count from the API footer, when the footer already states it. */
export function baseCount(note: string): string {
  const text = String(note || '');
  const unweightedAt = text.indexOf('(unweighted ');
  if (unweightedAt >= 0) {
    const rest = text.slice(unweightedAt + '(unweighted '.length);
    const end = rest.indexOf(')');
    if (end > 0) return rest.slice(0, end);
  }
  const nAt = text.indexOf('n = ');
  if (nAt < 0) return '';
  let out = '';
  for (let i = nAt + 4; i < text.length; i += 1) {
    const ch = text[i];
    if ((ch >= '0' && ch <= '9') || ch === ',') out += ch;
    else break;
  }
  return out;
}
