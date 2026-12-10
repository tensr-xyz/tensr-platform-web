/** Data-label formatting and placement for banner charts (TEN-146 C7). */

export type ChartDataLabelPosition = 'outside' | 'inside' | 'centre';
export type ChartDataLabelDecimals = 0 | 1 | 2;

export const CHART_LABEL_POSITIONS: {
  value: ChartDataLabelPosition;
  label: string;
}[] = [
  { value: 'outside', label: 'Outside' },
  { value: 'inside', label: 'Inside' },
  { value: 'centre', label: 'Centre' },
];

export const CHART_LABEL_DECIMALS: { value: ChartDataLabelDecimals; label: string }[] = [
  { value: 0, label: '0' },
  { value: 1, label: '1' },
  { value: 2, label: '2' },
];

/** Percent text for a chart value. Undefined decimals keeps the auto 0/1 rule. */
export function formatChartPercent(
  value: number,
  decimals?: ChartDataLabelDecimals | number | null
): string {
  if (!Number.isFinite(value)) return '';
  if (decimals === 0 || decimals === 1 || decimals === 2) {
    return `${value.toFixed(decimals)}%`;
  }
  return Math.abs(value - Math.round(value)) < 0.05
    ? `${Math.round(value)}%`
    : `${value.toFixed(1)}%`;
}

/** Mark label for percent shares or plain means / scores (TEN-146 C15). */
export function formatChartValue(
  value: number,
  decimals?: ChartDataLabelDecimals | number | null,
  format: 'percent' | 'plain' = 'percent'
): string {
  if (!Number.isFinite(value)) return '';
  if (format === 'plain') {
    if (decimals === 0 || decimals === 1 || decimals === 2) return value.toFixed(decimals);
    return Math.abs(value - Math.round(value)) < 0.05
      ? String(Math.round(value))
      : value.toFixed(1);
  }
  return formatChartPercent(value, decimals);
}

/**
 * Vertical bar / column label y. Outside sits above the end; inside near the
 * end but inside the fill; centre is the midpoint of the bar.
 */
export function verticalBarLabelY(
  position: ChartDataLabelPosition | undefined,
  yVal: number,
  yZero: number,
  fontSize: number
): number {
  const mode = position ?? 'outside';
  const end = Math.min(yVal, yZero);
  const mid = (yVal + yZero) / 2;
  if (mode === 'centre') return mid + fontSize * 0.35;
  if (mode === 'inside') return end + fontSize + 2;
  return end - 4;
}

/**
 * Horizontal bar label x. Outside sits past the end; inside just inside the
 * fill; centre is the midpoint of the bar.
 */
export function horizontalBarLabelX(
  position: ChartDataLabelPosition | undefined,
  xVal: number,
  xZero: number,
  fontSize: number
): { x: number; anchor: 'start' | 'middle' | 'end' } {
  const mode = position ?? 'outside';
  const end = Math.max(xVal, xZero);
  const start = Math.min(xVal, xZero);
  if (mode === 'centre') return { x: (start + end) / 2, anchor: 'middle' };
  if (mode === 'inside') return { x: end - Math.max(6, fontSize * 0.4), anchor: 'end' };
  return { x: end + 6, anchor: 'start' };
}
