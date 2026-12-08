/** Pure helpers for the Score answers dialog (Paper TEN-169 · Score answers). */

export type ClassifierKind = 'sentiment' | 'emotion' | 'intent' | 'custom';

export const CLASSIFIER_OPTIONS: { kind: ClassifierKind; label: string; hint: string }[] = [
  { kind: 'sentiment', label: 'Sentiment', hint: 'Positive · Neutral · Negative' },
  { kind: 'emotion', label: 'Emotion', hint: 'Joy, anger, fear and 6 more' },
  { kind: 'intent', label: 'Purchase intent', hint: 'Intends, considering, not' },
  { kind: 'custom', label: 'Your own labels', hint: '2 to 12 labels' },
];

export const CUSTOM_MIN_LABELS = 2;
export const CUSTOM_MAX_LABELS = 12;

export type ClassifierLabel = { label: string; definition?: string };

/** One label per line. A short definition may follow a dash: "Price – mentions cost". */
export function parseClassifierLabels(text: string): ClassifierLabel[] {
  const out: ClassifierLabel[] = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = line.match(/^(.*?)\s+[–—-]\s+(.+)$/);
    const label = (match ? match[1] : line).trim();
    const definition = match ? match[2].trim() : '';
    if (!label) continue;
    out.push(definition ? { label, definition } : { label });
  }
  return out;
}

/** A plain-words problem with the custom labels, or '' when they can be sent. */
export function classifierLabelsProblem(labels: ClassifierLabel[]): string {
  if (labels.length < CUSTOM_MIN_LABELS)
    return 'Give at least two labels to sort the answers into.';
  if (labels.length > CUSTOM_MAX_LABELS) {
    return `Use ${CUSTOM_MAX_LABELS} labels or fewer so each one stays distinct.`;
  }
  const seen = new Set<string>();
  for (const { label } of labels) {
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (seen.has(key))
      return `Two of your labels read the same (${label}). Give each its own name.`;
    seen.add(key);
  }
  return '';
}

export type ClassifierRequest = {
  text_column: string;
  use_model: true;
  confirm_verbatims_sent: true;
  classifier: ClassifierKind;
  labels?: ClassifierLabel[];
  classifier_name?: string;
  weight_column?: string;
  context_column?: string;
  job_id?: string;
};

/** The request body for one batch. Only a custom set carries labels and a name. */
export function classifierRequest(input: {
  textColumn: string;
  kind: ClassifierKind;
  labelsText?: string;
  name?: string;
  weightColumn?: string;
  contextColumn?: string;
  jobId?: string | null;
}): ClassifierRequest {
  const body: ClassifierRequest = {
    text_column: input.textColumn,
    use_model: true,
    confirm_verbatims_sent: true,
    classifier: input.kind,
  };
  if (input.kind === 'custom') {
    body.labels = parseClassifierLabels(input.labelsText || '');
    const name = (input.name || '').trim();
    if (name) body.classifier_name = name;
  }
  if (input.weightColumn) body.weight_column = input.weightColumn;
  if (input.contextColumn) body.context_column = input.contextColumn;
  if (input.jobId) body.job_id = input.jobId;
  return body;
}

/** Why the Score button is off, or '' when it can run. */
export function scoreAnswersBlocker(input: {
  textColumn: string;
  kind: ClassifierKind;
  labelsText: string;
  confirmed: boolean;
}): string {
  if (!input.textColumn) return 'Choose the answers to score.';
  if (input.kind === 'custom') {
    const problem = classifierLabelsProblem(parseClassifierLabels(input.labelsText));
    if (problem) return problem;
  }
  if (!input.confirmed) return 'Tick the box to confirm the answers are sent to the model.';
  return '';
}

export function scoreAnswersButtonLabel(count: number | null): string {
  if (!count) return 'Score answers';
  return `Score ${count.toLocaleString('en-US')} answer${count === 1 ? '' : 's'}`;
}

export type ClassifierShare = { id: string; label: string; n: number; percent: number };

/** "Positive 38% · Neutral 41%": the shares as a sentence, labels never ids. */
export function shareSummary(shares: ClassifierShare[] | undefined): string {
  return (shares || [])
    .map(share => `${share.label} ${Math.round(share.percent * 10) / 10}%`)
    .join(' · ');
}
