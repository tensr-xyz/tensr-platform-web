/**
 * A respondent filter for a whole report (TEN-152). The author picks a few
 * questions and the answers to keep; every saved table re-runs on those people.
 * This is not row visibility: hiding rows of a table is a table-editor job.
 *
 * Everything the reader sees here is a label. Codes only travel to the API.
 */

import { plainQuestionLabel } from './question-label';

export { plainQuestionLabel };

export const MAX_REPORT_FILTER_QUESTIONS = 3;

export type ReportFilterAnswer = { value: string; label: string };

export type ReportFilterQuestion = {
  column: string;
  label: string;
  /** The answers kept, in the order the question lists them. */
  answers: ReportFilterAnswer[];
};

export type ReportFilter = ReportFilterQuestion[];

/** The bit of a filter the API reads: question and answer codes only. */
export function reportFilterParam(filter: ReportFilter): string {
  const picks = filter
    .filter(question => question.column && question.answers.length)
    .map(question => ({
      column: question.column,
      values: question.answers.map(answer => answer.value),
    }));
  return picks.length ? JSON.stringify(picks) : '';
}

/** Where a saved table's book is read: the same route, with the filter when one is in force. */
export function tableBookPath(datasetId: string, specId: string, filterParam = ''): string {
  const base = `/datasets/${datasetId}/tables/${encodeURIComponent(specId)}`;
  return filterParam ? `${base}?report_filter=${encodeURIComponent(filterParam)}` : base;
}

/** Same filter, same key; used to keep cached tables of different filters apart. */
export function reportFilterKey(filter: ReportFilter | null | undefined): string {
  return filter ? reportFilterParam(filter) : '';
}

export function isReportFilterActive(filter: ReportFilter | null | undefined): boolean {
  return reportFilterKey(filter) !== '';
}

/** Questions that still have an answer ticked; a question with none filters nothing. */
export function activeQuestions(filter: ReportFilter): ReportFilter {
  return filter.filter(question => question.column && question.answers.length);
}

function joinAnswers(answers: ReportFilterAnswer[], shown = 3): string {
  const names = answers.map(answer => answer.label || answer.value);
  if (names.length <= shown) return names.join(', ');
  return `${names.slice(0, shown).join(', ')} and ${names.length - shown} more`;
}

const YES_LIKE = /^(selected|yes|true|ticked|checked|chosen|mentioned)$/i;
const NO_LIKE = /^(not selected|no|false|unticked|unchecked|not chosen|not mentioned)$/i;

/** An answer that says nothing without its question: "Selected", "Yes", "Not selected". */
export function isGenericAnswer(label: string): boolean {
  const text = String(label || '').trim();
  return YES_LIKE.test(text) || NO_LIKE.test(text);
}

/**
 * Who one question keeps. Plain answers stand alone ("London"). A lone "Selected" or
 * "Yes" is the question itself ("C-suite"); any other answer that is meaningless
 * alone keeps its question in front of it ("C-suite: Not selected").
 */
export function questionKeptText(question: ReportFilterQuestion): string {
  const name = plainQuestionLabel(question.label);
  const answers = question.answers;
  const labels = answers.map(answer => String(answer.label || answer.value || '').trim());
  if (!labels.some(isGenericAnswer)) return joinAnswers(answers);
  if (labels.length === 1 && YES_LIKE.test(labels[0]) && name) return name;
  return name ? `${name}: ${joinAnswers(answers)}` : joinAnswers(answers);
}

/** "London", "C-suite", "London, Wales · Female": who is kept, a question at a time. */
export function reportFilterSummary(filter: ReportFilter): string {
  return activeQuestions(filter).map(questionKeptText).join(' · ');
}

/** "Filtered: London · n = 249". The count is left off until it is known. */
export function reportFilterBanner(filter: ReportFilter, n?: number | null): string {
  const summary = reportFilterSummary(filter);
  if (!summary) return '';
  const base =
    typeof n === 'number' && Number.isFinite(n) ? ` · n = ${n.toLocaleString('en-GB')}` : '';
  return `Filtered: ${summary}${base}`;
}

/** The "of 1,000 respondents" half of the banner. */
export function reportFilterOfTotal(total?: number | null): string {
  if (typeof total !== 'number' || !Number.isFinite(total) || total <= 0) return '';
  return `of ${total.toLocaleString('en-GB')} respondents`;
}

/** Tick or untick one answer. An unticked last answer drops the question. */
export function toggleAnswer(
  filter: ReportFilter,
  question: { column: string; label: string },
  answer: ReportFilterAnswer,
  options: { order?: string[] } = {}
): ReportFilter {
  const existing = filter.find(item => item.column === question.column);
  if (!existing) {
    if (filter.length >= MAX_REPORT_FILTER_QUESTIONS) return filter;
    return [...filter, { column: question.column, label: question.label, answers: [answer] }];
  }
  const has = existing.answers.some(item => item.value === answer.value);
  let answers = has
    ? existing.answers.filter(item => item.value !== answer.value)
    : [...existing.answers, answer];
  const order = options.order;
  if (order?.length) {
    answers = [...answers].sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value));
  }
  if (!answers.length) return filter.filter(item => item.column !== question.column);
  return filter.map(item => (item.column === question.column ? { ...item, answers } : item));
}

export function removeQuestion(filter: ReportFilter, column: string): ReportFilter {
  return filter.filter(item => item.column !== column);
}

export function canAddQuestion(filter: ReportFilter): boolean {
  return filter.length < MAX_REPORT_FILTER_QUESTIONS;
}

/** What a question offers: the API's filters, minus dates (a range is not an answer list). */
export type ReportFilterChoice = {
  column: string;
  label: string;
  answers: ReportFilterAnswer[];
};

export function reportFilterChoices(options: {
  filters: Array<{ column: string; label: string; type: string; options: ReportFilterAnswer[] }>;
}): ReportFilterChoice[] {
  return options.filters
    .filter(item => item.type !== 'date' && item.options.length > 0)
    .map(item => ({
      column: item.column,
      label: plainQuestionLabel(item.label),
      answers: item.options,
    }));
}

/** The same picks in the shape the Responses filter and chart-data count already speak. */
export function reportFilterAsFlowFilters(
  filter: ReportFilter
): { column: string; op: 'is_any_of'; values: string[] }[] {
  return activeQuestions(filter).map(question => ({
    column: question.column,
    op: 'is_any_of' as const,
    values: question.answers.map(answer => answer.value),
  }));
}

/** The plain sentence behind a failed filtered read: the API's `detail`, else the fallback. */
export function reportFilterErrorText(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return fallback;
  try {
    const body = JSON.parse(raw) as { detail?: unknown };
    if (typeof body.detail === 'string' && body.detail.trim()) return body.detail.trim();
  } catch {
    /* not JSON: use the text if it reads as a sentence */
  }
  return /^[A-Z][^{}<>]{8,200}$/.test(raw) ? raw : fallback;
}
