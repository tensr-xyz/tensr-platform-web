/**
 * While a survey-pass job is being polled, Report should refetch its table list so the
 * Banner book count and Key findings rise as tables land — not only when the job ends.
 */

type Listener = () => void;

let live = 0;
const listeners = new Set<Listener>();

function notify() {
  for (const listener of listeners) listener();
}

/** Call when a survey-pass poll starts or stops (balanced). */
export function setSurveyPassLive(on: boolean): void {
  const next = Math.max(0, live + (on ? 1 : -1));
  if (next === live) return;
  live = next;
  notify();
}

export function isSurveyPassLive(): boolean {
  return live > 0;
}

export function subscribeSurveyPassLive(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** How often Report overview / document should refetch while a pass is live. */
export const SURVEY_PASS_LIVE_REFETCH_MS = 2_000;
