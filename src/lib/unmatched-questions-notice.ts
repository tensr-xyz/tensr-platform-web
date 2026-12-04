/** How many names the notice spells out before it says "and N more". */
const SHOWN = 3;

export type UnmatchedQuestionsNotice = { title: string; detail: string };

/**
 * Paper "TEN-150 · Tables · New version: questions not found".
 * A new version (new wave, labels applied, re-rake) carries saved tables over by name, then label.
 * Questions it could not find are listed once, as the user reads them.
 */
export function unmatchedQuestionsNotice(labels: unknown): UnmatchedQuestionsNotice | null {
  if (!Array.isArray(labels)) return null;
  const names: string[] = [];
  for (const item of labels) {
    const text = String(item ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    if (text && !names.includes(text)) names.push(text);
  }
  if (!names.length) return null;
  const shown = names.slice(0, SHOWN);
  const rest = names.length - shown.length;
  const list =
    rest > 0
      ? `${shown.join(', ')} and ${rest} more`
      : shown.length > 1
        ? `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`
        : shown[0];
  return {
    title: `${names.length} question${names.length === 1 ? '' : 's'} not found in this version`,
    detail: `${list}. Tables that use ${names.length === 1 ? 'it' : 'them'} are kept but cannot be rebuilt on this version.`,
  };
}
