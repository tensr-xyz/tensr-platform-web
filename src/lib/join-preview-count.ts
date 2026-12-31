/** A join count that has arrived. Missing counts stay unknown, never 0. */
export function arrivedJoinCount(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}
