import type { WaveDiff } from '@/components/flow/stack-waves';

/**
 * Two files often name the respondent ID differently ("id" in one, "resp_no" in the other).
 * Compared by name alone they stack as two separate columns. When each file has exactly one
 * ID-like column the other lacks, the stack dialog defaults to "Treat as same".
 */

const ID_NAMES = new Set([
  'id',
  'uid',
  'rid',
  'pid',
  'respid',
  'respno',
  'respnum',
  'respnumber',
  'respondent',
  'respondentid',
  'respondentno',
  'respondentnum',
  'respondentnumber',
  'participant',
  'participantid',
  'participantno',
  'panelid',
  'panelistid',
  'userid',
  'caseid',
  'caseno',
  'casenum',
  'casenumber',
  'recordid',
  'interviewid',
  'interviewno',
  'serial',
  'serialno',
  'serialnumber',
  'sampleid',
  'responseid',
]);

/** True for a column name that reads as the respondent ID (case and punctuation ignored). */
export function looksLikeRespondentId(name: string): boolean {
  const folded = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  return ID_NAMES.has(folded);
}

export type RespondentIdPair = {
  /** The column that only the second file has: it is mapped onto `target`. */
  rowId: string;
  /** The first file's ID column. */
  target: string;
  reason: string;
};

const EMPTY_CELL = '—';

/**
 * The one-sided pair to treat as the same ID, or null. Never guesses: two files only, exactly one
 * ID-like column on each side that the other lacks.
 */
export function respondentIdPair(
  rows: WaveDiff[],
  fileCount: number,
  leftName: string,
  rightName: string
): RespondentIdPair | null {
  if (fileCount !== 2) return null;
  const leftOnly = rows.filter(
    row => row.right === EMPTY_CELL && row.left !== EMPTY_CELL && looksLikeRespondentId(row.left)
  );
  const rightOnly = rows.filter(
    row => row.left === EMPTY_CELL && row.right !== EMPTY_CELL && looksLikeRespondentId(row.right)
  );
  if (leftOnly.length !== 1 || rightOnly.length !== 1) return null;
  const left = leftOnly[0].left;
  const right = rightOnly[0];
  return {
    rowId: right.id,
    target: left,
    reason: `Looks like the respondent ID: “${left}” in ${leftName} and “${right.right}” in ${rightName}`,
  };
}
