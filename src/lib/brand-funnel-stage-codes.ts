/** Suggested answers that clear a brand-funnel stage (labels only). */

export type StageAnswerRow = {
  category: string;
  label: string;
  n: number;
};

/** Yes, or the top of an ordered scale. Four or more points → top two. */
export function suggestedPassCodes(rows: StageAnswerRow[]): string[] {
  if (!rows.length) return [];
  for (const row of rows) {
    const label = row.label.trim().toLowerCase();
    if (label === 'yes' || label === 'y' || label === 'true' || label === 'selected') {
      return [row.category];
    }
  }
  const numeric = rows
    .map(row => {
      const number = Number(row.category);
      return Number.isFinite(number) ? { row, number } : null;
    })
    .filter((item): item is { row: StageAnswerRow; number: number } => Boolean(item))
    .sort((a, b) => a.number - b.number);
  if (numeric.length >= 4) {
    return [numeric[numeric.length - 2]!.row.category, numeric[numeric.length - 1]!.row.category];
  }
  if (numeric.length >= 2) {
    return [numeric[numeric.length - 1]!.row.category];
  }
  return [];
}
