export type Fit = { slope: number; intercept: number; r: number };

export function linearFit(points: { x: number; y: number; weight?: number }[]): Fit | null {
  const rows = points.filter(point => Number.isFinite(point.x) && Number.isFinite(point.y));
  if (rows.length < 2) return null;
  let weightSum = 0;
  let xSum = 0;
  let ySum = 0;
  let xxSum = 0;
  let yySum = 0;
  let xySum = 0;
  for (const row of rows) {
    const weight = row.weight && row.weight > 0 ? row.weight : 1;
    weightSum += weight;
    xSum += weight * row.x;
    ySum += weight * row.y;
    xxSum += weight * row.x * row.x;
    yySum += weight * row.y * row.y;
    xySum += weight * row.x * row.y;
  }
  const denom = weightSum * xxSum - xSum * xSum;
  if (!weightSum || !denom) return null;
  const slope = (weightSum * xySum - xSum * ySum) / denom;
  const intercept = (ySum - slope * xSum) / weightSum;
  const xVar = weightSum * xxSum - xSum * xSum;
  const yVar = weightSum * yySum - ySum * ySum;
  const r = xVar > 0 && yVar > 0 ? (weightSum * xySum - xSum * ySum) / Math.sqrt(xVar * yVar) : 0;
  return { slope, intercept, r };
}

export function fitLabel(fit: Fit): string {
  const sign = fit.intercept < 0 ? '−' : '+';
  return `y = ${fit.slope.toFixed(2)}x ${sign} ${Math.abs(fit.intercept).toFixed(2)}, r = ${fit.r.toFixed(2)}`;
}

const LOW_BASE = 30;
const WEAK_R = 0.1;
const NEARLY_ALL_DROPPED = 0.5;

function plural(count: number, word: string): string {
  return `${count.toLocaleString('en-GB')} ${word}${count === 1 ? '' : 's'}`;
}

/**
 * What "Explain this" reads for a chart (TEN-174, Paper 10g: tables and charts).
 * Only facts already on the chart: base, rows kept by the filters, the fit line.
 */
export function chartExplainInput(input: {
  title: string;
  xLabel: string;
  yLabel: string;
  kind: string;
  base: number | null;
  rows: number | null;
  points: number;
  weighted: boolean;
  fit: Fit | null;
}): { title: string; lead: string; footnote: string; checks: string[] } {
  const checks: string[] = [];
  const { base, rows } = input;
  if (input.points === 0) {
    checks.push('No points to plot with these filters.');
  }
  if (base != null && base > 0 && base < LOW_BASE) {
    checks.push(`Low base: only ${plural(base, 'respondent')}.`);
  }
  if (base != null && rows && rows > 0 && base < rows * NEARLY_ALL_DROPPED) {
    checks.push(
      `The filters leave ${base.toLocaleString('en-GB')} of ${rows.toLocaleString('en-GB')} rows.`
    );
  }
  let lead = '';
  if (input.fit) {
    const direction = input.fit.r >= 0 ? 'higher' : 'lower';
    if (Math.abs(input.fit.r) < WEAK_R) {
      checks.push(
        `Weak fit: r = ${input.fit.r.toFixed(2)}, so the line explains almost none of the spread.`
      );
      lead = `${input.yLabel} barely moves with ${input.xLabel} (r = ${input.fit.r.toFixed(2)}).`;
    } else {
      lead = `Where ${input.xLabel} is higher, ${input.yLabel} tends to be ${direction} (r = ${input.fit.r.toFixed(2)}).`;
    }
  } else if (input.points > 0) {
    lead = `${input.title}, ${plural(input.points, 'point')}.`;
  }
  const footnote = [
    base != null ? `base ${base.toLocaleString('en-GB')}` : '',
    input.weighted ? 'weighted data' : 'unweighted data',
  ]
    .filter(Boolean)
    .join(' · ');
  return { title: input.title, lead, footnote, checks };
}
