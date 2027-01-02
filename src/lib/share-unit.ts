/** A share carries its unit. A value of 1 or less is not treated as a proportion. */

export type ShareUnit = 'percent_points' | 'proportion';

/** Unit written on the cell or on the column. Empty when neither says. */
export function shareUnitOf(text: string, column = ''): ShareUnit | null {
  const raw = String(text ?? '');
  const header = String(column ?? '');
  if (raw.includes('%') || header.includes('%')) return 'percent_points';
  return null;
}

function readNumber(text: string): number | null {
  const match = String(text ?? '')
    .replace(/,/g, '')
    .match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

/**
 * Percent points for a share. The unit decides the scale.
 * When the cell and the column do not name a unit, the number stays as written.
 */
export function sharePercentPoints(
  text: string,
  column = '',
  unit?: ShareUnit | null
): number | null {
  const value = readNumber(text);
  if (value === null || value < 0) return null;
  const known = unit ?? shareUnitOf(text, column);
  if (known === 'proportion') return value * 100;
  return value;
}

/** Weighting efficiency is stored as a proportion of the sample. */
export function proportionPercent(value: unknown): string {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number) || number < 0) return '';
  return `${(number * 100).toFixed(1)}%`;
}
