import { flowJson } from '@/lib/flow-api';
import { useProjectDetail } from '@/hooks/api/use-project-data';

/** The answer every chart and deck shows in the accent colour (TEN-206). */
export type ProjectHighlight = {
  answer: string;
  comparator: string;
};

export const NO_PROJECT_HIGHLIGHT: ProjectHighlight = { answer: '', comparator: '' };

function clean(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, 160);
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
