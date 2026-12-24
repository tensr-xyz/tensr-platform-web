'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { classifyTypingShortForm, type TypingShortForm } from '@/lib/segment-typing-short-form';

/** Answer the typing questions and get a labelled segment (TEN-168 C7). */
export function TypingShortForm({
  form,
  hideTitle = false,
}: {
  form: TypingShortForm;
  hideTitle?: boolean;
}) {
  const defaults = useMemo(() => {
    const out: Record<string, string> = {};
    for (const question of form.questions) {
      out[question.name] = '';
    }
    return out;
  }, [form.questions]);
  const [draft, setDraft] = useState(defaults);
  const [error, setError] = useState('');
  const [segmentLabel, setSegmentLabel] = useState('');

  const classify = () => {
    setError('');
    const answers: Record<string, number> = {};
    for (const question of form.questions) {
      const raw = draft[question.name];
      const value = Number(raw);
      if (!raw || !Number.isFinite(value)) {
        setSegmentLabel('');
        setError(`Answer ${question.label}`);
        return;
      }
      answers[question.name] = value;
    }
    try {
      setSegmentLabel(classifyTypingShortForm(form, answers).segmentLabel);
    } catch (err) {
      setSegmentLabel('');
      setError(err instanceof Error ? err.message : 'Could not classify those answers');
    }
  };

  return (
    <section className="output-section" aria-label="Segment typing short form">
      {hideTitle ? null : <h2>Segment typing short form</h2>}
      <p>Answer the questions to get the predicted segment.</p>
      {form.questions.map(question => (
        <label key={question.name} className="mt-3 block text-sm">
          <span className="mb-1 block">{question.label}</span>
          <select
            aria-label={question.label}
            className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
            value={draft[question.name] ?? ''}
            onChange={event => setDraft(prev => ({ ...prev, [question.name]: event.target.value }))}
          >
            <option value="">Select an answer</option>
            {question.answers.map(answer => (
              <option key={`${question.name}-${answer.value}`} value={String(answer.value)}>
                {answer.label}
              </option>
            ))}
          </select>
        </label>
      ))}
      <div className="mt-3">
        <Button type="button" onClick={classify}>
          Get segment
        </Button>
      </div>
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
      {segmentLabel ? (
        <p className="mt-2 text-sm font-medium" data-testid="typing-short-form-segment">
          {segmentLabel}
        </p>
      ) : null}
    </section>
  );
}
