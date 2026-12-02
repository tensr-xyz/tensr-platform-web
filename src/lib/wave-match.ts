/** Match a saved deck's questions onto a new wave. Name first, then label. */

export type WaveColumn = { name: string; label: string };

export type LabelMatch = { previous: string; next: string; label: string };

export type WaveMatch = {
  byName: string[];
  byLabel: LabelMatch[];
  missing: string[];
};

export function matchWave(previous: WaveColumn[], next: WaveColumn[]): WaveMatch {
  const nextByName = new Map(next.map(column => [column.name, column]));
  const nextByLabel = new Map<string, WaveColumn>();
  for (const column of next) {
    const label = column.label.trim();
    if (!label || label === column.name) continue;
    const key = label.toLowerCase();
    if (!nextByLabel.has(key)) nextByLabel.set(key, column);
  }
  const byName: string[] = [];
  const byLabel: LabelMatch[] = [];
  const missing: string[] = [];
  const used = new Set<string>();
  for (const column of previous) {
    const named = nextByName.get(column.name);
    if (named && !used.has(named.name)) {
      byName.push(column.name);
      used.add(named.name);
      continue;
    }
    const label = column.label.trim();
    const labelled = label ? nextByLabel.get(label.toLowerCase()) : undefined;
    if (labelled && !used.has(labelled.name)) {
      byLabel.push({ previous: column.name, next: labelled.name, label });
      used.add(labelled.name);
      continue;
    }
    missing.push(column.label.trim() || column.name);
  }
  return { byName, byLabel, missing };
}

/** What changed between the open file and the new one (API data-difference report). */
export type WaveDifference = {
  n_changes?: number;
  text?: string;
  added?: string[];
  dropped?: string[];
  label_changes?: { was: string; now: string }[];
  code_changes?: { label: string; n_before?: number; n_after?: number }[];
  broken_variables?: { label: string; message: string }[];
};

/** "Answer bands differ: 7 then, 8 now" for a matched question, or '' when they agree. */
export function answerBandsNote(
  difference: WaveDifference | null | undefined,
  ...labels: string[]
): string {
  const wanted = new Set(labels.map(label => label.trim().toLowerCase()).filter(Boolean));
  const hit = (difference?.code_changes || []).find(change =>
    wanted.has(
      String(change.label || '')
        .trim()
        .toLowerCase()
    )
  );
  if (!hit) return '';
  if (typeof hit.n_before === 'number' && typeof hit.n_after === 'number') {
    return hit.n_before === hit.n_after
      ? 'Answer codes differ'
      : `Answer bands differ: ${hit.n_before} then, ${hit.n_after} now`;
  }
  return 'Answer bands differ';
}

/** Derived variables the new file can break, as rows for the "Needs a look" list. */
export function brokenVariableRows(
  difference: WaveDifference | null | undefined
): { label: string; message: string }[] {
  return (difference?.broken_variables || []).filter(row => row.label && row.message);
}
