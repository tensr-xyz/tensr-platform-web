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
