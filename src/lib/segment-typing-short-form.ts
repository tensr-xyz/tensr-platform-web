export type TypingShortFormAnswer = {
  value: number;
  label: string;
};

export type TypingShortFormQuestion = {
  name: string;
  label: string;
  answers: TypingShortFormAnswer[];
};

export type TypingShortForm = {
  questions: TypingShortFormQuestion[];
  classes: string[];
  class_labels: string[];
  coef: number[][];
  intercept: number[];
};

function asNumberMatrix(value: unknown): number[][] | null {
  if (!Array.isArray(value) || !value.length) return null;
  const rows: number[][] = [];
  for (const row of value) {
    if (!Array.isArray(row) || !row.length) return null;
    const nums = row.map(cell => Number(cell));
    if (nums.some(n => !Number.isFinite(n))) return null;
    rows.push(nums);
  }
  return rows;
}

export function typingShortFormFromResult(result: unknown): TypingShortForm | null {
  if (!result || typeof result !== 'object') return null;
  const record = result as Record<string, unknown>;
  const nested =
    record.result && typeof record.result === 'object' && !Array.isArray(record.result)
      ? (record.result as Record<string, unknown>)
      : record;
  const raw = nested.short_form ?? record.short_form;
  if (!raw || typeof raw !== 'object') return null;
  const form = raw as Record<string, unknown>;
  const questions = Array.isArray(form.questions)
    ? form.questions
        .filter(
          (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object'
        )
        .map(item => ({
          name: String(item.name || ''),
          label: String(item.label || item.name || ''),
          answers: Array.isArray(item.answers)
            ? item.answers
                .filter(
                  (answer): answer is Record<string, unknown> =>
                    Boolean(answer) && typeof answer === 'object'
                )
                .map(answer => ({
                  value: Number(answer.value),
                  label: String(answer.label || answer.value || ''),
                }))
                .filter(answer => Number.isFinite(answer.value) && answer.label)
            : [],
        }))
        .filter(question => question.name && question.label)
    : [];
  const coef = asNumberMatrix(form.coef);
  const intercept = Array.isArray(form.intercept) ? form.intercept.map(value => Number(value)) : [];
  if (!questions.length || !coef || intercept.length !== coef.length) return null;
  if (intercept.some(value => !Number.isFinite(value))) return null;
  return {
    questions,
    classes: Array.isArray(form.classes) ? form.classes.map(value => String(value)) : [],
    class_labels: Array.isArray(form.class_labels)
      ? form.class_labels.map(value => String(value))
      : [],
    coef,
    intercept,
  };
}

export function classifyTypingShortForm(
  form: TypingShortForm,
  answers: Record<string, number>
): { segment: string; segmentLabel: string } {
  const vector = form.questions.map(question => {
    const value = Number(answers[question.name]);
    if (!Number.isFinite(value)) {
      throw new Error(`Answer ${question.label}`);
    }
    return value;
  });
  let best = 0;
  let bestScore = Number.NEGATIVE_INFINITY;
  form.coef.forEach((row, index) => {
    const score =
      row.reduce((sum, coef, feature) => sum + coef * vector[feature], 0) + form.intercept[index];
    if (score > bestScore) {
      bestScore = score;
      best = index;
    }
  });
  const segment = form.classes[best] ?? String(best);
  const segmentLabel = form.class_labels[best] || segment;
  return { segment, segmentLabel };
}
