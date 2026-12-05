/**
 * Question labels as a reader sees them, and swapping variable names for labels in
 * a title without ever writing a label into text that already holds one.
 */

/** A trailing variable code such as "(S4)" or "(Q3_2)": a name for the data, not for a reader. */
const TRAILING_CODE = /\s*\(\s*[A-Za-z]{1,4}[_.-]?\d+(?:[_.-][A-Za-z0-9]+)*\s*\)\s*$/;
const NET_TAG = /\s*\[\s*net\s*\]/gi;

/** A question as a reader names it: no variable code and no [NET] tag. */
export function plainQuestionLabel(label: string): string {
  const cleaned = String(label || '')
    .replace(TRAILING_CODE, '')
    .replace(NET_TAG, '')
    .replace(TRAILING_CODE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || String(label || '').trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Where a label (shown whole, or without its code) already sits in the text. */
function protectedSpans(title: string, labels: Iterable<string>): Array<[number, number]> {
  const phrases = new Set<string>();
  for (const label of labels) {
    for (const phrase of [label, plainQuestionLabel(label)]) {
      const text = phrase.trim();
      if (text.length > 1) phrases.add(text);
    }
  }
  const spans: Array<[number, number]> = [];
  for (const phrase of phrases) {
    const pattern = new RegExp(`(?<![\\w])${escapeRegExp(phrase)}(?![\\w])`, 'gi');
    for (const match of title.matchAll(pattern)) {
      spans.push([match.index ?? 0, (match.index ?? 0) + match[0].length]);
    }
  }
  return spans;
}

/**
 * Replace each variable name in a title with its label (names are matched whole-word,
 * case-insensitively; `labels` is keyed by lower-case name). A name that is also an
 * ordinary word ("income") is left alone where the title already carries a label, so
 * "Personal annual income before tax by Gender" never becomes
 * "Personal annual Personal annual income before tax before tax by Gender". The label
 * put in is the plain one: no variable code.
 */
export function replaceNamesWithLabels(title: string, labels: Map<string, string>): string {
  const usable = [...labels.entries()].sort((left, right) => right[0].length - left[0].length);
  if (!usable.length) return title;
  const spans = protectedSpans(
    title,
    usable.map(([, label]) => label)
  );
  const pattern = usable.map(([name]) => escapeRegExp(name)).join('|');
  return title.replace(
    new RegExp(`(?<![\\w])(?:${pattern})(?![\\w])`, 'gi'),
    (match, offset: number) => {
      const end = offset + match.length;
      if (spans.some(([from, to]) => offset >= from && end <= to && to - from > match.length))
        return match;
      const label = labels.get(match.toLowerCase());
      return label ? plainQuestionLabel(label) : match;
    }
  );
}
