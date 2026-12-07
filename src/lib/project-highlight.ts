import { flowJson } from '@/lib/flow-api';
import { useProjectDetail } from '@/hooks/api/use-project-data';
import type { FlowColumn, OutlineSet } from '@/lib/flow-columns';
import { matchHighlightLabel } from '@/lib/flow-survey';

/** Muted fill for every bar that is not the project-highlighted answer. */
export const HIGHLIGHT_PEER_GREY = '#CFCFCB';

/** The answer every chart and deck shows in the accent colour (TEN-206). */
export type ProjectHighlight = {
  answer: string;
  comparator: string;
};

export const NO_PROJECT_HIGHLIGHT: ProjectHighlight = { answer: '', comparator: '' };

/** Cap so the Details picker stays searchable and readable. */
const MAX_HIGHLIGHT_ANSWERS = 400;

function clean(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, 160);
}

/**
 * Answers the project highlight picker can offer: value labels on categorical
 * columns plus member labels from multi/variable sets. Labels only — never
 * codes or variable names. Deduped, sorted, capped.
 */
export function highlightAnswerChoices(
  columns: FlowColumn[] | null | undefined,
  sets: OutlineSet[] | null | undefined = []
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw: unknown) => {
    const label = clean(raw);
    if (!label) return;
    const key = label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(label);
  };
  for (const column of columns || []) {
    const labels = column.value_labels || {};
    for (const label of Object.values(labels)) push(label);
  }
  for (const set of sets || []) {
    for (const item of set.items || []) push(item?.label);
  }
  out.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  return out.slice(0, MAX_HIGHLIGHT_ANSWERS);
}

/** Same rules as the API: a comparator needs an answer and must differ from it. */
export function normalizeProjectHighlight(raw: unknown): ProjectHighlight {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const answer = clean(src.answer);
  let comparator = clean(src.comparator);
  if (!answer || comparator.toLowerCase() === answer.toLowerCase()) comparator = '';
  return { answer, comparator };
}

export function sameProjectHighlight(a: ProjectHighlight, b: ProjectHighlight): boolean {
  return a.answer === b.answer && a.comparator === b.comparator;
}

/** The highlighted answer to default a chart or deck to; blank means automatic. */
export function projectHighlightAnswer(raw: unknown): string {
  return normalizeProjectHighlight(raw).answer;
}

export async function updateProjectHighlight(
  projectId: string,
  next: ProjectHighlight
): Promise<ProjectHighlight> {
  const body = normalizeProjectHighlight(next);
  const page = await flowJson<{ project?: { highlight?: unknown } }>(`/api/projects/${projectId}`, {
    method: 'PATCH',
    body: JSON.stringify({ highlight: body }),
  });
  return normalizeProjectHighlight(page.project?.highlight ?? body);
}

/**
 * The project's highlighted answer, from the shared project cache so a change in
 * Details reaches Tables and Report without a reload. `fallback` is the project row
 * the screen already has.
 */
export function useProjectHighlightAnswer(
  projectId: string | undefined | null,
  fallback?: unknown
): string {
  const detail = useProjectDetail(projectId);
  const fromCache = detail.data?.project?.highlight;
  return projectHighlightAnswer(fromCache !== undefined ? fromCache : fallback);
}

/**
 * Per-category fills for a report-page chart: the project answer in the accent,
 * every other category one muted grey. Null when there is no matching answer so
 * the chart keeps its usual palette.
 */
export function highlightCategoryFills(
  labels: string[],
  highlightAnswer: string | undefined,
  accent: string,
  peerGrey: string = HIGHLIGHT_PEER_GREY
): string[] | null {
  const matched = matchHighlightLabel(labels, highlightAnswer);
  if (!matched) return null;
  return labels.map(label => (label === matched ? accent : peerGrey));
}
