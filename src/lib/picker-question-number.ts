/**
 * Question numbers in variable pickers (TEN-163 C6 / Displayr H037).
 *
 * When the file carries a questionnaire number on the variable name or label
 * (Q3, S4, QF3a, …), pickers show "Q3. Label". Labels with no number stay as-is.
 */

/** Leading questionnaire number: ``Q5 Satisfaction`` → ``Q5``. */
const NUMBER_PREFIX =
  /^\s*\(?((?:[A-Za-z]{1,2}|[A-Z]{3,4})\d{1,3}(?:[A-Za-z]{1,2})?(?:[._]\d+[A-Za-z]?)*)\)?(?=[\s.:)\-–—,]|$)/;

/** The leading questionnaire number in a name or label, or null. */
export function questionNumberFrom(text: string): string | null {
  const found = NUMBER_PREFIX.exec(String(text || ''));
  return found?.[1] || null;
}

/** Drop a leading questionnaire number and its separator from a label. */
export function stripLeadingQuestionNumber(text: string): string {
  const raw = String(text || '');
  const found = NUMBER_PREFIX.exec(raw);
  if (!found) return raw.trim();
  return raw
    .slice(found[0].length)
    .replace(/^[\s.:)\-–—]+/, '')
    .trim();
}

/**
 * Picker wording: ``Q3. Label`` when any source has a questionnaire number.
 * Sources are checked in order (label first, then names). No number → label alone.
 */
export function pickerLabelWithQuestionNumber(
  label: string,
  ...sources: Array<string | null | undefined>
): string {
  const rawLabel = String(label || '').trim();
  const wording = stripLeadingQuestionNumber(rawLabel) || rawLabel;
  let number = questionNumberFrom(rawLabel);
  if (!number) {
    for (const source of sources) {
      number = questionNumberFrom(String(source || ''));
      if (number) break;
    }
  }
  if (!number) return wording || rawLabel;
  if (!wording || wording === number) return number;
  return `${number}. ${wording}`;
}
