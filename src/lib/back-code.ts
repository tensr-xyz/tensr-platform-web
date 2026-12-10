/** Back-code Other/specify write-ins into a closed parent (TEN-148 C4). */

export type BackCodeOption = { code: string; label: string };

export type BackCodeAnswer = {
  row: number;
  respondent_id?: string | null;
  text: string;
  suggested?: string[];
  themes?: string[];
  current_codes?: string[];
};

export type BackCodePreview = {
  parent_column: string;
  text_column: string;
  parent_label?: string;
  text_label?: string;
  parent_options?: BackCodeOption[];
  other_codes?: BackCodeOption[];
  answers?: BackCodeAnswer[];
  n_answers?: number;
  n_other_with_text?: number;
};

export type BackCodePair = {
  parent_column: string;
  text_column: string;
  parent_label?: string;
  text_label?: string;
  other_codes?: BackCodeOption[];
};

export type BackCodeColumnChoice = {
  column: string;
  label?: string;
  kind?: string;
};

export function backCodeOptionLabel(
  options: BackCodeOption[] | undefined,
  code: string | undefined
): string {
  if (!code) return '';
  const hit = (options || []).find(row => row.code === code);
  return hit?.label || code;
}

export function backCodeConfirmLabel(n: number): string {
  if (n <= 0) return 'Back-code answers';
  return `Back-code ${n} answer${n === 1 ? '' : 's'}`;
}

export function backCodeRowHint(answer: BackCodeAnswer, options: BackCodeOption[]): string {
  const who = answer.respondent_id ? `Respondent ${answer.respondent_id}` : `Row ${answer.row + 1}`;
  const suggested = (answer.suggested || [])[0];
  if (suggested) {
    return `${who} · suggested ${backCodeOptionLabel(options, suggested)}`;
  }
  return `${who} · no match yet`;
}

/** Prefer a pair whose parent or text column matches the menu column. */
export function pickBackCodePair(pairs: BackCodePair[], column: string): BackCodePair | null {
  const name = String(column || '').trim();
  if (!name || !pairs.length) return pairs[0] || null;
  const folded = name.toLowerCase();
  return (
    pairs.find(pair => pair.parent_column === name || pair.text_column === name) ||
    pairs.find(
      pair =>
        String(pair.parent_label || '').toLowerCase() === folded ||
        String(pair.text_label || '').toLowerCase() === folded
    ) ||
    pairs[0] ||
    null
  );
}

/** Guess a write-in column name next to a closed question when auto-link found nothing. */
export function guessWriteInColumn(columns: BackCodeColumnChoice[], parentColumn: string): string {
  const parent = String(parentColumn || '').trim();
  if (!parent) return '';
  const suffixes = ['_other', '_specify', '_oth'];
  const names = new Set(columns.map(col => col.column));
  for (const suffix of suffixes) {
    const candidate = `${parent}${suffix}`;
    if (names.has(candidate)) return candidate;
  }
  const writeIns = columns.filter(col => col.kind === 'write_in' && col.column !== parent);
  return writeIns[0]?.column || '';
}

export function columnChoiceOptions(
  columns: BackCodeColumnChoice[],
  exclude?: string
): { value: string; label: string }[] {
  return columns
    .filter(col => col.column && col.column !== exclude)
    .map(col => ({
      value: col.column,
      label: col.label && col.label !== col.column ? `${col.label} (${col.column})` : col.column,
    }));
}
