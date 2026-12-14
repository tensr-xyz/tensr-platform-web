/** TEN-150 C1: Sources wave dialog — what re-runs (Paper TEN-150 artboard). */

export type WaveRerunCounts = {
  /** Saved tables / charts that read this file. */
  tables: number;
  /** Report pages that will recalculate. */
  reportPages?: number;
  /** Live values and commentary flags. */
  liveValues?: number;
  /** Rules and audiences. */
  rules?: number;
  /** Outputs held until an unmatched question is mapped. */
  held?: number;
  heldQuestionLabel?: string;
};

/** Right-rail copy for Sources → Update with a new wave (not the deck refresh note). */
export function waveRerunSidebarCopy(counts: WaveRerunCounts): {
  title: string;
  subtitle: string;
  rows: { label: string; value: string; warn?: boolean }[];
  footer: string;
} {
  const tables = Math.max(0, Number(counts.tables) || 0);
  const reportPages = counts.reportPages;
  const liveValues = counts.liveValues;
  const rules = counts.rules;
  const held = Math.max(0, Number(counts.held) || 0);
  const rows: { label: string; value: string; warn?: boolean }[] = [
    { label: 'Saved tables and charts', value: String(tables) },
  ];
  if (reportPages != null) {
    rows.push({ label: 'Report pages', value: String(Math.max(0, reportPages)) });
  }
  if (liveValues != null) {
    rows.push({
      label: 'Live values and commentary flags',
      value: String(Math.max(0, liveValues)),
    });
  }
  if (rules != null) {
    rows.push({ label: 'Rules and audiences', value: String(Math.max(0, rules)) });
  }
  if (held > 0) {
    const q = String(counts.heldQuestionLabel || 'an unmatched question').trim();
    rows.push({
      label: `Held until you match “${q}”`,
      value: String(held),
      warn: true,
    });
  }
  return {
    title: 'What re-runs on wave 2',
    subtitle: 'Everything saved in this project that reads this file',
    rows,
    footer:
      "Next you'll see what moved since wave 1, biggest movers first, with significance. Anything that can't re-run is marked Outdated, never left showing wave 1 numbers.",
  };
}

/** Step-3 / report review note — Sources never mentions deck slides. */
export function waveReviewFooter(variant: 'report' | 'sources'): string {
  if (variant === 'sources') {
    return 'Saved tables, report pages, live values and commentary flags re-ran on the new wave. Anything that could not re-run is marked Outdated.';
  }
  return 'The new deck keeps the slide order and template. This summary is added as the last slide. The original deck is unchanged.';
}
