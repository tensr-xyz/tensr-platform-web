import { isInternalColumn } from '@/lib/flow-columns';
import { columnKind, type ColumnKindRecord } from '@/lib/column-kind';

/** Match a saved deck's questions onto a new wave. Name first, then label. */

export type WaveColumn = { name: string; label: string };

/** A metadata column. Name and label are for display and matching only. */
export type WaveMetadataColumn = ColumnKindRecord & {
  name?: string | null;
  label?: string | null;
  coded_multi?: boolean | null;
};

/** Weights Tensr calculated. The new file does not supply these. */
export type WaveWeightSource = {
  weightVectorColumn?: string | null;
};

const WAVE_FILE_KINDS = new Set(['raw_question', 'raw_open_text', 'id', 'weight']);

function calculatedWeightNames(source: WaveWeightSource | undefined): Set<string> {
  const names = new Set<string>();
  const vector = String(source?.weightVectorColumn || '').trim();
  // The weight vector names the column Tensr calculated. An imported weight
  // stays on the list even when it is the active weight.
  if (vector) names.add(vector);
  return names;
}

/**
 * Columns the new wave file is expected to supply.
 * Tensr-made columns are left out. They are rebuilt after the swap.
 * The column name is not read for the decision.
 */
export function columnsTheNewFileSupplies(
  columns: WaveMetadataColumn[],
  source?: WaveWeightSource
): WaveColumn[] {
  const calculated = calculatedWeightNames(source);
  const kept: WaveColumn[] = [];
  for (const column of columns) {
    const name = String(column.name || '').trim();
    if (!name || isInternalColumn(name, column)) continue;
    const stamped = String(column.column_kind || '')
      .trim()
      .toLowerCase();
    if (stamped && !WAVE_FILE_KINDS.has(stamped)) continue;
    if (column.coded_multi === true) continue;
    const kind = columnKind(column);
    // A coded open end records the source text on the question itself.
    // That record does not make the question a column Tensr wrote.
    const fileKind = WAVE_FILE_KINDS.has(stamped);
    if (!fileKind && (kind === 'derived' || kind === 'user_variable')) continue;
    if (kind === 'weight' || stamped === 'weight') {
      const producing = String(column.producing_operation || '').trim();
      if (producing || calculated.has(name)) continue;
    }
    kept.push({
      name,
      label: String(column.label || column.name || '').trim(),
    });
  }
  return kept;
}

export type LabelMatch = { previous: string; next: string; label: string };

export type WaveMatch = {
  byName: string[];
  byLabel: LabelMatch[];
  /** Display labels of previous questions with no match (kept for summaries). */
  missing: string[];
  /** The previous questions behind `missing`, so a pick can map them by name. */
  missingColumns: WaveColumn[];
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
  const missingColumns: WaveColumn[] = [];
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
    missing.push(label || column.name);
    missingColumns.push(column);
  }
  return { byName, byLabel, missing, missingColumns };
}

/**
 * Share of previous questions that match the next file by name or unique label.
 * Used to offer "Is this a new wave of X?" when an upload looks like the same study.
 */
export function sameStudyOverlap(previous: WaveColumn[], next: WaveColumn[]): number {
  if (!previous.length) return 0;
  const matched = matchWave(previous, next);
  return (matched.byName.length + matched.byLabel.length) / previous.length;
}

/** True when ≥ `threshold` (default 0.8) of previous questions match by name or label. */
export function looksLikeSameStudy(
  previous: WaveColumn[],
  next: WaveColumn[],
  threshold = 0.8
): boolean {
  if (!(threshold > 0) || !previous.length || !next.length) return false;
  return sameStudyOverlap(previous, next) >= threshold;
}

/** What the user decided on the Check matches step. Keyed by previous column name. */
export type WaveChoices = {
  /** Label matches: false means "Change" (do not take the automatic match). */
  kept: Record<string, boolean>;
  /** A question picked by hand from the new file (previous name → next name). */
  picked: Record<string, string>;
  /** Unmatched questions the user chose to drop. */
  dropped: Record<string, boolean>;
};

function nextNamesInUse(matched: WaveMatch, choices: WaveChoices, except?: string): Set<string> {
  const used = new Set<string>(matched.byName);
  for (const item of matched.byLabel) {
    if (item.previous === except) continue;
    if (choices.kept[item.previous] !== false) used.add(item.next);
  }
  for (const [previous, nextName] of Object.entries(choices.picked)) {
    if (previous === except || !nextName) continue;
    if (choices.dropped[previous]) continue;
    used.add(nextName);
  }
  return used;
}

/**
 * Questions in the new file that a previous question can be pointed at:
 * anything not already taken by another match or pick. Labels, never codes, are shown.
 */
export function pickableNextColumns(
  next: WaveColumn[],
  matched: WaveMatch,
  choices: WaveChoices,
  forPrevious: string
): WaveColumn[] {
  const used = nextNamesInUse(matched, choices, forPrevious);
  return next.filter(column => !used.has(column.name));
}

export type WaveRefreshPlan = {
  /** previous name → next name, sent to the API as column_map. */
  columnMap: Record<string, string>;
  /** previous names the build should not carry (dropped or changed without a pick). */
  excludePrevious: string[];
  /** Variables on the new file, labelled as the user knows them. */
  variables: { name: string; label: string }[];
  /** Labels of previous questions still without a question in the new file. */
  unresolved: string[];
};

/** Turn the matches plus the user's Keep / Change / pick / drop choices into a build plan. */
export function waveRefreshPlan(
  previous: WaveColumn[],
  next: WaveColumn[],
  matched: WaveMatch,
  choices: WaveChoices
): WaveRefreshPlan {
  const previousByName = new Map(previous.map(column => [column.name, column]));
  const nextNames = new Set(next.map(column => column.name));
  const labelOf = (name: string) => previousByName.get(name)?.label?.trim() || name;
  const columnMap: Record<string, string> = {};
  const excludePrevious: string[] = [];
  const variables: { name: string; label: string }[] = [];
  const unresolved: string[] = [];
  const taken = new Set<string>();
  const map = (prev: string, nextName: string) => {
    columnMap[prev] = nextName;
    taken.add(nextName);
    variables.push({ name: nextName, label: labelOf(prev) });
  };
  const validPick = (prev: string) => {
    const chosen = String(choices.picked[prev] || '').trim();
    return chosen && nextNames.has(chosen) && !taken.has(chosen) ? chosen : '';
  };
  for (const name of matched.byName) map(name, name);
  for (const item of matched.byLabel) {
    if (choices.kept[item.previous] !== false) map(item.previous, item.next);
  }
  const rest = [
    ...matched.byLabel
      .filter(item => choices.kept[item.previous] === false)
      .map(item => ({ name: item.previous, changed: true })),
    ...matched.missingColumns.map(column => ({ name: column.name, changed: false })),
  ];
  for (const { name, changed } of rest) {
    if (choices.dropped[name]) {
      excludePrevious.push(name);
      continue;
    }
    const chosen = validPick(name);
    if (chosen) {
      map(name, chosen);
      continue;
    }
    // "Change" with nothing picked must not fall back to the automatic label match.
    if (changed) excludePrevious.push(name);
    unresolved.push(labelOf(name));
  }
  return { columnMap, excludePrevious, variables, unresolved };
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
