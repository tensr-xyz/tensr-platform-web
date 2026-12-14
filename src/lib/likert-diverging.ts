/**
 * Split ordered scale answers into negative / neutral / positive sides for a
 * diverging stacked bar (Disagree left of 0, Agree right). Labels drive the
 * split when they read as a rating scale; otherwise table order is the scale.
 */

export type LikertSide = 'neg' | 'neu' | 'pos';

const NEG_RE =
  /\b(disagree|dissatisfied|unlikely|unimportant|distrust|never|rarely|seldom|poor|bad|worse|worst|low|no|false|not at all|strongly disagree|very dissatisfied)\b/i;
const POS_RE =
  /\b(agree|satisfied|likely|important|trust|always|often|excellent|good|better|best|high|yes|true|strongly agree|very satisfied)\b/i;
const NEU_RE =
  /\b(neither|neutral|neither agree nor disagree|fair|sometimes|occasionally|mid|middle|average|about the same)\b/i;

/** True when the label is positive without also naming the negative pole. */
function looksPositive(label: string): boolean {
  const text = label.trim();
  if (!text) return false;
  if (/\bdisagree\b/i.test(text) || /\bdissatisfied\b/i.test(text)) return false;
  if (/\bunlikely\b/i.test(text) || /\bunimportant\b/i.test(text)) return false;
  return POS_RE.test(text);
}

function looksNegative(label: string): boolean {
  const text = label.trim();
  if (!text) return false;
  if (looksPositive(text)) return false;
  return NEG_RE.test(text);
}

function looksNeutral(label: string): boolean {
  return NEU_RE.test(label.trim());
}

/**
 * Side for one answer label, or null when the words do not name a pole.
 * "Agree" / "Satisfied" are positive; "Disagree" / "Dissatisfied" stay negative
 * even when they contain the positive stem.
 */
export function likertSideForLabel(label: string): LikertSide | null {
  if (looksNeutral(label)) return 'neu';
  if (looksNegative(label)) return 'neg';
  if (looksPositive(label)) return 'pos';
  return null;
}

/**
 * Assign every answer a side. Prefers word polarity when both poles appear;
 * otherwise treats table order as the scale (first half negative, optional
 * middle neutral when the count is odd, rest positive). Returns null when
 * there are fewer than two answers to diverge.
 */
export function assignLikertSides(labels: string[]): Map<string, LikertSide> | null {
  if (labels.length < 2) return null;
  const byWord = labels.map(label => ({ label, side: likertSideForLabel(label) }));
  const namedNeg = byWord.some(row => row.side === 'neg');
  const namedPos = byWord.some(row => row.side === 'pos');
  const out = new Map<string, LikertSide>();

  if (namedNeg && namedPos) {
    for (const row of byWord) {
      out.set(row.label, row.side ?? 'neu');
    }
    return out;
  }

  // Ordered scale without polarity words (e.g. 1–5, Poor→Excellent codes):
  // first half left of centre, optional middle band, last half right.
  const n = labels.length;
  const mid = n % 2 === 1 ? Math.floor(n / 2) : -1;
  const split = Math.floor(n / 2);
  labels.forEach((label, index) => {
    if (index === mid) out.set(label, 'neu');
    else if (index < split) out.set(label, 'neg');
    else out.set(label, 'pos');
  });
  return out;
}

/**
 * Sign raw percents for a diverging stack: negative side → negative numbers,
 * positive stay non-negative, neutral keep a positive magnitude and are marked
 * for a half/half split across the axis by the chart builder (TEN-170 C5).
 * Values are left unscaled; the chart builder may normalise to 100% per category.
 */
export function signDivergingValues(
  labels: string[],
  values: number[],
  sides: Map<string, LikertSide>
): number[] {
  return labels.map((label, index) => {
    const raw = Number(values[index] ?? 0);
    const absolute = Number.isFinite(raw) ? Math.abs(raw) : 0;
    const side = sides.get(label);
    if (side === 'neg') return -absolute;
    return absolute;
  });
}

/** True when this answer should be drawn half left and half right of centre. */
export function isDivergingNeutral(
  label: string,
  sides: Map<string, LikertSide> | null | undefined
): boolean {
  if (!sides) return false;
  return sides.get(label) === 'neu';
}
